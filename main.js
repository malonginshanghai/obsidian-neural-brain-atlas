// ============================================================================
// 00_prelude.js  —  依赖导入
// ============================================================================
const obsidian = require('obsidian');
const { Plugin, ItemView, Setting, PluginSettingTab, Notice } = obsidian;

const VIEW_TYPE_BRAIN = 'neural-brain-graph-view';
const TAU = Math.PI * 2;

const DEFAULT_SETTINGS = {
  pulseRate: 14,        // 每秒新增脉冲数
  pulseEnabled: true,   // 神经放电开关
  showLabels: true,     // 显示脑区标签
  inferLinks: true,     // 同标签知识点的共激活弱连接
  linkDim: 1,           // 连线亮度系数
  excludedFolders: '',  // 排除的文件夹（每行一个）
  maxNodes: 4000,       // 最大渲染节点数（性能保护）
  language: 'auto',     // 界面语言：auto | zh | en | ja | ko | es | fr | de | ru
  theme: 'abyss',       // 配色方案：abyss | aurora | nebula | ember | crimson | ice
};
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
function rgba(c, a) {
  if (Array.isArray(c)) return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  const rgb = hexToRgb(c);
  return 'rgba(' + rgb.r + ',' + rgb.g + ',' + rgb.b + ',' + a + ')';
}
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function fmtNum(n) {
  if (n == null || isNaN(n)) return '—';
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
function timeAgo(ts) {
  if (!ts) return '—';
  const d = Date.now() - ts;
  if (d < 60000) return t('time.justNow');
  if (d < 3600000) return t('time.minAgo', { n: Math.floor(d / 60000) });
  if (d < 86400000) return t('time.hourAgo', { n: Math.floor(d / 3600000) });
  if (d < 86400000 * 30) return t('time.dayAgo', { n: Math.floor(d / 86400000) });
  const dt = new Date(ts);
  return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
}
function countWords(text) {
  if (!text) return 0;
  const cjk = (text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g) || []).length;
  const latin = (text.match(/[A-Za-z0-9_]+/g) || []).length;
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
// ============================================================================
// 10_regions.js  —  脑功能区定义 + 知识→脑区映射
// 世界坐标系：1000 x 760（侧视图，左侧为前额叶）
// ============================================================================

const REGIONS = [
  {
    id: 'prefrontal',
    ldx: -98, ldy: -86,
    name: '前额叶',
    en: 'PREFRONTAL CORTEX',
    role: '决策 · 规划 · 执行控制',
    desc: '大脑的“总指挥部”，负责目标规划、决策判断与自我管理。收纳任务复盘、经营计划、制度流程与工作方法类知识。',
    color: '#7c9cff',
    cx: 268, cy: 300, rx: 104, ry: 94, rot: -0.18,
    keywords: ['任务推进与复盘', '工作方法与学习', '会议与决策', '经营计划与预算', '法务与合同', '清单', '审批', '审批流程', '审批流', '权限矩阵', '招聘与绩效', '计划', '预算', '复盘', '决策', '战略', '规划', '目标', '制度', '流程', '方案', '总结', '报告', '安排'],
  },
  {
    id: 'motor',
    ldx: -26, ldy: -112,
    name: '运动皮层',
    en: 'MOTOR CORTEX',
    role: '执行 · 自动化 · 开发',
    desc: '把计划转化为动作。收纳 RPA、自动化流程、脚本开发、Agent 技能与大模型接入等“让事情动起来”的知识。',
    color: '#ffb454',
    cx: 392, cy: 170, rx: 88, ry: 62, rot: -0.36,
    keywords: ['自动化与效率', 'RPA与浏览器自动化', 'RPA', 'WorkBuddy自动化与签到', '定时任务与调度', '自动化报告', '自动化', '开发与工程', 'Web前端与页面', '后端与接口服务', 'Agent与技能开发', '模型接入与API调用', 'AI与大模型', '爬虫与数据采集', '脚本', '技能', '工作流', '定时任务', '接口', 'API', '代码', '插件', '部署脚本', ['产品与研发', 14]],
  },
  {
    id: 'parietal',
    ldx: 44, ldy: -136,
    name: '顶叶',
    en: 'PARIETAL LOBE',
    role: '数据 · 分析 · 商业',
    desc: '负责空间感知与多源信息整合。收纳 BI 报表、数据分析、供应链、商品定价、ERP 与企业系统等业务知识。',
    color: '#4fd1c5',
    cx: 556, cy: 205, rx: 96, ry: 78, rot: 0.12,
    keywords: ['数据与BI', 'BI报表与看板', '数据分析与洞察', '商品与定价', '电商运营', '供应链与业务', '库存与仓储', '采购与供应商', '物流与快递', 'CRM与客户管理', '金蝶ERP', 'Excel与表格处理', '业务后台与中台', '企业系统', '数据库与SQL', '结构化数据', '数据分析', '报表', '看板', '供应链', '库存', '采购', '物流', '财务', '销售', '对账', '统计', '表格', '订单', '中台', 'BI', 'ERP', 'SQL'],
  },
  {
    id: 'temporal',
    ldx: -124, ldy: 58,
    name: '颞叶',
    en: 'TEMPORAL LOBE',
    role: '语言 · 学习 · 沟通',
    desc: '语言理解与记忆的中枢。收纳营销文案、企业微信协同、学习培训、知识库同步与提示词调优类知识。',
    color: '#b388ff',
    cx: 452, cy: 410, rx: 98, ry: 68, rot: 0.06,
    keywords: ['营销与内容', '文案与创意', '文案整理', '企业微信与协同办公', ['企业微信', 5], ['企业微信OA', 6], '学习与培训', '教育与升学', '知识库与笔记同步', '提示词与对话调优', ['在线文档', 7], ['在线表格', 7], '文案', '写作', '内容', '培训', '学习', '教育', '笔记', '知识库', '对话', '纪要', '公众号', '营销', '协同', '文案'],
  },
  {
    id: 'occipital',
    ldx: 86, ldy: -102,
    name: '枕叶',
    en: 'OCCIPITAL LOBE',
    role: '视觉 · 设计 · 影像',
    desc: '视觉皮层，处理图像与形态。收纳 AI 图像视频、品牌 Logo 设计、幻灯片美化等视觉类知识。',
    color: '#ff7eb6',
    cx: 748, cy: 296, rx: 72, ry: 86, rot: 0.14,
    keywords: [['AI图像与视频', 14], ['演示文稿与文档排版', 14], ['视频与短片制作', 14], 'Logo设计', '品牌设计', '视觉', '设计', '图片', '图像', '幻灯片', 'PPT', 'ppt', '视频', '海报', '美化', '封面', '配色', '排版', '演示文稿'],
  },
  {
    id: 'limbic',
    ldx: 124, ldy: 36,
    name: '边缘系统',
    en: 'LIMBIC SYSTEM',
    role: '情绪 · 动机 · 记忆',
    desc: '情绪与长期记忆的所在地（含海马体）。收纳投资理财、生活旅行、健康运动与兴趣类知识。',
    color: '#ffd166',
    cx: 532, cy: 312, rx: 60, ry: 54, rot: 0.0,
    keywords: ['生活与兴趣', '旅行与出行', '健康与医疗', '投资与理财', '乒乓球与器材', '美食', '情绪', '运动', '家庭', '健康', '旅行', '理财', '投资', '股票', '基金', '数字货币', '交易', '游戏', '电影', '音乐', '婴儿', '育儿', '做饭', '菜谱'],
  },
  {
    id: 'cerebellum',
    ldx: 112, ldy: -14,
    name: '小脑',
    en: 'CEREBELLUM',
    role: '协调 · 运维 · 基础设施',
    desc: '维持系统平衡与精细协调。收纳基础设施运维、网络连通、安全渗透、NAS 存储与服务器巡检类知识。',
    color: '#6ee7a8',
    cx: 722, cy: 508, rx: 92, ry: 60, rot: 0.0,
    keywords: ['基础设施与运维', '网络与连通性', '安全与渗透测试', '账号凭据与授权', 'NAS与存储', '系统部署与环境', '服务器硬件巡检', '服务器巡检', 'iDRAC', 'Dell', '硬件监控', '运维', '网络故障', '飞书', 'GEO监测', '蝉妈妈', '安全', '服务器', '网络', '监控', '巡检', '防火墙', '密码', '凭据', '授权', '账号', 'NAS', '群晖', '虚拟机', '数据库维护'],
  },
  {
    id: 'brainstem',
    ldx: 98, ldy: 46,
    name: '脑干',
    en: 'BRAINSTEM',
    role: '基础 · 索引 · 未分类',
    desc: '生命中枢，连接大脑与身体。收纳索引、归档、目录与暂未归类的原始资料。',
    color: '#8c9dc0',
    cx: 548, cy: 608, rx: 46, ry: 78, rot: 0.0,
    keywords: ['其他杂项', '归档', '索引', '目录', '杂项', '待整理', '收件箱', '未分类', '总览'],
  },
];

// 来源/格式类标签：不参与脑区打分，避免干扰分类
const CLASSIFY_IGNORE_TAGS = new Set([
  '本地文件', 'MOC', '目录', 'Codex', 'WorkBuddy', 'Harness', '企微', 'txt', 'xlsx', 'xls', 'docx', 'pptx', 'ppt',
  'pdf', 'md', 'rtf', 'html', '无扩展名', '主题页', '索引', '最近查看', '最近浏览', '最近', '图片', '素材归档',
  'QClaw迁移', 'dsh', 'QA工作流', 'NPDI', 'GEO推广', 'Ardot', 'API解析', '...',
]);

// 展示时也隐藏的纯来源/格式标签
const DISPLAY_HIDE_TAGS = new Set([
  '本地文件', 'MOC', '目录', 'Codex', 'WorkBuddy', 'Harness', '企微', 'txt', 'xlsx', 'xls', 'docx', 'pptx', 'ppt',
  'pdf', 'md', 'rtf', 'html', '无扩展名', '主题页',
]);

const REGION_MAP = {};
REGIONS.forEach((r, i) => { r.index = i; r.rgb = hexToRgb(r.color); REGION_MAP[r.id] = r; });

/**
 * 根据标签 / 标题 / 路径判断笔记所属脑区
 * @returns {{region:string, secondary:string|null, scores:Object}}
 */
function classifyNote(tags, title, path) {
  const cleanTags = [];
  if (Array.isArray(tags)) {
    for (const raw of tags) {
      const t = String(raw == null ? '' : raw).replace(/^#/, '').trim();
      if (t && !CLASSIFY_IGNORE_TAGS.has(t)) cleanTags.push(t.toLowerCase());
    }
  }
  const tp = (String(title || '') + ' ' + String(path || '')).toLowerCase();
  const scores = {};
  let best = null, bestScore = 0;
  for (const r of REGIONS) {
    // 每个区域得分 = 最强标签权重 + 其余命中标签的微弱加成（避免“标签多就赢”）
    let maxW = 0, extra = 0;
    for (const kwEntry of r.keywords) {
      const kwRaw = Array.isArray(kwEntry) ? kwEntry[0] : kwEntry;
      const kwW = Array.isArray(kwEntry) ? kwEntry[1] : 12;
      const kw = kwRaw.toLowerCase();
      let hitW = 0;
      for (const t of cleanTags) {
        if (t === kw) { hitW = kwW; break; }
      }
      if (!hitW) {
        for (const t of cleanTags) {
          if (t.length >= 2 && t.includes(kw)) { hitW = Math.max(3, Math.round(kwW / 2)); break; }
        }
      }
      if (hitW) {
        if (hitW > maxW) { extra += maxW * 0.06; maxW = hitW; }
        else extra += hitW * 0.06;
      }
    }
    // 标题/路径弱信号：最多 +1.5
    let tpBonus = 0, tpCount = 0;
    for (const kwEntry of r.keywords) {
      if (tpCount >= 2) break;
      const kwRaw = Array.isArray(kwEntry) ? kwEntry[0] : kwEntry;
      if (kwRaw.length < 2) continue;
      if (tp.indexOf(kwRaw.toLowerCase()) !== -1) { tpBonus += 0.75; tpCount++; }
    }
    let s = maxW ? maxW + extra + tpBonus * 0.5 : tpBonus;
    if (s <= 0) continue;
    s = Math.round(s * 100) / 100;
    scores[r.id] = s;
    if (s > bestScore) { bestScore = s; best = r.id; }
  }
  if (!best || bestScore < 0.75) best = 'brainstem';
  let secondary = null, secondScore = 0;
  for (const id in scores) {
    if (id === best) continue;
    if (scores[id] > secondScore) { secondScore = scores[id]; secondary = id; }
  }
  if (secondScore < 6) secondary = null;
  return { region: best, secondary: secondary, scores: scores };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { REGIONS: REGIONS, classifyNote: classifyNote, CLASSIFY_IGNORE_TAGS: CLASSIFY_IGNORE_TAGS, DISPLAY_HIDE_TAGS: DISPLAY_HIDE_TAGS };
}
// ============================================================================
// 12_theme.js  —  配色方案（界面 CSS 变量 + 3D 神经元画布调色板）
//   · 7 套主题：abyss 深空蓝（默认）/ aurora 极光青 / nebula 星云紫 /
//               ember 熔岩琥珀 / crimson 赤焰红 / ice 极地冰青 / newyear2027 新年限定
//   · 切换主题时：更新 REGIONS 逐区颜色 + 重绘界面面板 + 重绘画布精灵/背景
// ============================================================================

const THEMES = [
  {
    id: 'abyss',
    regions: {
      prefrontal: '#7c9cff', motor: '#ffb454', parietal: '#4fd1c5', temporal: '#b388ff',
      occipital: '#ff7eb6', limbic: '#ffd166', cerebellum: '#6ee7a8', brainstem: '#8c9dc0',
    },
    canvas: {
      bg: ['#081423', '#040c18', '#01040a'],
      shell: [120, 176, 255], fill: [10, 26, 52], ribBack: [105, 160, 250], ribFront: [132, 186, 255],
      eq: [140, 198, 255], glow: [70, 150, 255], star: [165, 205, 255],
      infer: [122, 172, 255], cross: [150, 190, 255],
      plate: [2, 7, 15], plateStroke: [1, 4, 10],
      highlight: [255, 224, 102], highlightText: [255, 232, 140],
      title: [240, 248, 255], titleBg: [8, 14, 26],
    },
  },
  {
    id: 'aurora',
    regions: {
      prefrontal: '#58d8c0', motor: '#ffc46b', parietal: '#62b8ff', temporal: '#b48cff',
      occipital: '#ff8fb0', limbic: '#ffe07a', cerebellum: '#8ce88f', brainstem: '#8fb3ad',
    },
    canvas: {
      bg: ['#061b19', '#031110', '#010807'],
      shell: [90, 225, 195], fill: [8, 34, 33], ribBack: [70, 190, 165], ribFront: [120, 240, 210],
      eq: [160, 255, 225], glow: [40, 210, 175], star: [175, 240, 225],
      infer: [90, 210, 180], cross: [130, 230, 205],
      plate: [2, 14, 13], plateStroke: [1, 8, 7],
      highlight: [255, 232, 130], highlightText: [255, 242, 170],
      title: [240, 255, 250], titleBg: [4, 20, 18],
    },
  },
  {
    id: 'nebula',
    regions: {
      prefrontal: '#9d8cff', motor: '#ff9f6e', parietal: '#4fd8e8', temporal: '#e08cff',
      occipital: '#ff7ec2', limbic: '#ffd166', cerebellum: '#6ee7a8', brainstem: '#a99bc8',
    },
    canvas: {
      bg: ['#160d2c', '#0c0719', '#04020c'],
      shell: [170, 140, 255], fill: [24, 14, 48], ribBack: [135, 105, 230], ribFront: [195, 165, 255],
      eq: [214, 180, 255], glow: [150, 95, 255], star: [210, 190, 255],
      infer: [160, 125, 245], cross: [190, 160, 255],
      plate: [10, 6, 20], plateStroke: [5, 3, 12],
      highlight: [255, 216, 120], highlightText: [255, 232, 160],
      title: [246, 240, 255], titleBg: [16, 10, 32],
    },
  },
  {
    id: 'ember',
    regions: {
      prefrontal: '#ffb86b', motor: '#ff7a59', parietal: '#ffd166', temporal: '#c9a0ff',
      occipital: '#ff8fa3', limbic: '#f6e27a', cerebellum: '#8fd694', brainstem: '#c9a487',
    },
    canvas: {
      bg: ['#1c1006', '#110903', '#080301'],
      shell: [255, 170, 85], fill: [44, 22, 9], ribBack: [200, 125, 55], ribFront: [255, 200, 125],
      eq: [255, 205, 130], glow: [255, 140, 45], star: [255, 225, 190],
      infer: [235, 165, 95], cross: [255, 195, 130],
      plate: [20, 11, 5], plateStroke: [10, 5, 2],
      highlight: [255, 235, 150], highlightText: [255, 245, 185],
      title: [255, 248, 238], titleBg: [24, 13, 6],
    },
  },
  {
    id: 'crimson',
    regions: {
      prefrontal: '#ff8fa3', motor: '#ffb454', parietal: '#ff6b81', temporal: '#d99cff',
      occipital: '#ff7eb6', limbic: '#ffd166', cerebellum: '#6ee7a8', brainstem: '#c9a0a8',
    },
    canvas: {
      bg: ['#1a0810', '#0f0509', '#070205'],
      shell: [255, 115, 140], fill: [42, 12, 22], ribBack: [200, 80, 105], ribFront: [255, 160, 180],
      eq: [255, 165, 185], glow: [255, 70, 100], star: [255, 200, 215],
      infer: [230, 110, 135], cross: [255, 155, 175],
      plate: [20, 6, 11], plateStroke: [10, 3, 5],
      highlight: [255, 225, 145], highlightText: [255, 238, 175],
      title: [255, 242, 246], titleBg: [24, 7, 13],
    },
  },
  {
    id: 'ice',
    regions: {
      prefrontal: '#8fd8ff', motor: '#ffc98a', parietal: '#7ff0dd', temporal: '#b6a8ff',
      occipital: '#ff9fc8', limbic: '#ffe08a', cerebellum: '#7ef0b0', brainstem: '#9fb6c4',
    },
    canvas: {
      bg: ['#0d1c26', '#07131b', '#03090e'],
      shell: [140, 215, 245], fill: [12, 34, 48], ribBack: [105, 175, 210], ribFront: [175, 230, 255],
      eq: [205, 240, 255], glow: [90, 195, 240], star: [215, 240, 255],
      infer: [125, 195, 225], cross: [165, 220, 245],
      plate: [4, 16, 22], plateStroke: [2, 8, 12],
      highlight: [255, 230, 130], highlightText: [255, 242, 170],
      title: [240, 252, 255], titleBg: [8, 22, 30],
    },
  },
  {
    // 2027 新年限定：中国红 + 鎏金，画布带烟花与金粉装饰
    id: 'newyear2027',
    festive: true,
    regions: {
      prefrontal: '#ffd166', motor: '#ff6b5e', parietal: '#ffb347', temporal: '#ff8fab',
      occipital: '#ff4d6d', limbic: '#ffe08a', cerebellum: '#7ee0b8', brainstem: '#e8c9a0',
    },
    canvas: {
      bg: ['#2e0a0d', '#190508', '#0a0203'],
      shell: [255, 200, 110], fill: [64, 18, 16], ribBack: [200, 120, 55], ribFront: [255, 220, 140],
      eq: [255, 236, 190], glow: [255, 160, 60], star: [255, 230, 180],
      infer: [235, 165, 95], cross: [255, 200, 130],
      plate: [24, 6, 8], plateStroke: [12, 3, 4],
      highlight: [255, 225, 130], highlightText: [255, 245, 200],
      title: [255, 248, 236], titleBg: [30, 8, 10],
      fw: [[255, 214, 120], [255, 118, 96], [255, 240, 200], [255, 170, 95], [255, 150, 180]],
    },
  },
];

const DEFAULT_THEME = 'abyss';
const THEME_IDS = THEMES.map(function (th) { return th.id; });
const THEME_MAP = {};
THEMES.forEach(function (th) { THEME_MAP[th.id] = th; });

function themeById(id) {
  return THEME_MAP[id] || THEME_MAP[DEFAULT_THEME];
}

// 将主题的区域调色板写入 REGIONS（保留原始默认色，供缺省回退）
function applyThemeRegions(theme) {
  const th = typeof theme === 'string' ? themeById(theme) : (theme || themeById(DEFAULT_THEME));
  for (const r of REGIONS) {
    if (!r._baseColor) r._baseColor = r.color;
    r.color = (th.regions && th.regions[r.id]) || r._baseColor;
  }
  return th;
}

// 原地刷新已有图谱数据中的颜色（切主题无需重建图谱结构）
function recolorBrainData(data, theme) {
  if (!data || data.notReady) return;
  const th = typeof theme === 'string' ? themeById(theme) : (theme || themeById(DEFAULT_THEME));
  const pick = function (id) { return (th.regions && th.regions[id]) || null; };
  if (Array.isArray(data.regionStats)) {
    for (const rs of data.regionStats) {
      const c = pick(rs.id);
      if (c) rs.color = c;
    }
  }
  if (Array.isArray(data.nodes)) {
    for (const n of data.nodes) {
      const c = pick(n.region);
      if (c) n.color = c;
    }
  }
  if (Array.isArray(data.links)) {
    for (const L of data.links) {
      const a = data.nodes[L.s];
      if (a && a.color) L.color = a.color;
    }
  }
}
// ============================================================================
// 15_i18n.js  —  界面多语言（简体中文 / English / 日本語 / 한국어 / Español / Français / Deutsch / Русский）
//   设置里可选界面语言（或自动跟随 Obsidian），切换后立即重绘所有面板与画布标签。
// ============================================================================
const SUPPORTED_LOCALES = ['zh', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'ru'];
const LOCALE_NAMES = {
  zh: '简体中文', en: 'English', ja: '日本語', ko: '한국어',
  es: 'Español', fr: 'Français', de: 'Deutsch', ru: 'Русский',
};

const I18N = {
  // ------------------------------------------------------------------ 简体中文
  zh: {
    'view.title': '神经脑图谱',
    'top.brand': '神经脑图谱',
    'ribbon.open': '打开神经脑图谱',
    'cmd.open': '打开神经脑图谱',
    'cmd.rescan': '重新扫描并重建神经脑图谱',
    'notice.rescanned': '神经脑图谱：已重新扫描知识库',
    'notice.fileNotFound': '未找到笔记文件：{path}',

    'settings.title': '神经脑图谱 · 设置',
    'settings.language.name': '界面语言',
    'settings.language.desc': '选择插件界面语言，切换后立即生效',
    'settings.language.auto': '自动（跟随 Obsidian）',
    'settings.theme.name': '配色方案',
    'settings.theme.desc': '选择界面与 3D 神经图谱的配色主题，切换后立即生效',
    'theme.abyss': '深空蓝',
    'theme.aurora': '极光青',
    'theme.nebula': '星云紫',
    'theme.ember': '熔岩琥珀',
    'theme.crimson': '赤焰红',
    'theme.ice': '极地冰青',
    'theme.newyear2027': '2027 新年',
    'festive.greeting': '2027 新年快乐',
    'top.themeTitle': '切换配色方案（当前：{name}）',
    'notice.theme': '配色方案已切换：{name}',
    'settings.pulseRate.name': '神经放电速度',
    'settings.pulseRate.desc': '每秒新生成的神经冲动数量（0 - 40）',
    'settings.pulseEnabled.name': '启用神经放电',
    'settings.pulseEnabled.desc': '关闭后画布静止，仅显示静态神经图谱',
    'settings.showLabels.name': '显示脑区名称',
    'settings.showLabels.desc': '在 3D 画布上标注各功能脑区（前额叶 / 顶叶 / 颞叶 / 枕叶 / 小脑 / 脑干 / 运动皮层 / 边缘系统）',
    'settings.inferLinks.name': '同标签共激活突触',
    'settings.inferLinks.desc': '为同一标签下的知识点自动建立弱连接（每个知识点最多 3 条），让没有被 wikilink 连接的知识点也融入神经网络',
    'settings.linkDim.name': '突触连线亮度',
    'settings.linkDim.desc': '0.2 很淡 · 1 标准 · 2 明亮',
    'settings.excludedFolders.name': '排除文件夹',
    'settings.excludedFolders.desc': '不参与图谱的文件夹路径前缀，多个用英文逗号分隔（如：Templates, 归档）',
    'settings.excludedFolders.placeholder': 'Templates, 归档',
    'settings.autoOpen.name': '启动时自动打开',
    'settings.autoOpen.desc': '打开 Obsidian 后自动在新标签页呈现神经脑图谱',
    'settings.rescan.name': '重新扫描知识库',
    'settings.rescan.desc': '立即按最新笔记重建大脑神经图谱',
    'settings.rescan.button': '重新扫描',

    'top.searchPlaceholder': '搜索知识点 / 标签…',
    'top.fit': '全览',
    'top.fitTitle': '重置 3D 视角并全览',
    'top.pulse': '放电',
    'top.pulseTitle': '神经放电开关',
    'top.rescan': '重扫',
    'top.rescanTitle': '重新扫描知识库',
    'stage.hint': '拖拽旋转 3D 视角 · Shift+拖拽平移 · 滚轮缩放 · 单击选中 · 双击打开',
    'search.matches': '{n} 个匹配',
    'search.noMatch': '无匹配',
    'indexing.title': '正在索引知识库…',
    'indexing.footnote': '等待 Obsidian 解析链接关系',

    'left.overview': '知识库总览',
    'left.notes': '知识点',
    'left.synapses': '突触连接',
    'left.tags': '知识标签',
    'left.avgDeg': '平均连接',
    'left.isolated': '孤立神经元',
    'left.coverage': '连接覆盖率',
    'left.footnote1': '双链覆盖率 {coverage}% · 近 7 天更新 {recent7} 篇',
    'left.footnote2': '显性双链 {real} · 同标共激活 {inferred}',
    'left.realtime': '实时神经活动',
    'left.pulseRate': '放电脉冲',
    'left.pulseRateValue': '{n} 次/秒',
    'left.pulseRatePaused': '已暂停',
    'left.activeNeurons': '活跃神经元',
    'left.pulsesInTransit': '传导中冲动',
    'left.regionsActive': '脑区激活',
    'left.regions': '脑区功能区',
    'left.regionsCount': '{n} 个脑区',
    'left.topTags': '高频知识标签',
    'left.searchTag': '搜索该标签',

    'right.topHubs': '核心枢纽',
    'right.recent': '最近进化',
    'right.topology': '网络拓扑',
    'right.realLinks': '显性突触（wikilink）',
    'right.inferredLinks': '共激活突触（同标签）',
    'right.internal': '脑内突触（同区）',
    'right.cross': '跨区神经投射',
    'right.avgDegree': '突触 / 神经元',
    'right.maxHub': '最大枢纽连接度',
    'right.isolatedPct': '孤立神经元占比',
    'right.guide': '操作指南',
    'guide.drag': '拖拽 —— 旋转 3D 大脑与神经元云',
    'guide.clickNeuron': '单击 神经元 —— 查看详情、高亮它的突触',
    'guide.dblClick': '双击 神经元 —— 直接打开对应笔记',
    'guide.region': '单击 左侧脑区 —— 查看该功能区画像',
    'guide.controls': '拖拽 —— 旋转 3D 视角；Shift+拖拽 平移；滚轮 缩放',
    'guide.search': '搜索 —— 高亮匹配的知识点',

    'right.back': '← 全览',
    'right.out': '出链',
    'right.in': '入链',
    'right.total': '总突触',
    'right.words': '字数',
    'right.role': '功能定位 · {role}',
    'right.coSecondary': '协同脑区：{name}',
    'right.lastModified': '最后修改 {time}',
    'right.openNote': '打开笔记',
    'right.focus': '居中聚焦',
    'right.outLinks': '传出突触',
    'right.inLinks': '传入突触',
    'right.inferLinks': '共激活突触',
    'right.emptyOut': '该神经元尚未向外传导',
    'right.emptyIn': '尚未被其他神经元引用',
    'right.emptyInfer': '无同标签共激活连接',
    'right.regionTopTags': '区域高频标签',
    'right.regionTopNodes': '区域代表神经元',
    'right.emptyRegion': '该区域暂无知识点',
    'right.points': '知识点',
    'right.internalSynapses': '内部突触',
    'right.crossProjections': '跨区投射',
    'right.avgLinks': '平均连接',

    'tooltip.synapses': '{n} 个突触',
    'tooltip.isolated': '（孤立）',
    'canvas.nodes': '节点',
    'time.justNow': '刚刚',
    'time.minAgo': '{n} 分钟前',
    'time.hourAgo': '{n} 小时前',
    'time.dayAgo': '{n} 天前',

    regions: {
      prefrontal: { name: '前额叶', role: '决策 · 规划 · 执行控制', desc: '大脑的“总指挥部”，负责目标规划、决策判断与自我管理。收纳任务复盘、经营计划、制度流程与工作方法类知识。' },
      motor: { name: '运动皮层', role: '执行 · 自动化 · 开发', desc: '把计划转化为动作。收纳 RPA、自动化流程、脚本开发、Agent 技能与大模型接入等“让事情动起来”的知识。' },
      parietal: { name: '顶叶', role: '数据 · 分析 · 商业', desc: '负责空间感知与多源信息整合。收纳 BI 报表、数据分析、供应链、商品定价、ERP 与企业系统等业务知识。' },
      temporal: { name: '颞叶', role: '语言 · 学习 · 沟通', desc: '语言理解与记忆的中枢。收纳营销文案、企业微信协同、学习培训、知识库同步与提示词调优类知识。' },
      occipital: { name: '枕叶', role: '视觉 · 设计 · 影像', desc: '视觉皮层，处理图像与形态。收纳 AI 图像视频、品牌 Logo 设计、幻灯片美化等视觉类知识。' },
      limbic: { name: '边缘系统', role: '情绪 · 动机 · 记忆', desc: '情绪与长期记忆的所在地（含海马体）。收纳投资理财、生活旅行、健康运动与兴趣类知识。' },
      cerebellum: { name: '小脑', role: '协调 · 运维 · 基础设施', desc: '维持系统平衡与精细协调。收纳基础设施运维、网络连通、安全渗透、NAS 存储与服务器巡检类知识。' },
      brainstem: { name: '脑干', role: '基础 · 索引 · 未分类', desc: '生命中枢，连接大脑与身体。收纳索引、归档、目录与暂未归类的原始资料。' },
    },
  },

  // ------------------------------------------------------------------ English
  en: {
    'view.title': 'Neural Brain Atlas',
    'top.brand': 'Neural Brain Atlas',
    'ribbon.open': 'Open Neural Brain Atlas',
    'cmd.open': 'Open Neural Brain Atlas',
    'cmd.rescan': 'Rescan vault and rebuild Neural Brain Atlas',
    'notice.rescanned': 'Neural Brain Atlas: vault rescanned',
    'notice.fileNotFound': 'Note file not found: {path}',

    'settings.title': 'Neural Brain Atlas · Settings',
    'settings.language.name': 'Interface language',
    'settings.language.desc': 'Choose the plugin UI language; changes apply immediately',
    'settings.language.auto': 'Auto (follow Obsidian)',
    'settings.theme.name': 'Color theme',
    'settings.theme.desc': 'Choose the color palette for the interface and the 3D neural map; changes apply immediately',
    'theme.abyss': 'Deep Space Blue',
    'theme.aurora': 'Aurora Teal',
    'theme.nebula': 'Nebula Violet',
    'theme.ember': 'Ember Amber',
    'theme.crimson': 'Crimson Flare',
    'theme.ice': 'Glacier Ice',
    'theme.newyear2027': 'New Year 2027',
    'festive.greeting': 'Happy New Year 2027',
    'top.themeTitle': 'Switch color theme (current: {name})',
    'notice.theme': 'Color theme switched: {name}',
    'settings.pulseRate.name': 'Firing rate',
    'settings.pulseRate.desc': 'Number of new neural impulses generated per second (0–40)',
    'settings.pulseEnabled.name': 'Enable firing animation',
    'settings.pulseEnabled.desc': 'When off, the canvas stays still and shows only the static neural map',
    'settings.showLabels.name': 'Show region labels',
    'settings.showLabels.desc': 'Label each functional brain region on the 3D canvas (Prefrontal / Parietal / Temporal / Occipital / Cerebellum / Brainstem / Motor / Limbic)',
    'settings.inferLinks.name': 'Tag co-activation synapses',
    'settings.inferLinks.desc': 'Auto-link notes sharing a tag (up to 3 per note) so notes without wikilinks also join the neural network',
    'settings.linkDim.name': 'Synapse brightness',
    'settings.linkDim.desc': '0.2 faint · 1 normal · 2 bright',
    'settings.excludedFolders.name': 'Excluded folders',
    'settings.excludedFolders.desc': 'Folder path prefixes to exclude, separated by commas (e.g. Templates, Archive)',
    'settings.excludedFolders.placeholder': 'Templates, Archive',
    'settings.autoOpen.name': 'Open automatically on startup',
    'settings.autoOpen.desc': 'Open Neural Brain Atlas in a new tab when Obsidian starts',
    'settings.rescan.name': 'Rescan vault',
    'settings.rescan.desc': 'Rebuild the brain neural map from the latest notes right now',
    'settings.rescan.button': 'Rescan',

    'top.searchPlaceholder': 'Search notes / tags…',
    'top.fit': 'Fit',
    'top.fitTitle': 'Reset 3D view and fit all',
    'top.pulse': 'Firing',
    'top.pulseTitle': 'Toggle firing animation',
    'top.rescan': 'Rescan',
    'top.rescanTitle': 'Rescan vault',
    'stage.hint': 'Drag to rotate 3D view · Shift+drag to pan · Scroll to zoom · Click to select · Double-click to open',
    'search.matches': '{n} matches',
    'search.noMatch': 'No matches',
    'indexing.title': 'Indexing vault…',
    'indexing.footnote': 'Waiting for Obsidian to resolve links',

    'left.overview': 'Vault overview',
    'left.notes': 'Notes',
    'left.synapses': 'Synapses',
    'left.tags': 'Tags',
    'left.avgDeg': 'Avg. links',
    'left.isolated': 'Isolated neurons',
    'left.coverage': 'Link coverage',
    'left.footnote1': 'Wikilink coverage {coverage}% · {recent7} updated in last 7 days',
    'left.footnote2': 'Explicit links {real} · tag co-activation {inferred}',
    'left.realtime': 'Live neural activity',
    'left.pulseRate': 'Firing rate',
    'left.pulseRateValue': '{n}/s',
    'left.pulseRatePaused': 'Paused',
    'left.activeNeurons': 'Active neurons',
    'left.pulsesInTransit': 'Impulses in transit',
    'left.regionsActive': 'Active regions',
    'left.regions': 'Functional regions',
    'left.regionsCount': '{n} REGIONS',
    'left.topTags': 'Top tags',
    'left.searchTag': 'Search this tag',

    'right.topHubs': 'Top hubs',
    'right.recent': 'Recently updated',
    'right.topology': 'Network topology',
    'right.realLinks': 'Explicit synapses (wikilink)',
    'right.inferredLinks': 'Co-activation synapses (same tag)',
    'right.internal': 'Internal synapses (same region)',
    'right.cross': 'Cross-region projections',
    'right.avgDegree': 'Synapses / neuron',
    'right.maxHub': 'Max hub degree',
    'right.isolatedPct': 'Isolated neurons',
    'right.guide': 'Controls guide',
    'guide.drag': 'Drag — orbit the 3D brain and neuron cloud',
    'guide.clickNeuron': 'Click a neuron — inspect details and highlight its synapses',
    'guide.dblClick': 'Double-click a neuron — open the note directly',
    'guide.region': 'Click a region on the left — view its functional profile',
    'guide.controls': 'Drag — rotate 3D view; Shift+drag — pan; wheel — zoom',
    'guide.search': 'Search — highlight matching notes',

    'right.back': '← Overview',
    'right.out': 'Out',
    'right.in': 'In',
    'right.total': 'Total',
    'right.words': 'Words',
    'right.role': 'Functional role · {role}',
    'right.coSecondary': 'Co-active region: {name}',
    'right.lastModified': 'Last modified {time}',
    'right.openNote': 'Open note',
    'right.focus': 'Focus',
    'right.outLinks': 'Outgoing synapses',
    'right.inLinks': 'Incoming synapses',
    'right.inferLinks': 'Co-activation synapses',
    'right.emptyOut': 'This neuron has no outgoing synapses yet',
    'right.emptyIn': 'Not referenced by other neurons yet',
    'right.emptyInfer': 'No same-tag co-activation links',
    'right.regionTopTags': 'Top region tags',
    'right.regionTopNodes': 'Representative neurons',
    'right.emptyRegion': 'No notes in this region yet',
    'right.points': 'Notes',
    'right.internalSynapses': 'Internal synapses',
    'right.crossProjections': 'Cross projections',
    'right.avgLinks': 'Avg. links',

    'tooltip.synapses': '{n} synapses',
    'tooltip.isolated': ' (isolated)',
    'canvas.nodes': 'NODES',
    'time.justNow': 'just now',
    'time.minAgo': '{n}m ago',
    'time.hourAgo': '{n}h ago',
    'time.dayAgo': '{n}d ago',

    regions: {
      prefrontal: { name: 'Prefrontal Cortex', role: 'Decision · Planning · Executive control', desc: 'The brain’s command center for goal planning, decision-making and self-management. Holds reviews, business plans, policies, workflows and methods.' },
      motor: { name: 'Motor Cortex', role: 'Execution · Automation · Development', desc: 'Turns plans into action. Holds RPA, automated workflows, scripting, Agent skills and LLM integrations.' },
      parietal: { name: 'Parietal Lobe', role: 'Data · Analysis · Business', desc: 'Integrates spatial awareness and multi-source information. Holds BI reports, data analysis, supply chain, pricing, ERP and enterprise systems.' },
      temporal: { name: 'Temporal Lobe', role: 'Language · Learning · Communication', desc: 'Center for language and memory. Holds marketing copy, team collaboration, learning, knowledge sync and prompt tuning.' },
      occipital: { name: 'Occipital Lobe', role: 'Vision · Design · Media', desc: 'Visual cortex for images and form. Holds AI image/video, logo design, slide design and visual knowledge.' },
      limbic: { name: 'Limbic System', role: 'Emotion · Motivation · Memory', desc: 'Home of emotion and long-term memory (including the hippocampus). Holds investing, travel, health, sports and hobbies.' },
      cerebellum: { name: 'Cerebellum', role: 'Coordination · Operations · Infrastructure', desc: 'Maintains balance and fine coordination. Holds infrastructure ops, networking, security testing, NAS storage and server inspection.' },
      brainstem: { name: 'Brainstem', role: 'Basics · Index · Uncategorized', desc: 'Vital link between brain and body. Holds indexes, archives, directories and uncategorized material.' },
    },
  },

  // ------------------------------------------------------------------ 日本語
  ja: {
    'view.title': 'ニューラル脳アトラス',
    'top.brand': 'ニューラル脳アトラス',
    'ribbon.open': 'ニューラル脳アトラスを開く',
    'cmd.open': 'ニューラル脳アトラスを開く',
    'cmd.rescan': '保管庫を再スキャンしてニューラル脳アトラスを再構築',
    'notice.rescanned': 'ニューラル脳アトラス：保管庫を再スキャンしました',
    'notice.fileNotFound': 'ノートが見つかりません：{path}',

    'settings.title': 'ニューラル脳アトラス · 設定',
    'settings.language.name': '表示言語',
    'settings.language.desc': 'プラグインの表示言語を選択します（即時反映）',
    'settings.language.auto': '自動（Obsidian に従う）',
    'settings.theme.name': 'カラーテーマ',
    'settings.theme.desc': 'インターフェースと 3D 神経マップの配色を選択します（即時反映）',
    'theme.abyss': 'ディープスペースブルー',
    'theme.aurora': 'オーロラティール',
    'theme.nebula': 'ネビュラバイオレット',
    'theme.ember': 'エンバーアンバー',
    'theme.crimson': 'クリムゾンフレア',
    'theme.ice': 'グレイシャーアイス',
    'theme.newyear2027': '2027 ニューイヤー',
    'festive.greeting': '2027 明けましておめでとう',
    'top.themeTitle': 'カラーテーマを切り替え（現在：{name}）',
    'notice.theme': 'カラーテーマを変更しました：{name}',
    'settings.pulseRate.name': '発火速度',
    'settings.pulseRate.desc': '1 秒あたりに生成される神経インパルス数（0～40）',
    'settings.pulseEnabled.name': '発火アニメーションを有効化',
    'settings.pulseEnabled.desc': 'オフにするとキャンバスは静止し、静的な神経マップのみ表示します',
    'settings.showLabels.name': '脳領域名を表示',
    'settings.showLabels.desc': '3D キャンバスに各機能領域を表示（前頭前野／頭頂葉／側頭葉／後頭葉／小脳／脳幹／運動野／大脳辺縁系）',
    'settings.inferLinks.name': 'タグ共活性シナプス',
    'settings.inferLinks.desc': '同じタグのノートに弱い接続を自動作成（1 ノート最大 3 本）。wikilink のないノートも神経網に組み込みます',
    'settings.linkDim.name': 'シナプスの明るさ',
    'settings.linkDim.desc': '0.2 ごく淡い · 1 標準 · 2 明るい',
    'settings.excludedFolders.name': '除外フォルダ',
    'settings.excludedFolders.desc': 'グラフから除外するフォルダパスの接頭辞（カンマ区切り、例：Templates, Archive）',
    'settings.excludedFolders.placeholder': 'Templates, Archive',
    'settings.autoOpen.name': '起動時に自動で開く',
    'settings.autoOpen.desc': 'Obsidian の起動時に新しいタブでニューラル脳アトラスを開きます',
    'settings.rescan.name': '保管庫を再スキャン',
    'settings.rescan.desc': '最新のノートで脳の神経マップをすぐに再構築します',
    'settings.rescan.button': '再スキャン',

    'top.searchPlaceholder': 'ノート / タグを検索…',
    'top.fit': '全体',
    'top.fitTitle': '3D 視点をリセットして全体表示',
    'top.pulse': '発火',
    'top.pulseTitle': '発火アニメーションの切替',
    'top.rescan': '再走査',
    'top.rescanTitle': '保管庫を再スキャン',
    'stage.hint': 'ドラッグで 3D 回転 · Shift+ドラッグで移動 · ホイールでズーム · クリックで選択 · ダブルクリックで開く',
    'search.matches': '{n} 件一致',
    'search.noMatch': '一致なし',
    'indexing.title': '保管庫をインデックス中…',
    'indexing.footnote': 'Obsidian のリンク解決を待機中',

    'left.overview': '保管庫の概要',
    'left.notes': 'ノート',
    'left.synapses': 'シナプス',
    'left.tags': 'タグ',
    'left.avgDeg': '平均接続',
    'left.isolated': '孤立ニューロン',
    'left.coverage': '接続率',
    'left.footnote1': 'ウィキリンク率 {coverage}% · 過去 7 日間に {recent7} 件更新',
    'left.footnote2': '明示リンク {real} · タグ共活性 {inferred}',
    'left.realtime': 'リアルタイム神経活動',
    'left.pulseRate': '発火パルス',
    'left.pulseRateValue': '{n} 回/秒',
    'left.pulseRatePaused': '一時停止',
    'left.activeNeurons': '活動中のニューロン',
    'left.pulsesInTransit': '伝導中のインパルス',
    'left.regionsActive': '活性領域',
    'left.regions': '機能領域',
    'left.regionsCount': '{n} 領域',
    'left.topTags': '頻出タグ',
    'left.searchTag': 'このタグを検索',

    'right.topHubs': '中心ハブ',
    'right.recent': '最近の更新',
    'right.topology': 'ネットワークトポロジー',
    'right.realLinks': '明示シナプス（wikilink）',
    'right.inferredLinks': '共活性シナプス（同一タグ）',
    'right.internal': '領域内シナプス（同領域）',
    'right.cross': '領域間投射',
    'right.avgDegree': 'シナプス / ニューロン',
    'right.maxHub': '最大ハブ次数',
    'right.isolatedPct': '孤立ニューロン率',
    'right.guide': '操作ガイド',
    'guide.drag': 'ドラッグ — 3D 脳とニューロン雲を回転',
    'guide.clickNeuron': 'ニューロンをクリック — 詳細表示とシナプスのハイライト',
    'guide.dblClick': 'ニューロンをダブルクリック — 対応ノートを開く',
    'guide.region': '左の領域をクリック — 機能プロフィールを表示',
    'guide.controls': 'ドラッグ — 3D 回転；Shift+ドラッグ — 移動；ホイール — ズーム',
    'guide.search': '検索 — 一致するノートをハイライト',

    'right.back': '← 全体',
    'right.out': '発信',
    'right.in': '受信',
    'right.total': '合計シナプス',
    'right.words': '文字数',
    'right.role': '機能 · {role}',
    'right.coSecondary': '協働領域：{name}',
    'right.lastModified': '最終更新 {time}',
    'right.openNote': 'ノートを開く',
    'right.focus': '中央にフォーカス',
    'right.outLinks': '出力シナプス',
    'right.inLinks': '入力シナプス',
    'right.inferLinks': '共活性シナプス',
    'right.emptyOut': 'このニューロンはまだ出力していません',
    'right.emptyIn': 'まだ他のニューロンから参照されていません',
    'right.emptyInfer': '同タグの共活性接続はありません',
    'right.regionTopTags': '領域の頻出タグ',
    'right.regionTopNodes': '代表ニューロン',
    'right.emptyRegion': 'この領域にはまだノートがありません',
    'right.points': 'ノート',
    'right.internalSynapses': '内部シナプス',
    'right.crossProjections': '領域間投射',
    'right.avgLinks': '平均接続',

    'tooltip.synapses': '{n} シナプス',
    'tooltip.isolated': '（孤立）',
    'canvas.nodes': 'ノード',
    'time.justNow': 'たった今',
    'time.minAgo': '{n} 分前',
    'time.hourAgo': '{n} 時間前',
    'time.dayAgo': '{n} 日前',

    regions: {
      prefrontal: { name: '前頭前野', role: '意思決定 · 計画 · 実行制御', desc: '目標計画や意思決定、自己管理を担う「総司令部」。振り返り、経営計画、制度、業務フロー、仕事術を収納。' },
      motor: { name: '運動野', role: '実行 · 自動化 · 開発', desc: '計画を行動に変える領域。RPA、自動化フロー、スクリプト、Agent スキル、LLM 連携を収納。' },
      parietal: { name: '頭頂葉', role: 'データ · 分析 · ビジネス', desc: '空間認識と多源情報の統合を担う。BI レポート、データ分析、サプライチェーン、価格設定、ERP、業務システムを収納。' },
      temporal: { name: '側頭葉', role: '言語 · 学習 · コミュニケーション', desc: '言語理解と記憶の中枢。マーケティング文案、チーム連携、学習、ナレッジ同期、プロンプト調整を収納。' },
      occipital: { name: '後頭葉', role: '視覚 · デザイン · 映像', desc: '画像と形を処理する視覚野。AI 画像・動画、ロゴデザイン、スライド美化などの視覚知識を収納。' },
      limbic: { name: '大脳辺縁系', role: '感情 · 動機 · 記憶', desc: '感情と長期記憶（海馬を含む）の場所。投資・資産運用、旅行、健康、スポーツ、趣味を収納。' },
      cerebellum: { name: '小脳', role: '調整 · 運用 · インフラ', desc: 'バランスと精密な調整を維持。インフラ運用、ネットワーク、セキュリティ診断、NAS ストレージ、サーバー点検を収納。' },
      brainstem: { name: '脳幹', role: '基礎 · 索引 · 未分類', desc: '脳と体をつなぐ生命中枢。索引、アーカイブ、ディレクトリ、未分類資料を収納。' },
    },
  },

  // ------------------------------------------------------------------ 한국어
  ko: {
    'view.title': '뉴럴 브레인 아틀라스',
    'top.brand': '뉴럴 브레인 아틀라스',
    'ribbon.open': '뉴럴 브레인 아틀라스 열기',
    'cmd.open': '뉴럴 브레인 아틀라스 열기',
    'cmd.rescan': '보관소를 다시 스캔하고 뉴럴 브레인 아틀라스 재구성',
    'notice.rescanned': '뉴럴 브레인 아틀라스: 보관소를 다시 스캔했습니다',
    'notice.fileNotFound': '노트 파일을 찾을 수 없습니다: {path}',

    'settings.title': '뉴럴 브레인 아틀라스 · 설정',
    'settings.language.name': '인터페이스 언어',
    'settings.language.desc': '플러그인 UI 언어를 선택합니다. 변경 즉시 적용됩니다.',
    'settings.language.auto': '자동 (Obsidian 따르기)',
    'settings.theme.name': '색상 테마',
    'settings.theme.desc': '인터페이스와 3D 신경 지도의 색상 팔레트를 선택합니다. 변경 즉시 적용됩니다',
    'theme.abyss': '딥 스페이스 블루',
    'theme.aurora': '오로라 틸',
    'theme.nebula': '네뷸라 바이올렛',
    'theme.ember': '엠버 앰버',
    'theme.crimson': '크림슨 플레어',
    'theme.ice': '글레이셔 아이스',
    'theme.newyear2027': '2027 새해',
    'festive.greeting': '2027 새해 복 많이 받으세요',
    'top.themeTitle': '색상 테마 전환 (현재: {name})',
    'notice.theme': '색상 테마가 변경되었습니다: {name}',
    'settings.pulseRate.name': '발화 속도',
    'settings.pulseRate.desc': '초당 새로 생성되는 신경 충격 수 (0~40)',
    'settings.pulseEnabled.name': '발화 애니메이션 사용',
    'settings.pulseEnabled.desc': '끄면 캔버스가 정지되고 정적 신경 지도만 표시됩니다',
    'settings.showLabels.name': '뇌 영역 이름 표시',
    'settings.showLabels.desc': '3D 캔버스에 각 기능 영역을 표시 (전전두엽 / 두정엽 / 측두엽 / 후두엽 / 소뇌 / 뇌간 / 운동 피질 / 변연계)',
    'settings.inferLinks.name': '태그 동시 활성화 시냅스',
    'settings.inferLinks.desc': '같은 태그를 공유하는 노트에 약한 연결을 자동 생성(노트당 최대 3개). 위키링크가 없는 노트도 신경망에 포함됩니다',
    'settings.linkDim.name': '시냅스 밝기',
    'settings.linkDim.desc': '0.2 매우 흐림 · 1 표준 · 2 밝음',
    'settings.excludedFolders.name': '제외할 폴더',
    'settings.excludedFolders.desc': '그래프에서 제외할 폴더 경로 접두사, 쉼표로 구분 (예: Templates, Archive)',
    'settings.excludedFolders.placeholder': 'Templates, Archive',
    'settings.autoOpen.name': '시작 시 자동으로 열기',
    'settings.autoOpen.desc': 'Obsidian 시작 시 새 탭에서 뉴럴 브레인 아틀라스를 엽니다',
    'settings.rescan.name': '보관소 다시 스캔',
    'settings.rescan.desc': '최신 노트로 뇌 신경 지도를 즉시 재구성합니다',
    'settings.rescan.button': '다시 스캔',

    'top.searchPlaceholder': '노트 / 태그 검색…',
    'top.fit': '전체',
    'top.fitTitle': '3D 시점 초기화 및 전체 보기',
    'top.pulse': '발화',
    'top.pulseTitle': '발화 애니메이션 전환',
    'top.rescan': '재스캔',
    'top.rescanTitle': '보관소 다시 스캔',
    'stage.hint': '드래그로 3D 회전 · Shift+드래그로 이동 · 스크롤로 확대/축소 · 클릭으로 선택 · 더블클릭으로 열기',
    'search.matches': '{n}개 일치',
    'search.noMatch': '일치 없음',
    'indexing.title': '보관소 색인 중…',
    'indexing.footnote': 'Obsidian의 링크 분석 대기 중',

    'left.overview': '보관소 개요',
    'left.notes': '노트',
    'left.synapses': '시냅스',
    'left.tags': '태그',
    'left.avgDeg': '평균 연결',
    'left.isolated': '고립 뉴런',
    'left.coverage': '연결 커버리지',
    'left.footnote1': '위키링크 커버리지 {coverage}% · 최근 7일 {recent7}개 업데이트',
    'left.footnote2': '명시적 링크 {real} · 태그 동시 활성화 {inferred}',
    'left.realtime': '실시간 신경 활동',
    'left.pulseRate': '발화 펄스',
    'left.pulseRateValue': '초당 {n}회',
    'left.pulseRatePaused': '일시 정지',
    'left.activeNeurons': '활성 뉴런',
    'left.pulsesInTransit': '전달 중인 충격',
    'left.regionsActive': '활성 영역',
    'left.regions': '기능 영역',
    'left.regionsCount': '{n}개 영역',
    'left.topTags': '자주 쓰는 태그',
    'left.searchTag': '이 태그 검색',

    'right.topHubs': '핵심 허브',
    'right.recent': '최근 업데이트',
    'right.topology': '네트워크 토폴로지',
    'right.realLinks': '명시적 시냅스 (위키링크)',
    'right.inferredLinks': '동시 활성화 시냅스 (같은 태그)',
    'right.internal': '영역 내 시냅스 (같은 영역)',
    'right.cross': '영역 간 투사',
    'right.avgDegree': '시냅스 / 뉴런',
    'right.maxHub': '최대 허브 차수',
    'right.isolatedPct': '고립 뉴런 비율',
    'right.guide': '조작 안내',
    'guide.drag': '드래그 — 3D 뇌와 뉴런 구름 회전',
    'guide.clickNeuron': '뉴런 클릭 — 상세 정보 확인 및 시냅스 강조',
    'guide.dblClick': '뉴런 더블클릭 — 해당 노트 열기',
    'guide.region': '왼쪽 영역 클릭 — 기능 프로필 보기',
    'guide.controls': '드래그 — 3D 회전; Shift+드래그 — 이동; 휠 — 확대/축소',
    'guide.search': '검색 — 일치하는 노트 강조',

    'right.back': '← 전체',
    'right.out': '나가는 링크',
    'right.in': '들어오는 링크',
    'right.total': '총 시냅스',
    'right.words': '단어 수',
    'right.role': '기능 · {role}',
    'right.coSecondary': '협동 영역: {name}',
    'right.lastModified': '마지막 수정 {time}',
    'right.openNote': '노트 열기',
    'right.focus': '중앙 포커스',
    'right.outLinks': '나가는 시냅스',
    'right.inLinks': '들어오는 시냅스',
    'right.inferLinks': '동시 활성화 시냅스',
    'right.emptyOut': '이 뉴런은 아직 나가는 시냅스가 없습니다',
    'right.emptyIn': '아직 다른 뉴런에서 참조되지 않았습니다',
    'right.emptyInfer': '같은 태그 동시 활성화 연결이 없습니다',
    'right.regionTopTags': '영역 인기 태그',
    'right.regionTopNodes': '대표 뉴런',
    'right.emptyRegion': '이 영역에는 아직 노트가 없습니다',
    'right.points': '노트',
    'right.internalSynapses': '내부 시냅스',
    'right.crossProjections': '영역 간 투사',
    'right.avgLinks': '평균 연결',

    'tooltip.synapses': '시냅스 {n}개',
    'tooltip.isolated': ' (고립)',
    'canvas.nodes': '노드',
    'time.justNow': '방금',
    'time.minAgo': '{n}분 전',
    'time.hourAgo': '{n}시간 전',
    'time.dayAgo': '{n}일 전',

    regions: {
      prefrontal: { name: '전전두엽', role: '의사결정 · 계획 · 실행 제어', desc: '목표 계획, 의사결정, 자기 관리를 담당하는 뇌의 총사령부. 회고, 사업 계획, 제도, 업무 프로세스, 일하는 방법을 보관.' },
      motor: { name: '운동 피질', role: '실행 · 자동화 · 개발', desc: '계획을 행동으로 옮기는 영역. RPA, 자동화 워크플로, 스크립트, 에이전트 스킬, LLM 연동을 보관.' },
      parietal: { name: '두정엽', role: '데이터 · 분석 · 비즈니스', desc: '공간 인식과 다중 정보 통합을 담당. BI 리포트, 데이터 분석, 공급망, 가격 책정, ERP, 기업 시스템을 보관.' },
      temporal: { name: '측두엽', role: '언어 · 학습 · 소통', desc: '언어 이해와 기억의 중심. 마케팅 문안, 협업 도구, 교육, 지식 동기화, 프롬프트 튜닝을 보관.' },
      occipital: { name: '후두엽', role: '시각 · 디자인 · 영상', desc: '이미지와 형태를 처리하는 시각 피질. AI 이미지·영상, 로고 디자인, 슬라이드 디자인 등 시각 지식을 보관.' },
      limbic: { name: '변연계', role: '감정 · 동기 · 기억', desc: '감정과 장기 기억(해마 포함)의 자리. 투자·재테크, 여행, 건강, 운동, 취미를 보관.' },
      cerebellum: { name: '소뇌', role: '조정 · 운영 · 인프라', desc: '시스템 균형과 정밀 조정을 유지. 인프라 운영, 네트워크, 보안 진단, NAS 스토리지, 서버 점검을 보관.' },
      brainstem: { name: '뇌간', role: '기초 · 색인 · 미분류', desc: '뇌와 몸을 잇는 생명 중추. 색인, 보관, 디렉터리, 미분류 자료를 보관.' },
    },
  },

  // ------------------------------------------------------------------ Español
  es: {
    'view.title': 'Atlas Cerebral Neural',
    'top.brand': 'Atlas Cerebral Neural',
    'ribbon.open': 'Abrir Atlas Cerebral Neural',
    'cmd.open': 'Abrir Atlas Cerebral Neural',
    'cmd.rescan': 'Reescanear la bóveda y reconstruir el Atlas Cerebral Neural',
    'notice.rescanned': 'Atlas Cerebral Neural: bóveda reescaneada',
    'notice.fileNotFound': 'No se encontró la nota: {path}',

    'settings.title': 'Atlas Cerebral Neural · Ajustes',
    'settings.language.name': 'Idioma de la interfaz',
    'settings.language.desc': 'Elige el idioma de la interfaz del plugin; se aplica al instante',
    'settings.language.auto': 'Automático (seguir Obsidian)',
    'settings.theme.name': 'Tema de color',
    'settings.theme.desc': 'Elige la paleta de la interfaz y del mapa neuronal 3D; se aplica al instante',
    'theme.abyss': 'Azul Espacio Profundo',
    'theme.aurora': 'Verde Aurora',
    'theme.nebula': 'Violeta Nebulosa',
    'theme.ember': 'Ámbar Brasa',
    'theme.crimson': 'Rojo Carmesí',
    'theme.ice': 'Hielo Glaciar',
    'theme.newyear2027': 'Año Nuevo 2027',
    'festive.greeting': '¡Feliz Año Nuevo 2027!',
    'top.themeTitle': 'Cambiar tema de color (actual: {name})',
    'notice.theme': 'Tema de color cambiado: {name}',
    'settings.pulseRate.name': 'Velocidad de disparo',
    'settings.pulseRate.desc': 'Número de impulsos nerviosos nuevos por segundo (0–40)',
    'settings.pulseEnabled.name': 'Activar animación de disparo',
    'settings.pulseEnabled.desc': 'Desactivado, el lienzo queda quieto y muestra solo el mapa neural estático',
    'settings.showLabels.name': 'Mostrar nombres de regiones',
    'settings.showLabels.desc': 'Etiqueta cada región cerebral funcional en el lienzo 3D (Prefrontal / Parietal / Temporal / Occipital / Cerebelo / Tronco encefálico / Motor / Límbico)',
    'settings.inferLinks.name': 'Sinapsis de coactivación por etiqueta',
    'settings.inferLinks.desc': 'Crea enlaces débiles automáticos entre notas con la misma etiqueta (máx. 3 por nota) para que las notas sin wikilinks también entren en la red',
    'settings.linkDim.name': 'Brillo de las sinapsis',
    'settings.linkDim.desc': '0.2 tenue · 1 normal · 2 brillante',
    'settings.excludedFolders.name': 'Carpetas excluidas',
    'settings.excludedFolders.desc': 'Prefijos de ruta a excluir, separados por comas (p. ej. Templates, Archivo)',
    'settings.excludedFolders.placeholder': 'Templates, Archivo',
    'settings.autoOpen.name': 'Abrir automáticamente al iniciar',
    'settings.autoOpen.desc': 'Abre el Atlas Cerebral Neural en una pestaña nueva al iniciar Obsidian',
    'settings.rescan.name': 'Reescanear bóveda',
    'settings.rescan.desc': 'Reconstruye ahora el mapa neural del cerebro con las notas más recientes',
    'settings.rescan.button': 'Reescanear',

    'top.searchPlaceholder': 'Buscar notas / etiquetas…',
    'top.fit': 'Ajustar',
    'top.fitTitle': 'Restablecer vista 3D y ajustar todo',
    'top.pulse': 'Disparo',
    'top.pulseTitle': 'Activar/desactivar animación de disparo',
    'top.rescan': 'Reescanear',
    'top.rescanTitle': 'Reescanear bóveda',
    'stage.hint': 'Arrastra para girar la vista 3D · Shift+arrastrar para desplazar · Rueda para zoom · Clic para seleccionar · Doble clic para abrir',
    'search.matches': '{n} coincidencias',
    'search.noMatch': 'Sin coincidencias',
    'indexing.title': 'Indexando la bóveda…',
    'indexing.footnote': 'Esperando a que Obsidian resuelva los enlaces',

    'left.overview': 'Resumen de la bóveda',
    'left.notes': 'Notas',
    'left.synapses': 'Sinapsis',
    'left.tags': 'Etiquetas',
    'left.avgDeg': 'Enlaces medios',
    'left.isolated': 'Neuronas aisladas',
    'left.coverage': 'Cobertura de enlaces',
    'left.footnote1': 'Cobertura de wikilinks {coverage}% · {recent7} actualizadas en 7 días',
    'left.footnote2': 'Enlaces explícitos {real} · coactivación por etiqueta {inferred}',
    'left.realtime': 'Actividad neural en vivo',
    'left.pulseRate': 'Tasa de disparo',
    'left.pulseRateValue': '{n}/s',
    'left.pulseRatePaused': 'En pausa',
    'left.activeNeurons': 'Neuronas activas',
    'left.pulsesInTransit': 'Impulsos en tránsito',
    'left.regionsActive': 'Regiones activas',
    'left.regions': 'Regiones funcionales',
    'left.regionsCount': '{n} REGIONES',
    'left.topTags': 'Etiquetas frecuentes',
    'left.searchTag': 'Buscar esta etiqueta',

    'right.topHubs': 'Hubs principales',
    'right.recent': 'Actualizadas recientemente',
    'right.topology': 'Topología de red',
    'right.realLinks': 'Sinapsis explícitas (wikilink)',
    'right.inferredLinks': 'Sinapsis de coactivación (misma etiqueta)',
    'right.internal': 'Sinapsis internas (misma región)',
    'right.cross': 'Proyecciones entre regiones',
    'right.avgDegree': 'Sinapsis / neurona',
    'right.maxHub': 'Grado máximo de hub',
    'right.isolatedPct': 'Neuronas aisladas',
    'right.guide': 'Guía de controles',
    'guide.drag': 'Arrastrar — girar el cerebro 3D y la nube de neuronas',
    'guide.clickNeuron': 'Clic en una neurona — ver detalles y resaltar sus sinapsis',
    'guide.dblClick': 'Doble clic en una neurona — abrir la nota directamente',
    'guide.region': 'Clic en una región de la izquierda — ver su perfil funcional',
    'guide.controls': 'Arrastrar — girar vista 3D; Shift+arrastrar — desplazar; rueda — zoom',
    'guide.search': 'Buscar — resaltar notas coincidentes',

    'right.back': '← Resumen',
    'right.out': 'Salientes',
    'right.in': 'Entrantes',
    'right.total': 'Total',
    'right.words': 'Palabras',
    'right.role': 'Función · {role}',
    'right.coSecondary': 'Región coactiva: {name}',
    'right.lastModified': 'Última modificación {time}',
    'right.openNote': 'Abrir nota',
    'right.focus': 'Centrar',
    'right.outLinks': 'Sinapsis salientes',
    'right.inLinks': 'Sinapsis entrantes',
    'right.inferLinks': 'Sinapsis de coactivación',
    'right.emptyOut': 'Esta neurona aún no tiene sinapsis salientes',
    'right.emptyIn': 'Aún no la referencian otras neuronas',
    'right.emptyInfer': 'Sin enlaces de coactivación por etiqueta',
    'right.regionTopTags': 'Etiquetas frecuentes de la región',
    'right.regionTopNodes': 'Neuronas representativas',
    'right.emptyRegion': 'Aún no hay notas en esta región',
    'right.points': 'Notas',
    'right.internalSynapses': 'Sinapsis internas',
    'right.crossProjections': 'Proyecciones cruzadas',
    'right.avgLinks': 'Enlaces medios',

    'tooltip.synapses': '{n} sinapsis',
    'tooltip.isolated': ' (aislada)',
    'canvas.nodes': 'NODOS',
    'time.justNow': 'ahora mismo',
    'time.minAgo': 'hace {n} min',
    'time.hourAgo': 'hace {n} h',
    'time.dayAgo': 'hace {n} d',

    regions: {
      prefrontal: { name: 'Corteza prefrontal', role: 'Decisión · Planificación · Control ejecutivo', desc: 'Centro de mando del cerebro para planificar metas, decidir y gestionarse. Guarda revisiones, planes de negocio, políticas, flujos y métodos.' },
      motor: { name: 'Corteza motora', role: 'Ejecución · Automatización · Desarrollo', desc: 'Convierte planes en acciones. Guarda RPA, flujos automatizados, scripts, habilidades de Agent e integraciones de LLM.' },
      parietal: { name: 'Lóbulo parietal', role: 'Datos · Análisis · Negocio', desc: 'Integra la percepción espacial y la información de múltiples fuentes. Guarda informes BI, análisis de datos, cadena de suministro, precios, ERP y sistemas empresariales.' },
      temporal: { name: 'Lóbulo temporal', role: 'Lenguaje · Aprendizaje · Comunicación', desc: 'Centro del lenguaje y la memoria. Guarda textos de marketing, colaboración, formación, sincronización de conocimiento y ajuste de prompts.' },
      occipital: { name: 'Lóbulo occipital', role: 'Visión · Diseño · Medios', desc: 'Corteza visual para imágenes y formas. Guarda IA de imagen y vídeo, diseño de logos, presentaciones y conocimiento visual.' },
      limbic: { name: 'Sistema límbico', role: 'Emoción · Motivación · Memoria', desc: 'Sede de las emociones y la memoria a largo plazo (incluido el hipocampo). Guarda inversiones, viajes, salud, deportes y aficiones.' },
      cerebellum: { name: 'Cerebelo', role: 'Coordinación · Operaciones · Infraestructura', desc: 'Mantiene el equilibrio y la coordinación fina. Guarda operaciones de infraestructura, redes, seguridad, NAS e inspección de servidores.' },
      brainstem: { name: 'Tronco encefálico', role: 'Base · Índice · Sin clasificar', desc: 'Centro vital que conecta cerebro y cuerpo. Guarda índices, archivos, directorios y material sin clasificar.' },
    },
  },

  // ------------------------------------------------------------------ Français
  fr: {
    'view.title': 'Atlas Cérébral Neural',
    'top.brand': 'Atlas Cérébral Neural',
    'ribbon.open': 'Ouvrir l’Atlas cérébral neural',
    'cmd.open': 'Ouvrir l’Atlas cérébral neural',
    'cmd.rescan': 'Rescanner la bibliothèque et reconstruire l’Atlas cérébral neural',
    'notice.rescanned': 'Atlas Cérébral Neural : bibliothèque rescannée',
    'notice.fileNotFound': 'Fichier de note introuvable : {path}',

    'settings.title': 'Atlas Cérébral Neural · Paramètres',
    'settings.language.name': 'Langue de l’interface',
    'settings.language.desc': 'Choisissez la langue de l’interface du plugin ; appliqué immédiatement',
    'settings.language.auto': 'Automatique (suivre Obsidian)',
    'settings.theme.name': 'Thème de couleurs',
    'settings.theme.desc': 'Choisissez la palette de l’interface et de la carte neuronale 3D ; appliquée immédiatement',
    'theme.abyss': 'Bleu Espace Profond',
    'theme.aurora': 'Sarcelle Aurore',
    'theme.nebula': 'Violet Nébuleuse',
    'theme.ember': 'Ambre Braise',
    'theme.crimson': 'Rouge Carmin',
    'theme.ice': 'Glace Polaire',
    'theme.newyear2027': 'Nouvel An 2027',
    'festive.greeting': 'Bonne année 2027 !',
    'top.themeTitle': 'Changer de thème (actuel : {name})',
    'notice.theme': 'Thème appliqué : {name}',
    'settings.pulseRate.name': 'Fréquence de décharge',
    'settings.pulseRate.desc': 'Nombre de nouveaux influx nerveux par seconde (0–40)',
    'settings.pulseEnabled.name': 'Activer l’animation de décharge',
    'settings.pulseEnabled.desc': 'Désactivé, la toile reste figée et n’affiche que la carte neurale statique',
    'settings.showLabels.name': 'Afficher les noms de régions',
    'settings.showLabels.desc': 'Étiqueter chaque région cérébrale fonctionnelle sur la toile 3D (Préfrontal / Pariétal / Temporal / Occipital / Cervelet / Tronc cérébral / Moteur / Limbique)',
    'settings.inferLinks.name': 'Synapses de coactivation par tag',
    'settings.inferLinks.desc': 'Relie automatiquement les notes partageant un tag (3 max par note) pour intégrer aussi les notes sans wikilinks',
    'settings.linkDim.name': 'Luminosité des synapses',
    'settings.linkDim.desc': '0,2 très pâle · 1 normal · 2 lumineux',
    'settings.excludedFolders.name': 'Dossiers exclus',
    'settings.excludedFolders.desc': 'Préfixes de chemin à exclure, séparés par des virgules (ex. Templates, Archives)',
    'settings.excludedFolders.placeholder': 'Templates, Archives',
    'settings.autoOpen.name': 'Ouvrir automatiquement au démarrage',
    'settings.autoOpen.desc': 'Ouvre l’Atlas cérébral neural dans un nouvel onglet au démarrage d’Obsidian',
    'settings.rescan.name': 'Rescanner la bibliothèque',
    'settings.rescan.desc': 'Reconstruit immédiatement la carte neurale du cerveau avec les notes récentes',
    'settings.rescan.button': 'Rescanner',

    'top.searchPlaceholder': 'Rechercher notes / tags…',
    'top.fit': 'Ajuster',
    'top.fitTitle': 'Réinitialiser la vue 3D et tout ajuster',
    'top.pulse': 'Décharge',
    'top.pulseTitle': 'Activer/désactiver l’animation de décharge',
    'top.rescan': 'Rescanner',
    'top.rescanTitle': 'Rescanner la bibliothèque',
    'stage.hint': 'Glisser pour tourner la vue 3D · Maj+glisser pour déplacer · Molette pour zoomer · Clic pour sélectionner · Double-clic pour ouvrir',
    'search.matches': '{n} correspondances',
    'search.noMatch': 'Aucune correspondance',
    'indexing.title': 'Indexation de la bibliothèque…',
    'indexing.footnote': 'En attente de la résolution des liens par Obsidian',

    'left.overview': 'Aperçu de la bibliothèque',
    'left.notes': 'Notes',
    'left.synapses': 'Synapses',
    'left.tags': 'Tags',
    'left.avgDeg': 'Liens moyens',
    'left.isolated': 'Neurones isolés',
    'left.coverage': 'Couverture des liens',
    'left.footnote1': 'Couverture wikilinks {coverage} % · {recent7} mises à jour en 7 jours',
    'left.footnote2': 'Liens explicites {real} · coactivation par tag {inferred}',
    'left.realtime': 'Activité neurale en direct',
    'left.pulseRate': 'Fréquence de décharge',
    'left.pulseRateValue': '{n}/s',
    'left.pulseRatePaused': 'En pause',
    'left.activeNeurons': 'Neurones actifs',
    'left.pulsesInTransit': 'Influx en transit',
    'left.regionsActive': 'Régions actives',
    'left.regions': 'Régions fonctionnelles',
    'left.regionsCount': '{n} RÉGIONS',
    'left.topTags': 'Tags fréquents',
    'left.searchTag': 'Rechercher ce tag',

    'right.topHubs': 'Hubs principaux',
    'right.recent': 'Mises à jour récentes',
    'right.topology': 'Topologie du réseau',
    'right.realLinks': 'Synapses explicites (wikilink)',
    'right.inferredLinks': 'Synapses de coactivation (même tag)',
    'right.internal': 'Synapses internes (même région)',
    'right.cross': 'Projections inter-régions',
    'right.avgDegree': 'Synapses / neurone',
    'right.maxHub': 'Degré max du hub',
    'right.isolatedPct': 'Neurones isolés',
    'right.guide': 'Guide des contrôles',
    'guide.drag': 'Glisser — pivoter le cerveau 3D et le nuage de neurones',
    'guide.clickNeuron': 'Clic sur un neurone — voir les détails et surligner ses synapses',
    'guide.dblClick': 'Double-clic sur un neurone — ouvrir la note directement',
    'guide.region': 'Clic sur une région à gauche — voir son profil fonctionnel',
    'guide.controls': 'Glisser — tourner la vue 3D ; Maj+glisser — déplacer ; molette — zoom',
    'guide.search': 'Rechercher — surligner les notes correspondantes',

    'right.back': '← Aperçu',
    'right.out': 'Sortants',
    'right.in': 'Entrants',
    'right.total': 'Total',
    'right.words': 'Mots',
    'right.role': 'Fonction · {role}',
    'right.coSecondary': 'Région coactive : {name}',
    'right.lastModified': 'Dernière modification {time}',
    'right.openNote': 'Ouvrir la note',
    'right.focus': 'Centrer',
    'right.outLinks': 'Synapses sortants',
    'right.inLinks': 'Synapses entrants',
    'right.inferLinks': 'Synapses de coactivation',
    'right.emptyOut': 'Ce neurone n’a pas encore de synapses sortants',
    'right.emptyIn': 'Pas encore référencé par d’autres neurones',
    'right.emptyInfer': 'Aucun lien de coactivation par tag',
    'right.regionTopTags': 'Tags fréquents de la région',
    'right.regionTopNodes': 'Neurones représentatifs',
    'right.emptyRegion': 'Aucune note dans cette région pour l’instant',
    'right.points': 'Notes',
    'right.internalSynapses': 'Synapses internes',
    'right.crossProjections': 'Projections croisées',
    'right.avgLinks': 'Liens moyens',

    'tooltip.synapses': '{n} synapses',
    'tooltip.isolated': ' (isolé)',
    'canvas.nodes': 'NŒUDS',
    'time.justNow': 'à l’instant',
    'time.minAgo': 'il y a {n} min',
    'time.hourAgo': 'il y a {n} h',
    'time.dayAgo': 'il y a {n} j',

    regions: {
      prefrontal: { name: 'Cortex préfrontal', role: 'Décision · Planification · Contrôle exécutif', desc: 'Centre de commandement du cerveau : planification d’objectifs, décision et autocontrôle. Contient bilans, plans d’affaires, politiques, processus et méthodes.' },
      motor: { name: 'Cortex moteur', role: 'Exécution · Automatisation · Développement', desc: 'Transforme les plans en actions. Contient RPA, workflows automatisés, scripts, compétences Agent et intégrations LLM.' },
      parietal: { name: 'Lobe pariétal', role: 'Données · Analyse · Affaires', desc: 'Intègre la perception spatiale et les informations multi-sources. Contient rapports BI, analyses de données, supply chain, tarification, ERP et systèmes d’entreprise.' },
      temporal: { name: 'Lobe temporal', role: 'Langage · Apprentissage · Communication', desc: 'Centre du langage et de la mémoire. Contient contenus marketing, collaboration, formation, synchronisation des connaissances et réglage de prompts.' },
      occipital: { name: 'Lobe occipital', role: 'Vision · Design · Médias', desc: 'Cortex visuel pour images et formes. Contient IA image et vidéo, design de logos, présentations et savoir visuel.' },
      limbic: { name: 'Système limbique', role: 'Émotion · Motivation · Mémoire', desc: 'Siège des émotions et de la mémoire à long terme (hippocampe inclus). Contient investissements, voyages, santé, sport et loisirs.' },
      cerebellum: { name: 'Cervelet', role: 'Coordination · Exploitation · Infrastructure', desc: 'Maintient l’équilibre et la coordination fine. Contient exploitation d’infrastructure, réseau, sécurité, stockage NAS et inspection de serveurs.' },
      brainstem: { name: 'Tronc cérébral', role: 'Base · Index · Non classé', desc: 'Centre vital reliant le cerveau au corps. Contient index, archives, répertoires et éléments non classés.' },
    },
  },

  // ------------------------------------------------------------------ Deutsch
  de: {
    'view.title': 'Neuraler Hirnatlas',
    'top.brand': 'Neuraler Hirnatlas',
    'ribbon.open': 'Neuralen Hirnatlas öffnen',
    'cmd.open': 'Neuralen Hirnatlas öffnen',
    'cmd.rescan': 'Vault neu scannen und neuralen Hirnatlas neu aufbauen',
    'notice.rescanned': 'Neuraler Hirnatlas: Vault neu gescannt',
    'notice.fileNotFound': 'Notizdatei nicht gefunden: {path}',

    'settings.title': 'Neuraler Hirnatlas · Einstellungen',
    'settings.language.name': 'Oberflächensprache',
    'settings.language.desc': 'Sprache der Plugin-Oberfläche wählen; Änderungen wirken sofort',
    'settings.language.auto': 'Automatisch (Obsidian folgen)',
    'settings.theme.name': 'Farbschema',
    'settings.theme.desc': 'Farbpalette für Oberfläche und 3D-Nervenkarte wählen; Änderungen wirken sofort',
    'theme.abyss': 'Tiefraumblau',
    'theme.aurora': 'Polarlicht-Türkis',
    'theme.nebula': 'Nebelviolett',
    'theme.ember': 'Glutamber',
    'theme.crimson': 'Karminrot',
    'theme.ice': 'Gletschereis',
    'theme.newyear2027': 'Neujahr 2027',
    'festive.greeting': 'Frohes neues Jahr 2027!',
    'top.themeTitle': 'Farbschema wechseln (aktuell: {name})',
    'notice.theme': 'Farbschema gewechselt: {name}',
    'settings.pulseRate.name': 'Feuerungsrate',
    'settings.pulseRate.desc': 'Neue Nervenimpulse pro Sekunde (0–40)',
    'settings.pulseEnabled.name': 'Feuerungsanimation aktivieren',
    'settings.pulseEnabled.desc': 'Aus: Die Zeichenfläche bleibt statisch und zeigt nur die neuronale Karte',
    'settings.showLabels.name': 'Regionsnamen anzeigen',
    'settings.showLabels.desc': 'Jede funktionelle Hirnregion auf der 3D-Leinwand beschriften (Präfrontal / Parietal / Temporal / Okzipital / Kleinhirn / Hirnstamm / Motorisch / Limbisch)',
    'settings.inferLinks.name': 'Tag-Koaktivierungssynapsen',
    'settings.inferLinks.desc': 'Notizen mit gleichem Tag automatisch schwach verbinden (max. 3 pro Notiz), damit auch Notizen ohne Wikilinks ins Netzwerk kommen',
    'settings.linkDim.name': 'Synapsenhelligkeit',
    'settings.linkDim.desc': '0,2 sehr blass · 1 normal · 2 hell',
    'settings.excludedFolders.name': 'Ausgeschlossene Ordner',
    'settings.excludedFolders.desc': 'Auszuschließende Ordnerpfade, durch Kommas getrennt (z. B. Templates, Archiv)',
    'settings.excludedFolders.placeholder': 'Templates, Archiv',
    'settings.autoOpen.name': 'Beim Start automatisch öffnen',
    'settings.autoOpen.desc': 'Öffnet den neuralen Hirnatlas beim Start von Obsidian in einem neuen Tab',
    'settings.rescan.name': 'Vault neu scannen',
    'settings.rescan.desc': 'Die neuronale Hirnkarte sofort aus den neuesten Notizen neu aufbauen',
    'settings.rescan.button': 'Neu scannen',

    'top.searchPlaceholder': 'Notizen / Tags suchen…',
    'top.fit': 'Einpassen',
    'top.fitTitle': '3D-Ansicht zurücksetzen und alles einpassen',
    'top.pulse': 'Feuerung',
    'top.pulseTitle': 'Feuerungsanimation umschalten',
    'top.rescan': 'Neu scannen',
    'top.rescanTitle': 'Vault neu scannen',
    'stage.hint': 'Ziehen zum Drehen der 3D-Ansicht · Umschalt+Ziehen zum Verschieben · Rad zum Zoomen · Klick zum Auswählen · Doppelklick zum Öffnen',
    'search.matches': '{n} Treffer',
    'search.noMatch': 'Keine Treffer',
    'indexing.title': 'Vault wird indexiert…',
    'indexing.footnote': 'Warte auf die Linkauflösung durch Obsidian',

    'left.overview': 'Vault-Übersicht',
    'left.notes': 'Notizen',
    'left.synapses': 'Synapsen',
    'left.tags': 'Tags',
    'left.avgDeg': 'Ø Verknüpfungen',
    'left.isolated': 'Isolierte Neuronen',
    'left.coverage': 'Verknüpfungsabdeckung',
    'left.footnote1': 'Wikilink-Abdeckung {coverage} % · {recent7} in den letzten 7 Tagen aktualisiert',
    'left.footnote2': 'Explizite Links {real} · Tag-Koaktivierung {inferred}',
    'left.realtime': 'Live-Nervenaktivität',
    'left.pulseRate': 'Feuerungsrate',
    'left.pulseRateValue': '{n}/s',
    'left.pulseRatePaused': 'Pausiert',
    'left.activeNeurons': 'Aktive Neuronen',
    'left.pulsesInTransit': 'Impulse unterwegs',
    'left.regionsActive': 'Aktive Regionen',
    'left.regions': 'Funktionelle Regionen',
    'left.regionsCount': '{n} REGIONEN',
    'left.topTags': 'Häufige Tags',
    'left.searchTag': 'Diesen Tag suchen',

    'right.topHubs': 'Top-Hubs',
    'right.recent': 'Kürzlich aktualisiert',
    'right.topology': 'Netzwerktopologie',
    'right.realLinks': 'Explizite Synapsen (Wikilink)',
    'right.inferredLinks': 'Koaktivierungssynapsen (gleicher Tag)',
    'right.internal': 'Interne Synapsen (gleiche Region)',
    'right.cross': 'Regionübergreifende Projektionen',
    'right.avgDegree': 'Synapsen / Neuron',
    'right.maxHub': 'Max. Hub-Grad',
    'right.isolatedPct': 'Isolierte Neuronen',
    'right.guide': 'Bedienungshilfe',
    'guide.drag': 'Ziehen — 3D-Gehirn und Neuronenvolke drehen',
    'guide.clickNeuron': 'Neuron anklicken — Details anzeigen und Synapsen hervorheben',
    'guide.dblClick': 'Doppelklick auf Neuron — Notiz direkt öffnen',
    'guide.region': 'Region links anklicken — Funktionsprofil anzeigen',
    'guide.controls': 'Ziehen — 3D-Ansicht drehen; Umschalt+Ziehen — verschieben; Rad — zoomen',
    'guide.search': 'Suchen — passende Notizen hervorheben',

    'right.back': '← Übersicht',
    'right.out': 'Aus',
    'right.in': 'Ein',
    'right.total': 'Gesamt',
    'right.words': 'Wörter',
    'right.role': 'Funktion · {role}',
    'right.coSecondary': 'Koaktive Region: {name}',
    'right.lastModified': 'Zuletzt geändert {time}',
    'right.openNote': 'Notiz öffnen',
    'right.focus': 'Fokussieren',
    'right.outLinks': 'Ausgehende Synapsen',
    'right.inLinks': 'Eingehende Synapsen',
    'right.inferLinks': 'Koaktivierungssynapsen',
    'right.emptyOut': 'Dieses Neuron hat noch keine ausgehenden Synapsen',
    'right.emptyIn': 'Noch von keinem anderen Neuron referenziert',
    'right.emptyInfer': 'Keine Koaktivierungslinks mit gleichem Tag',
    'right.regionTopTags': 'Häufige Regions-Tags',
    'right.regionTopNodes': 'Repräsentative Neuronen',
    'right.emptyRegion': 'Noch keine Notizen in dieser Region',
    'right.points': 'Notizen',
    'right.internalSynapses': 'Interne Synapsen',
    'right.crossProjections': 'Querprojektionen',
    'right.avgLinks': 'Ø Verknüpfungen',

    'tooltip.synapses': '{n} Synapsen',
    'tooltip.isolated': ' (isoliert)',
    'canvas.nodes': 'KNOTEN',
    'time.justNow': 'gerade eben',
    'time.minAgo': 'vor {n} Min.',
    'time.hourAgo': 'vor {n} Std.',
    'time.dayAgo': 'vor {n} Tgn.',

    regions: {
      prefrontal: { name: 'Präfrontaler Kortex', role: 'Entscheidung · Planung · Exekutivkontrolle', desc: 'Kommandozentrale des Gehirns für Zielplanung, Entscheidungen und Selbststeuerung. Enthält Reviews, Geschäftspläne, Richtlinien, Prozesse und Methoden.' },
      motor: { name: 'Motorischer Kortex', role: 'Ausführung · Automatisierung · Entwicklung', desc: 'Macht aus Plänen Taten. Enthält RPA, automatisierte Workflows, Skripte, Agent-Skills und LLM-Integrationen.' },
      parietal: { name: 'Parietallappen', role: 'Daten · Analyse · Business', desc: 'Integriert Raumwahrnehmung und Informationen aus mehreren Quellen. Enthält BI-Berichte, Datenanalysen, Lieferkette, Preisgestaltung, ERP und Unternehmenssysteme.' },
      temporal: { name: 'Temporallappen', role: 'Sprache · Lernen · Kommunikation', desc: 'Zentrum für Sprache und Gedächtnis. Enthält Marketingtexte, Zusammenarbeit, Schulungen, Wissenssynchronisation und Prompt-Tuning.' },
      occipital: { name: 'Okzipitallappen', role: 'Sehen · Design · Medien', desc: 'Sehrinde für Bilder und Formen. Enthält KI-Bild und -Video, Logodesign, Präsentationen und visuelles Wissen.' },
      limbic: { name: 'Limbisches System', role: 'Emotion · Motivation · Gedächtnis', desc: 'Sitz von Emotionen und Langzeitgedächtnis (inkl. Hippocampus). Enthält Investieren, Reisen, Gesundheit, Sport und Hobbys.' },
      cerebellum: { name: 'Kleinhirn', role: 'Koordination · Betrieb · Infrastruktur', desc: 'Hält Gleichgewicht und Feinabstimmung. Enthält Infrastrukturbetrieb, Netzwerk, Sicherheit, NAS-Speicher und Serverprüfung.' },
      brainstem: { name: 'Hirnstamm', role: 'Grundlagen · Index · Unsortiert', desc: 'Lebenswichtige Verbindung zwischen Gehirn und Körper. Enthält Indizes, Archive, Verzeichnisse und unsortiertes Material.' },
    },
  },

  // ------------------------------------------------------------------ Русский
  ru: {
    'view.title': 'Нейронный атлас мозга',
    'top.brand': 'Нейронный атлас мозга',
    'ribbon.open': 'Открыть Нейронный атлас мозга',
    'cmd.open': 'Открыть Нейронный атлас мозга',
    'cmd.rescan': 'Пересканировать хранилище и перестроить Нейронный атлас мозга',
    'notice.rescanned': 'Нейронный атлас мозга: хранилище пересканировано',
    'notice.fileNotFound': 'Файл заметки не найден: {path}',

    'settings.title': 'Нейронный атлас мозга · Настройки',
    'settings.language.name': 'Язык интерфейса',
    'settings.language.desc': 'Выберите язык интерфейса плагина; изменения применяются сразу',
    'settings.language.auto': 'Автоматически (как в Obsidian)',
    'settings.theme.name': 'Цветовая схема',
    'settings.theme.desc': 'Выберите палитру интерфейса и 3D-карты нейронов; применяется сразу',
    'theme.abyss': 'Глубокий космос',
    'theme.aurora': 'Полярное сияние',
    'theme.nebula': 'Туманность',
    'theme.ember': 'Янтарная лава',
    'theme.crimson': 'Багровое пламя',
    'theme.ice': 'Ледник',
    'theme.newyear2027': 'Новый год 2027',
    'festive.greeting': 'С Новым 2027 годом!',
    'top.themeTitle': 'Сменить цветовую схему (сейчас: {name})',
    'notice.theme': 'Цветовая схема изменена: {name}',
    'settings.pulseRate.name': 'Частота разрядов',
    'settings.pulseRate.desc': 'Число новых нервных импульсов в секунду (0–40)',
    'settings.pulseEnabled.name': 'Включить анимацию разрядов',
    'settings.pulseEnabled.desc': 'Выключено: холст неподвижен и показывает только статическую нейрокарту',
    'settings.showLabels.name': 'Показывать названия зон',
    'settings.showLabels.desc': 'Подписывать функциональные зоны на 3D-холсте (Префронтальная / Теменная / Височная / Затылочная / Мозжечок / Ствол мозга / Моторная / Лимбическая)',
    'settings.inferLinks.name': 'Синапсы коактивации по тегам',
    'settings.inferLinks.desc': 'Автоматически связывать заметки с общим тегом (до 3 на заметку), чтобы в сеть входили и заметки без вики-ссылок',
    'settings.linkDim.name': 'Яркость синапсов',
    'settings.linkDim.desc': '0,2 бледно · 1 обычная · 2 ярко',
    'settings.excludedFolders.name': 'Исключённые папки',
    'settings.excludedFolders.desc': 'Префиксы путей для исключения, через запятую (напр. Templates, Архив)',
    'settings.excludedFolders.placeholder': 'Templates, Архив',
    'settings.autoOpen.name': 'Открывать при запуске',
    'settings.autoOpen.desc': 'Открывать Нейронный атлас мозга в новой вкладке при запуске Obsidian',
    'settings.rescan.name': 'Пересканировать хранилище',
    'settings.rescan.desc': 'Немедленно перестроить нейрокарту мозга по последним заметкам',
    'settings.rescan.button': 'Пересканировать',

    'top.searchPlaceholder': 'Поиск заметок / тегов…',
    'top.fit': 'Обзор',
    'top.fitTitle': 'Сбросить 3D-вид и показать всё',
    'top.pulse': 'Разряд',
    'top.pulseTitle': 'Переключить анимацию разрядов',
    'top.rescan': 'Скан',
    'top.rescanTitle': 'Пересканировать хранилище',
    'stage.hint': 'Перетаскивайте для вращения 3D · Shift+перетаскивание для сдвига · Колесо для масштаба · Клик для выбора · Двойной клик для открытия',
    'search.matches': '{n} совпадений',
    'search.noMatch': 'Нет совпадений',
    'indexing.title': 'Индексация хранилища…',
    'indexing.footnote': 'Ожидание обработки ссылок Obsidian',

    'left.overview': 'Обзор хранилища',
    'left.notes': 'Заметки',
    'left.synapses': 'Синапсы',
    'left.tags': 'Теги',
    'left.avgDeg': 'Средние связи',
    'left.isolated': 'Изолированные',
    'left.coverage': 'Покрытие связями',
    'left.footnote1': 'Покрытие вики-ссылками {coverage}% · обновлено за 7 дней: {recent7}',
    'left.footnote2': 'Явные ссылки {real} · коактивация по тегам {inferred}',
    'left.realtime': 'Активность нейросети',
    'left.pulseRate': 'Частота разрядов',
    'left.pulseRateValue': '{n}/с',
    'left.pulseRatePaused': 'Пауза',
    'left.activeNeurons': 'Активные нейроны',
    'left.pulsesInTransit': 'Импульсы в пути',
    'left.regionsActive': 'Активные зоны',
    'left.regions': 'Функциональные зоны',
    'left.regionsCount': '{n} ЗОН',
    'left.topTags': 'Частые теги',
    'left.searchTag': 'Искать этот тег',

    'right.topHubs': 'Главные узлы',
    'right.recent': 'Недавно обновлённые',
    'right.topology': 'Топология сети',
    'right.realLinks': 'Явные синапсы (вики-ссылки)',
    'right.inferredLinks': 'Синапсы коактивации (общий тег)',
    'right.internal': 'Внутренние синапсы (одна зона)',
    'right.cross': 'Межзональные проекции',
    'right.avgDegree': 'Синапсов на нейрон',
    'right.maxHub': 'Макс. степень узла',
    'right.isolatedPct': 'Доля изолированных',
    'right.guide': 'Шпаргалка по управлению',
    'guide.drag': 'Перетаскивание — вращение 3D-мозга и облака нейронов',
    'guide.clickNeuron': 'Клик по нейрону — подробности и подсветка синапсов',
    'guide.dblClick': 'Двойной клик по нейрону — открыть заметку',
    'guide.region': 'Клик по зоне слева — профиль функции',
    'guide.controls': 'Перетаскивание — вращение 3D; Shift+перетаскивание — сдвиг; колесо — масштаб',
    'guide.search': 'Поиск — подсветка совпадающих заметок',

    'right.back': '← Обзор',
    'right.out': 'Исх.',
    'right.in': 'Вх.',
    'right.total': 'Всего',
    'right.words': 'Слова',
    'right.role': 'Функция · {role}',
    'right.coSecondary': 'Совместная зона: {name}',
    'right.lastModified': 'Изменено {time}',
    'right.openNote': 'Открыть заметку',
    'right.focus': 'В центр',
    'right.outLinks': 'Исходящие синапсы',
    'right.inLinks': 'Входящие синапсы',
    'right.inferLinks': 'Синапсы коактивации',
    'right.emptyOut': 'У этого нейрона пока нет исходящих синапсов',
    'right.emptyIn': 'Пока не упоминается другими нейронами',
    'right.emptyInfer': 'Нет связей коактивации по тегу',
    'right.regionTopTags': 'Частые теги зоны',
    'right.regionTopNodes': 'Представительные нейроны',
    'right.emptyRegion': 'В этой зоне пока нет заметок',
    'right.points': 'Заметки',
    'right.internalSynapses': 'Внутренние синапсы',
    'right.crossProjections': 'Межзональные проекции',
    'right.avgLinks': 'Средние связи',

    'tooltip.synapses': '{n} синапсов',
    'tooltip.isolated': ' (изолирован)',
    'canvas.nodes': 'УЗЛЫ',
    'time.justNow': 'только что',
    'time.minAgo': '{n} мин назад',
    'time.hourAgo': '{n} ч назад',
    'time.dayAgo': '{n} дн назад',

    regions: {
      prefrontal: { name: 'Префронтальная кора', role: 'Решения · Планирование · Контроль', desc: 'Командный центр мозга: планирование целей, принятие решений и самоуправление. Хранит обзоры, бизнес-планы, регламенты, процессы и методики.' },
      motor: { name: 'Моторная кора', role: 'Исполнение · Автоматизация · Разработка', desc: 'Превращает планы в действия. Хранит RPA, автоматизированные процессы, скрипты, навыки агентов и интеграции LLM.' },
      parietal: { name: 'Теменная доля', role: 'Данные · Анализ · Бизнес', desc: 'Интегрирует пространственное восприятие и данные из многих источников. Хранит BI-отчёты, аналитику, цепочки поставок, ценообразование, ERP и корпоративные системы.' },
      temporal: { name: 'Височная доля', role: 'Язык · Обучение · Общение', desc: 'Центр языка и памяти. Хранит маркетинговые тексты, совместную работу, обучение, синхронизацию знаний и настройку промптов.' },
      occipital: { name: 'Затылочная доля', role: 'Зрение · Дизайн · Медиа', desc: 'Зрительная кора для образов и форм. Хранит ИИ-изображения и видео, дизайн логотипов, презентации и визуальные материалы.' },
      limbic: { name: 'Лимбическая система', role: 'Эмоции · Мотивация · Память', desc: 'Обитель эмоций и долговременной памяти (включая гиппокамп). Хранит инвестиции, путешествия, здоровье, спорт и хобби.' },
      cerebellum: { name: 'Мозжечок', role: 'Координация · Эксплуатация · Инфраструктура', desc: 'Поддерживает баланс и точную координацию. Хранит эксплуатацию инфраструктуры, сети, безопасность, NAS и осмотр серверов.' },
      brainstem: { name: 'Ствол мозга', role: 'База · Индекс · Без категории', desc: 'Жизненный центр, связывающий мозг и тело. Хранит индексы, архивы, каталоги и неразобранные материалы.' },
    },
  },
};

let _locale = 'en';

function normalizeLocaleCode(raw) {
  const s = String(raw || '').toLowerCase().replace(/_/g, '-');
  if (!s) return 'en';
  if (s.indexOf('zh') === 0) return 'zh';
  if (s.indexOf('ja') === 0) return 'ja';
  if (s.indexOf('ko') === 0) return 'ko';
  if (s.indexOf('es') === 0) return 'es';
  if (s.indexOf('fr') === 0) return 'fr';
  if (s.indexOf('de') === 0) return 'de';
  if (s.indexOf('ru') === 0) return 'ru';
  return 'en';
}

function resolveLocale(setting) {
  if (setting && setting !== 'auto') return normalizeLocaleCode(setting);
  let raw = '';
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      raw = window.localStorage.getItem('language') || window.localStorage.getItem('locale') || '';
    }
  } catch (e) { raw = ''; }
  if (!raw) {
    try { raw = (typeof moment !== 'undefined' && moment.locale) ? moment.locale() : ''; } catch (e) { raw = ''; }
  }
  if (!raw) {
    try { raw = (typeof navigator !== 'undefined' && navigator.language) || ''; } catch (e) { raw = ''; }
  }
  return normalizeLocaleCode(raw);
}

