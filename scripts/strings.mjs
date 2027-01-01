// Textes de l'interface repérés dans le code (français). Un modèle `Départ dans ${x} min` devient « Départ dans {0} min ».
import { parse } from 'acorn';
const FR = /[éèêàùûôîïçÉÈÀÊ’«»œ]/;
export const looksFrench = (s) => /\s/.test(s.trim()) ? /[a-zA-ZÀ-ÿ]{2,},?\s/.test(s) || FR.test(s) : FR.test(s) || /^[A-ZÀ-Ý][a-zà-ÿ]{2,}$/.test(s);
// Parcourt le code ; replace(clé, expressions) rend le nouveau texte source, ou null pour ne rien changer.
export function rewrite(src, replace) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  const gen = (node) => {
    const edits = [];
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) return n.forEach(walk);
      if (/^(Import|ExportAll)/.test(n.type || '') || (n.type === 'ExportNamedDeclaration' && n.source)) return;
      if (n.type === 'Literal' && typeof n.value === 'string') { const r = replace(n.value, []); if (r != null) edits.push([n.start, n.end, r]); return; }
      if (n.type === 'TemplateLiteral') {
        const key = n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? `{${i}}` : '')).join(''), inner = n.expressions.map(gen), r = replace(key, inner);
        if (r != null) { edits.push([n.start, n.end, r]); return; }
      }
      for (const k of Object.keys(n)) if (k !== 'type' && k !== 'start' && k !== 'end') walk(n[k]);
    };
    walk(node.type === 'TemplateLiteral' || node.type === 'Literal' ? [node] : node);
    let out = '', at = node.start;
    for (const [a, b, r] of edits.sort((x, y) => x[0] - y[0])) { out += src.slice(at, a) + r; at = b; }
    return out + src.slice(at, node.end);
  };
  const body = gen(ast);
  return src.slice(0, ast.start) + body + src.slice(ast.end);
}
