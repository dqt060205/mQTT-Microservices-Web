import { spawn } from 'node:child_process';
import { timingSafeEqual } from 'node:crypto';
import { createServer, request } from 'node:http';

const name = process.argv[2];
const port = Number(process.env.PORT || 10000);
const localPort = port === 10001 ? 10002 : 10001;
const key = Buffer.from(process.env.RENDER_SERVICE_KEY || '');

if (!/^(user|product|cart|order|payment|tutorial)$/.test(name) || key.length < 32) {
  throw new Error('A valid service name and RENDER_SERVICE_KEY of at least 32 bytes are required.');
}

const child = spawn(process.execPath, ['src/server.js'], {
  cwd: new URL(`../../services/${name}-service/`, import.meta.url),
  env: { ...process.env, PORT: String(localPort), SERVICE_HOST: '127.0.0.1' },
  stdio: 'inherit',
});

function forwardHeaders(headers) {
  const forwarded = { ...headers };
  const connectionHeaders = headers.connection?.split(',').map((name) => name.trim().toLowerCase()) ?? [];
  for (const name of ['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
    'te', 'trailer', 'transfer-encoding', 'upgrade', 'x-service-key', ...connectionHeaders]) {
    delete forwarded[name];
  }
  return forwarded;
}

const server = createServer((req, res) => {
  const healthProbe = (req.method === 'GET' || req.method === 'HEAD') && req.url === '/health';
  const provided = Buffer.from(req.headers['x-service-key'] || '');
  if (!healthProbe && (provided.length !== key.length || !timingSafeEqual(provided, key))) {
    res.writeHead(403, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ success: false, error: { code: 'SERVICE_ACCESS_DENIED' } }));
    return;
  }

  const upstream = request({
    host: '127.0.0.1',
    port: localPort,
    method: req.method,
    path: req.url,
    headers: forwardHeaders(req.headers),
  }, (response) => {
    res.writeHead(response.statusCode, forwardHeaders(response.headers));
    response.on('error', () => res.destroy());
    response.pipe(res);
  });
  res.once('close', () => upstream.destroy());
  upstream.on('error', () => {
    if (res.headersSent) return res.destroy();
    res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ success: false, error: { code: 'SERVICE_UNAVAILABLE' } }));
  });
  req.pipe(upstream);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close();
    child.kill(signal);
  });
}
child.once('exit', (code) => process.exit(code ?? 1));
server.listen(port, '0.0.0.0');
