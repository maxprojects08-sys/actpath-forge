import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

createServer(async ({ url }, response) => {
  const file = /^\/([a-z0-9-]+\.(?:html|js))$/.exec(url ?? '')?.[1];
  if (file) {
    try {
      const body = await readFile(new URL(`../preview/out/${file}`, import.meta.url));
      response.writeHead(200, { 'Content-Type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8' });
      response.end(body);
      return;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        response.writeHead(500).end();
        return;
      }
    }
  }
  response.writeHead(404).end();
}).listen(18767, '127.0.0.1');
