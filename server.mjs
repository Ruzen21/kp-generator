import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { loadEnvFile } from './server/env.mjs';
import { FileStore } from './server/db.mjs';
import { parseUploadedTzFile } from './server/tzParserServer.mjs';
import { runAiChat } from './server/aiAgent.mjs';
import { INITIAL_PROPOSALS } from './public/src/data/proposals.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
loadEnvFile(__dirname);

const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';
const APP_PASSWORD = (process.env.APP_PASSWORD || '').trim();

const BROWSER_CANDIDATES = process.platform === 'win32'
  ? [
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    ]
  : [
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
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
const sessions = new Set();
const db = new FileStore(DATA_DIR);

async function findBrowser() {
  for (const candidate of BROWSER_CANDIDATES) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // try next
    }
  }
  return null;
}

function sendJson(res, status, payload, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(payload));
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const map = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    map[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return map;
}

function isAuthenticated(req) {
  if (!APP_PASSWORD) return true;
  const cookies = parseCookies(req);
  return Boolean(cookies.kp_session && sessions.has(cookies.kp_session));
}

function readJsonBody(req, maxBytes = 18 * 1024 * 1024) {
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
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function runBrowserPdf(browserPath, url, pdfPath, profileDir) {
  return new Promise((resolve, reject) => {
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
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
    const child = spawn(browserPath, args, { windowsHide: true });
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill('SIGKILL');
      reject(new Error('PDF export timed out'));
    }, 35000);

    child.stderr.on('data', (d) => { stderr += d.toString('utf8'); });
    child.on('error', (err) => { clearTimeout(timer); reject(err); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`Browser exited with code ${code}: ${stderr.slice(0, 400)}`));
    });
  });
}

