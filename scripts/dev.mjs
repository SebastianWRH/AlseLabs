import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import chat from '../api/chat.js';
import chatConfig from '../api/chat-config.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  res.status = code => { res.statusCode = code; return res; };
  res.json = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); };
  try {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/api/chat') return await chat(req, res);
    if (path === '/api/chat-config') return chatConfig(req, res);
    if (!['GET', 'HEAD'].includes(req.method)) return res.status(405).end();
    // Sirve la misma lista pública del build: nunca .env, librerías de servidor o pruebas.
    const allowed = ['/', '/index.html', '/styles.css', '/script.js', '/assistant.css', '/assistant.js'];
    if (!allowed.includes(path) && !path.startsWith('/assets/') && !path.startsWith('/shared/')) return res.status(404).end();
    const target = resolve(root, `.${decodeURIComponent(path === '/' ? '/index.html' : path)}`);
    if (!target.startsWith(resolve(root) + sep)) return res.status(403).end();
    const content = await readFile(target);
    res.setHeader('Content-Type', types[extname(target)] || 'application/octet-stream'); res.setHeader('Cache-Control', 'no-store');
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch { if (!res.headersSent) res.status(404); res.end(); }
});
const port = Number(process.env.PORT) || 3000;
server.listen(port, '127.0.0.1', () => console.log(`AlSe Labs development server: http://127.0.0.1:${port}`));
