import { createServer, request as httpRequest } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { argv, env, exit } from 'node:process';

const ROOT = resolve(fileURLToPath(import.meta.url), '..', '..');
const DIST = resolve(ROOT, 'dist');
const HOST = env.HOST ?? 'localhost'; // bind loopback by default; HOST env overrides
const parsedPort = Number(env.PORT);
const PORT = Number.isFinite(parsedPort) ? parsedPort : 7173;
if (env.PORT !== undefined && !Number.isFinite(parsedPort)) {
  console.warn(`serve: invalid PORT "${env.PORT}"; using default ${PORT}`);
}
const TARGET = (env.THEBRAIN_PROXY_TARGET ?? 'http://localhost:11522').replace(/\/+$/, '');

const PROXY_TIMEOUT_MS = 10_000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.map': 'application/json',
};

/**
 * Map an inbound pathname to a file under dist, rejecting traversal.
 * Returns null when the request should not be served as a static file.
 */
export function resolveStaticPath(distDir, pathname) {
  if (pathname.includes('..')) return null;
  const safe = pathname === '/' ? '/index.html' : pathname;
  const candidate = resolve(distDir, safe.slice(1));
  return candidate.startsWith(`${distDir}${sep}`) ? candidate : null;
}

/**
 * Map an inbound pathname to the upstream TheBrain origin, or null when the
 * request is not an API call. Version prefix (/api vs /api/v2) passes through
 * unchanged; the proxy itself is version-agnostic.
 */
export function resolveTarget(target, pathname, search) {
  if (!pathname.startsWith('/api')) return null;
  return `${target}${pathname}${search ?? ''}`;
}

function mimeFor(pathname) {
  const match = pathname.toLowerCase().match(/\.[0-9a-z]+$/i);
  return MIME[(match ? match[0] : '').toLowerCase()] ?? 'application/octet-stream';
}

// Serving directory listings is not supported; treat directory requests as
// SPA candidates so they land on index.html rather than leaking disk layout.
function isDirectory(file) {
  try {
    return statSync(file).isDirectory();
  } catch {
    return false;
  }
}

function send(res, status, body, contentType = 'application/json') {
  res.writeHead(status, { 'Content-Type': `${contentType}; charset=utf-8` });
  res.end(body);
}

const server = createServer(async (req, res) => {
  // Base origin only needs to be valid; pathname resolution does not depend on it.
  const { pathname, search } = new URL(req.url, 'http://localhost');

  // --- /api: server-side proxy to TheBrain -------------------------------
  // Forwarded from Node, so TheBrain's missing Access-Control-Allow-Origin
  // never reaches the browser. Version prefix passes through unchanged.
  if (pathname.startsWith('/api')) {
    const upstream = resolveTarget(TARGET, pathname, search);
    if (!upstream) {
      send(res, 404, JSON.stringify({ error: 'not found' }));
      return;
    }

    const parsed = new URL(upstream);
    const headers = { ...req.headers };
    delete headers.host;
    headers.host = parsed.host;

    const upstreamReq = httpRequest(parsed, { method: req.method, headers }, (proxyRes) => {
      res.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
      proxyRes.pipe(res);
    });
    upstreamReq.setTimeout(PROXY_TIMEOUT_MS, () => upstreamReq.destroy(new Error('proxy timeout')));
    upstreamReq.on('error', () => {
      if (res.writableEnded) return;
      send(res, 502, JSON.stringify({ error: 'TheBrain unreachable', upstream: TARGET }));
    });
    req.pipe(upstreamReq);
    return;
  }

  // --- static assets ------------------------------------------------------
  const file = resolveStaticPath(DIST, pathname);
  if (file) {
    try {
      statSync(file);
      const headers = { 'Content-Type': mimeFor(file) };
      if (pathname === '/' || pathname.endsWith('/index.html')) {
        headers['Cache-Control'] = 'no-cache';
      } else if (pathname.startsWith('/assets/')) {
        headers['Cache-Control'] = 'public, max-age=31536000, immutable';
      }
      res.writeHead(200, headers);
      res.end(readFileSync(file));
      return;
    } catch {
      // fall through to SPA fallback / 404
    }
  }

  // --- SPA fallback: routes without an extension serve index.html ---------
  if (!pathname.includes('.')) {
    // Directories are never our own assets; serve SPA instead.
    if (isDirectory(file)) {
      try {
        statSync(resolve(DIST, 'index.html'));
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
        });
        res.end(readFileSync(resolve(DIST, 'index.html')));
        return;
      } catch {
        // fall through to 404
      }
    }
    try {
      statSync(resolve(DIST, 'index.html'));
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      res.end(readFileSync(resolve(DIST, 'index.html')));
      return;
    } catch {
      // fall through to 404
    }
  }

  send(res, 404, JSON.stringify({ error: 'not found' }));
});

// Friendly error when the port is taken instead of a raw stack trace.
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`serve: port ${PORT} is already in use. Kill the other process or set PORT.`);
  } else {
    console.error(`serve: server error: ${err.message}`);
  }
  exit(1);
});

// Only listen when run directly, so tests can import the helpers safely.
/* global console */
if (argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, HOST, () => {
    console.log(
      `serve: http://${HOST ?? 'all interfaces'}:${PORT}  ->  proxy /api to ${TARGET}  (root: ${ROOT})`
    );
  });
}
