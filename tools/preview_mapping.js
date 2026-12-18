#!/usr/bin/env node
// 快速预览：用真实 vault 验证 知识→脑区 映射分布（不依赖 Obsidian 运行时）
const fs = require('fs');
const path = require('path');

const VAULT = process.argv[2] || process.env.NEURAL_VAULT || path.join(__dirname, '..', 'demo', 'sample-vault');
const srcDir = path.join(__dirname, '..', 'src');
const code = fs.readFileSync(path.join(srcDir, '05_utils.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(srcDir, '10_regions.js'), 'utf8');
const m = { exports: {} };
new Function('module', 'exports', code)(m, m.exports);
const { REGIONS, classifyNote } = m.exports;

function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    if (name === '.obsidian' || name.startsWith('.')) continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (name.endsWith('.md')) out.push(p);
  }
  return out;
}

function parseTags(text) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!fm) return [];
  const lines = fm[1].split(/\r?\n/);
  const tags = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const inline = /^tags:\s*\[(.*)\]\s*$/.exec(line);
    if (inline) {
      inline[1].split(',').forEach(t => { t = t.trim().replace(/^["']|["']$/g, ''); if (t) tags.push(t); });
      continue;
    }
    const block = /^tags:\s*$/.exec(line);
    if (block) {
      for (let j = i + 1; j < lines.length; j++) {
        const li = /^\s*-\s*(.+)$/.exec(lines[j]);
        if (!li) break;
        tags.push(li[1].trim().replace(/^["']|["']$/g, ''));
        i = j;
      }
    }
  }
  return tags;
}

const files = walk(VAULT, []);
const dist = {}; const samples = {}; const tagDist = {};
let noTag = 0;
for (const f of files) {
  const txt = fs.readFileSync(f, 'utf8');
  const tags = parseTags(txt);
  if (!tags.length) noTag++;
  const rel = path.relative(VAULT, f);
  const titleMatch = /^title:\s*["']?(.*?)["']?\s*$/m.exec(txt.slice(0, 3000));
  const title = titleMatch ? titleMatch[1] : path.basename(f, '.md');
  const r = classifyNote(tags, title, rel).region;
  dist[r] = (dist[r] || 0) + 1;
  (samples[r] = samples[r] || []).push((tags.filter(t => !['本地文件', 'MOC', '目录', 'Codex', 'WorkBuddy', 'Harness'].includes(t)).slice(0, 2).join('/') || '∅') + ' | ' + title.slice(0, 28));
}
console.log('笔记总数:', files.length, ' 无 frontmatter tags:', noTag);
for (const r of REGIONS) {
  const n = dist[r.id] || 0;
  console.log('\n■ ' + r.name + ' (' + r.id + '): ' + n + ' (' + (n / files.length * 100).toFixed(1) + '%)');
  const s = samples[r.id] || [];
  const picks = [];
  for (let i = 0; i < Math.min(5, s.length); i++) picks.push(s[Math.floor(i * s.length / Math.min(5, s.length)) % s.length]);
  picks.forEach(p => console.log('   · ' + p));
}
