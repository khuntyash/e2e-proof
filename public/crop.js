import { header } from '/common.js';

header();

const id = new URLSearchParams(location.search).get('id') ?? '';
const spinner = document.getElementById('cropping');
const error = document.getElementById('crop-error');
const result = document.getElementById('result');

function drawCrop(canvas, source, kind, orderId) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (source) {
    // Fake crop: take the top-left part of the page in a 2:3 (4x6) shape.
    const w = source.naturalWidth / 2;
    const h = Math.min(source.naturalHeight, w * 1.5);
    ctx.drawImage(source, 0, 0, w, h, 0, 0, canvas.width, canvas.height);
    return;
  }
  ctx.fillStyle = '#14213d';
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
  ctx.font = '14px sans-serif';
  ctx.fillText(`4x6 ${kind.toUpperCase()} label`, 14, 30);
  ctx.fillText(`Order ${orderId ?? 'unknown'}`, 14, 52);
}

async function load() {
  const res = await fetch(`/api/labels/${encodeURIComponent(id)}`);
  const data = await res.json();
  spinner.hidden = true;
  if (!res.ok) {
    error.textContent = data.error ?? 'Could not crop this label.';
    return;
  }
  document.getElementById('file-name').textContent = data.name;
  document.getElementById('file-kind').textContent = data.kind.toUpperCase();
  document.getElementById('order-id').textContent = data.orderId ?? 'not found';
  document.getElementById('output-size').textContent =
    `${data.output.widthIn} x ${data.output.heightIn} in (${data.output.width} x ${data.output.height} pt)`;
  document.getElementById('download').href = `/api/labels/${encodeURIComponent(id)}/download`;

  const original = document.getElementById('original');
  const canvas = document.getElementById('crop-preview');
  if (data.kind === 'pdf') {
    original.textContent = `PDF file, ${data.size} bytes`;
    drawCrop(canvas, null, data.kind, data.orderId);
  } else {
    const img = new Image();
    img.alt = 'Original upload';
    img.src = `/api/labels/${encodeURIComponent(id)}/original`;
    await img.decode().catch(() => {});
    original.append(img);
    drawCrop(canvas, img, data.kind, data.orderId);
  }
  result.hidden = false;
}

load().catch(() => {
  spinner.hidden = true;
  error.textContent = 'Could not crop this label.';
});
