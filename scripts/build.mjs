// Construit dist/ dans la langue voulue : node scripts/build.mjs [en|fr]
// Le code est écrit en français ; i18n/<langue>.json traduit chaque texte affiché. Un texte oublié arrête la construction.
import { cpSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { rewrite, looksFrench } from './strings.mjs';
const root = new URL('..', import.meta.url).pathname, lang = process.argv[2] || process.env.APP_LANG || 'en';
process.chdir(root);
rmSync('dist', { recursive: true, force: true });
for (const d of ['public', 'src']) cpSync(d, `dist/${d}`, { recursive: true });
if (lang !== 'fr') {
  const dict = JSON.parse(readFileSync(`i18n/${lang}.json`, 'utf8')), used = new Set(), missing = new Set();
  // Textes qui restent tels quels : requêtes SQL, classes CSS, noms propres, messages de journal.
  const keep = new Set(JSON.parse(readFileSync('i18n/same.json', 'utf8')));
  const same = (s) => keep.has(s) || /^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE) |@font-face|default-src/.test(s);
  const has = (s) => Object.hasOwn(dict, s);
  const text = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
  const swap = (key, exprs) => {
    if (has(key)) { used.add(key); return exprs.length || /\n/.test(dict[key]) ? `\`${text(dict[key]).replace(/\{(\d+)\}/g, (m, n) => (exprs[n] == null ? m : `\${${exprs[n]}}`))}\`` : JSON.stringify(dict[key]); }
    if (looksFrench(key) && !same(key)) missing.add(key);
    return null;
  };
  for (const d of ['public', 'src']) for (const f of readdirSync(`dist/${d}`).filter((x) => x.endsWith('.js') && x !== 'highspeed-lines.js')) {
    const p = `dist/${d}/${f}`;
    const s = rewrite(readFileSync(p, 'utf8'), swap).replaceAll("language: 'fr'", `language: '${lang}'`);
    writeFileSync(p, s);
  }
  const p = 'dist/public/index.html';
  writeFileSync(p, readFileSync(p, 'utf8').replace('lang="fr"', `lang="${lang}"`).replace(/>([^<>\n]+)</g, (m, s) => (has(s) ? `>${dict[s]}<` : m)).replace(/((?:aria-label|content)=")([^"]+)"/g, (m, a, s) => (has(s) ? `${a}${dict[s]}"` : m)));
  if (missing.size) { console.error(`Untranslated (${lang}):\n${[...missing].map((s) => `  ${JSON.stringify(s)}`).join('\n')}`); process.exit(1); }
}
console.log(`dist/ ready (${lang})`);