function setLocale(setting) {
  _locale = resolveLocale(setting);
  return _locale;
}
function getLocale() { return _locale; }

function t(key, vars) {
  const loc = I18N[_locale] || I18N.en;
  let s = loc[key];
  if (s == null) s = I18N.en[key];
  if (s == null) s = I18N.zh[key];
  if (s == null) return key;
  if (vars) {
    s = String(s).replace(/\{(\w+)\}/g, function (m, k) {
      return vars[k] != null ? String(vars[k]) : m;
    });
  }
  return s;
}

function localeLabel(code) {
  if (!code || code === 'auto') return t('settings.language.auto');
  return LOCALE_NAMES[code] || code;
}

function i18nRegion(id, field) {
  const loc = I18N[_locale] || I18N.en;
  const a = (loc.regions && loc.regions[id]) || (I18N.en.regions && I18N.en.regions[id]) || (I18N.zh.regions && I18N.zh.regions[id]) || {};
  if (a[field] != null) return a[field];
  const b = (I18N.zh.regions && I18N.zh.regions[id]) || {};
  return b[field] != null ? b[field] : '';
}

// 初始按「自动」解析，插件 onload 时再按用户设置覆盖
setLocale('auto');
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
    const cls = classifyNote(clean, file.basename, file.path);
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
// ============================================================================
// 30_layout.js  —  脑区布局（3D 体积）+ 突触曲线
//   · x / y：脑区椭圆内的黄金角螺旋
//   · z：在脑体积内按深度分布（由脑轮廓厚度约束，形成前后景）
//   · 神经元按 z 深度铺开在 3D 脑壳体积内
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
// ============================================================================
// 40_canvas.js  —  大脑神经图谱 3D Canvas 渲染引擎
//   ├─ 3D 脑壳：切片环 + 经线骨架 + 小脑/脑干 线框（与神经元云共用相机，随拖拽旋转）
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
    this.theme = themeById(this.opts.theme || DEFAULT_THEME);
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
    // 新年主题烟花装饰（仅 festive 主题激活）
    this._fw = [];
    this._fwFlashes = [];
    this._fwTimer = 0.25;
    this._fwSeed = 0;
    this._fwTime = 0;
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
            // 拖拽旋转 3D 视角（脑壳与神经元云一起绕中心旋转）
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

  // ------------------------------------------------------------------ 3D 全息脑壳
  _ensureBrainShell() {
    if (this.shell) return;
    // 大脑皮层外轮廓：11 段三次贝塞尔 → 采样为闭合三维曲线（z=0 赤道面）
    const segs = [
      [176, 330, 160, 268, 198, 196, 262, 152],
      [262, 152, 310, 118, 372, 96, 448, 92],
      [448, 92, 540, 86, 620, 104, 690, 142],
      [690, 142, 760, 178, 812, 226, 840, 292],
      [840, 292, 858, 340, 846, 400, 800, 440],
      [800, 440, 764, 470, 720, 486, 682, 480],
      [682, 480, 648, 476, 622, 498, 600, 520],
      [600, 520, 570, 548, 520, 556, 468, 540],
      [468, 540, 420, 526, 372, 520, 318, 534],
      [318, 534, 262, 548, 208, 512, 184, 458],
      [184, 458, 166, 416, 168, 372, 176, 330],
    ];
    const STEPS = 11;
    const outline = [];
    for (const g of segs) {
      for (let j = 0; j < STEPS; j++) {
        const t = j / STEPS, u = 1 - t;
        outline.push({
          x: u * u * u * g[0] + 3 * u * u * t * g[2] + 3 * u * t * t * g[4] + t * t * t * g[6],
          y: u * u * u * g[1] + 3 * u * u * t * g[3] + 3 * u * t * t * g[5] + t * t * t * g[7],
        });
      }
    }
    // 经线骨架：沿轮廓均匀挑 18 个点，各自在 z 方向绕成一条半椭圆弧
    const ribIdx = [];
    const ribStep = Math.max(1, Math.round(outline.length / 18));
    for (let i = 0; i < outline.length; i += ribStep) ribIdx.push(i);
    this.shell = {
      cx: 512, cy: 342, D: 205, outline: outline, ribIdx: ribIdx,
      cereb: { cx: 720, cy: 506, rx: 96, ry: 58, rz: 74 },
      stem: { x0: 545, x1: 552, y0: 468, y1: 704, r0: 40, r1: 24 },
    };
  }

  _setCam() {
    const yaw = this.cam.yaw, pitch = this.cam.pitch;
    this._cy = Math.cos(yaw); this._sy = Math.sin(yaw);
    this._cp = Math.cos(pitch); this._sp = Math.sin(pitch);
  }

  _projPoint(x, y, z) {
    const x0 = x - SCENE_CX, y0 = y - SCENE_CY;
    const x1 = x0 * this._cy + z * this._sy;
    const z1 = -x0 * this._sy + z * this._cy;
    const y2 = y0 * this._cp - z1 * this._sp;
    const z2 = y0 * this._sp + z1 * this._cp;
    const k = CAM_FOCAL / Math.max(CAM_FOCAL * 0.45, CAM_FOCAL - z2);
    return [SCENE_CX + x1 * k, SCENE_CY + y2 * k, z2];
  }

  // 3D 全息脑壳：切片环 + 经线骨架 + 小脑椭球 + 脑干线框，全部走同一台 3D 相机
  paintBrain(ctx) {
    this._ensureBrainShell();
    const sh = this.shell, th = this.theme.canvas;
    this._setCam();
    const outline = sh.outline, N = outline.length;

    // ---- 1) 切片：沿 z 方向按 θ 切出 9 层轮廓环（法线缩放 cosθ，z = D·sinθ） ----
    const sliceDefs = [-1.20, -0.86, -0.52, -0.18, 0, 0.18, 0.52, 0.86, 1.20];
    const slices = [];
    for (const slTh of sliceDefs) {
      const sc = Math.max(0.06, Math.cos(slTh)), z = sh.D * Math.sin(slTh);
      const proj = [];
      let zsum = 0;
      for (let i = 0; i < N; i++) {
        const p = outline[i];
        const q = this._projPoint(sh.cx + (p.x - sh.cx) * sc, sh.cy + (p.y - sh.cy) * sc, z);
        proj.push(q); zsum += q[2];
      }
      slices.push({ th: slTh, zavg: zsum / N, proj: proj });
    }
    slices.sort((a, b) => a.zavg - b.zavg); // 远 → 近

    const tracePoly = (ctx, pts, close) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      if (close) ctx.closePath();
    };

    // ---- 2) 玻璃脑体：切片由远及近叠色 ----
    for (const sl of slices) {
      tracePoly(ctx, sl.proj, true);
      const front = clamp((sl.zavg + 260) / 520, 0, 1);
      ctx.fillStyle = rgba(th.fill, (0.045 + 0.075 * front).toFixed(3));
      ctx.fill();
    }

    // ---- 3) 经线骨架（连接各切片对应点，形成体积感） ----
    const ribBack = new Path2D(), ribFront = new Path2D();
    const RIB_STEPS = 10;
    for (const idx of sh.ribIdx) {
      const p = outline[idx];
      const tmp = [];
      let zsum = 0;
      for (let k = 0; k <= RIB_STEPS; k++) {
        const rTh = -1.42 + (2.84 * k) / RIB_STEPS;
        const sc = Math.cos(rTh), z = sh.D * Math.sin(rTh);
        const q = this._projPoint(sh.cx + (p.x - sh.cx) * sc, sh.cy + (p.y - sh.cy) * sc, z);
        tmp.push(q); zsum += q[2];
      }
      const dest = (zsum / tmp.length) >= 0 ? ribFront : ribBack;
      dest.moveTo(tmp[0][0], tmp[0][1]);
      for (let i = 1; i < tmp.length; i++) dest.lineTo(tmp[i][0], tmp[i][1]);
    }
    ctx.save();
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = rgba(th.ribBack, 0.10);
    ctx.stroke(ribBack);
    ctx.strokeStyle = rgba(th.ribFront, 0.185);
    ctx.stroke(ribFront);
    ctx.restore();

    // ---- 4) 切片环：越靠前越亮，赤道环单独加辉光 ----
    ctx.save();
    for (const sl of slices) {
      if (sl.th === 0) continue;
      tracePoly(ctx, sl.proj, true);
      const front = clamp((sl.zavg + 280) / 560, 0, 1);
      const a = 0.09 + 0.24 * Math.pow(front, 1.5);
      ctx.strokeStyle = rgba(th.shell, a.toFixed(3));
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    const eq = slices.find(sl => sl.th === 0);
    if (eq) {
      ctx.save();
      tracePoly(ctx, eq.proj, true);
      const front = clamp((eq.zavg + 280) / 560, 0, 1);
      ctx.strokeStyle = rgba(th.eq, (0.34 + 0.24 * front).toFixed(3));
      ctx.lineWidth = 1.7;
      ctx.shadowColor = rgba(th.glow, 0.85);
      ctx.shadowBlur = 13;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // ---- 5) 小脑椭球线框 ----
    const ce = sh.cereb;
    const ceP = new Path2D();
    const RING = 26;
    for (const lat of [-1.02, -0.52, 0, 0.52, 1.02]) {
      const rr = Math.cos(lat), yy = ce.cy + ce.ry * Math.sin(lat);
      for (let k = 0; k <= RING; k++) {
        const ph = (k / RING) * TAU;
        const q = this._projPoint(ce.cx + ce.rx * rr * Math.cos(ph), yy, ce.rz * rr * Math.sin(ph));
        if (k === 0) ceP.moveTo(q[0], q[1]); else ceP.lineTo(q[0], q[1]);
      }
      ceP.closePath();
    }
    for (let j = 0; j < 6; j++) {
      const ph = (j / 6) * TAU;
      for (let k = 0; k <= 14; k++) {
        const lat = -1.45 + (2.9 * k) / 14;
        const q = this._projPoint(ce.cx + ce.rx * Math.cos(lat) * Math.cos(ph), ce.cy + ce.ry * Math.sin(lat), ce.rz * Math.cos(lat) * Math.sin(ph));
        if (k === 0) ceP.moveTo(q[0], q[1]); else ceP.lineTo(q[0], q[1]);
      }
    }
    ctx.save();
    ctx.strokeStyle = rgba(th.shell, 0.28);
    ctx.lineWidth = 0.85;
    ctx.stroke(ceP);
    ctx.restore();

    // ---- 6) 脑干线框（沿 y 收窄的圆管） ----
    const st = sh.stem;
    const stP = new Path2D();
    const SRING = 22;
    const stemAt = (t) => {
      const y = st.y0 + (st.y1 - st.y0) * t;
      return { y: y, cx: st.x0 + (st.x1 - st.x0) * t, r: st.r0 + (st.r1 - st.r0) * t };
    };
    for (let i = 0; i <= 8; i++) {
      const o = stemAt(i / 8);
      for (let k = 0; k <= SRING; k++) {
        const a = (k / SRING) * TAU;
        const q = this._projPoint(o.cx + o.r * 0.92 * Math.cos(a), o.y, o.r * 0.96 * Math.sin(a));
        if (k === 0) stP.moveTo(q[0], q[1]); else stP.lineTo(q[0], q[1]);
      }
      stP.closePath();
    }
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * TAU;
      for (let k = 0; k <= 10; k++) {
        const o = stemAt(k / 10);
        const q = this._projPoint(o.cx + o.r * 0.92 * Math.cos(a), o.y, o.r * 0.96 * Math.sin(a));
        if (k === 0) stP.moveTo(q[0], q[1]); else stP.lineTo(q[0], q[1]);
      }
    }
    ctx.save();
    ctx.strokeStyle = rgba(th.shell, 0.26);
    ctx.lineWidth = 0.85;
    ctx.stroke(stP);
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
    const th = this.theme.canvas;
    const pw = this.staticCanvas.width, ph = this.staticCanvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 深空星尘（屏幕坐标）
    const star = (i) => {
      const sx = (rand01(i * 7349 + 11) * w);
      const sy = (rand01(i * 9187 + 29) * h);
      const a = 0.05 + rand01(i * 3323 + 7) * 0.13;
      ctx.fillStyle = rgba(th.star, a.toFixed(3));
      ctx.fillRect(sx, sy, 1.4, 1.4);
    };
    for (let i = 0; i < 60; i++) star(i);

    const d = this.data;
    if (d && !d.notReady) this._ensureSprites();

    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.scale(v.s, v.s);

    // 3D 全息脑壳（随相机旋转）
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
    const th = this.theme.canvas;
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
          ctx.strokeStyle = rgba(th.infer, (0.20 * dim * fade).toFixed(3));
          ctx.lineWidth = 0.7;
          ctx.stroke(infer);
          ctx.restore();
        }
        const cross = mp.get('cross');
        if (cross) {
          ctx.strokeStyle = rgba(th.cross, (0.15 * dim * fade).toFixed(3));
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
    const th = this.theme.canvas;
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
      const subText = i18nRegion(rs.id, 'name') + '  ·  ' + rs.count + ' ' + t('canvas.nodes');
      const w2 = ctx.measureText(subText).width;
      const pw = Math.max(w1, w2) + 20;
      ctx.fillStyle = rgba(th.plate, 0.66);
      if (ctx.roundRect) {
        ctx.beginPath(); ctx.roundRect(lx - pw / 2, ly - 14, pw, 31, 6); ctx.fill();
      } else {
        ctx.fillRect(lx - pw / 2, ly - 14, pw, 31);
      }

      // 主标题：英文大写（参考图风格）
      ctx.font = '800 13px ' + FONT_ZH;
      try { ctx.letterSpacing = '1.7px'; } catch (e) { /* ignore */ }
      ctx.strokeStyle = rgba(th.plateStroke, 0.92);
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
      ctx.strokeStyle = rgba(this.theme.canvas.highlight, 0.85);
      for (const id of this.searchHits) {
        const nd = d.nodes[id];
        if (!nd) continue;
        ctx.beginPath(); ctx.arc(nd.px, nd.py, nd.r * (nd.pk || 1) + 3.5, 0, TAU); ctx.stroke();
      }
      // 仅给最匹配的前若干个节点加文字标签，避免堆叠
      if (this.view.s > 0.55) {
        for (const id of (this._searchLabelIds || [])) {
          const nd = d.nodes[id];
          if (nd) this._label(ctx, nd.title, nd.px, nd.py - nd.r * (nd.pk || 1) - 7, rgba(this.theme.canvas.highlightText, 0.96), rgba(this.theme.canvas.plate, 0.78));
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
        this._label(ctx, nd.title, nd.px, nd.py - vr - 15, rgba(this.theme.canvas.title, 0.98), rgba(this.theme.canvas.titleBg, 0.82), true);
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

  // ------------------------------------------------------------------ 2027 新年烟花装饰
  _spawnFirework() {
    const w = this.cssW, h = this.cssH;
    if (!w || !h) return;
    const cols = this.theme.canvas.fw || [[255, 214, 120], [255, 118, 96], [255, 240, 200]];
    const col = cols[this._fwSeed % cols.length];
    // 避开画布中心（保持大脑主体清晰），集中在两侧与上方
    const zone = this._fwSeed % 3;
    const cx = zone === 0 ? w * (0.08 + Math.random() * 0.20)
      : zone === 1 ? w * (0.72 + Math.random() * 0.20)
      : w * (0.28 + Math.random() * 0.44);
    const cy = zone === 2 ? h * (0.07 + Math.random() * 0.11) : h * (0.10 + Math.random() * 0.34);
    const n = 38 + Math.floor(Math.random() * 14);
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU + Math.random() * 0.12;
      const sp = (42 + Math.random() * 78) * (0.55 + 0.45 * Math.abs(Math.sin(i * 1.7 + this._fwSeed)));
      this._fw.push({
        x: cx, y: cy,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 0, max: 0.95 + Math.random() * 0.75,
        size: 1.3 + Math.random() * 1.5,
        col: (i % 5 === 0 && cols.length > 1) ? cols[(this._fwSeed + 1) % cols.length] : col,
      });
    }
    this._fwFlashes.push({ x: cx, y: cy, age: 0, max: 0.32, col: col });
    if (this._fw.length > 420) this._fw.splice(0, this._fw.length - 420);
    if (this._fwFlashes.length > 6) this._fwFlashes.shift();
  }

  _updateFireworks(dt) {
    this._fwTime += dt;
    this._fwTimer -= dt;
    if (this._fwTimer <= 0) {
      this._fwTimer = 0.55 + Math.random() * 0.55;
      this._spawnFirework();
      this._fwSeed++;
    }
    for (let i = this._fwFlashes.length - 1; i >= 0; i--) {
      const f = this._fwFlashes[i];
      f.age += dt;
      if (f.age >= f.max) this._fwFlashes.splice(i, 1);
    }
    const drag = Math.exp(-1.15 * dt);
    let w = 0;
    for (let i = 0; i < this._fw.length; i++) {
      const p = this._fw[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      p.vy += 30 * dt;
      p.vx *= drag; p.vy *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt;
      this._fw[w++] = p;
    }
    this._fw.length = w;
  }

  _drawFireworks(ctx, w, h) {
    const cols = this.theme.canvas.fw || [[255, 214, 120], [255, 118, 96], [255, 240, 200]];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // 飘升的金粉
    for (let i = 0; i < 26; i++) {
      const sp = 9 + rand01(i * 733 + 3) * 20;
      const span = h + 30;
      const y = h + 10 - ((this._fwTime * sp + rand01(i * 919 + 11) * span) % span);
      const x = rand01(i * 577 + 5) * w + Math.sin(this._fwTime * 0.7 + i * 1.3) * 12;
      const tw = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(this._fwTime * 2.2 + i * 1.7));
      const col = cols[i % cols.length];
      const a = tw * (0.25 + 0.55 * (y / h));
      ctx.fillStyle = rgba(col, (a * 0.35).toFixed(3));
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(col, a.toFixed(3));
      ctx.beginPath(); ctx.arc(x, y, 1.05, 0, TAU); ctx.fill();
    }

    // 爆心闪光
    for (let i = 0; i < this._fwFlashes.length; i++) {
      const f = this._fwFlashes[i];
      const t = 1 - f.age / f.max;
      const R = 34 + 58 * (1 - t);
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
      g.addColorStop(0, rgba(f.col, (0.5 * t * t).toFixed(3)));
      g.addColorStop(0.5, rgba(f.col, (0.18 * t * t).toFixed(3)));
      g.addColorStop(1, rgba(f.col, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(f.x, f.y, R, 0, TAU); ctx.fill();
    }

    // 烟花火星（拖尾 + 光晕 + 亮核）
    for (let i = 0; i < this._fw.length; i++) {
      const p = this._fw[i];
      const t = p.life / p.max;
      const a = Math.pow(1 - t, 1.15);
      const tw = 0.72 + 0.28 * Math.sin(this._fwTime * 26 + p.x * 0.13);
      const al = a * tw;
      ctx.strokeStyle = rgba(p.col, (al * 0.55).toFixed(3));
      ctx.lineWidth = p.size * 0.9;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.045, p.y - p.vy * 0.045);
      ctx.stroke();
      ctx.fillStyle = rgba(p.col, (al * 0.28).toFixed(3));
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 2.6, 0, TAU); ctx.fill();
      ctx.fillStyle = rgba(p.col, Math.min(1, al * 1.05).toFixed(3));
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.85, 0, TAU); ctx.fill();
    }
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

    if (this.theme.festive) this._updateFireworks(dt);
    this._updateAnim(dt);

    const ctx = this.ctx, dpr = this.dpr, w = this.cssW, h = this.cssH;
    // 背景
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!this._bgGrad) {
      const g = ctx.createRadialGradient(
        w * 0.5 * dpr, h * 0.46 * dpr, 30 * dpr,
        w * 0.5 * dpr, h * 0.5 * dpr, Math.max(w, h) * 0.72 * dpr
      );
      const bg = this.theme.canvas.bg;
      g.addColorStop(0, bg[0]);
      g.addColorStop(0.55, bg[1]);
      g.addColorStop(1, bg[2]);
      this._bgGrad = g;
    }
    ctx.fillStyle = this._bgGrad;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // 新年主题：烟花与金粉（屏幕空间，位于神经元之后）
    if (this.theme.festive) {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._drawFireworks(ctx, w, h);
      ctx.restore();
    }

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

  refreshLabels() {
    this._staticDirty = true;
  }

  // 切换配色主题：重建发光精灵与背景渐变，并在下一帧重绘静态层
  setTheme(id) {
    const th = themeById(id);
    if (this.theme && this.theme.id === th.id) return;
    this.theme = th;
    this.sprites = null;
    this._bgGrad = null;
    this._fw = [];
    this._fwFlashes = [];
    this._fwTimer = 0.25;
    this._fwTime = 0;
    this._staticDirty = true;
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
    this._fw.length = 0; this._fwFlashes.length = 0;
  }
}
// ============================================================================
// 50_view.js  —  神经脑图谱主视图（工具栏 + 左侧指标 + 画布 + 右侧详情）
// ============================================================================

