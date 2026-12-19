// ============================================================================
// 20_data.js  —  从 Obsidian Vault 构建神经图谱数据
//   · 显性突触 = Obsidian 真实解析的 wikilink（双链）
//   · 共激活突触 = 同一标签下的知识点自动建立的弱连接（每节点最多 3 条）
// ============================================================================

function buildBrainData(app, settings) {
  settings = settings || {};
  const files = app.vault.getMarkdownFiles();
  const meta = app.metadataCache || {};
  const resolved = meta.resolvedLinks || {};
  const excluded = String(settings.excludedFolders || '')
    .split(/[\n,]/).map(s => s.trim()).filter(Boolean);
  const isExcluded = (p) => excluded.some(f => p === f || p.indexOf(f.replace(/\/$/, '') + '/') === 0);

  if (files.length > 0 && Object.keys(resolved).length === 0) {
    return { notReady: true };
  }

  const nodes = [];
  const byPath = new Map();
  const tagFreq = new Map();
  const maxNodes = settings.maxNodes || 4000;

  for (const file of files) {
    if (isExcluded(file.path)) continue;
    const cache = meta.getFileCache ? (meta.getFileCache(file) || {}) : {};
    let rawTags = [];
    try { rawTags = obsidian.getAllTags(cache) || []; } catch (e) { rawTags = []; }
    const clean = [];
    for (const raw of rawTags) {
      const t = String(raw).replace(/^#/, '').trim();
      if (t && clean.indexOf(t) === -1) clean.push(t);
    }
    const cls = classifyNote(clean, file.basename, file.path, settings.enhancedClassification === true);
    const node = {
      id: nodes.length,
      path: file.path,
      title: file.basename,
      tags: clean,
      region: cls.region,
      secondary: cls.secondary,
      deg: 0, inD: 0, outD: 0, realDeg: 0, inferDeg: 0,
      mtime: (file.stat && file.stat.mtime) || 0,
      ctime: (file.stat && file.stat.ctime) || 0,
      x: 0, y: 0, r: 2, adj: [],
    };
    nodes.push(node);
    byPath.set(node.path, node);
    for (const t of clean) {
      if (DISPLAY_HIDE_TAGS.has(t) || CLASSIFY_IGNORE_TAGS.has(t)) continue;
      tagFreq.set(t, (tagFreq.get(t) || 0) + 1);
    }
    if (nodes.length >= maxNodes) break;
  }

  // ---- 显性突触：解析 wikilink（合并双向为一束，dir 位标记方向） ----
  const links = [];
  const pairMap = new Map();
  for (const srcPath in resolved) {
    const a = byPath.get(srcPath);
    if (!a) continue;
    const tgts = resolved[srcPath] || {};
    for (const dstPath in tgts) {
      const b = byPath.get(dstPath);
      if (!b || b === a) continue;
      const lo = a.id < b.id ? a : b;
      const hi = a.id < b.id ? b : a;
      const key = lo.id + ':' + hi.id;
      let L = pairMap.get(key);
      if (!L) {
        L = { id: links.length, s: lo.id, t: hi.id, w: 0, dir: 0, cross: lo.region !== hi.region, inferred: false, tag: '', cx: 0, cy: 0, len: 1 };
        pairMap.set(key, L);
        links.push(L);
      }
      L.w += 1;
      L.dir |= (a.id === L.s ? 1 : 2);
      a.outD++; b.inD++;
    }
  }
  const realLinkCount = links.length;
  for (const n of nodes) n.realDeg = n.inD + n.outD;

  // ---- 共激活突触：同标签知识点自动建立弱连接（以标签内的枢纽为锚点） ----
  let inferredCount = 0;
  if (settings.inferLinks !== false) {
    const tagNodes = new Map();
    for (const n of nodes) {
      for (const t of n.tags) {
        if (DISPLAY_HIDE_TAGS.has(t) || CLASSIFY_IGNORE_TAGS.has(t)) continue;
        let arr = tagNodes.get(t);
        if (!arr) { arr = []; tagNodes.set(t, arr); }
        arr.push(n);
      }
    }
    const perNode = new Map();
    for (const [tag, arr] of tagNodes) {
      if (arr.length < 3) continue;
      const sorted = arr.slice().sort((a, b) => b.realDeg - a.realDeg || a.id - b.id);
      const anchorN = arr.length > 24 ? 3 : 1;
      const anchors = sorted.slice(0, anchorN);
      const limit = Math.min(sorted.length, 46);
      for (let i = anchorN; i < limit; i++) {
        const nd = sorted[i];
        if (nd.realDeg >= 12) continue;                    // 已由双链充分连接
        if ((perNode.get(nd.id) || 0) >= 3) continue;      // 每个节点最多 3 条共激活
        const anchor = anchors[hash32(tag + ':' + nd.id) % anchors.length];
        if (!anchor || anchor.id === nd.id) continue;
        const lo = anchor.id < nd.id ? anchor : nd;
        const hi = anchor.id < nd.id ? nd : anchor;
        const key = lo.id + ':' + hi.id;
        if (pairMap.has(key)) continue;
        const L = {
          id: links.length, s: lo.id, t: hi.id, w: 1, dir: 0,
          cross: lo.region !== hi.region, inferred: true, tag: tag,
          cx: 0, cy: 0, len: 1,
        };
        pairMap.set(key, L);
        links.push(L);
        perNode.set(nd.id, (perNode.get(nd.id) || 0) + 1);
        perNode.set(anchor.id, (perNode.get(anchor.id) || 0) + 1);
        inferredCount++;
      }
    }
  }
  const inferredLinks = inferredCount;

  for (const L of links) {
    const a = nodes[L.s], b = nodes[L.t];
    a.adj.push(L.id); b.adj.push(L.id);
    if (L.inferred) { a.inferDeg++; b.inferDeg++; }
  }
  for (const n of nodes) n.deg = n.adj.length;

  // ---- 统计 ----
  const now = Date.now();
  let isolated = 0, linkedReal = 0, linkedAny = 0, recent7 = 0, recent30 = 0, internal = 0, cross = 0;
  for (const n of nodes) {
    if (n.deg === 0) isolated++;
    if (n.realDeg > 0) linkedReal++;
    if (n.deg > 0) linkedAny++;
    if (now - n.mtime < 7 * 864e5) recent7++;
    if (now - n.mtime < 30 * 864e5) recent30++;
  }
  for (const L of links) { if (L.cross) cross++; else internal++; }

  const regionStats = REGIONS.map((r) => ({
    id: r.id, name: r.name, en: r.en, color: r.color, role: r.role, desc: r.desc,
    count: 0, internal: 0, external: 0, avgDeg: 0, topTags: [], topNodes: [], nodes: [],
  }));
  const rsMap = {};
  regionStats.forEach(rs => { rsMap[rs.id] = rs; });
  for (const n of nodes) {
    const rs = rsMap[n.region];
    if (!rs) continue;
    rs.count++;
    rs.nodes.push(n);
    rs.avgDeg += n.deg;
  }
  for (const L of links) {
    const ra = nodes[L.s].region, rb = nodes[L.t].region;
    if (ra === rb) { if (rsMap[ra]) rsMap[ra].internal++; }
    else { if (rsMap[ra]) rsMap[ra].external++; if (rsMap[rb]) rsMap[rb].external++; }
  }
  for (const rs of regionStats) {
    rs.avgDeg = rs.count ? Math.round((rs.avgDeg / rs.count) * 10) / 10 : 0;
    const tf = new Map();
    for (const n of rs.nodes) for (const t of n.tags) {
      if (DISPLAY_HIDE_TAGS.has(t) || CLASSIFY_IGNORE_TAGS.has(t)) continue;
      tf.set(t, (tf.get(t) || 0) + 1);
    }
    rs.topTags = Array.from(tf.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
    rs.topNodes = rs.nodes.slice().sort((a, b) => b.deg - a.deg || a.title.localeCompare(b.title)).slice(0, 6);
  }

  const hubs = nodes.slice().sort((a, b) => b.deg - a.deg || b.realDeg - a.realDeg).slice(0, 12);
  const recent = nodes.slice().sort((a, b) => b.mtime - a.mtime).slice(0, 10);
  const topTags = Array.from(tagFreq.entries()).sort((a, b) => b[1] - a[1]).slice(0, 24);

  const stats = {
    totalNotes: nodes.length,
    totalLinks: links.length,
    realLinks: realLinkCount,
    inferredLinks: inferredLinks,
    uniqueTags: tagFreq.size,
    isolated: isolated,
    linked: linkedAny,
    avgDeg: nodes.length ? Math.round((2 * links.length / nodes.length) * 10) / 10 : 0,
    coverage: nodes.length ? linkedAny / nodes.length : 0,
    coverageReal: nodes.length ? linkedReal / nodes.length : 0,
    internal: internal,
    cross: cross,
    recent7: recent7,
    recent30: recent30,
    regionsUsed: regionStats.filter(r => r.count > 0).length,
    generatedAt: now,
  };

  return {
    notReady: false,
    nodes: nodes,
    links: links,
    byPath: byPath,
    regionStats: regionStats,
    rsMap: rsMap,
    hubs: hubs,
    recent: recent,
    topTags: topTags,
    stats: stats,
  };
}
