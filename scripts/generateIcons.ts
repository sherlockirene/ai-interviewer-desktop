// Generate all app/favicon/dock icons from a single logo.png source.
//
// Usage: pnpm generate-icons
//
// Source:     src/resources/public/logo.png
// Outputs:
//   macOS:    src/resources/build/icons/icon.icns
//   Windows:  src/resources/build/icons/icon.ico
//   Linux:    src/resources/build/icons/icon.png
//   Favicon:  src/resources/public/favicon.ico + favicon-32x32.png
//   Touch:    src/resources/public/apple-touch-icon.png

import { execSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { platform } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// --- Paths (relative to project root) ---

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = process.env.PROJECT_ROOT || join(__dirname, '..');
const LOGO_PATH = join(PROJECT_ROOT, 'src', 'resources', 'public', 'logo.png');
const BUILD_ICONS_DIR = join(PROJECT_ROOT, 'src', 'resources', 'build', 'icons');
const PUBLIC_DIR = join(PROJECT_ROOT, 'src', 'resources', 'public');

// --- Icon dimensions ---

const ICO_SIZES = [16, 32, 48, 256] as const;
const FAVICON_SIZES = [16, 32, 48] as const;
const LINUX_ICON_SIZE = 512;
const APPLE_TOUCH_SIZE = 180;

// ============================================================================
// Helpers
// ============================================================================

/** Resize logo to a square PNG buffer with transparent background. */
async function resizePng(input: Buffer, size: number): Promise<Buffer> {
  return sharp(input)
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

/** Build a valid .ico file from an array of PNG buffers and their sizes. */
function buildIco(pngs: { buf: Buffer; size: number }[]): Buffer {
  const numImages = pngs.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  const dataOffset = headerSize + numImages * dirEntrySize;

  const parts: Buffer[] = [];

  // ICO header: reserved(2) + type(2) + count(2)
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = ICO
  header.writeUInt16LE(numImages, 4);
  parts.push(header);

  // Directory entries + image data
  let offset = dataOffset;
  for (const { buf, size } of pngs) {
    const entry = Buffer.alloc(dirEntrySize);
    const s = size === 256 ? 0 : size; // 256 = 0 in ICO header
    entry.writeUInt8(s, 0);
    entry.writeUInt8(s, 1);
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(buf.length, 8); // image size
    entry.writeUInt32LE(offset, 12); // image offset
    offset += buf.length;
    parts.push(entry);
  }

  for (const { buf } of pngs) {
    parts.push(buf);
  }

  return Buffer.concat(parts);
}

// ============================================================================
// macOS .icns generation (uses iconutil)
// ============================================================================

async function generateIcns(logoBuffer: Buffer): Promise<void> {
  const iconsetDir = join(BUILD_ICONS_DIR, 'icon.iconset');
  mkdirSync(iconsetDir, { recursive: true });

  // iconutil expects these exact filenames
  const specs: [number, string][] = [
    [16, 'icon_16x16.png'],
    [32, 'icon_16x16@2x.png'],
    [32, 'icon_32x32.png'],
    [64, 'icon_32x32@2x.png'],
    [128, 'icon_128x128.png'],
    [256, 'icon_128x128@2x.png'],
    [256, 'icon_256x256.png'],
    [512, 'icon_256x256@2x.png'],
    [512, 'icon_512x512.png'],
    [1024, 'icon_512x512@2x.png'],
  ];

  for (const [size, filename] of specs) {
    const buf = await resizePng(logoBuffer, size);
    writeFileSync(join(iconsetDir, filename), buf);
  }

  const icnsPath = join(BUILD_ICONS_DIR, 'icon.icns');
  execSync(`iconutil -c icns "${iconsetDir}" -o "${icnsPath}"`, {
    stdio: 'pipe',
  });

  rmSync(iconsetDir, { recursive: true, force: true });
}

// ============================================================================
// Main
// ============================================================================

async function main(): Promise<void> {
  // Validate input
  if (!existsSync(LOGO_PATH)) {
    console.error(`Logo not found at: ${LOGO_PATH}`);
    process.exit(1);
  }

  const logoBuffer = readFileSync(LOGO_PATH);
  if (logoBuffer.length === 0) {
    console.error('Logo file is empty.');
    process.exit(1);
  }

  mkdirSync(BUILD_ICONS_DIR, { recursive: true });

  // --- Linux app icon (512x512 PNG) ---
  const linuxPng = await resizePng(logoBuffer, LINUX_ICON_SIZE);
  writeFileSync(join(BUILD_ICONS_DIR, 'icon.png'), linuxPng);

  // --- macOS app icon (.icns) ---
  if (platform() === 'darwin') {
    await generateIcns(logoBuffer);
  } else {
    // Non-macOS: write a 1024x1024 PNG as the .icns placeholder.
    // The real iconutil-generated .icns will be produced during `pnpm build`
    // on the developer's Mac.
    const macPng = await resizePng(logoBuffer, 1024);
    writeFileSync(join(BUILD_ICONS_DIR, 'icon.icns'), macPng);
  }

  // --- Windows app icon (.ico) ---
  const icoPngs = await Promise.all(
    ICO_SIZES.map(async (size) => ({ buf: await resizePng(logoBuffer, size), size })),
  );
  writeFileSync(join(BUILD_ICONS_DIR, 'icon.ico'), buildIco(icoPngs));

  // --- Favicon (.ico, multi-size) ---
  const favPngs = await Promise.all(
    FAVICON_SIZES.map(async (size) => ({ buf: await resizePng(logoBuffer, size), size })),
  );
  writeFileSync(join(PUBLIC_DIR, 'favicon.ico'), buildIco(favPngs));

  // --- Favicon PNG (32x32) ---
  const fav32 = await resizePng(logoBuffer, 32);
  writeFileSync(join(PUBLIC_DIR, 'favicon-32x32.png'), fav32);

  // --- Apple touch icon (180x180) ---
  const touchIcon = await resizePng(logoBuffer, APPLE_TOUCH_SIZE);
  writeFileSync(join(PUBLIC_DIR, 'apple-touch-icon.png'), touchIcon);

  console.log('Icons generated successfully.');
}

main().catch((err) => {
  console.error('Icon generation failed:', err);
  process.exit(1);
});
