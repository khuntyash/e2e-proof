// Demo "label cropper" app for e-commerce sellers.
// Plain Node.js, no dependencies. ALL DATA IS MADE UP. Nothing is stored on disk.
//
//   node server.mjs            -> http://127.0.0.1:4321
//
// Pages:   /  (upload)   /crop?id=...   /pricing   /sandbox/pay?order=...   /pricing/return?...
// API:     POST /api/upload, GET /api/labels/:id, GET /api/labels/:id/download,
//          POST /api/orders, POST /sandbox/pay/complete, GET /api/payments/verify, GET /api/balance

import { createServer } from 'node:http';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { makePdf, LABEL_4X6 } from './lib/pdf.mjs';

const PORT = Number(process.env.PORT ?? 4321);
const HOST = process.env.HOST ?? '127.0.0.1';

// DEMO ONLY. A real app would read a secret from the environment / a secret store.
// It is in the code on purpose so the tests (and readers) can see how the signature works.
const DEMO_SECRET = 'demo-secret-not-for-production';

// "Slow backend" on purpose, so the tests must wait for a spinner to go away.
const UPLOAD_DELAY_MS = Number(process.env.DEMO_UPLOAD_DELAY_MS ?? 500);
const CROP_DELAY_MS = Number(process.env.DEMO_CROP_DELAY_MS ?? 1200);
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

const PACKS = {
  starter: { name: 'Starter pack', credits: 50, priceInr: 10 },
  seller: { name: 'Seller pack', credits: 200, priceInr: 20 },
};

// In-memory state. Restarting the server clears it.
const labels = new Map(); // id -> { id, name, kind, bytes, orderId }
// status is what the APP knows (it changes only after a verified redirect).
// gatewayOutcome is what the FAKE GATEWAY decided. In real life the gateway keeps that on its own side.
const orders = new Map(); // orderId -> { orderId, pack, status, gatewayOutcome, credited }
let labelSeq = 0;
let orderSeq = 0;
let credits = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function sign(orderId, status) {
  // Sign order id AND status, so a "failed" redirect cannot be edited into "success".
  return createHmac('sha256', DEMO_SECRET).update(`${orderId}|${status}`).digest('hex');
}

function signatureIsValid(orderId, status, sig) {
  if (typeof sig !== 'string' || !/^[0-9a-f]{64}$/.test(sig)) return false;
  const expected = Buffer.from(sign(orderId, status), 'hex');
  return timingSafeEqual(expected, Buffer.from(sig, 'hex'));
}

function detectKind(bytes) {
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  return null;
}

function findOrderId(name, bytes) {
  const fromPdf = bytes.toString('latin1').match(/\(Order: (DEMO-\d{4})\)/);
  if (fromPdf) return fromPdf[1];
  const fromName = name.match(/DEMO-\d{4}/);
  return fromName ? fromName[0] : null;
}

const PAGES = {
  '/': 'index.html',
  '/crop': 'crop.html',
  '/pricing': 'pricing.html',
  '/pricing/return': 'return.html',
  '/sandbox/pay': 'sandbox.html',
};
const ASSETS = {
  '/app.css': ['app.css', 'text/css'],
  '/common.js': ['common.js', 'text/javascript'],
  '/upload.js': ['upload.js', 'text/javascript'],
  '/crop.js': ['crop.js', 'text/javascript'],
  '/pricing.js': ['pricing.js', 'text/javascript'],
  '/return.js': ['return.js', 'text/javascript'],
  '/sandbox.js': ['sandbox.js', 'text/javascript'],
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'cache-control': 'no-store', ...headers });
  res.end(body);
}
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), { 'content-type': 'application/json' });

