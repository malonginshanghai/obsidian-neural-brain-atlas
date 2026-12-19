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
  language: 'auto',     // 界面语言：auto（跟随 Obsidian）/ zh / fr / en
  enhancedClassification: false, // Independent of the UI language
  customKeywords: {},   // 自定义关键词：{ 脑区 id: "关键词1, 关键词2" }
};
