import { motivationCatalog, motivationCategories } from './tmp/motivationCatalog.ts';
import { writeFileSync } from 'node:fs';
const cards = motivationCatalog.map((c: any) => ({ id: c.id, category: c.category, secondary: c.secondary ?? null, text: c.text, accent: c.accent ?? {} }));
writeFileSync(new URL('./data/motivation.json', import.meta.url), JSON.stringify({ categories: motivationCategories, cards }));
console.log(cards.length, 'cards');
