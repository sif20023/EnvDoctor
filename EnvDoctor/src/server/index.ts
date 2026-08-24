import express from 'express';
import * as fs from 'node:fs';
import * as path from 'node:path';
import apiRouter from './api.js';

const rawUrl = new URL(import.meta.url).pathname;
const decoded = decodeURIComponent(rawUrl.replace(/^\/([A-Z]:)/, '$1'));
const DIST_DIR = path.resolve(path.dirname(decoded), '..');
const PKG_DIR = path.resolve(DIST_DIR, '..');
const DASHBOARD_PATH = path.join(PKG_DIR, 'src', 'web', 'dashboard.html');
const DOCS_PATH = path.join(PKG_DIR, 'src', 'web', 'docs.html');

export interface ServerOptions {
  port?: number;
}

export async function startServer(options: ServerOptions = {}): Promise<void> {
  const port = options.port || 3777;
  const app = express();

  app.use(express.json({ limit: '1mb' }));

  // CORS for local dev
  app.use((_req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (_req.method === 'OPTIONS') return res.sendStatus(200);
    next();
  });

  // API routes
  app.use(apiRouter);

  // Dashboard SPA
  app.get('/', (_req, res) => {
    if (fs.existsSync(DASHBOARD_PATH)) {
      res.type('html').send(fs.readFileSync(DASHBOARD_PATH, 'utf-8'));
    } else {
      res.status(404).send('Dashboard not found');
    }
  });

  // Docs
  app.get('/docs', (_req, res) => {
    if (fs.existsSync(DOCS_PATH)) {
      res.type('html').send(fs.readFileSync(DOCS_PATH, 'utf-8'));
    } else {
      res.status(404).send('Docs not found');
    }
  });

  app.listen(port, () => {
    console.log(`\n  EnvDoctor Server\n`);
    console.log(`  Dashboard:  http://localhost:${port}`);
    console.log(`  Docs:       http://localhost:${port}/docs`);
    console.log(`  API:        http://localhost:${port}/api/project\n`);
    console.log(`  Press Ctrl+C to stop.\n`);
  });
}
