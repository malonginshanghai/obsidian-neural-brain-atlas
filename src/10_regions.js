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

// 法语关键词：与界面语言无关，始终参与分类（笔记的语言不一定等于界面语言）。
// 匹配时不区分大小写和重音，并自动兼容以 s 结尾的复数。
const REGION_KEYWORDS_FR = {
  prefrontal: ['planification', 'planning', 'objectif', 'décision', 'stratégie', 'budget', 'bilan', 'rétrospective', 'réunion', 'compte-rendu', 'procédure', 'processus', 'méthode', 'organisation', 'gestion de projet', 'projet', 'tâche', 'todo', 'roadmap', 'feuille de route', 'juridique', 'contrat', 'recrutement', 'management', 'productivité', 'priorité', 'checklist', 'rapport'],
  motor: ['automatisation', 'automation', 'script', 'développement', 'programmation', 'code', 'frontend', 'backend', 'agent', 'llm', 'ia', 'intelligence artificielle', 'workflow', 'plugin', 'déploiement', 'devops', 'scraping', 'javascript', 'typescript', 'python', 'logiciel', 'dev'],
  parietal: ['données', 'data', 'analyse', 'statistique', 'tableau de bord', 'dashboard', 'reporting', 'excel', 'tableur', 'comptabilité', 'finance', 'vente', 'commerce', 'e-commerce', 'logistique', 'stock', 'inventaire', 'achat', 'fournisseur', 'client', 'crm', 'facture', 'facturation', 'commande', 'base de données', 'business', 'marché', 'économie'],
  temporal: ['langue', 'langage', 'écriture', 'rédaction', 'lecture', 'livre', 'littérature', 'apprentissage', 'formation', 'cours', 'éducation', 'étude', 'communication', 'marketing', 'contenu', 'article', 'blog', 'newsletter', 'traduction', 'vocabulaire', 'grammaire', 'prompt', 'citation', 'philosophie', 'histoire'],
  occipital: ['design', 'graphisme', 'visuel', 'image', 'photo', 'photographie', 'vidéo', 'illustration', 'dessin', 'logo', 'affiche', 'diaporama', 'présentation', 'powerpoint', 'typographie', 'couleur', 'maquette', 'ui', 'ux', 'art'],
  limbic: ['émotion', 'vie', 'famille', 'santé', 'médecine', 'sport', 'voyage', 'cuisine', 'recette', 'investissement', 'finances personnelles', 'bourse', 'crypto', 'jeu', 'jeux', 'film', 'série', 'musique', 'loisir', 'journal', 'humeur', 'bien-être', 'méditation', 'enfant', 'souvenir', 'psychologie', 'relation', 'gratitude'],
  cerebellum: ['infrastructure', 'serveur', 'réseau', 'réseaux', 'sécurité', 'cybersécurité', 'pentest', 'administration système', 'sysadmin', 'linux', 'windows', 'docker', 'kubernetes', 'sauvegarde', 'backup', 'stockage', 'monitoring', 'supervision', 'pare-feu', 'firewall', 'mot de passe', 'mots de passe', 'identifiant', 'vpn', 'virtualisation', 'machine virtuelle', 'homelab', 'hébergement', 'maintenance'],
  brainstem: ['divers', 'archive', 'index', 'sommaire', 'inbox', 'boîte de réception', 'non classé', 'à trier', 'à classer', 'brouillon', 'modèle', 'template'],
};

// 小写 + 去重音（é → e），让 “Décision” 与 “decision” 等价
function foldText(s) {
  return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}
// 拆成以空格分隔的拉丁词串（两端补空格），用于整词匹配
function wordHay(folded) {
  return ' ' + folded.replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
}
function wordHit(hay, lw) {
  return hay.indexOf(' ' + lw + ' ') !== -1 || hay.indexOf(' ' + lw + 's ') !== -1;
}

const REGION_MAP = {};
REGIONS.forEach((r, i) => {
  r.index = i; r.rgb = hexToRgb(r.color); REGION_MAP[r.id] = r;
  // 预编译关键词。纯拉丁关键词（API / BI / projet …）按整词匹配：
  // 子串匹配会让 “bien” 命中 BI、“rapide” 命中 API，西文笔记因此被随机归类。
  // 含中日韩字符的关键词保持原有的子串匹配。
  r.kwBase = r.keywords.concat(REGION_KEYWORDS_FR[r.id] || []).map(compileKeyword);
  r.kw = r.kwBase;
  r.kwLegacy = r.keywords;
});