class BrainView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.renderer = null;
    this.data = null;
    this.selectedNodeId = -1;
    this.selectedRegion = null;
    this.selectedPath = null;
    this._refreshT = 0;
    this._rtTimer = 0;
    this._searchT = 0;
    this._searchHits = [];
    this._wordCache = new Map();
    this._pendingWordId = -1;
    this._mounted = false;
    this._stage = null;
    this._leftEl = null;
    this._rightEl = null;
    this._tipEl = null;
    this._searchEl = null;
  }

  getViewType() { return VIEW_TYPE_BRAIN; }
  getDisplayText() { return t('view.title'); }
  getIcon() { return 'brain'; }

  async onOpen() {
    this.contentEl.classList.add('nbg-root');
    this._buildShell();
    this._mountRenderer();
    this._bindVaultEvents();
    this.rebuild(true);
    this._rtTimer = window.setInterval(() => this._updateRealtime(), 400);
    this.registerInterval(this._rtTimer);

    // 启动索引可能尚未完成：稍后再校验一次链接解析数量
    const self = this;
    this._laterTimers = [
      window.setTimeout(function () { self._checkResolvedGrow(); }, 2500),
      window.setTimeout(function () { self._checkResolvedGrow(); }, 6500),
    ];
  }

  async onClose() {
    if (this._refreshT) window.clearTimeout(this._refreshT);
    if (this._searchT) window.clearTimeout(this._searchT);
    if (this._laterTimers) this._laterTimers.forEach(function (t) { window.clearTimeout(t); });
    if (this.renderer) { this.renderer.destroy(); this.renderer = null; }
  }

  // ------------------------------------------------------------------ 骨架
  _buildShell() {
    const vaultName = (this.app.vault.getName && this.app.vault.getName()) || 'Vault';
    const themeId = themeById(this.plugin.settings.theme || DEFAULT_THEME).id;
    this.contentEl.innerHTML =
      '<div class="nbg-shell" data-nbg-theme="' + esc(themeId) + '">' +
        '<header class="nbg-top">' +
          '<div class="nbg-brand">' +
            '<span class="nbg-live"></span>' +
            '<span class="nbg-brand-t">' + esc(t('top.brand')) + '</span>' +
            '<span class="nbg-brand-e">NEURAL BRAIN ATLAS</span>' +
            '<span class="nbg-festive">' + esc(t('festive.greeting')) + '</span>' +
          '</div>' +
          '<div class="nbg-searchwrap">' +
            '<svg class="nbg-sicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20.5 20.5l-4-4"/></svg>' +
            '<input class="nbg-search" type="text" placeholder="' + esc(t('top.searchPlaceholder')) + '" spellcheck="false" autocomplete="off"/>' +
            '<span class="nbg-searchcount"></span>' +
          '</div>' +
          '<div class="nbg-btns">' +
            '<button class="nbg-btn" data-act="fit" title="' + esc(t('top.fitTitle')) + '">' + esc(t('top.fit')) + '</button>' +
            '<button class="nbg-btn' + (this.plugin.settings.pulseEnabled ? ' nbg-btn-on' : '') + '" data-act="pulse" title="' + esc(t('top.pulseTitle')) + '">' + esc(t('top.pulse')) + '</button>' +
            '<button class="nbg-btn" data-act="rescan" title="' + esc(t('top.rescanTitle')) + '">' + esc(t('top.rescan')) + '</button>' +
            '<button class="nbg-btn nbg-btn-icon" data-act="theme" title="' + esc(t('top.themeTitle', { name: t('theme.' + themeId) })) + '" aria-label="' + esc(t('settings.theme.name')) + '">' +
              '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.9 2-1.8 0-.9-.6-1.4-.6-2.2 0-.8.7-1.4 1.6-1.4H17a4 4 0 0 0 4-4c0-4.8-4-8.6-9-8.6z"/><circle cx="7.8" cy="11.2" r="1"/><circle cx="10.4" cy="7.4" r="1"/><circle cx="14.8" cy="7.6" r="1"/></svg>' +
            '</button>' +
          '</div>' +
        '</header>' +
        '<div class="nbg-body">' +
          '<aside class="nbg-side nbg-left"></aside>' +
          '<div class="nbg-stage">' +
            '<div class="nbg-tip" hidden></div>' +
            '<div class="nbg-hint">' + esc(t('stage.hint')) + '</div>' +
            '<div class="nbg-vault">' + esc(vaultName) + '</div>' +
          '</div>' +
          '<aside class="nbg-side nbg-right"></aside>' +
        '</div>' +
      '</div>';

    this._shell = this.contentEl.querySelector('.nbg-shell');
    this._leftEl = this.contentEl.querySelector('.nbg-left');
    this._rightEl = this.contentEl.querySelector('.nbg-right');
    this._stage = this.contentEl.querySelector('.nbg-stage');
    this._tipEl = this.contentEl.querySelector('.nbg-tip');
    this._searchEl = this.contentEl.querySelector('.nbg-search');

    // 顶栏按钮
    const top = this.contentEl.querySelector('.nbg-top');
    top.addEventListener('click', (e) => {
      const btn = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'fit') {
        if (this.renderer) this.renderer.resetView();
      } else if (act === 'pulse') {
        this.plugin.settings.pulseEnabled = !this.plugin.settings.pulseEnabled;
        this.plugin.saveData(this.plugin.settings);
        if (this.renderer) this.renderer.setOptions({ pulseEnabled: this.plugin.settings.pulseEnabled });
        btn.classList.toggle('nbg-btn-on', this.plugin.settings.pulseEnabled);
      } else if (act === 'rescan') {
        this.rebuild(true);
        new Notice(t('notice.rescanned'));
      } else if (act === 'theme') {
        const cur = themeById(this.plugin.settings.theme || DEFAULT_THEME).id;
        const idx = THEME_IDS.indexOf(cur);
        const next = THEME_IDS[(idx + 1) % THEME_IDS.length];
        this.plugin.settings.theme = next;
        this.plugin.saveData(this.plugin.settings);
        this.plugin.applyTheme();
        new Notice(t('notice.theme', { name: t('theme.' + next) }));
      }
    });

    // 搜索
    this._searchEl.addEventListener('input', () => {
      window.clearTimeout(this._searchT);
      this._searchT = window.setTimeout(() => {
        const q = this._searchEl.value;
        if (!q.trim()) {
          this._searchHits = [];
          this._updateSearchCount();
          if (this.renderer) this.renderer.setSearch('');
          return;
        }
        this._searchHits = this.renderer ? this.renderer.setSearch(q) : [];
        this._updateSearchCount();
      }, 140);
    });
    this._searchEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && this._searchHits.length) {
        this.selectNode(this._searchHits[0].id, true);
      } else if (e.key === 'Escape') {
        this._searchEl.value = '';
        this._searchHits = [];
        this._updateSearchCount();
        if (this.renderer) this.renderer.setSearch('');
        this._searchEl.blur();
      }
    });

    // 左侧脑区点击（委托）
    this._leftEl.addEventListener('click', (e) => {
      const row = e.target.closest ? e.target.closest('.nbg-regionrow') : null;
      if (!row) return;
      const rid = row.getAttribute('data-region');
      if (this.selectedRegion === rid) this.clearSelection();
      else this.selectRegion(rid);
    });

    // 右侧（委托）
    this._rightEl.addEventListener('click', (e) => {
      const actEl = e.target.closest ? e.target.closest('[data-act]') : null;
      if (actEl) {
        const act = actEl.getAttribute('data-act');
        if (act === 'back') { this.clearSelection(); return; }
        if (act === 'open') { this._openSelected(); return; }
        if (act === 'focus') {
          if (this.renderer && this.selectedNodeId >= 0) this.renderer.focusNode(this.selectedNodeId);
          return;
        }
      }
      const nodeEl = e.target.closest ? e.target.closest('[data-node]') : null;
      if (nodeEl) {
        const id = Number(nodeEl.getAttribute('data-node'));
        if (!isNaN(id)) this.selectNode(id, true);
      }
    });
  }

  _updateSearchCount() {
    const countEl = this.contentEl.querySelector('.nbg-searchcount');
    if (!countEl) return;
    const q = this._searchEl ? this._searchEl.value.trim() : '';
    if (!q) { countEl.textContent = ''; return; }
    const hits = this._searchHits || [];
    countEl.textContent = hits.length ? t('search.matches', { n: hits.length }) : t('search.noMatch');
  }

  // 仅更新骨架上的静态文案（不重建 DOM，避免画布/事件丢失）
  _applyShellLocale() {
    const brand = this.contentEl.querySelector('.nbg-brand-t');
    if (brand) brand.textContent = t('top.brand');
    const festive = this.contentEl.querySelector('.nbg-festive');
    if (festive) festive.textContent = t('festive.greeting');
    if (this._searchEl) this._searchEl.setAttribute('placeholder', t('top.searchPlaceholder'));
    const top = this.contentEl.querySelector('.nbg-top');
    if (top) {
      const fit = top.querySelector('[data-act="fit"]');
      if (fit) { fit.textContent = t('top.fit'); fit.title = t('top.fitTitle'); }
      const pulse = top.querySelector('[data-act="pulse"]');
      if (pulse) { pulse.textContent = t('top.pulse'); pulse.title = t('top.pulseTitle'); }
      const rescan = top.querySelector('[data-act="rescan"]');
      if (rescan) { rescan.textContent = t('top.rescan'); rescan.title = t('top.rescanTitle'); }
      const themeBtn = top.querySelector('[data-act="theme"]');
      if (themeBtn) {
        const tid = themeById(this.plugin.settings.theme || DEFAULT_THEME).id;
        themeBtn.title = t('top.themeTitle', { name: t('theme.' + tid) });
        themeBtn.setAttribute('aria-label', t('settings.theme.name'));
      }
    }
    const hint = this.contentEl.querySelector('.nbg-hint');
    if (hint) hint.textContent = t('stage.hint');
    this._updateSearchCount();
  }

  // 语言切换后刷新本视图的全部文案与画布标签
  refreshLocale() {
    if (!this._leftEl) return;
    this._applyShellLocale();
    if (this._tipEl) this._tipEl.hidden = true;
    if (this.data && !this.data.notReady) {
      this._renderLeft();
      this._renderRight();
      if (this.renderer && this.renderer.refreshLabels) this.renderer.refreshLabels();
    } else {
      this.rebuild(true);
    }
  }

  // 切换配色方案后：更新 CSS 主题属性、数据颜色、发光精灵与两侧面板
  applyTheme() {
    const th = applyThemeRegions(themeById(this.plugin.settings.theme || DEFAULT_THEME));
    if (this._shell) this._shell.setAttribute('data-nbg-theme', th.id);
    if (this.data && !this.data.notReady) recolorBrainData(this.data, th);
    if (this.renderer && this.renderer.setTheme) this.renderer.setTheme(th.id);
    if (this._tipEl) this._tipEl.hidden = true;
    const themeBtn = this.contentEl.querySelector('[data-act="theme"]');
    if (themeBtn) themeBtn.title = t('top.themeTitle', { name: t('theme.' + th.id) });
    if (this.data && !this.data.notReady) {
      this._renderLeft();
      this._renderRight();
    }
  }

  _mountRenderer() {
    const self = this;
    this.renderer = new BrainRenderer(this._stage, {
      theme: this.plugin.settings.theme || DEFAULT_THEME,
      onHover: function (node, e) { self._showTip(node, e); },
      onHoverMove: function (e) { self._moveTip(e); },
      onSelectNode: function (node) {
        self.selectedNodeId = node.id;
        self.selectedPath = node.path;
        self.selectedRegion = null;
        self._renderRight();
        self._highlightLeftRegion(null);
      },
      onSelectEmpty: function () { self.clearSelection(); },
      onOpenNode: function (node) { self.openNodeFile(node); },
    });
    this.renderer.setOptions({
      pulseRate: this.plugin.settings.pulseRate,
      pulseEnabled: this.plugin.settings.pulseEnabled,
      showLabels: this.plugin.settings.showLabels,
      linkDim: this.plugin.settings.linkDim,
    });
  }

  _bindVaultEvents() {
    const schedule = () => {
      window.clearTimeout(this._refreshT);
      this._refreshT = window.setTimeout(() => this.rebuild(false), 1200);
    };
    this.registerEvent(this.app.vault.on('create', schedule));
    this.registerEvent(this.app.vault.on('delete', schedule));
    this.registerEvent(this.app.vault.on('rename', schedule));
    this.registerEvent(this.app.vault.on('modify', schedule));
    // Obsidian 首次完整解析链接后会触发 resolved（只触发一次）→ 强制刷新一次完整图谱
    this.registerEvent(this.app.metadataCache.on('resolved', () => {
      const self = this;
      window.setTimeout(function () { self.rebuild(true); }, 200);
    }));
  }

  _checkResolvedGrow() {
    if (!this.data || this.data.notReady) { this.rebuild(true); return; }
    const meta = this.app.metadataCache || {};
    const cur = Object.keys(meta.resolvedLinks || {}).length;
    if (cur !== this._resolvedCount) this.rebuild(true);
  }

  // ------------------------------------------------------------------ 数据
  rebuild(isInitial) {
    const d = buildBrainData(this.app, this.plugin.settings);
    if (!d || d.notReady) {
      if (!this._leftEl) return;
      this._leftEl.innerHTML = '<div class="nbg-card"><div class="nbg-ct"><span>' + esc(t('indexing.title')) + '</span></div><div class="nbg-footnote">' + esc(t('indexing.footnote')) + '</div></div>';
      return;
    }
    applyThemeRegions(themeById(this.plugin.settings.theme || DEFAULT_THEME));
    layoutBrain(d);
    this.data = d;
    this._resolvedCount = Object.keys((this.app.metadataCache || {}).resolvedLinks || {}).length;

    // 刷新后按路径恢复选中
    let keepId = -1;
    if (this.selectedPath && d.byPath.get(this.selectedPath)) {
      keepId = d.byPath.get(this.selectedPath).id;
    }
    this.selectedNodeId = keepId;
    if (keepId < 0) this.selectedRegion = null;

    const keepView = this._mounted;
    if (this.renderer) {
      this.renderer.setData(d, keepView);
      if (keepId >= 0) this.renderer.selectNode(keepId, true);
      if (this.selectedRegion) this.renderer.selectRegion(this.selectedRegion);
      this.renderer.setSearch(this._searchEl ? this._searchEl.value : '');
    }
    this._mounted = true;
    this._renderLeft();
    this._renderRight();
    if (this.selectedNodeId >= 0) this._flashWordCount(this.data.nodes[this.selectedNodeId]);
  }

  // ------------------------------------------------------------------ 左侧：关键指标
  _renderLeft() {
    const d = this.data, st = d.stats;
    const maxCount = Math.max.apply(null, d.regionStats.map(r => r.count).concat([1]));
    const cov = Math.round(st.coverage * 100);
    let h = '';

    h += '<section class="nbg-card">' +
      '<div class="nbg-ct"><span>' + esc(t('left.overview')) + '</span><em>' + esc((this.app.vault.getName && this.app.vault.getName()) || 'VAULT') + '</em></div>' +
      '<div class="nbg-kpi-grid">' +
        '<div class="nbg-kpi"><b>' + fmtNum(st.totalNotes) + '</b><span>' + esc(t('left.notes')) + '</span></div>' +
        '<div class="nbg-kpi"><b>' + fmtNum(st.totalLinks) + '</b><span>' + esc(t('left.synapses')) + '</span></div>' +
        '<div class="nbg-kpi"><b>' + fmtNum(st.uniqueTags) + '</b><span>' + esc(t('left.tags')) + '</span></div>' +
        '<div class="nbg-kpi"><b>' + fmtNum(st.avgDeg) + '</b><span>' + esc(t('left.avgDeg')) + '</span></div>' +
        '<div class="nbg-kpi"><b>' + fmtNum(st.isolated) + '</b><span>' + esc(t('left.isolated')) + '</span></div>' +
        '<div class="nbg-kpi"><b>' + cov + '%</b><span>' + esc(t('left.coverage')) + '</span></div>' +
      '</div>' +
      '<div class="nbg-bar"><i style="width:' + cov + '%"></i></div>' +
      '<div class="nbg-footnote">' +
        esc(t('left.footnote1', { coverage: Math.round(st.coverageReal * 100), recent7: st.recent7 })) + '<br>' +
        esc(t('left.footnote2', { real: fmtNum(st.realLinks), inferred: fmtNum(st.inferredLinks) })) +
      '</div>' +
    '</section>';

    h += '<section class="nbg-card">' +
      '<div class="nbg-ct"><span>' + esc(t('left.realtime')) + '</span><span class="nbg-live-tag">LIVE</span></div>' +
      '<div class="nbg-mrow"><span>' + esc(t('left.pulseRate')) + '</span><b class="nbg-rt-rate">—</b></div>' +
      '<div class="nbg-mrow"><span>' + esc(t('left.activeNeurons')) + '</span><b class="nbg-rt-active">0</b></div>' +
      '<div class="nbg-mrow"><span>' + esc(t('left.pulsesInTransit')) + '</span><b class="nbg-rt-pulse">0</b></div>' +
      '<div class="nbg-mrow"><span>' + esc(t('left.regionsActive')) + '</span><b>' + st.regionsUsed + ' / ' + REGIONS.length + '</b></div>' +
    '</section>';

    h += '<section class="nbg-card">' +
      '<div class="nbg-ct"><span>' + esc(t('left.regions')) + '</span><em>' + esc(t('left.regionsCount', { n: REGIONS.length })) + '</em></div>' +
      '<div class="nbg-regions">';
    for (const rs of d.regionStats) {
      const pct = Math.round(rs.count / maxCount * 100);
      h += '<button class="nbg-regionrow' + (this.selectedRegion === rs.id ? ' is-active' : '') + '" data-region="' + rs.id + '" title="' + esc(i18nRegion(rs.id, 'role')) + '">' +
        '<i class="nbg-rdot" style="background:' + rs.color + ';box-shadow:0 0 7px ' + rs.color + '"></i>' +
        '<span class="nbg-rname">' + esc(i18nRegion(rs.id, 'name')) + '</span>' +
        '<span class="nbg-ren">' + esc(rs.en) + '</span>' +
        '<span class="nbg-rcount">' + rs.count + '</span>' +
        '<span class="nbg-rbar"><i style="width:' + pct + '%;background:' + rs.color + '"></i></span>' +
      '</button>';
    }
    h += '</div></section>';

    if (d.topTags && d.topTags.length) {
      h += '<section class="nbg-card">' +
        '<div class="nbg-ct"><span>' + esc(t('left.topTags')) + '</span><em>TOP TAGS</em></div>' +
        '<div class="nbg-chips">';
      for (const pair of d.topTags.slice(0, 12)) {
        h += '<button class="nbg-chip" data-tag="' + esc(pair[0]) + '" title="' + esc(t('left.searchTag')) + '">' + esc(pair[0]) + '<em>' + pair[1] + '</em></button>';
      }
      h += '</div></section>';
    }

    this._leftEl.innerHTML = h;

    // 标签 chip → 搜索
    const self = this;
    this._leftEl.querySelectorAll('.nbg-chip').forEach(function (el) {
      el.addEventListener('click', function () {
        const tag = el.getAttribute('data-tag') || '';
        if (self._searchEl) {
          self._searchEl.value = tag;
          self._searchEl.dispatchEvent(new Event('input'));
        }
      });
    });
    this._updateRealtime();
  }

  _highlightLeftRegion(rid) {
    if (!this._leftEl) return;
    this._leftEl.querySelectorAll('.nbg-regionrow').forEach(function (el) {
      el.classList.toggle('is-active', el.getAttribute('data-region') === rid);
    });
  }

  _updateRealtime() {
    if (!this.renderer || !this._leftEl) return;
    const rateEl = this._leftEl.querySelector('.nbg-rt-rate');
    const actEl = this._leftEl.querySelector('.nbg-rt-active');
    const pulEl = this._leftEl.querySelector('.nbg-rt-pulse');
    if (rateEl) {
      rateEl.textContent = this.plugin.settings.pulseEnabled
        ? t('left.pulseRateValue', { n: this.plugin.settings.pulseRate })
        : t('left.pulseRatePaused');
    }
    if (actEl) actEl.textContent = String(this.renderer.flash.size);
    if (pulEl) pulEl.textContent = String(this.renderer.pulses.length);
  }

  // ------------------------------------------------------------------ 右侧：详情
  _renderRight() {
    if (!this._rightEl) return;
    const d = this.data;
    if (!d || d.notReady) { this._rightEl.innerHTML = ''; return; }
    if (this.selectedNodeId >= 0 && d.nodes[this.selectedNodeId]) return this._renderNodeDetail(d.nodes[this.selectedNodeId]);
    if (this.selectedRegion && d.rsMap[this.selectedRegion]) return this._renderRegionDetail(d.rsMap[this.selectedRegion]);
    return this._renderOverview();
  }

  _connItem(n, w, label) {
    const right = label ? '<em class="nbg-contag" title="' + esc(label) + '">' + esc(label) + '</em>' : '<em>' + w + '</em>';
    return '<button class="nbg-conn" data-node="' + n.id + '">' +
      '<i style="background:' + n.color + '"></i>' +
      '<span class="nbg-conname">' + esc(n.title) + '</span>' +
      right + '</button>';
  }

  _renderNodeDetail(node) {
    const d = this.data;
    const rid = node.region;
    const rs = REGION_MAP[rid];
    const outLinks = [], inLinks = [];
    for (const li of node.adj) {
      const L = d.links[li];
      if (!L) continue;
      const isS = L.s === node.id, isT = L.t === node.id;
      if (isS && (L.dir & 1)) outLinks.push({ n: d.nodes[L.t], w: L.w });
      if (isT && (L.dir & 2)) outLinks.push({ n: d.nodes[L.s], w: L.w });
      if (isT && (L.dir & 1)) inLinks.push({ n: d.nodes[L.s], w: L.w });
      if (isS && (L.dir & 2)) inLinks.push({ n: d.nodes[L.t], w: L.w });
    }
    outLinks.sort((a, b) => b.w - a.w || b.n.deg - a.n.deg);
    inLinks.sort((a, b) => b.w - a.w || b.n.deg - a.n.deg);
    const inferLinks = [];
    for (const li of node.adj) {
      const L = d.links[li];
      if (L && L.inferred) inferLinks.push({ n: d.nodes[L.s === node.id ? L.t : L.s], tag: L.tag });
    }
    const dispTags = node.tags.filter(t => !DISPLAY_HIDE_TAGS.has(t));
    const cachedWords = this._wordCache.get(node.path);

    let h = '';
    h += '<div class="nbg-dhead">' +
      '<button class="nbg-linkbtn" data-act="back">' + esc(t('right.back')) + '</button>' +
      '<span class="nbg-badge" style="--c:' + rs.color + '"><i style="background:' + rs.color + '"></i>' + esc(i18nRegion(rid, 'name')) + ' · ' + esc(rs.en) + '</span>' +
    '</div>';
    h += '<h2 class="nbg-dtitle">' + esc(node.title) + '</h2>';
    h += '<div class="nbg-dpath" title="' + esc(node.path) + '">' + esc(node.path) + '</div>';
    h += '<div class="nbg-dm">' +
      '<div><b>' + node.inD + '</b><span>' + esc(t('right.in')) + '</span></div>' +
      '<div><b>' + node.outD + '</b><span>' + esc(t('right.out')) + '</span></div>' +
      '<div><b>' + node.deg + '</b><span>' + esc(t('right.total')) + '</span></div>' +
      '<div><b data-words>' + (cachedWords == null ? '…' : fmtNum(cachedWords)) + '</b><span>' + esc(t('right.words')) + '</span></div>' +
    '</div>';
    h += '<div class="nbg-drole" style="border-color:' + rgba(rs.color, 0.35) + ';color:' + rs.color + '">' + esc(t('right.role', { role: i18nRegion(rid, 'role') })) + '</div>';
    const lastModified = t('right.lastModified', { time: timeAgo(node.mtime) });
    if (node.secondary && REGION_MAP[node.secondary]) {
      const s2 = REGION_MAP[node.secondary];
      h += '<div class="nbg-dmeta">' + esc(t('right.coSecondary', { name: i18nRegion(node.secondary, 'name') })) + ' · ' + esc(lastModified) + '</div>';
    } else {
      h += '<div class="nbg-dmeta">' + esc(lastModified) + '</div>';
    }
    if (dispTags.length) {
      h += '<div class="nbg-chips nbg-chips2">';
      for (const tag of dispTags.slice(0, 14)) h += '<span class="nbg-tag">#' + esc(tag) + '</span>';
      h += '</div>';
    }
    h += '<div class="nbg-actions2">' +
      '<button class="nbg-btn nbg-btn-primary" data-act="open">' + esc(t('right.openNote')) + '</button>' +
      '<button class="nbg-btn" data-act="focus">' + esc(t('right.focus')) + '</button>' +
    '</div>';

    h += '<div class="nbg-ct nbg-ct2"><span>' + esc(t('right.outLinks')) + '</span><em>' + outLinks.length + '</em></div>';
    h += '<div class="nbg-connlist">' + (outLinks.length ? outLinks.slice(0, 60).map(c => this._connItem(c.n, c.w)).join('') : '<div class="nbg-empty">' + esc(t('right.emptyOut')) + '</div>') + '</div>';
    h += '<div class="nbg-ct nbg-ct2"><span>' + esc(t('right.inLinks')) + '</span><em>' + inLinks.length + '</em></div>';
    h += '<div class="nbg-connlist">' + (inLinks.length ? inLinks.slice(0, 60).map(c => this._connItem(c.n, c.w)).join('') : '<div class="nbg-empty">' + esc(t('right.emptyIn')) + '</div>') + '</div>';
    h += '<div class="nbg-ct nbg-ct2"><span>' + esc(t('right.inferLinks')) + '</span><em>' + inferLinks.length + '</em></div>';
    h += '<div class="nbg-connlist">' + (inferLinks.length ? inferLinks.slice(0, 24).map(c => this._connItem(c.n, 0, '#' + c.tag)).join('') : '<div class="nbg-empty">' + esc(t('right.emptyInfer')) + '</div>') + '</div>';

    this._rightEl.innerHTML = h;
    this._flashWordCount(node);
  }

  _renderRegionDetail(rs) {
    const rid = rs.id;
    let h = '';
    h += '<div class="nbg-dhead">' +
      '<button class="nbg-linkbtn" data-act="back">' + esc(t('right.back')) + '</button>' +
      '<span class="nbg-badge" style="--c:' + rs.color + '"><i style="background:' + rs.color + '"></i>' + esc(rs.en) + '</span>' +
    '</div>';
    h += '<h2 class="nbg-dtitle" style="color:' + rs.color + '">' + esc(i18nRegion(rid, 'name')) + '</h2>';
    h += '<div class="nbg-drole" style="border-color:' + rgba(rs.color, 0.35) + ';color:' + rs.color + '">' + esc(i18nRegion(rid, 'role')) + '</div>';
    h += '<div class="nbg-rdesc">' + esc(i18nRegion(rid, 'desc')) + '</div>';
    h += '<div class="nbg-dm">' +
      '<div><b>' + rs.count + '</b><span>' + esc(t('right.points')) + '</span></div>' +
      '<div><b>' + fmtNum(rs.internal) + '</b><span>' + esc(t('right.internalSynapses')) + '</span></div>' +
      '<div><b>' + fmtNum(rs.external) + '</b><span>' + esc(t('right.crossProjections')) + '</span></div>' +
      '<div><b>' + rs.avgDeg + '</b><span>' + esc(t('right.avgLinks')) + '</span></div>' +
    '</div>';
    if (rs.topTags.length) {
      h += '<div class="nbg-ct nbg-ct2"><span>' + esc(t('right.regionTopTags')) + '</span><em>TOP TAGS</em></div><div class="nbg-chips nbg-chips2">';
      for (const pair of rs.topTags) h += '<span class="nbg-tag" style="border-color:' + rgba(rs.color, 0.35) + '">#' + esc(pair[0]) + '<em>' + pair[1] + '</em></span>';
      h += '</div>';
    }
    h += '<div class="nbg-ct nbg-ct2"><span>' + esc(t('right.regionTopNodes')) + '</span><em>TOP NODES</em></div>';
    h += '<div class="nbg-connlist nbg-connlist-tall">';
    for (const n of rs.topNodes) {
      h += '<button class="nbg-conn" data-node="' + n.id + '"><i style="background:' + rs.color + '"></i><span class="nbg-conname">' + esc(n.title) + '</span><em>' + n.deg + '</em></button>';
    }
    if (!rs.topNodes.length) h += '<div class="nbg-empty">' + esc(t('right.emptyRegion')) + '</div>';
    h += '</div>';
    this._rightEl.innerHTML = h;
  }

  _renderOverview() {
    const d = this.data, st = d.stats;
    let h = '';
    h += '<section class="nbg-card">' +
      '<div class="nbg-ct"><span>' + esc(t('right.topHubs')) + '</span><em>TOP HUBS</em></div>' +
      '<div class="nbg-hubs">';
    d.hubs.slice(0, 8).forEach(function (n, i) {
      h += '<button class="nbg-item" data-node="' + n.id + '">' +
        '<span class="nbg-rank">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<i class="nbg-dot" style="background:' + n.color + ';box-shadow:0 0 8px ' + n.color + '"></i>' +
        '<span class="nbg-itemname">' + esc(n.title) + '</span>' +
        '<span class="nbg-itemdeg">' + n.deg + '</span>' +
      '</button>';
    });
    h += '</div></section>';

    h += '<section class="nbg-card">' +
      '<div class="nbg-ct"><span>' + esc(t('right.recent')) + '</span><em>RECENT</em></div>' +
      '<div class="nbg-hubs">';
    d.recent.slice(0, 8).forEach(function (n) {
      h += '<button class="nbg-item" data-node="' + n.id + '">' +
        '<i class="nbg-dot" style="background:' + n.color + ';box-shadow:0 0 8px ' + n.color + '"></i>' +
        '<span class="nbg-itemname">' + esc(n.title) + '</span>' +
        '<span class="nbg-itemtime">' + esc(timeAgo(n.mtime)) + '</span>' +
      '</button>';
    });
    h += '</div></section>';

    h += '<section class="nbg-card">' +
      '<div class="nbg-ct"><span>' + esc(t('right.topology')) + '</span><em>TOPOLOGY</em></div>' +
      '<div class="nbg-mrow"><span>' + esc(t('right.realLinks')) + '</span><b>' + fmtNum(st.realLinks) + '</b></div>' +
      '<div class="nbg-mrow"><span>' + esc(t('right.inferredLinks')) + '</span><b>' + fmtNum(st.inferredLinks) + '</b></div>' +
      '<div class="nbg-mrow"><span>' + esc(t('right.internal')) + '</span><b>' + fmtNum(st.internal) + '</b></div>' +
      '<div class="nbg-mrow"><span>' + esc(t('right.cross')) + '</span><b>' + fmtNum(st.cross) + '</b></div>' +
      '<div class="nbg-mrow"><span>' + esc(t('right.avgDegree')) + '</span><b>' + st.avgDeg + '</b></div>' +
      '<div class="nbg-mrow"><span>' + esc(t('right.maxHub')) + '</span><b>' + (d.hubs[0] ? d.hubs[0].deg : 0) + '</b></div>' +
      '<div class="nbg-mrow"><span>' + esc(t('right.isolatedPct')) + '</span><b>' + (st.totalNotes ? Math.round(st.isolated / st.totalNotes * 100) : 0) + '%</b></div>' +
    '</section>';

    h += '<section class="nbg-card nbg-guide">' +
      '<div class="nbg-ct"><span>' + esc(t('right.guide')) + '</span><em>GUIDE</em></div>' +
      '<div class="nbg-guide-row">' + esc(t('guide.drag')) + '</div>' +
      '<div class="nbg-guide-row">' + esc(t('guide.clickNeuron')) + '</div>' +
      '<div class="nbg-guide-row">' + esc(t('guide.dblClick')) + '</div>' +
      '<div class="nbg-guide-row">' + esc(t('guide.region')) + '</div>' +
      '<div class="nbg-guide-row">' + esc(t('guide.controls')) + '</div>' +
      '<div class="nbg-guide-row">' + esc(t('guide.search')) + '</div>' +
    '</section>';

    this._rightEl.innerHTML = h;
  }

  // ------------------------------------------------------------------ 交互动作
  selectNode(id, reveal) {
    const d = this.data;
    if (!d || !d.nodes[id]) return;
    this.selectedNodeId = id;
    this.selectedPath = d.nodes[id].path;
    this.selectedRegion = null;
    if (this.renderer) {
      this.renderer.selectNode(id, true);
      if (reveal) this.renderer.focusNode(id);
    }
    this._highlightLeftRegion(null);
    this._renderRight();
  }

  selectRegion(rid) {
    if (!this.data || !this.data.rsMap[rid]) return;
    this.selectedRegion = rid;
    this.selectedNodeId = -1;
    this.selectedPath = null;
    if (this.renderer) this.renderer.selectRegion(rid);
    this._highlightLeftRegion(rid);
    this._renderRight();
  }

  clearSelection() {
    this.selectedNodeId = -1;
    this.selectedRegion = null;
    this.selectedPath = null;
    if (this.renderer) this.renderer.clearSelection();
    this._highlightLeftRegion(null);
    this._renderRight();
  }

  _openSelected() {
    if (this.selectedNodeId >= 0 && this.data && this.data.nodes[this.selectedNodeId]) {
      this.openNodeFile(this.data.nodes[this.selectedNodeId]);
    }
  }

  openNodeFile(node) {
    const f = this.app.vault.getAbstractFileByPath(node.path);
    if (!f) { new Notice(t('notice.fileNotFound', { path: node.path })); return; }
    const leaf = this.app.workspace.getLeaf(false);
    if (leaf && leaf.openFile) leaf.openFile(f, { active: true });
  }

  _flashWordCount(node) {
    if (!node || this._wordCache.has(node.path)) return;
    const id = node.id, path = node.path;
    const f = this.app.vault.getAbstractFileByPath(path);
    if (!f) return;
    this._pendingWordId = id;
    const self = this;
    this.app.vault.cachedRead(f).then(function (text) {
      const n = countWords(text);
      self._wordCache.set(path, n);
      if (self.selectedNodeId === id) {
        const b = self._rightEl.querySelector('[data-words]');
        if (b) b.textContent = fmtNum(n);
      }
    }).catch(function () { /* ignore */ });
  }

  // ------------------------------------------------------------------ Tooltip
  _showTip(node, e) {
    if (!this._tipEl) return;
    if (!node) { this._tipEl.hidden = true; return; }
    const rs = REGION_MAP[node.region];
    this._tipEl.hidden = false;
    this._tipEl.innerHTML =
      '<div class="nbg-tip-title">' + esc(node.title) + '</div>' +
      '<div class="nbg-tip-meta"><i style="background:' + rs.color + '"></i>' + esc(i18nRegion(node.region, 'name')) + ' · ' + esc(t('tooltip.synapses', { n: node.deg })) + (node.deg === 0 ? esc(t('tooltip.isolated')) : '') + '</div>';
    this._moveTip(e);
  }

  _moveTip(e) {
    if (!this._tipEl || this._tipEl.hidden) return;
    const r = this._stage.getBoundingClientRect();
    let x = e.clientX - r.left + 16, y = e.clientY - r.top + 18;
    x = Math.max(8, Math.min(x, r.width - 230));
    y = Math.max(8, Math.min(y, r.height - 64));
    this._tipEl.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
}
// ============================================================================
// 60_plugin.js  —  插件入口 + 设置面板（含界面语言选择）
// ============================================================================

class BrainSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const c = this.containerEl;
    c.empty();
    c.createEl('h2', { text: t('settings.title') });

    // ---------------- 界面语言 ----------------
    new Setting(c)
      .setName(t('settings.language.name'))
      .setDesc(t('settings.language.desc'))
      .addDropdown((d) => {
        d.addOption('auto', localeLabel('auto'));
        for (const code of SUPPORTED_LOCALES) {
          d.addOption(code, LOCALE_NAMES[code] || code);
        }
        d.setValue(this.plugin.settings.language || 'auto');
        d.onChange(async (v) => {
          this.plugin.settings.language = v;
          await this.plugin.saveSettings();
          this.plugin.applyLanguage();
          window.setTimeout(() => this.display(), 0);
        });
      });

    // ---------------- 配色方案 ----------------
    new Setting(c)
      .setName(t('settings.theme.name'))
      .setDesc(t('settings.theme.desc'))
      .addDropdown((d) => {
        for (const id of THEME_IDS) d.addOption(id, t('theme.' + id));
        d.setValue(themeById(this.plugin.settings.theme).id);
        d.onChange(async (v) => {
          this.plugin.settings.theme = v;
          await this.plugin.saveSettings();
          this.plugin.applyTheme();
        });
      });

    new Setting(c)
      .setName(t('settings.pulseRate.name'))
      .setDesc(t('settings.pulseRate.desc'))
      .addSlider((s) => s
        .setLimits(0, 40, 1)
        .setValue(this.plugin.settings.pulseRate)
        .setDynamicTooltip()
        .onChange((v) => {
          this.plugin.settings.pulseRate = v;
          this.plugin.saveSettings();
          this.plugin.applyRendererOptions();
        }));

    new Setting(c)
      .setName(t('settings.pulseEnabled.name'))
      .setDesc(t('settings.pulseEnabled.desc'))
      .addToggle((tg) => tg
        .setValue(!!this.plugin.settings.pulseEnabled)
        .onChange((v) => {
          this.plugin.settings.pulseEnabled = v;
          this.plugin.saveSettings();
          this.plugin.applyRendererOptions();
        }));

    new Setting(c)
      .setName(t('settings.showLabels.name'))
      .setDesc(t('settings.showLabels.desc'))
      .addToggle((tg) => tg
        .setValue(!!this.plugin.settings.showLabels)
        .onChange((v) => {
          this.plugin.settings.showLabels = v;
          this.plugin.saveSettings();
          this.plugin.applyRendererOptions();
        }));

    new Setting(c)
      .setName(t('settings.inferLinks.name'))
      .setDesc(t('settings.inferLinks.desc'))
      .addToggle((tg) => tg
        .setValue(this.plugin.settings.inferLinks !== false)
        .onChange((v) => {
          this.plugin.settings.inferLinks = v;
          this.plugin.saveSettings();
          this.plugin.rebuildOpenViews();
        }));

    new Setting(c)
      .setName(t('settings.linkDim.name'))
      .setDesc(t('settings.linkDim.desc'))
      .addSlider((s) => s
        .setLimits(0.2, 2, 0.1)
        .setValue(this.plugin.settings.linkDim)
        .setDynamicTooltip()
        .onChange((v) => {
          this.plugin.settings.linkDim = v;
          this.plugin.saveSettings();
          this.plugin.applyRendererOptions();
        }));

    new Setting(c)
      .setName(t('settings.excludedFolders.name'))
      .setDesc(t('settings.excludedFolders.desc'))
      .addText((txt) => txt
        .setPlaceholder(t('settings.excludedFolders.placeholder'))
        .setValue(this.plugin.settings.excludedFolders || '')
        .onChange((v) => {
          this.plugin.settings.excludedFolders = v;
          this.plugin.saveSettings();
        }));

    new Setting(c)
      .setName(t('settings.autoOpen.name'))
      .setDesc(t('settings.autoOpen.desc'))
      .addToggle((tg) => tg
        .setValue(!!this.plugin.settings.autoOpen)
        .onChange((v) => {
          this.plugin.settings.autoOpen = v;
          this.plugin.saveSettings();
        }));

    new Setting(c)
      .setName(t('settings.rescan.name'))
      .setDesc(t('settings.rescan.desc'))
      .addButton((b) => b
        .setButtonText(t('settings.rescan.button'))
        .onClick(() => {
          this.plugin.rebuildOpenViews();
          new Notice(t('notice.rescanned'));
        }));
  }
}

