// A small PDF 1.7 writer: text in the standard fonts, boxes, lines, links, bookmarks and one attached file. The whole
// file is ASCII, because the Forge download route returns a string body, and the same input always gives the same bytes.
import { deflateSync } from 'node:zlib';
import { codes, widthOf } from './fonts.js';

export const PAGE = { width: 595, height: 842 };
const FONT = { regular: 'F1', bold: 'F2', mono: 'F3' };
/** How far the control points of a quarter circle reach, as a part of its radius. */
const ROUND = 0.5523;

const num = (value) => String(Math.round(value * 100) / 100);
const paint = (color) => [1, 3, 5].map((at) => num(parseInt(color.slice(at, at + 2), 16) / 255)).join(' ');
const literal = (text) => `(${codes(text).map((code) => {
  if (code === 40 || code === 41 || code === 92) return `\\${String.fromCharCode(code)}`;
  return code < 127 ? String.fromCharCode(code) : `\\${code.toString(8)}`;
}).join('')})`;
/** Titles that the reader shows outside the page can hold every character. */
const unicode = (text) => {
  let hex = 'FEFF';
  for (let index = 0; index < text.length; index++) hex += text.charCodeAt(index).toString(16).toUpperCase().padStart(4, '0');
  return `<${hex}>`;
};
const stream = (value, entries = '') => `<< /Length ${value.length}${entries} >>\nstream\n${value}\nendstream`;

