#!/usr/bin/env node
// Download Qdrant binary for the current platform into resources/qdrant/
// Skips download if the correct binary for this platform already exists.

const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const QDRANT_VERSION = 'v1.13.4';
const RESOURCES_DIR = path.join(__dirname, '..', 'resources', 'qdrant');
const VERSION_FILE = path.join(RESOURCES_DIR, '.version');

const PLATFORM_MAP = {
  'darwin arm64': 'qdrant-aarch64-apple-darwin',
  'darwin x64': 'qdrant-x86_64-apple-darwin',
  'linux x64': 'qdrant-x86_64-linux',
  'linux arm64': 'qdrant-aarch64-linux',
};

const key = `${process.platform} ${process.arch}`;
const archiveName = PLATFORM_MAP[key];

if (!archiveName) {
  console.error(`Unsupported platform: ${key}`);
  process.exit(1);
}

const binaryPath = path.join(RESOURCES_DIR, 'qdrant');
const currentVersion = fs.existsSync(VERSION_FILE)
  ? fs.readFileSync(VERSION_FILE, 'utf-8').trim()
  : null;

if (fs.existsSync(binaryPath) && currentVersion === archiveName) {
  const size = (fs.statSync(binaryPath).size / 1024 / 1024).toFixed(1);
  console.log(`[qdrant] already installed (${archiveName}, ${size}MB), skipping`);
  process.exit(0);
}

fs.rmSync(RESOURCES_DIR, { recursive: true, force: true });
fs.mkdirSync(RESOURCES_DIR, { recursive: true });

const url = `https://github.com/qdrant/qdrant/releases/download/${QDRANT_VERSION}/${archiveName}.tar.gz`;

console.log(`[qdrant] downloading ${archiveName} (${sizeHint(key)})`);
execSync(`curl -sL ${url} -o ${RESOURCES_DIR}/qdrant.tar.gz`, { stdio: 'inherit' });
execSync(`tar xzf ${RESOURCES_DIR}/qdrant.tar.gz -C ${RESOURCES_DIR}`, { stdio: 'inherit' });
execSync(`rm ${RESOURCES_DIR}/qdrant.tar.gz`);

fs.chmodSync(binaryPath, 0o755);
fs.writeFileSync(VERSION_FILE, archiveName);

const size = (fs.statSync(binaryPath).size / 1024 / 1024).toFixed(1);
console.log(`[qdrant] installed ${binaryPath} (${size}MB)`);

function sizeHint(k) {
  if (k.includes('linux')) return '~50MB';
  if (k.includes('darwin')) return '~60MB';
  return '';
}
