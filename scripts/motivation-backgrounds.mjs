#!/usr/bin/env node
/**
 * Motivation widget backgrounds: validate the collection and (optionally) build the optimized copies.
 *
 *   node scripts/motivation-backgrounds.mjs              validate (CI / tests; no native tools needed)
 *   node scripts/motivation-backgrounds.mjs --optimize   resize + JPEG-encode sources into optimized/
 *
 * Validation: supported formats (WebP/JPEG/PNG, read from file headers), dimensions and orientation,
 * unique ids, every image listed in backgrounds.json and every entry backed by an image, theme and
 * placement values, optimized copy present and within the target size, and a size report.
 * Optimization uses tools that already exist on the machine: macOS `sips` (also on EAS iOS
 * workers) or Python Pillow. No npm dependency is added.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'widgets', 'motivation');
const FORMATS = new Set(['.webp', '.jpg', '.jpeg', '.png']);
const THEMES = new Set(['volt', 'lotus']);
const ALIGN = new Set(['leading', 'trailing']);
const SCRIM = new Set(['light', 'medium', 'strong']);
const FOCUS = new Set(['center', 'top', 'bottom', 'leading', 'trailing']);

/** Native asset name: "mountain-lake" → "MotivationMountainLake". */
export const assetName = id => `Motivation${id.split('-').map(part => part[0].toUpperCase() + part.slice(1)).join('')}`;

/** Width/height from the file header (WebP VP8/VP8L/VP8X, PNG, JPEG SOFn). */
export function imageSize(file) {
  const b = readFileSync(file);
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = b.toString('ascii', 12, 16);
    if (chunk === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, format: 'webp' };
    if (chunk === 'VP8L') { const v = b.readUInt32LE(21); return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1, format: 'webp' }; }
    if (chunk === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3), format: 'webp' };
  }
  if (b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), format: 'png' };
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let at = 2; at < b.length - 9;) {
      if (b[at] !== 0xff) { at++; continue; }
      const marker = b[at + 1], length = b.readUInt16BE(at + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { width: b.readUInt16BE(at + 7), height: b.readUInt16BE(at + 5), format: 'jpeg' };
      at += 2 + length;
    }
  }
  return null;
}

const orientationOf = ({ width, height }) => { const r = width / height; return Math.abs(r - 1) <= 0.05 ? 'square' : r >= 1.8 && r <= 2.2 ? 'landscape' : null; };

export function validate(root = ROOT) {
  const errors = [], report = [];
  const manifest = JSON.parse(readFileSync(join(root, 'backgrounds.json'), 'utf8'));
  const listed = new Map();
  for (const entry of manifest.backgrounds) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(entry.id)) errors.push(`${entry.id}: id must be lowercase-kebab-case`);
    if (listed.has(entry.id)) errors.push(`${entry.id}: duplicate id`);
    listed.set(entry.id, entry);
    if (entry.file !== `${entry.orientation}/${entry.id}${extname(entry.file)}`) errors.push(`${entry.id}: file must be ${entry.orientation}/${entry.id}.<ext>`);
    if (!entry.themes?.length || entry.themes.some(theme => !THEMES.has(theme))) errors.push(`${entry.id}: themes must be volt and/or lotus`);
    if (!ALIGN.has(entry.align) || !SCRIM.has(entry.scrim) || !FOCUS.has(entry.focus)) errors.push(`${entry.id}: invalid align/scrim/focus`);
    const source = join(root, entry.file);
    if (!existsSync(source)) { errors.push(`${entry.id}: missing ${entry.file}`); continue; }
    if (!FORMATS.has(extname(source).toLowerCase())) errors.push(`${entry.id}: unsupported format`);
    const size = imageSize(source);
    if (!size) { errors.push(`${entry.id}: unreadable image header`); continue; }
    if (orientationOf(size) !== entry.orientation) errors.push(`${entry.id}: ${size.width}×${size.height} is not ${entry.orientation}`);
    const optimized = join(root, 'optimized', `${assetName(entry.id)}.jpg`);
    const target = manifest.targets[entry.orientation];
    let optimizedInfo = 'missing';
    if (!existsSync(optimized)) errors.push(`${entry.id}: run --optimize (missing optimized/${basename(optimized)})`);
    else {
      const o = imageSize(optimized);
      if (!o || o.format !== 'jpeg' || o.width > target[0] || o.height > target[1] || orientationOf(o) !== entry.orientation) errors.push(`${entry.id}: optimized copy must be a ${entry.orientation} JPEG within ${target.join('×')}`);
      optimizedInfo = `${o?.width}×${o?.height} ${(statSync(optimized).size / 1024).toFixed(0)} KB`;
    }
    report.push({ id: entry.id, asset: assetName(entry.id), source: `${size.width}×${size.height} ${size.format} ${(statSync(source).size / 1024).toFixed(0)} KB`, optimized: optimizedInfo });
  }
  for (const orientation of ['square', 'landscape']) {
    const dir = join(root, orientation);
    for (const file of existsSync(dir) ? readdirSync(dir) : []) {
      const id = basename(file, extname(file));
      if (!FORMATS.has(extname(file).toLowerCase())) errors.push(`${orientation}/${file}: unsupported format (use WebP, JPEG or PNG)`);
      else if (!listed.has(id)) errors.push(`${orientation}/${file}: not in backgrounds.json — add {"id":"${id}","file":"${orientation}/${file}","orientation":"${orientation}","themes":["volt","lotus"],"align":"leading","scrim":"medium","focus":"center"}`);
    }
    for (const theme of THEMES) if (manifest.backgrounds.filter(entry => entry.orientation === orientation && entry.themes.includes(theme)).length === 0) errors.push(`no ${orientation} background for ${theme}`);
  }
  const extra = existsSync(join(root, 'optimized')) ? readdirSync(join(root, 'optimized')).filter(file => !manifest.backgrounds.some(entry => `${assetName(entry.id)}.jpg` === file)) : [];
  for (const file of extra) errors.push(`optimized/${file}: no matching manifest entry (delete it)`);
  return { errors, report, manifest };
}

function optimize(root = ROOT) {
  const { manifest } = validate(root);
  for (const entry of manifest.backgrounds) {
    const [width, height] = manifest.targets[entry.orientation];
    const source = join(root, entry.file), out = join(root, 'optimized', `${assetName(entry.id)}.jpg`);
    try {
      execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-z', String(height), String(width), source, '--out', out], { stdio: 'ignore' });
    } catch {
      execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', `from PIL import Image; im=Image.open(${JSON.stringify(source)}).convert('RGB').resize((${width},${height}), Image.LANCZOS); im.save(${JSON.stringify(out)}, 'JPEG', quality=82, optimize=True, subsampling=0)`], { stdio: 'inherit' });
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--optimize')) optimize();
  const { errors, report } = validate();
  console.table(report);
  const total = dir => readdirSync(join(ROOT, dir)).reduce((sum, file) => sum + statSync(join(ROOT, dir, file)).size, 0);
  console.log(`sources ${((total('square') + total('landscape')) / 1024).toFixed(0)} KB · optimized ${(total('optimized') / 1024).toFixed(0)} KB`);
  if (errors.length) { console.error(errors.map(error => `✗ ${error}`).join('\n')); process.exit(1); }
  console.log('✓ motivation backgrounds valid');
}
