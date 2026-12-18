// ============================================================================
// 40_canvas.js  —  大脑神经图谱 3D Canvas 渲染引擎
//   ├─ 固定层：大脑轮廓（不随 3D 视角旋转，始终锚定在脑形基准上）
//   ├─ 静态层（离屏，视角/视口变化时重绘）：
//   │     3D 透视投影 → 按深度分带 → 突触连线 + 发光神经元 + 脑区标签
//   └─ 动态层（每帧）：神经脉冲 / 节点放电 / 涟漪 / 高亮（全部走 3D 投影坐标）
// ============================================================================

const FONT_ZH = '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", system-ui, sans-serif';
const BG_PULSE_TAIL = 5;

const SCENE_CX = 512;            // 3D 场景中心（世界坐标）
const SCENE_CY = 385;
const CAM_FOCAL = 900;           // 透视焦距（世界单位）
const CAM_DEFAULT = { yaw: -0.40, pitch: 0.14 };
const DEPTH_SPAN = 300;          // 深度归一化范围 ±300
const DEPTH_BANDS = 7;           // 画家算法深度分带数
const ORB_SIZE = 64;

class BrainRenderer {
  constructor(container, opts) {
    this.container = container;
    this.opts = opts || {};
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'nbg-canvas';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this.staticCanvas = document.createElement('canvas');
    this.sctx = this.staticCanvas.getContext('2d');
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cssW = 0; this.cssH = 0;
    this.view = { x: 0, y: 0, s: 1 };
    this.cam = { yaw: CAM_DEFAULT.yaw, pitch: CAM_DEFAULT.pitch };
    this.data = null;

    this.hoverId = -1;
    this.selectedId = -1;
    this.selectedRegion = null;
    this.searchHits = new Set();
    this.searchActive = false;
    this.searchTerm = '';

    this.pulses = [];
    this.rings = [];
    this.flash = new Map();
    this.regionBurst = null;
    this._spawnAcc = 0;
    this._burstAcc = 0;
    this._time = 0;
    this.pulseEnabled = true;
    this.pulseRate = 14;
    this.showLabels = true;
    this.linkDim = 1;

    this.sprites = null;
    this.brainPaths = null;
    this._staticDirty = true;
    this._raf = 0;
    this._lastTs = 0;
    this._fitted = false;

    this._dragging = false;
    this._dragMode = 'rotate';
    this._dragMoved = false;
    this._dragStart = null;
    this._viewStart = null;
    this._camStart = null;

    this._bgGrad = null;
    this._bindEvents();
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(container);
    this.resize();
    this._loop = this._loop.bind(this);
    this._raf = requestAnimationFrame(this._loop);
  }

  // ------------------------------------------------------------------ 数据
  setData(data, keepView) {
    this.data = data;
    this.pulses.length = 0;
    this.rings.length = 0;
    this.flash.clear();
    this.regionBurst = null;
    this.hoverId = -1;
    this.selectedId = -1;
    this.selectedRegion = null;
    this.searchHits.clear();
    this._staticDirty = true;
    if (!keepView) {
      this.cam.yaw = CAM_DEFAULT.yaw;
      this.cam.pitch = CAM_DEFAULT.pitch;
      this._fitted = false;
      this.fitAll();
    }
  }

  // ------------------------------------------------------------------ 视口
  resize() {
    const w = this.container.clientWidth || 0;
    const h = this.container.clientHeight || 0;
    if (w < 2 || h < 2) return;
    this.cssW = w; this.cssH = h;
    const pw = Math.round(w * this.dpr), ph = Math.round(h * this.dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw; this.canvas.height = ph;
      this.staticCanvas.width = pw; this.staticCanvas.height = ph;
      this._staticDirty = true;
      this._bgGrad = null;
    }
    if (!this._fitted) this.fitAll();
    else this._staticDirty = true;
  }

  fitAll() {
    if (!this.cssW || !this.cssH) return;
    const wx = 1000, wy = 770;
    const pad = 18;
    const s = clamp(Math.min((this.cssW - pad * 2) / wx, (this.cssH - pad * 2) / wy), 0.15, 3);
    this.view = { x: (this.cssW - wx * s) / 2, y: (this.cssH - wy * s) / 2 - 4 * s, s: s };
    this._fitted = true;
    this._staticDirty = true;
  }

  resetView() {
    this.cam.yaw = CAM_DEFAULT.yaw;
    this.cam.pitch = CAM_DEFAULT.pitch;
    this._fitted = false;
    this.fitAll();
  }

  zoomAt(sx, sy, factor) {
    const v = this.view;
    const ns = clamp(v.s * factor, 0.3, 7);
    if (ns === v.s) return;
    const wx = (sx - v.x) / v.s, wy = (sy - v.y) / v.s;
    v.s = ns;
    v.x = sx - wx * ns;
    v.y = sy - wy * ns;
    this._staticDirty = true;
  }

