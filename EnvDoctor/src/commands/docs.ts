import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { execSync } from 'node:child_process';

const rawUrl = new URL(import.meta.url).pathname;
const decoded = decodeURIComponent(rawUrl.replace(/^\/([A-Z]:)/, '$1'));
const DIST_DIR = path.resolve(path.dirname(decoded), '..');
const PKG_DIR = path.resolve(DIST_DIR, '..');
const DOCS_PATH = path.join(PKG_DIR, 'src', 'web', 'docs.html');

export async function docsCommand(): Promise<void> {
  if (!fs.existsSync(DOCS_PATH)) {
    console.error('Documentation file not found at', DOCS_PATH);
    process.exit(1);
  }

  const html = fs.readFileSync(DOCS_PATH, 'utf-8');
  const port = 3778;

  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  });

  server.listen(port, () => {
    const url = `http://localhost:${port}`;
    console.log(`\n  EnvDoctor Docs\n`);
    console.log(`  ${url}\n`);
    console.log(`  Opening in browser...\n`);

    // try to open browser
    try {
      const platform = process.platform;
      if (platform === 'win32') execSync(`start ${url}`, { stdio: 'ignore' });
      else if (platform === 'darwin') execSync(`open ${url}`, { stdio: 'ignore' });
      else execSync(`xdg-open ${url}`, { stdio: 'ignore' });
    } catch {
      // browser opening failed, that's ok
    }

    console.log(`  Press Ctrl+C to stop.\n`);
  });
}
