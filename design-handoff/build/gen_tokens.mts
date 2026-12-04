// Generates parts/02-tokens.css from the REAL palette in src/ui/theme.ts (read-only import).
import { getAppearancePalette, brandFor } from '../../src/ui/theme.ts';
import { writeFileSync } from 'node:fs';
const kebab = (s: string) => s.replace(/[A-Z]/g, m => '-' + m.toLowerCase()).replace(/(\d)/g, '-$1').replace(/--/g, '-');
const alpha = (hex: string, o: number) => { const n = parseInt(hex.slice(1, 7), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${o})`; };
const grad = (angle: number, stops: any[]) => `linear-gradient(${angle}deg, ${stops.map(s => `${s.opacity === undefined ? s.color : alpha(s.color, s.opacity)} ${Math.round(s.offset * 1000) / 10}%`).join(', ')})`;
const skip = new Set(['light', 'style', 'candy', 'pill', 'pillAngle', 'hero', 'chipStops', 'patternOpacity']);
let css = `/* GENERATED from src/ui/theme.ts palettes (Volt/Lotus x Shore/Abyss). Edit freely: these are plain CSS custom properties. */\n`;
for (const style of ['volt', 'lotus'] as const) for (const [mode, ap] of [['light', 'shore'], ['dark', 'abyss']] as const) {
  const p: any = getAppearancePalette(ap, style); const b = brandFor(style);
  css += `\n#vp[data-style="${style}"][data-mode="${mode}"] {\n`;
  for (const [k, v] of Object.entries(p)) { if (skip.has(k)) continue; css += `  --${kebab(k)}: ${v};\n`; }
  css += `  --pattern-o: ${p.patternOpacity};\n  --candy: ${grad(135, p.candy)};\n  --pill: ${grad(p.pillAngle, p.pill)};\n  --hero: ${grad(140, p.hero)};\n  --chip: ${grad(135, p.chipStops)};\n`;
  for (const [k, v] of Object.entries(b)) css += `  --brand-${k}: ${v};\n`;
  css += `}\n`;
}
writeFileSync(new URL('../parts/02-tokens.generated.css', import.meta.url), css);
console.log('tokens ok', css.length);