async function readBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw Object.assign(new Error('too large'), { code: 'TOO_LARGE' });
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
  const path = url.pathname;

  if (req.method === 'GET' && PAGES[path]) {
    const html = await readFile(new URL(`./public/${PAGES[path]}`, import.meta.url));
    return send(res, 200, html, { 'content-type': 'text/html; charset=utf-8' });
  }
  if (req.method === 'GET' && ASSETS[path]) {
    const [file, type] = ASSETS[path];
    return send(res, 200, await readFile(new URL(`./public/${file}`, import.meta.url)), { 'content-type': type });
  }

  // ---- Upload a label -------------------------------------------------------
  if (req.method === 'POST' && path === '/api/upload') {
    let bytes;
    try {
      bytes = await readBody(req, MAX_UPLOAD_BYTES);
    } catch {
      return json(res, 413, { error: 'File is too big. The limit is 2 MB.' });
    }
    await sleep(UPLOAD_DELAY_MS);
    let name;
    try {
      name = decodeURIComponent(String(req.headers['x-file-name'] ?? 'label'));
    } catch {
      return json(res, 400, { error: 'The file name is not valid.' });
    }
    if (bytes.length === 0) return json(res, 400, { error: 'The file is empty.' });
    const kind = detectKind(bytes);
    if (!kind) return json(res, 415, { error: 'Unsupported file type. Please upload a PDF, PNG or JPG label.' });
    const id = `lbl-${++labelSeq}`;
    labels.set(id, { id, name, kind, bytes, orderId: findOrderId(name, bytes) });
    return json(res, 201, { id });
  }

  const labelMatch = path.match(/^\/api\/labels\/(lbl-\d+)(\/original|\/download)?$/);
  if (req.method === 'GET' && labelMatch) {
    const label = labels.get(labelMatch[1]);
    if (!label) return json(res, 404, { error: 'Label not found. Please upload it again.' });
    const part = labelMatch[2];
    if (!part) {
      await sleep(CROP_DELAY_MS); // pretend cropping takes time
      return json(res, 200, {
        id: label.id, name: label.name, kind: label.kind, size: label.bytes.length,
        orderId: label.orderId, output: { widthIn: 4, heightIn: 6, ...LABEL_4X6 },
      });
    }
    if (part === '/original') {
      const type = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg' }[label.kind];
      return send(res, 200, label.bytes, { 'content-type': type });
    }
    // "Crop": a demo 4x6 PDF. A real tool would cut the label area out of the page.
    const pdf = makePdf({
      ...LABEL_4X6,
      title: `4x6 label ${label.orderId ?? label.id}`,
      lines: [
        'DEMO 4x6 LABEL - NOT A REAL ORDER',
        `Order: ${label.orderId ?? 'unknown'}`,
        `Source file: ${label.name}`,
        `Source type: ${label.kind.toUpperCase()}`,
      ],
    });
    const base = label.name.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9._-]/g, '_') || 'label';
    return send(res, 200, pdf, {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="${base}-4x6.pdf"`,
    });
  }

  // ---- Credits and the fake payment round trip -------------------------------
  if (req.method === 'GET' && path === '/api/balance') return json(res, 200, { credits });

  if (req.method === 'POST' && path === '/api/orders') {
    let body;
    try {
      body = JSON.parse((await readBody(req, 10_000)).toString() || '{}');
    } catch {
      return json(res, 400, { error: 'The request is not valid JSON.' });
    }
    const packId = body?.pack;
    // Object.hasOwn, not PACKS[packId]: a name like "toString" or "__proto__" must not count as a pack.
    if (typeof packId !== 'string' || !Object.hasOwn(PACKS, packId)) return json(res, 400, { error: 'Unknown pack.' });
    const orderId = `DEMO-${String(++orderSeq).padStart(4, '0')}`;
    orders.set(orderId, { orderId, pack: packId, status: 'pending', gatewayOutcome: null, credited: false });
    return json(res, 201, { orderId, redirect: `/sandbox/pay?order=${orderId}` });
  }

  if (req.method === 'GET' && path === '/api/sandbox/order') {
    const order = orders.get(url.searchParams.get('order') ?? '');
    if (!order) return json(res, 404, { error: 'Unknown order.' });
    return json(res, 200, { orderId: order.orderId, ...PACKS[order.pack] });
  }

  // The fake gateway: it decides the outcome ONCE per order and sends the browser back with a signed URL.
  // In real life this part runs at the payment company, and only they and the app know the secret.
  if (req.method === 'POST' && path === '/sandbox/pay/complete') {
    const form = new URLSearchParams((await readBody(req, 10_000)).toString());
    const orderId = form.get('order') ?? '';
    const status = form.get('outcome') === 'success' ? 'success' : 'failed';
    const order = orders.get(orderId);
    if (!order) return send(res, 404, 'Unknown order.', { 'content-type': 'text/plain; charset=utf-8' });
    if (order.gatewayOutcome !== null) {
      // One outcome per order. Without this, the gateway would sign "success" after a "failed".
      return send(res, 409, 'This order is already closed. Start a new order.', { 'content-type': 'text/plain; charset=utf-8' });
    }
    order.gatewayOutcome = status;
    const back = `/pricing/return?order=${encodeURIComponent(orderId)}&status=${status}&sig=${sign(orderId, status)}`;
    await sleep(300);
    return send(res, 303, '', { location: back });
  }

  if (req.method === 'GET' && path === '/api/payments/verify') {
    const orderId = url.searchParams.get('order') ?? '';
    const status = url.searchParams.get('status') ?? '';
    const sig = url.searchParams.get('sig') ?? '';
    const order = orders.get(orderId);
    // The app does not look at gatewayOutcome here. Like a real app, it trusts only the signed link.
    if (!order || !['success', 'failed'].includes(status) || !signatureIsValid(orderId, status, sig)) {
      return json(res, 400, { ok: false, error: 'This payment link is not valid. No credits were added.' });
    }
    if (order.status === 'pending') order.status = status; // the first verified result is final
    let added = 0;
    if (order.status === 'success' && !order.credited) {
      order.credited = true; // only once, even if the user reloads the page
      added = PACKS[order.pack].credits;
      credits += added;
    }
    return json(res, 200, { ok: true, orderId, status: order.status, added, credits });
  }

  return send(res, 404, 'Not found', { 'content-type': 'text/plain' });
}

const server = createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error(err);
    if (!res.headersSent) json(res, 500, { error: 'Something went wrong.' });
  });
});

server.listen(PORT, HOST, () => console.log(`demo label cropper on http://${HOST}:${PORT}`));
