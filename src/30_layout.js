// ============================================================================
// 30_layout.js  —  脑区布局（3D 体积）+ 突触曲线
//   · x / y：脑区椭圆内的黄金角螺旋
//   · z：在脑体积内按深度分布（由脑轮廓厚度约束，形成前后景）
//   · 大脑轮廓保持固定基准（z=0 平面），神经元在轮廓内做 3D 透视
// ============================================================================

// 脑轮廓在 (x, y) 处的半厚度（近似椭球体：中央最厚，边缘收窄）
function brainHalfDepth(x, y) {
  const nx = (x - 512) / 352, ny = (y - 372) / 295;
  const t = 1 - nx * nx - ny * ny;
  if (t <= 0) return 26;
  return 34 + 150 * Math.sqrt(t);
}

function layoutBrain(data) {
  if (!data || data.notReady) return data;
  const now = data.stats.generatedAt || Date.now();

  for (const rs of data.regionStats) {
    const r = REGION_MAP[rs.id];
    rs.cx = r.cx; rs.cy = r.cy; rs.rot = r.rot;
    rs.depth = brainHalfDepth(r.cx, r.cy);
    const n = rs.nodes.length;
    // 区域随知识量温和扩张
    const scale = clamp(Math.pow(Math.max(1, n) / 220, 0.28), 0.80, 1.25);
    rs.rx = r.rx * scale;
    rs.ry = r.ry * scale;
    rs.color = r.color;
    const seed = hash32(r.id + ':' + n);
    // 度数高的神经元靠区域核心
    rs.nodes.sort((a, b) => b.deg - a.deg || a.id - b.id);
    for (let i = 0; i < n; i++) {
      const nd = rs.nodes[i];
      const p = spiralPoint(i, n, rs.rx, rs.ry, r.rot, rs.cx, rs.cy, seed);
      nd.x = Math.round(p.x * 10) / 10;
      nd.y = Math.round(p.y * 10) / 10;
      // 3D 深度：按椭圆内半径收敛到脑体积内部，向表层/深层双向铺开
      const nx = (p.x - rs.cx) / Math.max(1, rs.rx);
      const ny = (p.y - rs.cy) / Math.max(1, rs.ry);
      const rho = Math.min(0.985, Math.sqrt(nx * nx + ny * ny));
      const slab = Math.min(rs.depth, brainHalfDepth(p.x, p.y)) * Math.sqrt(Math.max(0.03, 1 - rho * rho));
      const u = rand01(hash32(nd.path + ':z:' + seed + ':' + i)) * 2 - 1;
      const shaped = (u < 0 ? -1 : 1) * Math.pow(Math.abs(u), 0.72);
      nd.z = Math.round(shaped * slab * 10) / 10;
      nd.r = 1.15 + Math.min(4.3, Math.sqrt(nd.deg) * 1.06);
      nd.regionIndex = r.index;
      nd.color = r.color;
      nd.px = nd.x; nd.py = nd.y; nd.pk = 1; nd.pz = 0;
    }
  }

  // ---- 突触曲线（投影空间中按二次贝塞尔弯曲）+ 3D 长度 ----
  for (const L of data.links) {
    const a = data.nodes[L.s], b = data.nodes[L.t];
    const dx = b.x - a.x, dy = b.y - a.y, dz = (b.z || 0) - (a.z || 0);
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const dist3 = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const h = hash32(a.path + '|' + b.path + '|' + L.id);
    L.bn = (L.cross ? 0.20 : 0.13) * (0.55 + 0.45 * (((h >>> 8) & 255) / 255));
    L.sg = (h & 1) ? 1 : -1;
    L.len = Math.max(8, dist3 * (1 + 0.16 * L.bn));
    L.color = a.color || '#7c9cff';
    L.spawnAt = now;
    L.pcx = (a.x + b.x) / 2;
    L.pcy = (a.y + b.y) / 2;
    L.pz = 0;
  }
  return data;
}
