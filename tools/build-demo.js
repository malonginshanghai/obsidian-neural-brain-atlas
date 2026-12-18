#!/usr/bin/env node
// 从真实 vault 生成离线调试数据 fixtures（demo/data.js）
const fs = require('fs');
const path = require('path');

const VAULT = process.argv[2] || process.env.NEURAL_VAULT || path.join(__dirname, '..', 'demo', 'sample-vault');
const OUT = path.join(__dirname, '..', 'demo');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    if (name === '.obsidian' || name.startsWith('.')) continue;
    const p = path.join(dir, name);
    let st;
    try { st = fs.statSync(p); } catch (e) { continue; }
    if (st.isDirectory()) walk(p, out);
    else if (name.endsWith('.md')) out.push({ p, st });
  }
  return out;
}

const filesRaw = walk(VAULT, []);
const files = [];
const byBase = new Map();
const byPath = new Map();

function parseMeta(text) {
  let tags = [];
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (fm) {
    const lines = fm[1].split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const inline = /^tags:\s*\[(.*)\]\s*$/.exec(lines[i]);
      if (inline) {
        inline[1].split(',').forEach(t => { t = t.trim().replace(/^["']|["']$/g, ''); if (t) tags.push(t); });
        continue;
      }
      if (/^tags:\s*$/.test(lines[i])) {
        for (let j = i + 1; j < lines.length; j++) {
          const li = /^\s*-\s*(.+)$/.exec(lines[j]);
          if (!li) break;
          tags.push(li[1].trim().replace(/^["']|["']$/g, ''));
          i = j;
        }
      }
    }
  }
  return tags;
}

let totalLinks = 0;
for (const { p, st } of filesRaw) {
  let text = '';
  try { text = fs.readFileSync(p, 'utf8'); } catch (e) { continue; }
  const rel = path.relative(VAULT, p);
  const base = path.basename(p, '.md');
  const tags = parseMeta(text);
  const links = [];
  const re = /\[\[([^\[\]]+?)\]\]/g;
  let m;
  while ((m = re.exec(text))) {
    let t = m[1].split('|')[0].split('#')[0].trim();
    if (!t) continue;
    links.push(t);
    totalLinks++;
  }
  const f = { path: rel, basename: base, mtime: st.mtimeMs, ctime: st.birthtimeMs, tags, links };
  files.push(f);
  byPath.set(rel, f);
  byBase.set(base, (byBase.get(base) || 0) + 1);
}

// 解析 wikilink → resolvedLinks（近似 Obsidian 行为）
const resolved = {};
let edgeCount = 0;
for (const f of files) {
  const dir = path.dirname(f.path);
  for (const t of f.links) {
    let tgt = null;
    const tt = t.replace(/\\/g, '/').replace(/^\.\//, '');
    if (byPath.has(tt + '.md')) tgt = tt + '.md';
    else if (byPath.has(tt)) tgt = tt;
    else if (tt.indexOf('/') === -1 || true) {
      // 按 basename 或路径后缀匹配
      const cands = [];
      for (const g of files) {
        if (g.basename === tt || g.path === tt + '.md' || g.path.endsWith('/' + tt + '.md')) cands.push(g);
      }
      if (cands.length) {
        const sameDir = cands.find(g => path.dirname(g.path) === dir);
        tgt = (sameDir || cands[0]).path;
      }
    }
    if (!tgt || tgt === f.path) continue;
    if (!resolved[f.path]) resolved[f.path] = {};
    resolved[f.path][tgt] = (resolved[f.path][tgt] || 0) + 1;
    edgeCount++;
  }
}

const fixture = {
  vaultName: path.basename(VAULT),
  files: files.map(f => ({ path: f.path, basename: f.basename, mtime: f.mtime, ctime: f.ctime, tags: f.tags })),
  resolved,
  generatedAt: Date.now(),
};

fs.writeFileSync(path.join(OUT, 'data.js'),
  'window.__NB_FIXTURE = ' + JSON.stringify(fixture) + ';\n', 'utf8');
console.log('files:', files.length, '| parsed wikilinks:', totalLinks, '| resolved edges:', edgeCount,
  '| sources with links:', Object.keys(resolved).length,
  '| data.js size:', (fs.statSync(path.join(OUT, 'data.js')).size / 1024 / 1024).toFixed(1) + 'MB');
