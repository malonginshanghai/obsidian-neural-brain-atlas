#!/usr/bin/env node
// 生成用于离线演示 / 截图 / 公开发布的合成样本库（不包含任何真实笔记内容）
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'demo', 'sample-vault');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = mulberry32(20261218);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };

const REGION_DEFS = [
  { id: 'prefrontal', folder: 'Strategy', count: 62,
    tags: ['经营计划与预算', '任务推进与复盘', '工作方法与学习', '会议与决策', '法务与合同', '复盘', '流程', '目标'],
    titles: ['Annual Operating Plan', 'Quarterly OKR Review', 'Decision Memo', 'Team Retrospective', 'Budget Planning Worksheet', 'Vendor Contract Checklist', 'Hiring Plan', 'Board Meeting Notes', 'Strategy Offsite', 'Process Playbook', 'Delegation Matrix', 'Weekly Priorities'] },
  { id: 'motor', folder: 'Automation', count: 118,
    tags: ['RPA与浏览器自动化', '自动化与效率', '开发与工程', 'Agent与技能开发', '模型接入与API调用', '定时任务与调度', 'AI与大模型', '脚本', '工作流'],
    titles: ['Invoice Sync Bot', 'Browser Automation Flow', 'Nightly Crawler Job', 'LLM Tool Calling Setup', 'Agent Skill Blueprint', 'Webhook Relay Service', 'Scheduled Report Runner', 'Playwright Helper', 'Prompt Pipeline', 'Data Entry Automation', 'Telegram Digest Bot', 'Deployment Script'] },
  { id: 'parietal', folder: 'Analytics', count: 126,
    tags: ['数据与BI', 'BI报表与看板', '供应链与业务', '商品与定价', '金蝶ERP', 'Excel与表格处理', '库存与仓储', '物流与快递', '数据分析与洞察', '订单', '对账'],
    titles: ['Supply Chain Dashboard', 'SKU Pricing Analysis', 'ERP Inventory Query', 'Warehouse Turnover Report', 'Express Tracking Monitor', 'Sales Funnel Board', 'Reconciliation Sheet', 'Demand Forecast', 'Logistics Cost Breakdown', 'Order Fulfillment KPI', 'Procurement Summary', 'BI Metric Catalog'] },
  { id: 'temporal', folder: 'Communication', count: 122,
    tags: ['营销与内容', '文案与创意', '企业微信与协同办公', '学习与培训', '知识库与笔记同步', '提示词与对话调优', '在线文档', '培训', '学习', '知识库'],
    titles: ['Campaign Copy Draft', 'WeCom Broadcast Log', 'Onboarding Course Notes', 'Knowledge Base Sync', 'Prompt Tuning Journal', 'Product Launch Story', 'Newsletter Outline', 'Workshop Slides', 'Reading Notes', 'Content Calendar', 'Community Update', 'Interview Transcript'] },
  { id: 'occipital', folder: 'Visual', count: 58,
    tags: ['AI图像与视频', 'Logo设计', '品牌设计', '演示文稿与文档排版', '视频与短片制作', '幻灯片', '视觉', '海报'],
    titles: ['Brand Logo Grid', 'Keynote Visual Deck', 'Poster Concepts', 'Short Video Storyboard', 'Slide Template Kit', 'Image Prompt Library', 'Color Palette Study', 'Cover Art Direction', 'Infographic Layout', 'Thumbnail Variations', 'Motion Intro Draft', 'Typography Samples'] },
  { id: 'limbic', folder: 'Life', count: 46,
    tags: ['投资与理财', '健康与医疗', '旅行与出行', '生活与兴趣', '乒乓球与器材', '美食', '家庭', '理财'],
    titles: ['Index Fund Rebalance', 'Kyoto Travel Itinerary', 'Table Tennis Training Log', 'Home Budget Tracker', 'Sleep Quality Notes', 'Weekend Recipe', 'Pension Planning', 'Gym Routine', 'Book Wishlist', 'Family Trip Checklist', 'Coffee Tasting', 'Health Check Summary'] },
  { id: 'cerebellum', folder: 'Infrastructure', count: 64,
    tags: ['基础设施与运维', '网络与连通性', '安全与渗透测试', 'NAS与存储', '服务器硬件巡检', '系统部署与环境', '运维', '网络', '监控'],
    titles: ['NAS Backup Policy', 'Server Rack Inspection', 'Firewall Rule Audit', 'Docker Host Setup', 'Network Latency Test', 'Storage Pool Health', 'SSH Hardening Notes', 'Uptime Alert Runbook', 'Router Configuration', 'Certificate Renewal', 'DNS Records', 'Power Usage Review'] },
  { id: 'brainstem', folder: 'Inbox', count: 34,
    tags: ['其他杂项', '归档', '杂项', '待整理', '收件箱', '总览'],
    titles: ['Unsorted Clippings', 'Inbox Archive', 'Misc Notes', 'Reading Queue', 'Scratch Pad', 'Imported Fragments', 'Temp Links', 'To Sort Later', 'Old Drafts', 'Loose Ideas', 'Quick Captures', 'Parking Lot'] },
];

const notes = [];
for (const r of REGION_DEFS) {
  fs.mkdirSync(path.join(OUT, r.folder), { recursive: true });
  for (let i = 0; i < r.count; i++) {
    const title = r.titles[i % r.titles.length] + ' ' + String(101 + i);
    // 每个笔记 1~3 个同区域标签，偶尔加一个邻区标签作为“协同脑区”
    const tcount = 1 + Math.floor(rnd() * 3);
    const tags = shuffle([...r.tags]).slice(0, tcount);
    notes.push({ region: r.id, folder: r.folder, title, tags, links: [] });
  }
}

// 枢纽笔记（每个区域 1~2 个，被大量引用）
const hubs = [];
for (const r of REGION_DEFS) {
  const list = notes.filter(n => n.region === r.id);
  hubs.push(list[0]);
  if (list.length > 60) hubs.push(list[1]);
}

// 生成 wikilink 网络：区内为主 + 跨区投射 + 指向枢纽
const byRegion = {};
for (const n of notes) (byRegion[n.region] = byRegion[n.region] || []).push(n);

for (const n of notes) {
  const deg = 1 + Math.floor(rnd() * 4);
  const set = new Set();
  for (let k = 0; k < deg; k++) {
    const roll = rnd();
    let tgt;
    if (roll < 0.62) tgt = pick(byRegion[n.region]);          // 同区
    else if (roll < 0.86) tgt = pick(hubs);                    // 指向枢纽
    else tgt = pick(notes);                                    // 跨区随机投射
    if (!tgt || tgt === n || set.has(tgt.title)) continue;
    set.add(tgt.title);
    n.links.push(tgt.title);
  }
}

const now = Date.now();
const DAY = 86400000;
for (const n of notes) {
  const ageDays = Math.floor(Math.pow(rnd(), 1.8) * 120);
  const mtime = now - ageDays * DAY - Math.floor(rnd() * DAY);
  const lines = ['---', 'tags: [' + n.tags.map(t => JSON.stringify(t)).join(', ') + ']', '---', '', '# ' + n.title, ''];
  lines.push('Sample note for the Neural Brain Atlas demo vault. This content is synthetic.');
  for (const l of n.links) lines.push('- See [[' + l + ']]');
  lines.push('');
  const p = path.join(OUT, n.folder, n.title + '.md');
  fs.writeFileSync(p, lines.join('\n'), 'utf8');
  const t = new Date(mtime);
  try { fs.utimesSync(p, t, t); } catch (e) {}
}
console.log('sample vault notes:', notes.length, '->', OUT);