/** A web address that is safe to open from the PDF, or null. */
export function safeUrl(href) {
  try {
    const url = new URL(href);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

/** The outline of a box with round corners, from its lower left corner. */
function roundBox(x, y, w, h, r) {
  const c = r * (1 - ROUND);
  const [right, top] = [x + w, y + h];
  const curve = (...points) => `${points.map(num).join(' ')} c`;
  return [
    `${num(x + r)} ${num(y)} m ${num(right - r)} ${num(y)} l`, curve(right - c, y, right, y + c, right, y + r),
    `${num(right)} ${num(top - r)} l`, curve(right, top - c, right - c, top, right - r, top),
    `${num(x + r)} ${num(top)} l`, curve(x + c, top, x, top - c, x, top - r),
    `${num(x)} ${num(y + r)} l`, curve(x, y + c, x + c, y, x + r, y), 'h',
  ].join(' ');
}

/** One page to draw on. Distances are in points from the top left corner; a text stands on its `y`. */
function createPage() {
  const ops = [];
  const links = [];
  const up = (y) => PAGE.height - y;
  return {
    ops,
    links,
    text(x, y, value, { size = 10, font = 'regular', color = '#172B4D', align = 'left' } = {}) {
      const width = widthOf(value, size, font);
      const left = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x;
      if (width) ops.push(`BT /${FONT[font]} ${num(size)} Tf ${paint(color)} rg ${num(left)} ${num(up(y))} Td ${literal(value)} Tj ET`);
      return { left, width };
    },
    box(x, y, w, h, { fill, stroke, radius = 0, thickness = 0.75 }) {
      const path = radius ? roundBox(x, up(y + h), w, h, Math.min(radius, w / 2, h / 2)) : `${num(x)} ${num(up(y + h))} ${num(w)} ${num(h)} re`;
      ops.push(`q ${fill ? `${paint(fill)} rg ` : ''}${stroke ? `${paint(stroke)} RG ${num(thickness)} w ` : ''}${path} ${fill && stroke ? 'B' : fill ? 'f' : 'S'} Q`);
    },
    line(x1, y1, x2, y2, { color = '#DCDFE4', thickness = 0.75 } = {}) {
      ops.push(`q ${paint(color)} RG ${num(thickness)} w 1 J ${num(x1)} ${num(up(y1))} m ${num(x2)} ${num(up(y2))} l S Q`);
    },
    /** Make an area open a web address, or a page of this document ({ page: index }). */
    link(x, y, w, h, target) {
      const url = typeof target === 'string' ? safeUrl(target) : null;
      if (url || Number.isInteger(target?.page)) links.push({ rect: [x, up(y + h), x + w, up(y)].map(num).join(' '), url, page: target.page });
    },
  };
}

/**
 * A document: add pages with `page()`, bookmarks with `bookmark()`, and get the file with `save()`.
 * @param {{ title: string, subject: string, day: string }} about `day` is yyyy-mm-dd
 */
export function createPdf({ title, subject, day }) {
  const pages = [];
  const bookmarks = [];
  return {
    pages,
    page() { const page = createPage(); pages.push(page); return page; },
    bookmark(name, page) { bookmarks.push({ name, page }); },
    /** The file as a string, with `text` attached to it as `name`, byte for byte in UTF-8. */
    save({ name, text, description }) {
      const objects = [];
      const reserve = () => objects.push('');
      const add = (value) => objects.push(value);
      const [catalog, tree, outline, info] = [reserve(), reserve(), reserve(), reserve()];
      const fonts = Object.entries({ F1: 'Helvetica', F2: 'Helvetica-Bold', F3: 'Courier' }).map(([key, base]) =>
        `/${key} ${add(`<< /Type /Font /Subtype /Type1 /BaseFont /${base} /Encoding /WinAnsiEncoding >>`)} 0 R`).join(' ');
      const bytes = Buffer.from(text, 'utf8');
      const attached = add(stream(`${deflateSync(bytes).toString('hex')}>`,
        ` /Type /EmbeddedFile /Subtype /text#2Fcsv /Filter [/ASCIIHexDecode /FlateDecode] /Params << /Size ${bytes.length} >>`));
      const file = add(`<< /Type /Filespec /F (${name}) /UF (${name}) /Desc ${literal(description)} /AFRelationship /Data /EF << /F ${attached} 0 R >> >>`);
      const ids = pages.map(reserve);
      for (const [index, { ops, links }] of pages.entries()) {
        const contents = add(stream(ops.join('\n')));
        const annotations = links.map(({ rect, url, page }) => `${add(`<< /Type /Annot /Subtype /Link /Rect [${rect}] /Border [0 0 0] ${
          url ? `/A << /S /URI /URI ${literal(url)} >>` : `/Dest [${ids[page]} 0 R /XYZ 0 ${PAGE.height} 0]`} >>`)} 0 R`);
        objects[ids[index] - 1] = `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << ${fonts} >> >> /Contents ${contents} 0 R /Annots [${annotations.join(' ')}] >>`;
      }
      const marks = bookmarks.map(reserve);
      for (const [index, mark] of bookmarks.entries()) {
        objects[marks[index] - 1] = `<< /Title ${unicode(mark.name)} /Parent ${outline} 0 R${index ? ` /Prev ${marks[index - 1]} 0 R` : ''}${
          index < marks.length - 1 ? ` /Next ${marks[index + 1]} 0 R` : ''} /Dest [${ids[mark.page]} 0 R /XYZ 0 ${PAGE.height} 0] >>`;
      }
      objects[outline - 1] = `<< /Type /Outlines${marks.length ? ` /First ${marks[0]} 0 R /Last ${marks.at(-1)} 0 R` : ''} /Count ${marks.length} >>`;
      objects[info - 1] = `<< /Title ${unicode(title)} /Subject ${unicode(subject)} /Author (ActPath) /Producer (ActPath) /CreationDate (D:${day.replaceAll('-', '')}) >>`;
      objects[tree - 1] = `<< /Type /Pages /Count ${ids.length} /Kids [${ids.map((id) => `${id} 0 R`).join(' ')}] >>`;
      objects[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R /Outlines ${outline} 0 R /PageMode /UseAttachments /Lang (en) /ViewerPreferences << /DisplayDocTitle true >> /AF [${file} 0 R] /Names << /EmbeddedFiles << /Names [(${name}) ${file} 0 R] >> >> >>`;

      let pdf = '%PDF-1.7\n';
      const offsets = ['0000000000 65535 f \n'];
      for (const [index, object] of objects.entries()) {
        offsets.push(`${String(pdf.length).padStart(10, '0')} 00000 n \n`);
        pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
      }
      return `${pdf}xref\n0 ${offsets.length}\n${offsets.join('')}trailer\n<< /Size ${offsets.length} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`;
    },
  };
}
