#!/usr/bin/env node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const rendererRoot = path.join(root, 'src', 'renderer');
const exts = new Set(['.ts', '.tsx']);
const skipDirs = new Set(['node_modules', 'dist', 'coverage', '.git']);
const ignoreSegment = /\/(__test__|__storybooks__)\//;

const walk = dir => {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) {
        continue;
      }
      out.push(...walk(abs));
      continue;
    }
    if (!entry.isFile()) {
      continue;
    }
    if (!exts.has(path.extname(entry.name))) {
      continue;
    }
    if (ignoreSegment.test(abs)) {
      continue;
    }
    out.push(abs);
  }
  return out;
};

const files = walk(rendererRoot);
const rel = file => path.relative(root, file).split(path.sep).join('/');

const importRegex = /(?:import\s+[^'"\n]*from\s+['"]([^'"\n]+)['"]|import\(['"]([^'"\n]+)['"]\)|export\s+\*\s+from\s+['"]([^'"\n]+)['"]|export\s+\{[^}]*\}\s+from\s+['"]([^'"\n]+)['"])/g;

const resolveImport = (fromFile, specifier) => {
  if (specifier.startsWith('renderer/')) {
    return path.join(rendererRoot, specifier.slice('renderer/'.length));
  }
  if (specifier.startsWith('src/renderer/')) {
    return path.join(root, specifier);
  }
  if (!specifier.startsWith('.')) {
    return null;
  }
  const abs = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [abs, `${abs}.ts`, `${abs}.tsx`, path.join(abs, 'index.ts'), path.join(abs, 'index.tsx')];
  for (const candidate of candidates) {
    try {
      if (statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {}
  }
  return null;
};

const importsByFile = new Map();
const inbound = new Map();
for (const file of files) {
  const source = readFileSync(file, 'utf-8');
  const imports = [];
  for (
    let match = importRegex.exec(source);
    match !== null;
    match = importRegex.exec(source)
  ) {
    const spec = match[1] ?? match[2] ?? match[3] ?? match[4];
    if (!spec) continue;
    const resolved = resolveImport(file, spec);
    if (!resolved) continue;
    imports.push(resolved);
    if (!inbound.has(resolved)) {
      inbound.set(resolved, new Set());
    }
    inbound.get(resolved).add(file);
  }
  importsByFile.set(file, imports);
}

const isWrapperFile = file => {
  const source = readFileSync(file, 'utf-8').trim();
  const lines = source.split('\n').map(line => line.trim()).filter(Boolean);
  if (lines.length === 0 || lines.length > 30) return false;
  return lines.every(line =>
    line.startsWith('//') ||
    line.startsWith('export ') ||
    line.startsWith('import type ') ||
    line.startsWith('import {') ||
    line.startsWith('import type {') ||
    line === ''
  );
};

const wrapperCandidates = [];
for (const file of files) {
  if (!isWrapperFile(file)) continue;
  const importers = Array.from(inbound.get(file) ?? []);
  if (importers.length === 0) continue;
  const onlyIndexImporters = importers.every(i => path.basename(i) === 'index.ts');
  if (!onlyIndexImporters) continue;
  wrapperCandidates.push({
    path: rel(file),
    reason: 'only imported by index.ts and file looks like forwarding wrapper',
    action: 'inspect',
  });
}

const keywordRegex = /(tmp|temp|wip|deprecated|legacy|migration|shim|compat|placeholder|dummy)/i;
const keywordCandidates = files
  .map(file => rel(file))
  .filter(r => keywordRegex.test(r))
  .map(r => ({ path: r, reason: 'keyword match', action: 'inspect' }));

const basenameCounts = new Map();
for (const file of files) {
  const base = path.basename(file);
  basenameCounts.set(base, (basenameCounts.get(base) ?? 0) + 1);
}
const duplicates = Array.from(basenameCounts.entries())
  .filter(([, c]) => c > 1)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 25)
  .map(([base, count]) => ({ path: base, reason: `duplicate basename x${count}`, action: 'inspect' }));

const printTable = items => {
  console.log('| Path | Reason | Suggested Action |');
  console.log('| --- | --- | --- |');
  if (items.length === 0) {
    console.log('| (none) | - | - |');
    return;
  }
  for (const item of items) {
    console.log(`| ${item.path} | ${item.reason} | ${item.action} |`);
  }
};

console.log('## Orphan Round-2 Candidates');
console.log('');
console.log('### A) Wrapper-like files only referenced by index.ts');
console.log('');
printTable(wrapperCandidates);
console.log('');
console.log('### B) Transitional keyword hits');
console.log('');
printTable(keywordCandidates);
console.log('');
console.log('### C) Duplicate basename top list');
console.log('');
printTable(duplicates);
