// Looks every candidate literal up in the app's own i18n dictionary (copy of src/core/i18n.ts).
import { localize } from './tmp/i18n.mts';
import { readFileSync } from 'node:fs';
const list: string[] = JSON.parse(readFileSync(new URL('./tmp/literals.json', import.meta.url), 'utf8'));
const out: any = { fr: {}, ar: {} };
for (const s of list) for (const l of ['fr', 'ar'] as const) { let t = s; try { t = localize(s, l); } catch { /* ignore */ } if (t && t !== s) out[l][s] = t; }
process.stdout.write(JSON.stringify(out));
