import * as fs from 'node:fs';
import * as path from 'node:path';
import fg from 'fast-glob';
import type { ProjectInfo, DiscoveredVar, SourceLocation } from '../model/index.js';

const ENV_READ_PATTERNS = [
  // process.env.NAME
  /process\.env\.([A-Z_][A-Z0-9_]*)/g,
  // process.env['NAME'] or process.env["NAME"]
  /process\.env\[(['"])([A-Z_][A-Z0-9_]*)\1\]/g,
  // import.meta.env.NAME (Vite)
  /import\.meta\.env\.([A-Z_][A-Z0-9_]*)/g,
  // import.meta.env['NAME']
  /import\.meta\.env\[(['"])([A-Z_][A-Z0-9_]*)\1\]/g,
  // dotenv.config() usage patterns
  /dotenv\.config/g,
];

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
const IGNORE_DIRS = new Set(['node_modules', 'dist', 'build', '.next', 'coverage', '.git']);
const IGNORE_FILES = new Set(['.env.example', '.env.sample', '.env.local.example']);

export function findProjectRoot(startDir: string): string {
  let dir = startDir;
  while (dir !== path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'package.json')) || fs.existsSync(path.join(dir, 'tsconfig.json'))) {
      return dir;
    }
    dir = path.dirname(dir);
  }
  return startDir;
}

export function detectFramework(root: string): string | undefined {
  const pkgPath = path.join(root, 'package.json');
  if (!fs.existsSync(pkgPath)) return undefined;

  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8'));
    const allDeps = {
      ...pkg.dependencies,
      ...pkg.devDependencies,
    };

    if (allDeps['next']) return 'next';
    if (allDeps['nuxt'] || allDeps['nuxt3']) return 'nuxt';
    if (allDeps['@sveltejs/kit']) return 'sveltekit';
    if (allDeps['remix'] || allDeps['@remix-run/node']) return 'remix';
    if (allDeps['vite']) return 'vite';
    if (allDeps['react']) return 'react';
    if (allDeps['vue']) return 'vue';
    if (allDeps['express']) return 'express';
    if (allDeps['fastify']) return 'fastify';
    if (allDeps['@nestjs/core']) return 'nestjs';
  } catch {
    // ignore parse errors
  }
  return undefined;
}

export function findSourceFiles(root: string): string[] {
  const patterns = Array.from(SOURCE_EXTENSIONS).map((ext) => `**/*${ext}`);
  const files = fg.sync(patterns, {
    cwd: root,
    ignore: Array.from(IGNORE_DIRS).map((d) => `${d}/**`),
    absolute: true,
  });
  return files;
}

function extractVarsFromFile(filePath: string, content: string): DiscoveredVar[] {
  const varMap = new Map<string, DiscoveredVar>();

  for (const pattern of ENV_READ_PATTERNS) {
    const regex = new RegExp(pattern.source, 'g');
    let match;
    while ((match = regex.exec(content)) !== null) {
      const name = match[2] || match[1];
      if (!name || name === 'config' || name === 'string') continue;

      const lines = content.substring(0, match.index).split('\n');
      const line = lines.length;
      const column = lines[lines.length - 1].length;

      const existing = varMap.get(name);
      if (existing) {
        existing.locations.push({ file: filePath, line, column });
      } else {
        varMap.set(name, {
          name,
          locations: [{ file: filePath, line, column }],
          confidence: 'high',
        });
      }
    }
  }

  return Array.from(varMap.values());
}

export function discoverVariables(root: string): DiscoveredVar[] {
  const sourceFiles = findSourceFiles(root);
  const varMap = new Map<string, DiscoveredVar>();

  for (const file of sourceFiles) {
    try {
      const content = fs.readFileSync(file, 'utf-8');
      const vars = extractVarsFromFile(file, content);

      for (const v of vars) {
        const existing = varMap.get(v.name);
        if (existing) {
          existing.locations.push(...v.locations);
        } else {
          varMap.set(v.name, v);
        }
      }
    } catch {
      // skip unreadable files
    }
  }

  return Array.from(varMap.values());
}

export function findEnvFiles(root: string): string[] {
  const patterns = ['.env', '.env.*', '.env.local', '.env.development', '.env.production'];
  const files: string[] = [];

  for (const pattern of patterns) {
    const matches = fg.sync(pattern, { cwd: root, absolute: true });
    files.push(...matches.filter((f) => !f.includes('.example') && !f.includes('.sample')));
  }

  return [...new Set(files)];
}

export function findExampleFiles(root: string): string[] {
  const patterns = ['.env.example', '.env.sample', '.env.local.example'];
  const files: string[] = [];

  for (const pattern of patterns) {
    const matches = fg.sync(pattern, { cwd: root, absolute: true });
    files.push(...matches);
  }

  return [...new Set(files)];
}

export function analyzeProject(root: string): ProjectInfo {
  const sourceFiles = findSourceFiles(root);
  const envFiles = findEnvFiles(root);
  const exampleFiles = findExampleFiles(root);

  return {
    root,
    language: sourceFiles.some((f) => f.endsWith('.ts') || f.endsWith('.tsx')) ? 'typescript' : 'javascript',
    framework: detectFramework(root),
    hasEnvFiles: envFiles.length > 0,
    hasExampleFile: exampleFiles.length > 0,
    sourceFiles,
  };
}
