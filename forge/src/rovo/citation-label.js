/** Match the graph’s provision labels to the spellings used by the classifier. */
export function citationKey(label) {
  return String(label ?? '').trim().toLowerCase()
    .replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')
    .replace(/\)\s*,?\s*point\s+\(?([a-z]|[ivxl]+)\)?$/i, ')($1)')
    .replace(/\s*[,–—]\s*/g, ', ').replace(/\s+/g, ' ');
}
