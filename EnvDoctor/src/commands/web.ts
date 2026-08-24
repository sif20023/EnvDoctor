import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { execSync } from 'node:child_process';
import { findProjectRoot } from '../discovery/index.js';
import { loadContract } from '../parsers/contract.js';

// resolve paths relative to the compiled dist/ folder
const rawUrl = new URL(import.meta.url).pathname;
const decoded = decodeURIComponent(rawUrl.replace(/^\/([A-Z]:)/, '$1'));
const DIST_DIR = path.resolve(path.dirname(decoded), '..');
const PKG_DIR = path.resolve(DIST_DIR, '..');
const DASHBOARD_PATH = path.join(PKG_DIR, 'src', 'web', 'dashboard.html');
const CLI_PATH = path.join(DIST_DIR, 'cli.js');

function resolveDashboard(): string {
  if (fs.existsSync(DASHBOARD_PATH)) return DASHBOARD_PATH;
  // fallback: check dist/web
  const alt = path.join(DIST_DIR, 'web', 'dashboard.html');
  if (fs.existsSync(alt)) return alt;
  return DASHBOARD_PATH;
}

export interface WebOptions {
  port?: number;
}

export async function webCommand(root?: string, options: WebOptions = {}): Promise<void> {
  const projectRoot = root ? path.resolve(root) : findProjectRoot(process.cwd());
  const port = options.port || 3777;

  // generate JSON data from check
  let jsonData: string;
  try {
    if (!fs.existsSync(CLI_PATH)) {
      console.error('CLI not found at', CLI_PATH);
      console.error('Run "npm run build" first.');
      process.exit(1);
    }

    const result = execSync(`node "${CLI_PATH}" check "${projectRoot}" --format json --no-color`, {
      encoding: 'utf-8',
      cwd: projectRoot,
      env: { ...process.env, NO_COLOR: '1' },
    });
    jsonData = result.trim();
  } catch (err: any) {
    // check command exits with code 1 on failures, that's ok
    if (err.stdout) {
      jsonData = err.stdout.toString().trim();
    } else {
      console.error('Failed to run check:', err.message);
      process.exit(1);
    }
  }

  // read dashboard HTML
  const dashboardFile = resolveDashboard();
  let html = fs.readFileSync(dashboardFile, 'utf-8');

  // inject data
  html = html.replace(
    'window.__ENVDATA||null',
    `window.__ENVDATA=${jsonData}`
  );

  const server = http.createServer((req, res) => {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache',
    });
    res.end(html);
  });

  server.listen(port, () => {
    console.log(`\n  EnvDoctor Dashboard`);
    console.log(`  http://localhost:${port}\n`);
    console.log(`  Press Ctrl+C to stop.\n`);
  });
}