  // ------------------------------------------------------------------ 3D 投影
  projectAll() {
    const d = this.data;
    if (!d || d.notReady) return;
    const yaw = this.cam.yaw, pitch = this.cam.pitch;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const f = CAM_FOCAL, floor = f * 0.45;

    const nodes = d.nodes;
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      const x0 = nd.x - SCENE_CX, y0 = nd.y - SCENE_CY, z0 = nd.z || 0;
      const x1 = x0 * cy + z0 * sy;
      const z1 = -x0 * sy + z0 * cy;
      const y2 = y0 * cp - z1 * sp;
      const z2 = y0 * sp + z1 * cp;
      const k = f / Math.max(floor, f - z2);
      nd.px = SCENE_CX + x1 * k;
      nd.py = SCENE_CY + y2 * k;
      nd.pk = k;
      nd.pz = z2;
    }
    for (const rs of d.regionStats) {
      const x0 = rs.cx - SCENE_CX, y0 = rs.cy - SCENE_CY;
      const x1 = x0 * cy;
      const z1 = -x0 * sy;
      const y2 = y0 * cp - z1 * sp;
      const z2 = y0 * sp + z1 * cp;
      const k = f / Math.max(floor, f - z2);
      rs.px = SCENE_CX + x1 * k;
      rs.py = SCENE_CY + y2 * k;
      rs.pk = k;
      rs.pz = z2;
    }
    // 突触在投影平面内重新弯曲：两端点 + 垂直偏移控制点
    const links = d.links;
    for (let i = 0; i < links.length; i++) {
      const L = links[i];
      const a = nodes[L.s], b = nodes[L.t];
      const dx = b.px - a.px, dy = b.py - a.py;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const bend = (L.bn || 0.14) * dist * (L.sg || 1);
      L.pcx = (a.px + b.px) / 2 - (dy / dist) * bend;
      L.pcy = (a.py + b.py) / 2 + (dx / dist) * bend;
      L.pz = (a.pz + b.pz) / 2;
    }
  }

  _depth01(pz) { return clamp((pz + DEPTH_SPAN) / (DEPTH_SPAN * 2), 0, 1); }
  _bandOf(pz) { return clamp(Math.floor(this._depth01(pz) * DEPTH_BANDS), 0, DEPTH_BANDS - 1); }

  // ------------------------------------------------------------------ 交互
  _bindEvents() {
    const c = this.canvas;
    c.style.touchAction = 'none';
    this._onPointerDown = (e) => {
      if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
      this._dragging = true; this._dragMoved = false;
      this._dragMode = (e.button === 1 || e.button === 2 || e.shiftKey) ? 'pan' : 'rotate';
      this._dragStart = { x: e.clientX, y: e.clientY };
      this._viewStart = { x: this.view.x, y: this.view.y };
      this._camStart = { yaw: this.cam.yaw, pitch: this.cam.pitch };
      try { c.setPointerCapture(e.pointerId); } catch (err) {}
      c.style.cursor = 'grabbing';
    };
    this._onPointerMove = (e) => {
      const r = c.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      if (this._dragging) {
        const dx = e.clientX - this._dragStart.x, dy = e.clientY - this._dragStart.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) this._dragMoved = true;
        if (this._dragMoved) {
          if (this._dragMode === 'rotate') {
            // 拖拽旋转 3D 视角（大脑固定轮廓不动，神经元云绕中心旋转）
            this.cam.yaw = clamp(this._camStart.yaw + dx * 0.0062, -1.35, 1.35);
            this.cam.pitch = clamp(this._camStart.pitch + dy * 0.0046, -0.72, 0.72);
          } else {
            this.view.x = this._viewStart.x + dx;
            this.view.y = this._viewStart.y + dy;
          }
          this._staticDirty = true;
        }
        return;
      }
      const id = this.hitTest(mx, my);
      if (id !== this.hoverId) {
        this.hoverId = id;
        c.style.cursor = id >= 0 ? 'pointer' : 'grab';
        if (this.opts.onHover) this.opts.onHover(id >= 0 ? this.data.nodes[id] : null, e);
      } else if (id >= 0 && this.opts.onHoverMove) {
        this.opts.onHoverMove(e);
      }
    };
    this._onPointerUp = (e) => {
      if (!this._dragging) return;
      this._dragging = false;
      c.style.cursor = 'grab';
      try { c.releasePointerCapture(e.pointerId); } catch (err) {}
      if (this._dragMoved) return;
      if (e.button !== 0) return;
      const r = c.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const id = this.hitTest(mx, my);
      if (id >= 0) {
        this.selectNode(id, true);
        if (this.opts.onSelectNode) this.opts.onSelectNode(this.data.nodes[id]);
      } else if (this.selectedId >= 0 || this.selectedRegion) {
        this.clearSelection();
        if (this.opts.onSelectEmpty) this.opts.onSelectEmpty();
      }
    };
    this._onPointerLeave = () => {
      if (!this._dragging && this.hoverId !== -1) {
        this.hoverId = -1;
        if (this.opts.onHover) this.opts.onHover(null);
      }
    };
    this._onWheel = (e) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const factor = Math.exp(-e.deltaY * 0.0014);
      this.zoomAt(mx, my, factor);
    };
    this._onDblClick = (e) => {
      const r = c.getBoundingClientRect();
      const id = this.hitTest(e.clientX - r.left, e.clientY - r.top);
      if (id >= 0 && this.opts.onOpenNode) this.opts.onOpenNode(this.data.nodes[id]);
    };
    this._onContextMenu = (e) => e.preventDefault();
    c.addEventListener('pointerdown', this._onPointerDown);
    c.addEventListener('pointermove', this._onPointerMove);
    c.addEventListener('pointerup', this._onPointerUp);
    c.addEventListener('pointercancel', this._onPointerUp);
    c.addEventListener('pointerleave', this._onPointerLeave);
    c.addEventListener('wheel', this._onWheel, { passive: false });
    c.addEventListener('dblclick', this._onDblClick);
    c.addEventListener('contextmenu', this._onContextMenu);
  }

  // 命中测试：在投影平面内按透视半径判定，重叠时优先更靠近镜头的神经元
  hitTest(sx, sy) {
    const d = this.data;
    if (!d || d.notReady) return -1;
    const wx = (sx - this.view.x) / this.view.s;
    const wy = (sy - this.view.y) / this.view.s;
    const tol = 5.5 / this.view.s;
    let best = -1, bestScore = Infinity;
    const nodes = d.nodes;
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      const dx = nd.px - wx, dy = nd.py - wy;
      const pk = nd.pk || 1;
      const rr = Math.max(nd.r * pk * 1.15 + 2.2, tol);
      const d2 = dx * dx + dy * dy;
      if (d2 > rr * rr) continue;
      const score = d2 / (pk * pk);
      if (score < bestScore) { bestScore = score; best = nd.id; }
    }
    return best;
  }

  selectNode(id, silent) {
    if (!this.data || !this.data.nodes[id]) return;
    this.selectedId = id;
    this.selectedRegion = null;
    this.regionBurst = { id: this.data.nodes[id].region, val: 0.8 };
    if (!silent) this._staticDirty = false;
  }

  selectRegion(regionId) {
    this.selectedRegion = regionId;
    this.selectedId = -1;
    this.regionBurst = { id: regionId, val: 1 };
  }

  clearSelection() {
    this.selectedId = -1;
    this.selectedRegion = null;
  }

  setSearch(term) {
    this.searchTerm = (term || '').trim();
    this.searchHits.clear();
    const q = this.searchTerm.toLowerCase();
    this.searchActive = q.length > 0;
    if (!this.searchActive || !this.data) return [];
    const hits = [];
    for (const nd of this.data.nodes) {
      let ok = nd.title.toLowerCase().indexOf(q) !== -1;
      if (!ok) {
        for (const t of nd.tags) { if (t.toLowerCase().indexOf(q) !== -1) { ok = true; break; } }
      }
      if (ok) { this.searchHits.add(nd.id); hits.push(nd); }
    }
    hits.sort((a, b) => b.deg - a.deg || a.title.localeCompare(b.title));
    this._searchLabelIds = hits.slice(0, 10).map(n => n.id);
    return hits;
  }

  focusNode(id) {
    const d = this.data;
    if (!d || !d.nodes[id]) return;
    const nd = d.nodes[id];
    const targetS = clamp(Math.max(this.view.s, 1.25), 0.3, 2.4);
    this.view.s = targetS;
    this.view.x = this.cssW / 2 - nd.px * targetS;
    this.view.y = this.cssH / 2 - nd.py * targetS;
    this._staticDirty = true;
  }

  // ------------------------------------------------------------------ 固定脑轮廓
  _ensureBrainPaths() {
    if (this.brainPaths) return;
    const or = new Path2D();
    // 大脑皮层外轮廓（侧视图，左侧为前额叶）
    or.moveTo(176, 330);
    or.bezierCurveTo(160, 268, 198, 196, 262, 152);
    or.bezierCurveTo(310, 118, 372, 96, 448, 92);
    or.bezierCurveTo(540, 86, 620, 104, 690, 142);
    or.bezierCurveTo(760, 178, 812, 226, 840, 292);
    or.bezierCurveTo(858, 340, 846, 400, 800, 440);
    or.bezierCurveTo(764, 470, 720, 486, 682, 480);
    or.bezierCurveTo(648, 476, 622, 498, 600, 520);
    or.bezierCurveTo(570, 548, 520, 556, 468, 540);
    or.bezierCurveTo(420, 526, 372, 520, 318, 534);
    or.bezierCurveTo(262, 548, 208, 512, 184, 458);
    or.bezierCurveTo(166, 416, 168, 372, 176, 330);
    or.closePath();

    // 脑回 / 脑沟纹理
    const gyri = [
      [205, 300, 240, 270, 300, 265, 340, 288],
      [215, 350, 255, 320, 310, 325, 350, 350],
      [228, 398, 270, 368, 320, 372, 366, 392],
      [236, 432, 268, 420, 300, 428, 330, 450],
      [330, 160, 348, 210, 345, 262, 362, 300],
      [420, 122, 432, 180, 450, 230, 438, 285],
      [510, 112, 508, 170, 520, 220, 508, 264],
      [600, 130, 610, 185, 596, 240, 612, 290],
      [470, 330, 520, 300, 580, 305, 628, 336],
      [480, 366, 525, 340, 585, 348, 624, 372],
      [690, 210, 706, 262, 702, 310, 722, 360],
      [755, 230, 760, 280, 752, 330, 764, 380],
      [430, 420, 452, 450, 500, 462, 548, 444],
      [400, 458, 450, 480, 505, 488, 560, 470],
      [500, 300, 520, 340, 560, 356, 596, 336],
      [640, 400, 670, 420, 700, 420, 736, 402],
      [300, 200, 318, 180, 344, 178, 366, 196],
    ];
    const gyriP = new Path2D();
    for (const g of gyri) {
      gyriP.moveTo(g[0], g[1]);
      gyriP.bezierCurveTo(g[2], g[3], g[4], g[5], g[6], g[7]);
    }

    // 小脑
    const cereb = new Path2D();
    cereb.ellipse(722, 506, 96, 58, 0.04, 0, TAU);
    const cerebLines = new Path2D();
    for (let i = -2; i <= 2; i++) {
      const y = 506 + i * 17;
      const half = Math.sqrt(Math.max(0.05, 1 - Math.pow((y - 506) / 58, 2))) * 88;
      cerebLines.moveTo(722 - half, y);
      cerebLines.quadraticCurveTo(722, y + 9, 722 + half, y + 1);
    }

    // 脑干
    const stem = new Path2D();
    stem.moveTo(512, 474);
    stem.bezierCurveTo(512, 540, 514, 590, 512, 636);
    stem.bezierCurveTo(510, 670, 514, 690, 524, 704);
    stem.quadraticCurveTo(545, 712, 566, 704);
    stem.bezierCurveTo(576, 690, 580, 670, 578, 636);
    stem.bezierCurveTo(576, 590, 578, 540, 578, 474);
    stem.closePath();
    const stemLines = new Path2D();
    stemLines.moveTo(533, 500); stemLines.bezierCurveTo(531, 560, 533, 620, 532, 690);
    stemLines.moveTo(557, 500); stemLines.bezierCurveTo(555, 560, 557, 620, 558, 690);

    this.brainPaths = { outline: or, gyri: gyriP, cereb: cereb, cerebLines: cerebLines, stem: stem, stemLines: stemLines };
  }

  paintBrain(ctx) {
    this._ensureBrainPaths();
    const bp = this.brainPaths;

    // 脑干
    ctx.save();
    const stemG = ctx.createLinearGradient(500, 480, 600, 716);
    stemG.addColorStop(0, '#0b1628'); stemG.addColorStop(1, '#060f1c');
    ctx.fillStyle = stemG;
    ctx.shadowColor = 'rgba(70,140,255,0.30)'; ctx.shadowBlur = 16;
    ctx.fill(bp.stem);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(120,170,240,0.28)'; ctx.lineWidth = 1.3; ctx.stroke(bp.stem);
    ctx.strokeStyle = 'rgba(120,170,240,0.12)'; ctx.lineWidth = 1; ctx.stroke(bp.stemLines);
    ctx.restore();

    // 大脑皮层底座（半透明玻璃脑，3D 神经元云在其内部与前方浮现）
    ctx.save();
    const g = ctx.createRadialGradient(470, 300, 40, 500, 320, 440);
    g.addColorStop(0, 'rgba(16,34,60,0.62)');
    g.addColorStop(0.55, 'rgba(10,22,42,0.50)');
    g.addColorStop(1, 'rgba(5,12,24,0.34)');
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(56,140,255,0.36)'; ctx.shadowBlur = 30;
    ctx.fill(bp.outline);
    ctx.restore();

    // 轮廓描边（固定全息轮廓）
    ctx.save();
    ctx.strokeStyle = 'rgba(124,186,255,0.62)';
    ctx.lineWidth = 1.9;
    ctx.shadowColor = 'rgba(80,160,255,0.8)'; ctx.shadowBlur = 12;
    ctx.stroke(bp.outline);
    ctx.restore();

    // 脑回纹理
    ctx.save();
    ctx.strokeStyle = 'rgba(120,170,255,0.115)';
    ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.stroke(bp.gyri);
    ctx.strokeStyle = 'rgba(120,170,255,0.05)';
    ctx.lineWidth = 4.2;
    ctx.stroke(bp.gyri);
    ctx.restore();

    // 小脑
    ctx.save();
    const cg = ctx.createRadialGradient(710, 496, 10, 722, 506, 110);
    cg.addColorStop(0, 'rgba(14,30,54,0.62)'); cg.addColorStop(1, 'rgba(6,14,28,0.40)');
    ctx.fillStyle = cg;
    ctx.shadowColor = 'rgba(60,130,255,0.26)'; ctx.shadowBlur = 16;
    ctx.fill(bp.cereb);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(124,186,255,0.42)'; ctx.lineWidth = 1.6; ctx.stroke(bp.cereb);
    ctx.strokeStyle = 'rgba(140,190,255,0.17)'; ctx.lineWidth = 1.1; ctx.stroke(bp.cerebLines);
    ctx.restore();

    // 脑干中线
    ctx.save();
    ctx.strokeStyle = 'rgba(150,200,255,0.09)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(545, 490); ctx.lineTo(545, 712); ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------------ 发光神经元精灵
  _ensureSprites() {
    if (this.sprites) return;
    this.sprites = {};
    for (const r of REGIONS) {
      const S = ORB_SIZE, c = S / 2;
      const cv = document.createElement('canvas');
      cv.width = S; cv.height = S;
      const g = cv.getContext('2d');
      const gr = g.createRadialGradient(c, c, 0, c, c, c);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.10, 'rgba(255,255,255,0.98)');
      gr.addColorStop(0.165, rgba(r.color, 0.88));
      gr.addColorStop(0.25, rgba(r.color, 0.32));
      gr.addColorStop(0.40, rgba(r.color, 0.075));
      gr.addColorStop(0.66, rgba(r.color, 0.018));
      gr.addColorStop(1, rgba(r.color, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, S, S);
      this.sprites[r.id] = cv;
    }
  }

  // ------------------------------------------------------------------ 静态层
  drawStatic() {
    if (!this.cssW || !this.cssH) return;
    const ctx = this.sctx, w = this.cssW, h = this.cssH, dpr = this.dpr, v = this.view;
    const pw = this.staticCanvas.width, ph = this.staticCanvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 深空星尘（屏幕坐标）
    const star = (i) => {
      const sx = (rand01(i * 7349 + 11) * w);
      const sy = (rand01(i * 9187 + 29) * h);
      const a = 0.05 + rand01(i * 3323 + 7) * 0.13;
      ctx.fillStyle = 'rgba(165,205,255,' + a.toFixed(3) + ')';
      ctx.fillRect(sx, sy, 1.4, 1.4);
    };
    for (let i = 0; i < 60; i++) star(i);

    const d = this.data;
    if (d && !d.notReady) this._ensureSprites();

    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.scale(v.s, v.s);

    // 固定轮廓（不参与 3D 旋转）
    this.paintBrain(ctx);

    if (d && !d.notReady) {
      this.paintScene3D(ctx);
    }
    ctx.restore();
    this._staticDirty = false;
  }

  // 3D 场景：投影 → 区域光晕 → 由远及近逐层绘制突触与神经元 → 区域标签
  paintScene3D(ctx) {
    const d = this.data;
    this.projectAll();

    // 区域体积光晕（3D 投影后的位置）
    this.paintRegionGlow3D(ctx);

    // 突触按「深度带 × 类型」分桶
    const linkBands = new Array(DEPTH_BANDS);
    for (let b = 0; b < DEPTH_BANDS; b++) linkBands[b] = new Map();
    for (let i = 0; i < d.links.length; i++) {
      const L = d.links[i];
      const b = this._bandOf(L.pz);
      const key = L.inferred ? 'infer' : (L.cross ? 'cross' : 'r:' + d.nodes[L.s].region);
      let mp = linkBands[b];
      let p = mp.get(key);
      if (!p) { p = new Path2D(); mp.set(key, p); }
      const a = d.nodes[L.s], bb = d.nodes[L.t];
      p.moveTo(a.px, a.py);
      p.quadraticCurveTo(L.pcx, L.pcy, bb.px, bb.py);
    }

    // 神经元按「深度带 × 区域」分桶
    const nodeBands = new Array(DEPTH_BANDS);
    for (let i = 0; i < d.nodes.length; i++) {
      const nd = d.nodes[i];
      const b = this._bandOf(nd.pz);
      let arr = nodeBands[b];
      if (!arr) { arr = []; nodeBands[b] = arr; }
      let lst = arr[nd.regionIndex];
      if (!lst) { lst = []; arr[nd.regionIndex] = lst; }
      lst.push(nd);
    }

    const dim = clamp(this.linkDim == null ? 1 : this.linkDim, 0.2, 2);
    for (let b = 0; b < DEPTH_BANDS; b++) {
      const dp = (b + 0.5) / DEPTH_BANDS;
      const fade = 0.20 + 1.05 * Math.pow(dp, 1.35);

      // ---- 该深度带的突触 ----
      const mp = linkBands[b];
      if (mp.size) {
        const infer = mp.get('infer');
        if (infer) {
          ctx.save();
          ctx.setLineDash([2, 4.5]);
          ctx.strokeStyle = 'rgba(122,172,255,' + (0.20 * dim * fade).toFixed(3) + ')';
          ctx.lineWidth = 0.7;
          ctx.stroke(infer);
          ctx.restore();
        }
        const cross = mp.get('cross');
        if (cross) {
          ctx.strokeStyle = 'rgba(150,190,255,' + (0.15 * dim * fade).toFixed(3) + ')';
          ctx.lineWidth = 0.8;
          ctx.stroke(cross);
        }
        for (const [key, p] of mp) {
          if (key === 'cross' || key === 'infer') continue;
          const rid = key.slice(2);
          const r = REGION_MAP[rid];
          if (!r) continue;
          ctx.strokeStyle = rgba(r.color, Math.min(1, 0.30 * dim * fade));
          ctx.lineWidth = 0.9;
          ctx.stroke(p);
        }
      }

      // ---- 该深度带的发光神经元 ----
      const arr = nodeBands[b];
      if (!arr) continue;
      const alpha = 0.10 + 0.90 * Math.pow(dp, 1.6);
      ctx.save();
      ctx.globalAlpha = alpha;
      for (let ri = 0; ri < arr.length; ri++) {
        const list = arr[ri];
        if (!list) continue;
        const rs = d.regionStats[ri];
        const spr = rs && this.sprites[rs.id];
        if (!spr) continue;
        for (let j = 0; j < list.length; j++) {
          const nd = list[j];
          const pk = nd.pk;
          const R = nd.r * pk * 1.95 + 1.3;
          ctx.drawImage(spr, nd.px - R, nd.py - R, R * 2, R * 2);
        }
      }
      ctx.restore();
    }

    this.paintRegionLabels3D(ctx);
  }

  paintRegionGlow3D(ctx) {
    const d = this.data;
    for (const rs of d.regionStats) {
      if (!rs.count) continue;
      const k = rs.pk || 1;
      const rx = rs.rx * k, ry = rs.ry * k;
      if (rx < 6) continue;
      ctx.save();
      ctx.translate(rs.px, rs.py);
      ctx.rotate(rs.rot || 0);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, rx * 0.10, 0, 0, rx);
      g.addColorStop(0, rgba(rs.color, 0.075));
      g.addColorStop(0.58, rgba(rs.color, 0.025));
      g.addColorStop(1, rgba(rs.color, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, rx * 0.97, 0, TAU);
      ctx.setLineDash([3, 8]);
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = rgba(rs.color, 0.22);
      ctx.stroke();
      ctx.restore();
    }
  }

  paintRegionLabels3D(ctx) {
    if (!this.showLabels) return;
    const d = this.data;
    if (!d || d.notReady) return;
    for (const rs of d.regionStats) {
      if (!rs.count) continue;
      const r = REGION_MAP[rs.id];
      const k = rs.pk || 1;
      const depth = clamp((rs.pz + DEPTH_SPAN * 0.9) / (DEPTH_SPAN * 1.5), 0.45, 1);
      const lx = rs.px + (r.ldx || 0) * k;
      const ly = rs.py + (r.ldy || 0) * k;
      const en1 = String(rs.en || '').split(' ')[0];

      // 椭圆边界上的连接点（从标签指向脑区）
      const ddx = lx - rs.px, ddy = ly - rs.py;
      const ex = ddx / Math.max(1, rs.rx * k), ey = ddy / Math.max(1, rs.ry * k);
      const el = Math.sqrt(ex * ex + ey * ey) || 1;
      const joinX = rs.px + ddx / el;
      const joinY = rs.py + ddy / el;

      ctx.save();
      // 引线 + 锚点
      ctx.strokeStyle = rgba(rs.color, 0.46 * depth);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(joinX, joinY);
      ctx.stroke();
      ctx.fillStyle = rgba(rs.color, 0.9 * depth);
      ctx.beginPath(); ctx.arc(joinX, joinY, 2.0, 0, TAU); ctx.fill();

      // 量文字宽度，画暗底牌（节点再亮也能读清）
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineJoin = 'round';
      ctx.font = '800 13px ' + FONT_ZH;
      try { ctx.letterSpacing = '1.7px'; } catch (e) { /* 旧内核忽略 */ }
      const w1 = ctx.measureText(en1).width;
      ctx.font = '600 9.5px ' + FONT_ZH;
      const subText = rs.name + '  ·  ' + rs.count + ' NODES';
      const w2 = ctx.measureText(subText).width;
      const pw = Math.max(w1, w2) + 20;
      ctx.fillStyle = 'rgba(2,7,15,0.66)';
      if (ctx.roundRect) {
        ctx.beginPath(); ctx.roundRect(lx - pw / 2, ly - 14, pw, 31, 6); ctx.fill();
      } else {
        ctx.fillRect(lx - pw / 2, ly - 14, pw, 31);
      }

      // 主标题：英文大写（参考图风格）
      ctx.font = '800 13px ' + FONT_ZH;
      try { ctx.letterSpacing = '1.7px'; } catch (e) { /* ignore */ }
      ctx.strokeStyle = 'rgba(1,4,10,0.92)';
      ctx.lineWidth = 3.4;
      ctx.strokeText(en1, lx, ly);
      ctx.fillStyle = rgba(rs.color, 0.98 * depth);
      ctx.fillText(en1, lx, ly);

      // 副标题：中文名 · 节点数
      try { ctx.letterSpacing = '0.7px'; } catch (e) { /* ignore */ }
      ctx.font = '600 9.5px ' + FONT_ZH;
      ctx.lineWidth = 3;
      ctx.strokeText(subText, lx, ly + 12);
      ctx.fillStyle = rgba(rs.color, 0.86 * depth);
      ctx.fillText(subText, lx, ly + 12);
      try { ctx.letterSpacing = '0px'; } catch (e) { /* ignore */ }
      ctx.restore();
    }
  }

  // ------------------------------------------------------------------ 动态
  _spawnPulse(preferredLink) {
    const d = this.data;
    if (!d || !d.links.length) return;
    let L = null;
    if (preferredLink != null && d.links[preferredLink]) {
      L = d.links[preferredLink];
    } else if (Math.random() < 0.34 && d.hubs && d.hubs.length) {
      // 枢纽神经元更容易发起冲动
      const hub = d.hubs[Math.floor(Math.random() * Math.min(8, d.hubs.length))];
      if (hub && hub.adj.length) L = d.links[hub.adj[Math.floor(Math.random() * hub.adj.length)]];
    }
    if (!L) L = d.links[Math.floor(Math.random() * d.links.length)];
    if (!L) return;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const start = dir === 1 ? d.nodes[L.s] : d.nodes[L.t];
    this.pulses.push({
      link: L.id, t: 0, dir: dir,
      speed: 120 + Math.random() * 120,
      chain: 0,
      color: start.color || '#8fd0ff',
    });
    if (this.pulses.length > 420) this.pulses.splice(0, 40);
  }

  _burst() {
    const d = this.data;
    if (!d) return;
    const list = d.regionStats.filter(r => r.nodes.length > 2);
    if (!list.length) return;
    const rs = list[Math.floor(Math.random() * list.length)];
    this.regionBurst = { id: rs.id, val: 1 };
    const cnt = Math.min(4, rs.nodes.length);
    for (let i = 0; i < cnt; i++) {
      const nd = rs.nodes[Math.floor(Math.random() * rs.nodes.length)];
      for (const li of nd.adj) {
        if (Math.random() < 0.45) this._spawnPulse(li);
      }
    }
  }

  _hit(targetId, color) {
    const d = this.data;
    const nd = d.nodes[targetId];
    if (!nd) return;
    const cur = this.flash.get(targetId) || 0;
    this.flash.set(targetId, Math.min(1.5, cur + 1));
    if (this.rings.length < 70) {
      const vr = nd.r * nd.pk;
      this.rings.push({
        x: nd.px, y: nd.py, r: vr + 1,
        maxR: vr * 4.5 + 12, alpha: 0.75,
        color: color || nd.color, speed: 34 + vr * 4,
      });
    }
  }

  _updateAnim(dt) {
    const d = this.data;
    if (!d || d.notReady) return;
    this._time += dt;

    if (this.pulseEnabled && d.links.length) {
      this._spawnAcc += dt * this.pulseRate;
      let guard = 0;
      while (this._spawnAcc >= 1 && guard++ < 24) {
        this._spawnAcc -= 1;
        this._spawnPulse();
      }
      this._burstAcc += dt;
      if (this._burstAcc > 5.2) {
        this._burstAcc = 0;
        this._burst();
      }
    }

    // 推进脉冲
    if (this.pulses.length) {
      let w = 0;
      for (let i = 0; i < this.pulses.length; i++) {
        const p = this.pulses[i];
        const L = d.links[p.link];
        if (!L) continue;
        p.t += (p.speed * dt) / L.len;
        if (p.t >= 1) {
          const targetId = p.dir === 1 ? L.t : L.s;
          this._hit(targetId, p.color);
          // 连锁放电（分支）
          const tn = d.nodes[targetId];
          if (p.chain < 3 && tn && tn.adj.length > 1 && Math.random() < 0.4) {
            let pick = tn.adj[Math.floor(Math.random() * tn.adj.length)];
            let g2 = 0;
            while (pick === p.link && g2++ < 4) pick = tn.adj[Math.floor(Math.random() * tn.adj.length)];
            if (pick !== p.link && this.pulses.length < 400) {
              const LL = d.links[pick];
              const startIsS = LL.s === targetId;
              this.pulses.push({
                link: pick, t: 0, dir: startIsS ? 1 : -1,
                speed: p.speed * 1.12, chain: p.chain + 1, color: p.color,
              });
            }
          }
          continue;
        }
        this.pulses[w++] = p;
      }
      this.pulses.length = w;
    }

    // 节点放电衰减
    if (this.flash.size) {
      for (const [id, v] of this.flash) {
        const nv = v - dt * 2.6;
        if (nv <= 0.03) this.flash.delete(id);
        else this.flash.set(id, nv);
      }
    }
    // 涟漪扩散
    if (this.rings.length) {
      let w = 0;
      for (let i = 0; i < this.rings.length; i++) {
        const r = this.rings[i];
        r.r += r.speed * dt;
        r.alpha -= dt * 1.15;
        if (r.r < r.maxR && r.alpha > 0.02) this.rings[w++] = r;
      }
      this.rings.length = w;
    }
    if (this.regionBurst) {
      this.regionBurst.val = Math.max(0, this.regionBurst.val - dt * 1.4);
      if (this.regionBurst.val <= 0) this.regionBurst = null;
    }
  }

  _drawAnim(ctx) {
    const d = this.data;
    if (!d || d.notReady) return;
    const v = this.view;
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.scale(v.s, v.s);

    // 爆发区域光晕（跟随 3D 投影位置）
    if (this.regionBurst) {
      const rs = d.rsMap[this.regionBurst.id];
      if (rs && rs.count) {
        const k = rs.pk || 1;
        const rx = rs.rx * k, ry = rs.ry * k;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(rs.px, rs.py);
        ctx.rotate(rs.rot || 0);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx * 1.05);
        g.addColorStop(0, rgba(rs.color, 0.24 * this.regionBurst.val));
        g.addColorStop(1, rgba(rs.color, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, rx * 1.05, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }

    // 高亮邻接突触（hover 优先）—— source-over：高连接度节点也不会叠加过曝
    const focusId = this.hoverId >= 0 ? this.hoverId : this.selectedId;
    if (focusId >= 0) {
      const nd = d.nodes[focusId];
      if (nd) {
        const k = nd.adj.length;
        const alpha = clamp(0.7 / Math.pow(Math.max(1, k), 0.18), 0.2, 0.62);
        const lim = Math.min(k, 220);
        ctx.lineWidth = k > 200 ? 0.9 : 1.25;
        ctx.strokeStyle = rgba(nd.color, alpha);
        for (let j = 0; j < lim; j++) {
          const L = d.links[nd.adj[j]];
          if (!L) continue;
          const a = d.nodes[L.s], b = d.nodes[L.t];
          ctx.beginPath();
          ctx.moveTo(a.px, a.py);
          ctx.quadraticCurveTo(L.pcx, L.pcy, b.px, b.py);
          ctx.stroke();
        }
      }
    }

    ctx.globalCompositeOperation = 'lighter';

    // 神经脉冲（辉光 + 尾迹 + 白核），位置取 3D 投影后的曲线
    for (let i = 0; i < this.pulses.length; i++) {
      const p = this.pulses[i];
      const L = d.links[p.link];
      if (!L) continue;
      const a = d.nodes[L.s], b = d.nodes[L.t];
      const step = 0.03 * (p.speed / 170);
      for (let k = BG_PULSE_TAIL - 1; k >= 0; k--) {
        const tr = p.t - p.dir * k * step;
        if (tr < 0 || tr > 1) continue;
        const pt = quadPoint(a.px, a.py, L.pcx, L.pcy, b.px, b.py, tr);
        const kk = lerp(a.pk || 1, b.pk || 1, tr);
        if (k === 0) {
          ctx.fillStyle = rgba(p.color, 0.26);
          ctx.beginPath(); ctx.arc(pt.x, pt.y, 7.5 * kk, 0, TAU); ctx.fill();
          ctx.fillStyle = rgba(p.color, 0.62);
          ctx.beginPath(); ctx.arc(pt.x, pt.y, 3.2 * kk, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.96)';
          ctx.beginPath(); ctx.arc(pt.x, pt.y, 1.5 * kk, 0, TAU); ctx.fill();
        } else {
          const fade = 1 - k / BG_PULSE_TAIL;
          ctx.fillStyle = rgba(p.color, 0.34 * fade);
          ctx.beginPath(); ctx.arc(pt.x, pt.y, (2.3 * fade + 0.5) * kk, 0, TAU); ctx.fill();
        }
      }
    }

    // 放电节点闪耀
    for (const [id, val] of this.flash) {
      const nd = d.nodes[id];
      if (!nd) continue;
      const a = Math.min(1, val);
      const vr = nd.r * (nd.pk || 1);
      ctx.fillStyle = rgba(nd.color || '#8fd0ff', 0.16 * a);
      ctx.beginPath(); ctx.arc(nd.px, nd.py, vr * 3.2 + 6, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.20 * a);
      ctx.beginPath(); ctx.arc(nd.px, nd.py, vr * 1.7 + 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba('#ffffff', 0.85 * a);
      ctx.beginPath(); ctx.arc(nd.px, nd.py, vr * 0.7 + 0.8, 0, TAU); ctx.fill();
    }

    // 涟漪
    for (const rg of this.rings) {
      ctx.strokeStyle = rgba(rg.color, Math.max(0, rg.alpha) * 0.8);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, TAU); ctx.stroke();
    }

    // 搜索命中光环
    if (this.searchActive) {
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = 'rgba(255,224,102,0.85)';
      for (const id of this.searchHits) {
        const nd = d.nodes[id];
        if (!nd) continue;
        ctx.beginPath(); ctx.arc(nd.px, nd.py, nd.r * (nd.pk || 1) + 3.5, 0, TAU); ctx.stroke();
      }
      // 仅给最匹配的前若干个节点加文字标签，避免堆叠
      if (this.view.s > 0.55) {
        for (const id of (this._searchLabelIds || [])) {
          const nd = d.nodes[id];
          if (nd) this._label(ctx, nd.title, nd.px, nd.py - nd.r * (nd.pk || 1) - 7, 'rgba(255,232,140,0.96)', 'rgba(8,14,26,0.78)');
        }
      }
    }

    ctx.globalCompositeOperation = 'source-over';

    // 选中节点：旋转瞄准环 + 名称
    if (this.selectedId >= 0) {
      const nd = d.nodes[this.selectedId];
      if (nd) {
        const vr = nd.r * (nd.pk || 1);
        const pulse = 1 + Math.sin(this._time * 4.2) * 0.12;
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(nd.px, nd.py, (vr + 6) * pulse, 0, TAU); ctx.stroke();
        ctx.setLineDash([3, 4]);
        ctx.lineWidth = 1.0;
        ctx.strokeStyle = rgba(nd.color || '#8fd0ff', 0.95);
        ctx.beginPath(); ctx.arc(nd.px, nd.py, (vr + 10.5) * pulse, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        this._label(ctx, nd.title, nd.px, nd.py - vr - 15, 'rgba(240,248,255,0.98)', 'rgba(8,14,26,0.82)', true);
      }
    }
    // 仅悬停（未选中）时显示光圈
    if (this.hoverId >= 0 && this.hoverId !== this.selectedId) {
      const nd = d.nodes[this.hoverId];
      if (nd) {
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(nd.px, nd.py, nd.r * (nd.pk || 1) + 4.5, 0, TAU); ctx.stroke();
      }
    }

    ctx.restore();
  }

  _label(ctx, text, cx, cy, color, bg, bold) {
    let s = String(text || '');
    if (s.length > 18) s = s.slice(0, 17) + '…';
    ctx.save();
    ctx.font = (bold ? '600 ' : '500 ') + '11px ' + FONT_ZH;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(s).width;
    const padX = 5.5, h = 17;
    const x0 = cx - tw / 2 - padX, y0 = cy - h / 2, w = tw + padX * 2;
    ctx.fillStyle = bg;
    if (ctx.roundRect) {
      ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 4); ctx.fill();
    } else {
      ctx.fillRect(x0, y0, w, h);
    }
    ctx.fillStyle = color;
    ctx.fillText(s, cx, cy + 0.5);
    ctx.restore();
  }

  // ------------------------------------------------------------------ 主循环
  _loop(ts) {
    this._raf = requestAnimationFrame(this._loop);
    if (!this._lastTs) this._lastTs = ts;
    let dt = (ts - this._lastTs) / 1000;
    this._lastTs = ts;
    if (dt > 0.1) dt = 0.1;
    if (dt <= 0) dt = 0.016;

    if (this.cssW < 2 || this.cssH < 2) return;

    this._updateAnim(dt);

    const ctx = this.ctx, dpr = this.dpr, w = this.cssW, h = this.cssH;
    // 背景
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!this._bgGrad) {
      const g = ctx.createRadialGradient(
        w * 0.5 * dpr, h * 0.46 * dpr, 30 * dpr,
        w * 0.5 * dpr, h * 0.5 * dpr, Math.max(w, h) * 0.72 * dpr
      );
      g.addColorStop(0, '#081423');
      g.addColorStop(0.55, '#040c18');
      g.addColorStop(1, '#01040a');
      this._bgGrad = g;
    }
    ctx.fillStyle = this._bgGrad;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    if (this._staticDirty) this.drawStatic();
    ctx.drawImage(this.staticCanvas, 0, 0);

    // 动态层（css 像素坐标）
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._drawAnim(ctx);
  }

  setOptions(o) {
    if (!o) return;
    if (o.pulseRate != null) this.pulseRate = clamp(+o.pulseRate || 0, 0, 80);
    if (o.pulseEnabled != null) this.pulseEnabled = !!o.pulseEnabled;
    if (o.showLabels != null) { this.showLabels = !!o.showLabels; this._staticDirty = true; }
    if (o.linkDim != null) { this.linkDim = o.linkDim; this._staticDirty = true; }
  }

  destroy() {
    cancelAnimationFrame(this._raf);
    if (this._ro) this._ro.disconnect();
    const c = this.canvas;
    c.removeEventListener('pointerdown', this._onPointerDown);
    c.removeEventListener('pointermove', this._onPointerMove);
    c.removeEventListener('pointerup', this._onPointerUp);
    c.removeEventListener('pointercancel', this._onPointerUp);
    c.removeEventListener('pointerleave', this._onPointerLeave);
    c.removeEventListener('wheel', this._onWheel);
    c.removeEventListener('dblclick', this._onDblClick);
    c.removeEventListener('contextmenu', this._onContextMenu);
    if (c.parentElement) c.parentElement.removeChild(c);
    this.pulses.length = 0; this.rings.length = 0; this.flash.clear();
  }
}
