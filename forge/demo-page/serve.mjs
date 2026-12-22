// Serves the built page the way Vercel does: the repository root as plain files, and /api from an ActPath service.
// usage: node demo-page/serve.mjs [port] [service address]   (from forge/; default 4173 and http://localhost:8000)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8' };

export function startServer({ port = 4173, service = 'http://localhost:8000' } = {}) {
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost');
    try {
      if (pathname.startsWith('/api/')) {
        const chunks = [];
        for await (const chunk of request) chunks.push(chunk);
        const answer = await fetch(service + pathname, { method: request.method, headers: { 'Content-Type': 'application/json' }, body: chunks.length ? Buffer.concat(chunks) : undefined });
        const text = await answer.text();
        response.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(text);
        return;
      }
      const file = path.join(root, pathname.endsWith('/') ? `${pathname}index.html` : pathname);
      if (!file.startsWith(root + path.sep)) throw new Error('outside the root');
      const content = await readFile(file);
      response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(content);
    } catch { response.writeHead(pathname.startsWith('/api/') ? 502 : 404).end(); }
  });
  return new Promise((resolve) => { server.listen(port, () => resolve(server)); });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [port = 4173, service = 'http://localhost:8000'] = process.argv.slice(2);
  await startServer({ port: Number(port), service });
  console.log(`http://localhost:${port} with the service at ${service}`);
}
