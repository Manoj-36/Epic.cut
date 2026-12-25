// Finds the words people can read in the source: text between tags, and strings that read like words (labels, hints, messages, errors).
// Strings for the machine (imports, paths, shaders, styles, word tables, console) are left out.
import fs from 'node:fs';
import path from 'node:path';
import { parseSync } from 'vite';

const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : /\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts') ? [path.join(d, e.name)] : []));
const MACHINE = /translate\(|max-(width|height):|[{}|]|;\s|=>|gl_|\bvec[234]\b|precision highp|px "|px Geist/;
const QUIET = new Set(['ImportDeclaration', 'ExportAllDeclaration', 'ImportExpression', 'TSLiteralType', 'TSImportType']);
const isConsole = (n) => n.type === 'CallExpression' && n.callee?.object?.name === 'console';
const reads = (s) => /[a-z]{2,}[^\w]*\s[^\w]*\w*[a-z]{2,}/i.test(s) || /^[A-Z][a-z]+$/.test(s.trim());

/** @returns {{ file: string, line: number, text: string }[]} */
export const wordsIn = (file, code) => {
  const out = [], add = (n, t) => { if (typeof t === 'string' && reads(t) && !MACHINE.test(t)) out.push({ file, line: code.slice(0, n.start).split('\n').length, text: t.replace(/\s+/g, ' ').trim() }); };
  const go = (n) => {
    if (Array.isArray(n)) { for (const x of n) go(x); return; }
    if (!n || typeof n !== 'object' || !('type' in n) || QUIET.has(n.type) || isConsole(n)) return;
    if (n.type === 'JSXAttribute' && ['className', 'style', 'id', 'key'].includes(n.name?.name)) return;
    if (n.type === 'Literal' || n.type === 'JSXText') add(n, n.value); else if (n.type === 'TemplateLiteral') add(n, n.quasis.map((q) => q.value.cooked).join('…'));
    for (const k in n) if (k !== 'type' && k !== 'quasis' && !(k === 'key' && n.type === 'Property')) go(n[k]);
  };
  go(parseSync(file, code).program);
  return out;
};
export const screenWords = (src) => files(src).flatMap((f) => wordsIn(path.relative(src, f), fs.readFileSync(f, 'utf8')));
