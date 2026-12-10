import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 4173);
const HOST = '127.0.0.1';

const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
};

const printStore = new Map();

async function findEdge() {
  for (const candidate of EDGE_CANDIDATES) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // try next
    }
  }
  return null;
}

function readJsonBody(req, maxBytes = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function runEdgePdf(edgePath, url, pdfPath, profileDir) {
  return new Promise((resolve, reject) => {
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--print-to-pdf-no-header',
      '--no-pdf-header-footer',
      `--user-data-dir=${profileDir}`,
      `--print-to-pdf=${pdfPath}`,
      '--virtual-time-budget=6000',
      url,
    ];
    const child = spawn(edgePath, args, { windowsHide: true });
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('Edge PDF export timed out'));
    }, 30000);

    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Edge exited with code ${code}: ${stderr.slice(0, 400)}`));
      }
    });
  });
}

async function handleExportPdf(req, res) {
  const edgePath = await findEdge();
  if (!edgePath) {
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Microsoft Edge не найден, используйте печать браузера.' }));
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Некорректный JSON-запрос.' }));
    return;
  }

  const html = typeof body?.html === 'string' ? body.html : '';
  const rawName = typeof body?.filename === 'string' && body.filename.trim()
    ? body.filename.trim()
    : 'KP-MixProExpert.pdf';
  const safeName = rawName.endsWith('.pdf') ? rawName : `${rawName}.pdf`;

  if (!html) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Пустой HTML документа.' }));
    return;
  }

  const token = crypto.randomBytes(12).toString('hex');
  printStore.set(token, html);
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kp-pdf-'));
  const profileDir = path.join(workDir, 'profile');
  const pdfPath = path.join(workDir, 'output.pdf');

  try {
    await fs.mkdir(profileDir, { recursive: true });
    const printUrl = `http://${HOST}:${PORT}/_print/${token}`;
    await runEdgePdf(edgePath, printUrl, pdfPath, profileDir);
    const pdfBuffer = await fs.readFile(pdfPath);
    const encoded = encodeURIComponent(safeName);
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Length': pdfBuffer.length,
      'Content-Disposition': `attachment; filename="KP-MixProExpert.pdf"; filename*=UTF-8''${encoded}`,
      'Cache-Control': 'no-store',
    });
    res.end(pdfBuffer);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Не удалось собрать PDF через Edge.', detail: err.message }));
  } finally {
    printStore.delete(token);
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function serveStatic(req, res, urlPath) {
  let cleanPath = decodeURIComponent(urlPath.split('?')[0]);
  if (cleanPath === '/') cleanPath = '/index.html';
  const fullPath = path.resolve(PUBLIC_DIR, `.${cleanPath}`);
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = await fs.stat(fullPath);
    const target = stat.isDirectory() ? path.join(fullPath, 'index.html') : fullPath;
    const ext = path.extname(target).toLowerCase();
    const data = await fs.readFile(target);
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=60',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = req.url || '/';

  if (req.method === 'GET' && url === '/api/health') {
    const edgePath = await findEdge();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, pdfEngine: edgePath ? 'edge-headless' : 'browser-print' }));
    return;
  }

  if (req.method === 'POST' && url === '/api/export-pdf') {
    await handleExportPdf(req, res);
    return;
  }

  if (req.method === 'GET' && url.startsWith('/_print/')) {
    const token = url.slice('/_print/'.length).split('?')[0];
    const html = printStore.get(token);
    if (!html) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Print token expired');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(html);
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    await serveStatic(req, res, url);
    return;
  }

  res.writeHead(405);
  res.end('Method Not Allowed');
});

server.listen(PORT, HOST, () => {
  console.log(`MixProExpert KP Generator running at http://${HOST}:${PORT}`);
});
