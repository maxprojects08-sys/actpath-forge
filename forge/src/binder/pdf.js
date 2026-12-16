import { deflateSync } from 'node:zlib';

const WIDTH = 595;
const HEIGHT = 842;
const MARGIN = 54;
const CP1252 = '€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”•–—˜™š›œ\u0000žŸ';

/** Keep the PDF ASCII on the existing Forge download route, which returns a string body. */
function literal(value) {
  const encoded = Array.from(String(value), (char) => {
    const code = char.codePointAt(0);
    if (char === '\\' || char === '(' || char === ')') return '\\' + char;
    if (code >= 32 && code <= 126) return char;
    const index = CP1252.indexOf(char);
    const byte = code >= 160 && code <= 255 ? code : index === -1 || char === '\u0000' ? 63 : 128 + index;
    return '\\' + byte.toString(8).padStart(3, '0');
  }).join('');
  return '(' + encoded + ')';
}

function stream(value, entries = '') {
  return `<< /Length ${value.length} ${entries} >>\nstream\n${value}\nendstream`;
}

function wrap(text, width) {
  const lines = [];
  let line = '';
  for (const word of text.trim().split(/\s+/)) {
    if (line && line.length + word.length + 1 > width) {
      lines.push(line);
      line = '';
    }
    const parts = word.match(new RegExp('.{1,' + width + '}', 'gu')) ?? [''];
    lines.push(...parts.slice(0, -1));
    line = line ? line + ' ' + parts.at(-1) : parts.at(-1);
  }
  return [...lines, line];
}

function layout(sections) {
  const pages = [];
  for (const section of sections) {
    let y = HEIGHT - MARGIN;
    let page = [];
    for (const entry of section) {
      const size = entry.size ?? 10;
      const lines = wrap(entry.text, Math.floor((WIDTH - 2 * MARGIN) / (size * (entry.bold ? 0.85 : 0.6))));
      for (const text of lines) {
        if (y < MARGIN + 28) {
          pages.push(page);
          page = [];
          y = HEIGHT - MARGIN;
        }
        page.push({ ...entry, text, size, y });
        y -= size + 6;
      }
      y -= entry.gap ?? 4;
    }
    if (page.length) pages.push(page);
  }
  return pages;
}

function textLine({ text, size, y, bold, href }) {
  const font = bold ? 'F2' : 'F1';
  const color = href ? '0.06 0.27 0.62' : '0.10 0.18 0.29';
  return `BT /${font} ${size} Tf ${color} rg 1 0 0 1 ${MARGIN} ${y} Tm ${literal(text)} Tj ET`;
}

function link(line) {
  if (!line.href || !/^https:\/\//.test(line.href)) return null;
  try {
    const url = new URL(line.href);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return `<< /Type /Annot /Subtype /Link /Rect [${MARGIN} ${line.y - 3} ${WIDTH - MARGIN} ${line.y + line.size}] /Border [0 0 0] /A << /S /URI /URI ${literal(url.href)} >> >>`;
  } catch {
    return null;
  }
}

/** PDF 1.7 with standard fonts and an embedded, byte-exact UTF-8 evidence CSV. */
export function renderBinderPdf(sections, evidence) {
  const objects = [null, null];
  const add = (value) => objects.push(value);
  const regular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
  const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const attachmentBytes = Buffer.from(evidence, 'utf8');
  const attachment = add(stream(deflateSync(attachmentBytes).toString('hex') + '>',
    `/Type /EmbeddedFile /Subtype /text#2Fcsv /Filter [/ASCIIHexDecode /FlateDecode] /Params << /Size ${attachmentBytes.length} >>`));
  const file = add(`<< /Type /Filespec /F (actpath-evidence.csv) /UF (actpath-evidence.csv) /Desc (Verifiable ActPath evidence) /EF << /F ${attachment} 0 R >> >>`);

  const pages = layout(sections);
  const pageRefs = pages.map((page, index) => {
    const footer = { text: `ActPath  |  EU AI Act audit binder  |  ${index + 1} / ${pages.length}`, size: 9, y: 29 };
    const contents = add(stream([...page, footer].map(textLine).join('\n')));
    const links = page.map(link).filter(Boolean).map((annotation) => `${add(annotation)} 0 R`);
    return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${WIDTH} ${HEIGHT}] /Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R >> >> /Contents ${contents} 0 R /Annots [${links.join(' ')}] >>`);
  });
  objects[0] = `<< /Type /Catalog /Pages 2 0 R /Names << /EmbeddedFiles << /Names [(actpath-evidence.csv) ${file} 0 R] >> >> >>`;
  objects[1] = `<< /Type /Pages /Count ${pageRefs.length} /Kids [${pageRefs.map((id) => `${id} 0 R`).join(' ')}] >>`;

  let pdf = '%PDF-1.7\n';
  const offsets = ['0000000000 65535 f \n'];
  for (const [index, object] of objects.entries()) {
    offsets.push(String(pdf.length).padStart(10, '0') + ' 00000 n \n');
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = pdf.length;
  return pdf + `xref\n0 ${offsets.length}\n${offsets.join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}
