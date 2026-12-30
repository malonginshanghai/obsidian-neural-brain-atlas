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
