// ============================================================================
// 05_utils.js  —  通用工具
// ============================================================================
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
function rand01(seed) {
  // xorshift32 确定性随机
  let x = seed >>> 0 || 1;
  x ^= x << 13; x >>>= 0;
  x ^= x >> 17;
  x ^= x << 5; x >>>= 0;
  return (x >>> 0) / 4294967296;
}
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function rgba(hex, a) {
  const c = hexToRgb(hex);
  return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
}
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function fmtNum(n) {
  if (n == null || isNaN(n)) return '—';
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, t('num.sep'));
}
// 小数（如平均连接 3.2）按当前语言的小数点显示
function fmtDec(n) {
  if (n == null || isNaN(n)) return '—';
  return String(n).replace('.', t('num.dec'));
}
function timeAgo(ts) {
  if (!ts) return '—';
  const d = Date.now() - ts;
  if (d < 60000) return t('time.now');
  if (d < 3600000) return t('time.min', { n: Math.floor(d / 60000) });
  if (d < 86400000) return t('time.hour', { n: Math.floor(d / 3600000) });
  if (d < 86400000 * 30) return t('time.day', { n: Math.floor(d / 86400000) });
  const dt = new Date(ts);
  const y = dt.getFullYear(), m = String(dt.getMonth() + 1).padStart(2, '0'), day = String(dt.getDate()).padStart(2, '0');
  return t('date.order') === 'dmy' ? day + '/' + m + '/' + y : y + '-' + m + '-' + day;
}
function countWords(text) {
  if (!text) return 0;
  const cjk = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
  // 含带重音的拉丁字母（é è ç œ …），否则 “préfrontal” 会被拆成两个词
  const latin = (text.match(/[A-Za-z0-9_\u00C0-\u024F]+/g) || []).length;
  return cjk + latin;
}
// 椭圆内向日葵螺旋取点（黄金角）
function spiralPoint(i, n, rx, ry, rot, cx, cy, seed) {
  const golden = 2.399963229728653;
  const rr = Math.sqrt((i + 0.5) / Math.max(1, n));
  const jitter = (rand01(seed + i * 7919) - 0.5) * 0.16;
  const th = i * golden + (seed % 360) * 0.01745 + jitter;
  const lx = Math.cos(th) * (rx * 0.94) * rr;
  const ly = Math.sin(th) * (ry * 0.94) * rr;
  const c = Math.cos(rot), s = Math.sin(rot);
  return { x: cx + lx * c - ly * s, y: cy + lx * s + ly * c };
}
// 三次不，二次贝塞尔取点
function quadPoint(x0, y0, cx, cy, x1, y1, t) {
  const mt = 1 - t;
  return { x: mt * mt * x0 + 2 * mt * t * cx + t * t * x1, y: mt * mt * y0 + 2 * mt * t * cy + t * t * y1 };
}