async function handleExportPdf(req, res) {
  const browserPath = await findBrowser();
  if (!browserPath) {
    return sendJson(res, 503, { error: 'Headless-браузер не найден, используйте печать браузера.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Некорректный JSON-запрос.' });
  }

  const html = typeof body?.html === 'string' ? body.html : '';
  const rawName = typeof body?.filename === 'string' && body.filename.trim()
    ? body.filename.trim()
    : 'KP-MixProExpert.pdf';
  const safeName = rawName.endsWith('.pdf') ? rawName : `${rawName}.pdf`;
  if (!html) return sendJson(res, 400, { error: 'Пустой HTML документа.' });

  const token = crypto.randomBytes(12).toString('hex');
  printStore.set(token, html);
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kp-pdf-'));
  const profileDir = path.join(workDir, 'profile');
  const pdfPath = path.join(workDir, 'output.pdf');

  try {
    await fs.mkdir(profileDir, { recursive: true });
    const printUrl = `http://127.0.0.1:${PORT}/_print/${token}`;
    await runBrowserPdf(browserPath, printUrl, pdfPath, profileDir);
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
    sendJson(res, 500, { error: 'Не удалось собрать PDF.', detail: err.message });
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
      'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : 'public, max-age=60',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

await db.init(INITIAL_PROPOSALS);

const server = http.createServer(async (req, res) => {
  const url = req.url || '/';
  const cleanUrl = url.split('?')[0];

  // Служебный маршрут для печати PDF (только с localhost)
  if (req.method === 'GET' && cleanUrl.startsWith('/_print/')) {
    const token = cleanUrl.slice('/_print/'.length);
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

  if (req.method === 'GET' && cleanUrl === '/api/health') {
    const browserPath = await findBrowser();
    return sendJson(res, 200, {
      ok: true,
      pdfEngine: browserPath ? 'headless-browser' : 'browser-print',
      aiConfigured: Boolean(process.env.AI_API_KEY),
      aiModel: process.env.AI_MODEL || 'google/gemini-2.5-flash',
      dadataConfigured: Boolean(process.env.DADATA_API_KEY),
      authRequired: Boolean(APP_PASSWORD),
      authenticated: isAuthenticated(req),
    });
  }

  if (req.method === 'POST' && cleanUrl === '/api/auth/login') {
    try {
      const body = await readJsonBody(req, 4096);
      if (!APP_PASSWORD || String(body?.password || '') === APP_PASSWORD) {
        const sid = crypto.randomBytes(24).toString('hex');
        sessions.add(sid);
        return sendJson(res, 200, { ok: true }, {
          'Set-Cookie': `kp_session=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`,
        });
      }
      return sendJson(res, 401, { error: 'Неверный пароль' });
    } catch {
      return sendJson(res, 400, { error: 'Некорректный запрос' });
    }
  }

  if (req.method === 'POST' && cleanUrl === '/api/auth/logout') {
    const cookies = parseCookies(req);
    if (cookies.kp_session) sessions.delete(cookies.kp_session);
    return sendJson(res, 200, { ok: true }, {
      'Set-Cookie': 'kp_session=; Path=/; HttpOnly; Max-Age=0',
    });
  }

  // Все остальные /api/* требуют авторизацию (если APP_PASSWORD задан)
  if (cleanUrl.startsWith('/api/')) {
    if (!isAuthenticated(req)) {
      return sendJson(res, 401, { error: 'Требуется вход по паролю', authRequired: true });
    }

    if (req.method === 'GET' && cleanUrl === '/api/state') {
      return sendJson(res, 200, db.getState());
    }

    if ((req.method === 'POST' || req.method === 'PUT') && cleanUrl.startsWith('/api/proposals')) {
      try {
        const body = await readJsonBody(req);
        const saved = await db.upsertProposal(body);
        return sendJson(res, 200, { ok: true, proposal: saved });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'DELETE' && cleanUrl.startsWith('/api/proposals/')) {
      const id = decodeURIComponent(cleanUrl.slice('/api/proposals/'.length));
      try {
        await db.deleteProposal(id);
        return sendJson(res, 200, { ok: true });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'PUT' && cleanUrl === '/api/contacts') {
      try {
        const body = await readJsonBody(req);
        const saved = await db.saveContacts(body?.contacts);
        return sendJson(res, 200, { ok: true, contacts: saved });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (req.method === 'POST' && cleanUrl === '/api/parse-tz') {
      try {
        const body = await readJsonBody(req);
        const fileName = String(body?.fileName || 'tz.txt');
        const base64 = String(body?.contentBase64 || '');
        if (!base64) return sendJson(res, 400, { error: 'Пустой файл' });
        const buffer = Buffer.from(base64, 'base64');
        const parsed = await parseUploadedTzFile(fileName, buffer);
        return sendJson(res, 200, { ok: true, tz: parsed });
      } catch (err) {
        return sendJson(res, 400, { error: `Не удалось разобрать файл: ${err.message}` });
      }
    }

    if (req.method === 'POST' && cleanUrl === '/api/ai/chat') {
      try {
        const body = await readJsonBody(req);
        const result = await runAiChat({
          proposal: body?.proposal || {},
          messages: body?.messages || [],
          attachments: body?.attachments || [],
        });
        return sendJson(res, 200, { ok: true, ...result });
      } catch (err) {
        return sendJson(res, 500, { error: err.message || 'Ошибка ИИ-помощника' });
      }
    }

    if (req.method === 'POST' && cleanUrl === '/api/export-pdf') {
      await handleExportPdf(req, res);
      return;
    }

    return sendJson(res, 404, { error: 'API route not found' });
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    await serveStatic(req, res, url);
    return;
  }

  res.writeHead(405);
  res.end('Method Not Allowed');
});

server.listen(PORT, HOST, () => {
  console.log(`MixProExpert KP Generator v0.3 running at http://${HOST}:${PORT}`);
  console.log(`AI API: ${process.env.AI_API_KEY ? `connected (${process.env.AI_MODEL || 'google/gemini-2.5-flash'})` : 'local fallback mode (set AI_API_KEY in .env)'}`);
});