class NeuralBrainPlugin extends Plugin {
  async onload() {
    await this.loadSettings();
    applyThemeRegions(themeById(this.settings.theme || DEFAULT_THEME));
    setLocale(this.settings.language || 'auto');
    this._register(); // 供视图调用
    this._commandIds = [];

    this.registerView(VIEW_TYPE_BRAIN, (leaf) => new BrainView(leaf, this));

    this._ribbonEl = this.addRibbonIcon('brain', t('ribbon.open'), () => this.activateView());
    this._registerCommands();

    this.addSettingTab(new BrainSettingTab(this.app, this));

    this.app.workspace.onLayoutReady(() => {
      if (this.settings.autoOpen) {
        const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_BRAIN);
        if (!existing.length) this.activateView();
      }
    });
  }

  _register() {}

  _registerCommands() {
    if (this._commandIds && this._commandIds.length) {
      for (const id of this._commandIds) {
        try {
          if (typeof this.removeCommand === 'function') this.removeCommand(id);
          else if (this.app && this.app.commands && this.app.commands.removeCommand) this.app.commands.removeCommand(id);
        } catch (e) { /* ignore */ }
      }
    }
    const ids = [];
    const openId = 'open-neural-brain-graph';
    const rescanId = 'rescan-neural-brain-graph';
    this.addCommand({
      id: openId,
      name: t('cmd.open'),
      callback: () => this.activateView(),
    });
    this.addCommand({
      id: rescanId,
      name: t('cmd.rescan'),
      callback: () => {
        this.rebuildOpenViews();
        new Notice(t('notice.rescanned'));
      },
    });
    ids.push(openId, rescanId);
    this._commandIds = ids;
  }

  // 语言切换后：刷新命令名、丝带图标提示与所有已打开的视图
  applyLanguage() {
    setLocale(this.settings.language || 'auto');
    this._registerCommands();
    if (this._ribbonEl && this._ribbonEl.setAttribute) {
      try {
        this._ribbonEl.setAttribute('aria-label', t('ribbon.open'));
        this._ribbonEl.setAttribute('data-tooltip-position', 'right');
      } catch (e) { /* ignore */ }
    }
    for (const v of this.getBrainViews()) {
      if (typeof v.refreshLocale === 'function') v.refreshLocale();
    }
  }

  // 配色切换：同步 REGIONS 调色板并刷新所有已打开视图
  applyTheme() {
    const th = applyThemeRegions(themeById(this.settings.theme || DEFAULT_THEME));
    for (const v of this.getBrainViews()) {
      if (typeof v.applyTheme === 'function') v.applyTheme();
    }
    return th;
  }

  onunload() {
    // Obsidian 会自动回收 registerView 注册的视图
  }

  async loadSettings() {
    const loaded = (await this.loadData()) || {};
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    if (this.settings.autoOpen == null) this.settings.autoOpen = true;
    if (!THEME_MAP[this.settings.theme]) this.settings.theme = DEFAULT_THEME;
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  getBrainViews() {
    const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_BRAIN);
    const out = [];
    for (const leaf of leaves) {
      if (leaf.view && leaf.view instanceof BrainView) out.push(leaf.view);
    }
    return out;
  }

  applyRendererOptions() {
    for (const v of this.getBrainViews()) {
      if (v.renderer) {
        v.renderer.setOptions({
          pulseRate: this.settings.pulseRate,
          pulseEnabled: this.settings.pulseEnabled,
          showLabels: this.settings.showLabels,
          linkDim: this.settings.linkDim,
        });
      }
    }
  }

  rebuildOpenViews() {
    for (const v of this.getBrainViews()) v.rebuild(true);
  }

  async activateView() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_BRAIN)[0];
    if (!leaf) {
      leaf = workspace.getLeaf('tab');
      await leaf.setViewState({ type: VIEW_TYPE_BRAIN, active: true });
    }
    workspace.revealLeaf(leaf);
  }
}

if (typeof module !== 'undefined') {
  module.exports = NeuralBrainPlugin;
}