function compileKeyword(entry) {
  const raw = Array.isArray(entry) ? entry[0] : entry;
  const kw = foldText(raw);
  const latin = !/[^\x00-\x7f]/.test(kw);
  return { raw: raw, w: Array.isArray(entry) ? entry[1] : 12, kw: kw, latin: latin, lw: latin ? wordHay(kw).trim() : '' };
}

// 用户自定义关键词的权重高于内置关键词（12），保证用户的选择优先
const CUSTOM_KEYWORD_WEIGHT = 16;

// "a, b; c" / 换行 → ['a', 'b', 'c']（去掉开头的 #，去重）
function parseKeywordList(text) {
  const out = [];
  String(text == null ? '' : text).split(/[,;\n]/).forEach((s) => {
    const k = s.replace(/^\s*#/, '').trim();
    if (k && out.indexOf(k) === -1) out.push(k);
  });
  return out;
}

/**
 * 应用用户自定义关键词：{ regionId: "mot1, mot2" }
 * 自定义关键词追加在内置关键词之后，权重更高。
 */
function setCustomKeywords(map) {
  map = map || {};
  for (const r of REGIONS) {
    const custom = parseKeywordList(map[r.id]).map((k) => [k, CUSTOM_KEYWORD_WEIGHT]);
    r.kwLegacy = custom.length ? r.keywords.concat(custom) : r.keywords;
    r.kw = custom.length ? r.kwBase.concat(custom.map(compileKeyword)) : r.kwBase;
  }
}

/**
 * 根据标签 / 标题 / 路径判断笔记所属脑区
 * @returns {{region:string, secondary:string|null, scores:Object}}
 */
function classifyNote(tags, title, path, enhanced = false) {
  return enhanced === true
    ? classifyEnhanced(tags, title, path)
    : classifyLegacy(tags, title, path);
}

// Keep legacy tag/title/path matching unchanged unless users explicitly opt in.
function classifyLegacy(tags, title, path) {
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
    for (const kwEntry of r.kwLegacy) {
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
    for (const kwEntry of r.kwLegacy) {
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

function classifyEnhanced(tags, title, path) {
  const cleanTags = [], tagWords = [];
  if (Array.isArray(tags)) {
    for (const raw of tags) {
      const t = String(raw == null ? '' : raw).replace(/^#/, '').trim();
      if (t && !CLASSIFY_IGNORE_TAGS.has(t)) {
        const f = foldText(t);
        cleanTags.push(f);
        tagWords.push(wordHay(f));
      }
    }
  }
  const tp = foldText(String(title || '') + ' ' + String(path || ''));
  const tpWords = wordHay(tp);
  const scores = {};
  let best = null, bestScore = 0;
  for (const r of REGIONS) {
    // 每个区域得分 = 最强标签权重 + 其余命中标签的微弱加成（避免“标签多就赢”）
    let maxW = 0, extra = 0;
    for (const k of r.kw) {
      let hitW = 0;
      for (let i = 0; i < cleanTags.length; i++) {
        if (cleanTags[i] === k.kw || (k.latin && tagWords[i] === ' ' + k.lw + ' ')) { hitW = k.w; break; }
      }
      if (!hitW) {
        for (let i = 0; i < cleanTags.length; i++) {
          const hit = k.latin ? wordHit(tagWords[i], k.lw) : (cleanTags[i].length >= 2 && cleanTags[i].includes(k.kw));
          if (hit) { hitW = Math.max(3, Math.round(k.w / 2)); break; }
        }
      }
      if (hitW) {
        if (hitW > maxW) { extra += maxW * 0.06; maxW = hitW; }
        else extra += hitW * 0.06;
      }
    }
    // 标题/路径弱信号：最多 +1.5
    let tpBonus = 0, tpCount = 0;
    for (const k of r.kw) {
      if (tpCount >= 2) break;
      if (k.raw.length < 2) continue;
      if (k.latin ? wordHit(tpWords, k.lw) : tp.indexOf(k.kw) !== -1) { tpBonus += 0.75; tpCount++; }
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
  module.exports = { REGIONS: REGIONS, classifyNote: classifyNote, setCustomKeywords: setCustomKeywords,CLASSIFY_IGNORE_TAGS: CLASSIFY_IGNORE_TAGS, DISPLAY_HIDE_TAGS: DISPLAY_HIDE_TAGS };
}
