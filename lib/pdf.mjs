// Builds a tiny one-page PDF with a few lines of text.
// No libraries: we write the PDF objects by hand and compute the xref offsets.

function escapePdfText(text) {
  return String(text).replace(/[\\()]/g, (c) => '\\' + c).replace(/[^\x20-\x7e]/g, '?');
}

/**
 * @param {{ width: number, height: number, lines: string[], title?: string }} opts
 *   width/height are in PDF points (72 points = 1 inch).
 * @returns {Buffer}
 */
export function makePdf({ width, height, lines, title = 'Demo label' }) {
  const fontSize = 12;
  const left = 18;
  let y = height - 30;
  const textOps = lines
    .map((line) => {
      const op = `BT /F1 ${fontSize} Tf ${left} ${y} Td (${escapePdfText(line)}) Tj ET`;
      y -= fontSize + 6;
      return op;
    })
    .join('\n');
  // A border so the page looks like a label.
  const border = `2 w 6 6 ${width - 12} ${height - 12} re S`;
  const content = `${border}\n${textOps}\n`;

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}endstream`,
    `<< /Title (${escapePdfText(title)}) /Producer (e2e-proof demo) >>`,
  ];

  let out = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefStart = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** 4 x 6 inch label = 288 x 432 points. */
export const LABEL_4X6 = { width: 288, height: 432 };
/** A4 page = 595 x 842 points. */
export const A4 = { width: 595, height: 842 };
