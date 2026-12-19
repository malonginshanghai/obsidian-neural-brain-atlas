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
// ============================================================================
// 02_i18n.js  —  界面多语言（zh 为默认语言，fr 为法语翻译，en 为英语翻译）
//   · t(key, vars)      取当前语言的文案，缺失时回退到中文
//   · tn(key, n, vars)  带单复数的文案（key.one / key.many）
//   · setLocale(pref)   'auto' 跟随 Obsidian 语言；也可强制 'zh' / 'fr' / 'en'
//   新增语言：在 LOCALES 与 REGION_L10N 中各加一份同名表即可
// ============================================================================

const LOCALES = {
  zh: {
    'app.name': '神经脑图谱',
    'brand.sub': 'NEURAL BRAIN ATLAS',
    'num.sep': ',',
    'num.dec': '.',
    'num.pct': '%',
    'date.order': 'ymd',

    'search.placeholder': '搜索知识点 / 标签…',
    'search.hits.many': '{n} 个匹配',
    'search.none': '无匹配',
    'btn.fit': '全览',
    'btn.fit.tip': '重置 3D 视角并全览',
    'btn.pulse': '放电',
    'btn.pulse.tip': '神经放电开关',
    'btn.rescan': '重扫',
    'btn.rescan.tip': '重新扫描知识库',
    'hint': '拖拽旋转 3D 视角 · Shift+拖拽平移 · 滚轮缩放 · 单击选中 · 双击打开',
    'notice.rescanned': '神经脑图谱：已重新扫描知识库',
    'notice.notfound': '未找到笔记文件：',
    'index.title': '正在索引知识库…',
    'index.sub': '等待 Obsidian 解析链接关系',

    'left.overview': '知识库总览',
    'left.vault': 'VAULT',
    'kpi.notes': '知识点',
    'kpi.links': '突触连接',
    'kpi.tags': '知识标签',
    'kpi.avg': '平均连接',
    'kpi.isolated': '孤立神经元',
    'kpi.coverage': '连接覆盖率',
    'left.footnote': '双链覆盖率 {real}% · 近 7 天更新 {recent} 篇<br>显性双链 {links} · 同标共激活 {inferred}',
    'live.title': '实时神经活动',
    'live.tag': 'LIVE',
    'live.rate': '放电脉冲',
    'live.rate.value': '{n} 次/秒',
    'live.paused': '已暂停',
    'live.active': '活跃神经元',
    'live.pulses': '传导中冲动',
    'live.regions': '脑区激活',
    'regions.title': '脑区功能区',
    'regions.unit': '{n} REGIONS',
    'tags.title': '高频知识标签',
    'tags.sub': 'TOP TAGS',
    'tags.tip': '搜索该标签',

    'detail.back': '← 全览',
    'detail.in': '入链',
    'detail.out': '出链',
    'detail.total': '总突触',
    'detail.words': '字数',
    'detail.role': '功能定位 · ',
    'detail.secondary': '协同脑区：',
    'detail.modified': '最后修改 ',
    'detail.open': '打开笔记',
    'detail.focus': '居中聚焦',
    'detail.out.title': '传出突触',
    'detail.out.empty': '该神经元尚未向外传导',
    'detail.in.title': '传入突触',
    'detail.in.empty': '尚未被其他神经元引用',
    'detail.co.title': '共激活突触',
    'detail.co.empty': '无同标签共激活连接',

    'region.notes': '知识点',
    'region.internal': '内部突触',
    'region.external': '跨区投射',
    'region.avg': '平均连接',
    'region.tags': '区域高频标签',
    'region.top': '区域代表神经元',
    'region.top.sub': 'TOP NODES',
    'region.empty': '该区域暂无知识点',

    'ov.hubs': '核心枢纽',
    'ov.hubs.sub': 'TOP HUBS',
    'ov.recent': '最近进化',
    'ov.recent.sub': 'RECENT',
    'ov.topology': '网络拓扑',
    'ov.topology.sub': 'TOPOLOGY',
    'topo.real': '显性突触（wikilink）',
    'topo.inferred': '共激活突触（同标签）',
    'topo.internal': '脑内突触（同区）',
    'topo.cross': '跨区神经投射',
    'topo.ratio': '突触 / 神经元',
    'topo.maxhub': '最大枢纽连接度',
    'topo.isolated': '孤立神经元占比',
    'guide.title': '操作指南',
    'guide.sub': 'GUIDE',
    'guide.1': '<kbd>拖拽</kbd> —— 旋转 3D 大脑与神经元云',
    'guide.2': '<kbd>单击</kbd> 神经元 —— 查看详情、高亮它的突触',
    'guide.3': '<kbd>双击</kbd> 神经元 —— 直接打开对应笔记',
    'guide.4': '<kbd>单击</kbd> 左侧脑区 —— 查看该功能区画像',
    'guide.5': '<kbd>拖拽</kbd> —— 旋转 3D 视角；<kbd>Shift+拖拽</kbd> 平移；<kbd>滚轮</kbd> 缩放',
    'guide.6': '<kbd>搜索</kbd> —— 高亮匹配的知识点',

    'tip.synapses.many': '{n} 个突触',
    'tip.isolated': '（孤立）',
    'canvas.nodes': 'NODES',
    'time.now': '刚刚',
    'time.min': '{n} 分钟前',
    'time.hour': '{n} 小时前',
    'time.day': '{n} 天前',

    'cmd.open': '打开神经脑图谱',
    'cmd.rescan': '重新扫描并重建神经脑图谱',
    'set.title': '神经脑图谱 · 设置',
    'set.lang': '界面语言',
    'set.lang.desc': '“自动”跟随 Obsidian 的语言设置。命令名称与侧边栏图标提示在重启 Obsidian 后更新。',
    'set.lang.auto': '自动',
    'set.classify': '增强分类（法语词库和西文整词匹配）',
    'set.classify.desc': '默认关闭，沿用原分类。开启后部分笔记可能换区；关闭可恢复原规则。切换界面语言不会改变分类规则。',
    'set.rate': '神经放电速度',
    'set.rate.desc': '每秒新生成的神经冲动数量（0 - 40）',
    'set.pulse': '启用神经放电',
    'set.pulse.desc': '关闭后画布静止，仅显示静态神经图谱',
    'set.labels': '显示脑区名称',
    'set.labels.desc': '在 3D 画布上标注各功能脑区（前额叶 / 顶叶 / 颞叶 / 枕叶 / 小脑 / 脑干 / 运动皮层 / 边缘系统）',
    'set.infer': '同标签共激活突触',
    'set.infer.desc': '为同一标签下的知识点自动建立弱连接（每个知识点最多 3 条），让没有被 wikilink 连接的知识点也融入神经网络',
    'set.dim': '突触连线亮度',
    'set.dim.desc': '0.2 很淡 · 1 标准 · 2 明亮',
    'set.excl': '排除文件夹',
    'set.excl.desc': '不参与图谱的文件夹路径前缀，多个用英文逗号分隔（如：Templates, 归档）',
    'set.excl.ph': 'Templates, 归档',
    'set.kw.title': '自定义关键词',
    'set.kw.desc': '为每个脑区补充自己的关键词（标签、标题或文件夹中的词），用英文逗号分隔。自定义关键词优先于内置关键词；停止输入后图谱自动重新分类。',
    'set.kw.ph': '关键词1, 关键词2',
    'set.auto': '启动时自动打开',
    'set.auto.desc': '打开 Obsidian 后自动在新标签页呈现神经脑图谱',
    'set.rescan': '重新扫描知识库',
    'set.rescan.desc': '立即按最新笔记重建大脑神经图谱',
    'set.rescan.btn': '重新扫描',
  },

  fr: {
    'app.name': 'Atlas neuronal',
    'brand.sub': 'NEURAL BRAIN ATLAS',
    'num.sep': '\u202f',
    'num.dec': ',',
    'num.pct': '\u00a0%',
    'date.order': 'dmy',

    'search.placeholder': 'Rechercher une note, un tag…',
    'search.hits.one': '{n} résultat',
    'search.hits.many': '{n} résultats',
    'search.none': 'Aucun résultat',
    'btn.fit': 'Vue globale',
    'btn.fit.tip': 'Réinitialiser la caméra 3D et afficher tout le cerveau',
    'btn.pulse': 'Influx',
    'btn.pulse.tip': 'Activer ou couper l\'animation des influx nerveux',
    'btn.rescan': 'Actualiser',
    'btn.rescan.tip': 'Réanalyser le coffre',
    'hint': 'Glisser : pivoter · Maj+glisser : déplacer · Molette : zoomer · Clic : sélectionner · Double-clic : ouvrir',
    'notice.rescanned': 'Atlas neuronal : coffre réanalysé',
    'notice.notfound': 'Note introuvable : ',
    'index.title': 'Indexation du coffre…',
    'index.sub': 'En attente de la résolution des liens par Obsidian',

    'left.overview': 'Vue d\'ensemble',
    'left.vault': 'COFFRE',
    'kpi.notes': 'Notes',
    'kpi.links': 'Synapses',
    'kpi.tags': 'Tags',
    'kpi.avg': 'Liens moy.',
    'kpi.isolated': 'Isolés',
    'kpi.coverage': 'Couverture',
    'left.footnote': 'Notes reliées par wikilink : {real}\u00a0% · modifiées en 7 j : {recent}<br>Wikilinks : {links} · co-activations : {inferred}',
    'live.title': 'Activité neuronale',
    'live.tag': 'DIRECT',
    'live.rate': 'Influx émis',
    'live.rate.value': '{n} / s',
    'live.paused': 'En pause',
    'live.active': 'Neurones actifs',
    'live.pulses': 'Influx en transit',
    'live.regions': 'Régions actives',
    'regions.title': 'Aires cérébrales',
    'regions.unit': '{n} RÉGIONS',
    'tags.title': 'Tags les plus fréquents',
    'tags.sub': 'TOP TAGS',
    'tags.tip': 'Rechercher ce tag',

    'detail.back': '← Vue globale',
    'detail.in': 'Entrants',
    'detail.out': 'Sortants',
    'detail.total': 'Synapses',
    'detail.words': 'Mots',
    'detail.role': 'Fonction · ',
    'detail.secondary': 'Région associée : ',
    'detail.modified': 'Modifié : ',
    'detail.open': 'Ouvrir la note',
    'detail.focus': 'Centrer',
    'detail.out.title': 'Synapses sortantes',
    'detail.out.empty': 'Ce neurone ne pointe vers aucune note',
    'detail.in.title': 'Synapses entrantes',
    'detail.in.empty': 'Aucune note ne pointe vers ce neurone',
    'detail.co.title': 'Synapses de co-activation',
    'detail.co.empty': 'Aucune co-activation par tag commun',

    'region.notes': 'Notes',
    'region.internal': 'Internes',
    'region.external': 'Externes',
    'region.avg': 'Liens moy.',
    'region.tags': 'Tags de la région',
    'region.top': 'Neurones principaux',
    'region.top.sub': 'TOP NEURONES',
    'region.empty': 'Aucune note dans cette région',

    'ov.hubs': 'Hubs principaux',
    'ov.hubs.sub': 'TOP HUBS',
    'ov.recent': 'Évolutions récentes',
    'ov.recent.sub': 'RÉCENT',
    'ov.topology': 'Topologie',
    'ov.topology.sub': 'RÉSEAU',
    'topo.real': 'Wikilinks explicites',
    'topo.inferred': 'Co-activations par tag',
    'topo.internal': 'Synapses intra-région',
    'topo.cross': 'Projections inter-régions',
    'topo.ratio': 'Synapses par neurone',
    'topo.maxhub': 'Degré du plus gros hub',
    'topo.isolated': 'Part de neurones isolés',
    'guide.title': 'Mode d\'emploi',
    'guide.sub': 'GUIDE',
    'guide.1': '<kbd>Glisser</kbd> — faire pivoter le cerveau 3D et le nuage de neurones',
    'guide.2': '<kbd>Clic</kbd> sur un neurone — afficher ses détails et surligner ses synapses',
    'guide.3': '<kbd>Double-clic</kbd> sur un neurone — ouvrir directement la note',
    'guide.4': '<kbd>Clic</kbd> sur une région à gauche — afficher le profil de cette aire',
    'guide.5': '<kbd>Glisser</kbd> — pivoter la vue 3D ; <kbd>Maj+glisser</kbd> déplacer ; <kbd>Molette</kbd> zoomer',
    'guide.6': '<kbd>Recherche</kbd> — surligner les notes correspondantes',

    'tip.synapses.one': '{n} synapse',
    'tip.synapses.many': '{n} synapses',
    'tip.isolated': ' (isolé)',
    'canvas.nodes': 'NOTES',
    'time.now': 'à l\'instant',
    'time.min': 'il y a {n} min',
    'time.hour': 'il y a {n} h',
    'time.day': 'il y a {n} j',

    'cmd.open': 'Ouvrir l\'Atlas neuronal',
    'cmd.rescan': 'Réanalyser le coffre et reconstruire l\'Atlas neuronal',
    'set.title': 'Atlas neuronal · Réglages',
    'set.lang': 'Langue de l\'interface',
    'set.lang.desc': '« Automatique » suit la langue d\'Obsidian. Le nom des commandes et l\'infobulle du ruban sont mis à jour au redémarrage d\'Obsidian.',
    'set.lang.auto': 'Automatique',
    'set.classify': 'Classification avancée (lexique français et mots entiers)',
    'set.classify.desc': "Désactivée par défaut pour conserver le classement d’origine. Cette option peut déplacer des notes ; désactivez-la pour retrouver les règles d’origine. La langue de l’interface ne change pas les règles.",
    'set.rate': 'Fréquence des influx',
    'set.rate.desc': 'Nombre de nouveaux influx nerveux générés par seconde (0 à 40)',
    'set.pulse': 'Activer les influx nerveux',
    'set.pulse.desc': 'Désactivé, le canevas reste immobile et n\'affiche que l\'atlas statique',
    'set.labels': 'Afficher le nom des régions',
    'set.labels.desc': 'Étiquette chaque aire fonctionnelle sur le canevas 3D (cortex préfrontal / lobe pariétal / lobe temporal / lobe occipital / cervelet / tronc cérébral / cortex moteur / système limbique)',
    'set.infer': 'Synapses de co-activation par tag',
    'set.infer.desc': 'Relie automatiquement par un lien faible les notes partageant un même tag (3 au maximum par note), afin que les notes sans wikilink rejoignent elles aussi le réseau neuronal',
    'set.dim': 'Luminosité des synapses',
    'set.dim.desc': '0,2 très discret · 1 normal · 2 lumineux',
    'set.excl': 'Dossiers exclus',
    'set.excl.desc': 'Préfixes de chemin des dossiers à ignorer dans l\'atlas, séparés par des virgules (ex. : Templates, Archives)',
    'set.excl.ph': 'Templates, Archives',
    'set.kw.title': 'Mots-clés personnalisés',
    'set.kw.desc': 'Ajoutez vos propres mots-clés à chaque aire (mots de vos tags, titres ou dossiers), séparés par des virgules. Ils priment sur les mots-clés intégrés ; l\'atlas est reclassé dès que vous cessez de taper.',
    'set.kw.ph': 'mot-clé 1, mot-clé 2',
    'set.auto': 'Ouvrir au démarrage',
    'set.auto.desc': 'Affiche automatiquement l\'Atlas neuronal dans un nouvel onglet à l\'ouverture d\'Obsidian',
    'set.rescan': 'Réanalyser le coffre',
    'set.rescan.desc': 'Reconstruit immédiatement l\'atlas à partir des notes actuelles',
    'set.rescan.btn': 'Réanalyser',
  },

  en: {
    'app.name': 'Neural Brain Atlas',
    'brand.sub': 'NEURAL BRAIN ATLAS',
    'num.sep': ',',
    'num.dec': '.',
    'num.pct': '%',
    'date.order': 'ymd',
    'plural.zero': 'many',

    'search.placeholder': 'Search notes, tags…',
    'search.hits.one': '{n} match',
    'search.hits.many': '{n} matches',
    'search.none': 'No match',
    'btn.fit': 'Fit view',
    'btn.fit.tip': 'Reset the 3D camera and show the whole brain',
    'btn.pulse': 'Pulses',
    'btn.pulse.tip': 'Turn the nerve impulse animation on or off',
    'btn.rescan': 'Rescan',
    'btn.rescan.tip': 'Rescan the vault',
    'hint': 'Drag: rotate · Shift+drag: pan · Wheel: zoom · Click: select · Double-click: open',
    'notice.rescanned': 'Neural Brain Atlas: vault rescanned',
    'notice.notfound': 'Note not found: ',
    'index.title': 'Indexing the vault…',
    'index.sub': 'Waiting for Obsidian to resolve links',

    'left.overview': 'Overview',
    'left.vault': 'VAULT',
    'kpi.notes': 'Notes',
    'kpi.links': 'Synapses',
    'kpi.tags': 'Tags',
    'kpi.avg': 'Avg. links',
    'kpi.isolated': 'Isolated',
    'kpi.coverage': 'Coverage',
    'left.footnote': 'Notes linked by wikilink: {real}% · edited in 7 days: {recent}<br>Wikilinks: {links} · co-activations: {inferred}',
    'live.title': 'Neural activity',
    'live.tag': 'LIVE',
    'live.rate': 'Pulses fired',
    'live.rate.value': '{n} / s',
    'live.paused': 'Paused',
    'live.active': 'Active neurons',
    'live.pulses': 'Pulses in transit',
    'live.regions': 'Active regions',
    'regions.title': 'Brain regions',
    'regions.unit': '{n} REGIONS',
    'tags.title': 'Most used tags',
    'tags.sub': 'TOP TAGS',
    'tags.tip': 'Search this tag',

    'detail.back': '← Overview',
    'detail.in': 'Incoming',
    'detail.out': 'Outgoing',
    'detail.total': 'Synapses',
    'detail.words': 'Words',
    'detail.role': 'Function · ',
    'detail.secondary': 'Associated region: ',
    'detail.modified': 'Modified: ',
    'detail.open': 'Open note',
    'detail.focus': 'Center',
    'detail.out.title': 'Outgoing synapses',
    'detail.out.empty': 'This neuron links to no note',
    'detail.in.title': 'Incoming synapses',
    'detail.in.empty': 'No note links to this neuron',
    'detail.co.title': 'Co-activation synapses',
    'detail.co.empty': 'No co-activation through a shared tag',

    'region.notes': 'Notes',
    'region.internal': 'Internal',
    'region.external': 'External',
    'region.avg': 'Avg. links',
    'region.tags': 'Tags in this region',
    'region.top': 'Main neurons',
    'region.top.sub': 'TOP NODES',
    'region.empty': 'No notes in this region',

    'ov.hubs': 'Main hubs',
    'ov.hubs.sub': 'TOP HUBS',
    'ov.recent': 'Recently changed',
    'ov.recent.sub': 'RECENT',
    'ov.topology': 'Topology',
    'ov.topology.sub': 'NETWORK',
    'topo.real': 'Explicit wikilinks',
    'topo.inferred': 'Co-activations by tag',
    'topo.internal': 'Synapses within a region',
    'topo.cross': 'Projections between regions',
    'topo.ratio': 'Synapses per neuron',
    'topo.maxhub': 'Degree of the largest hub',
    'topo.isolated': 'Share of isolated neurons',
    'guide.title': 'How to use',
    'guide.sub': 'GUIDE',
    'guide.1': '<kbd>Drag</kbd> — rotate the 3D brain and the neuron cloud',
    'guide.2': '<kbd>Click</kbd> a neuron — show its details and highlight its synapses',
    'guide.3': '<kbd>Double-click</kbd> a neuron — open the note directly',
    'guide.4': '<kbd>Click</kbd> a region on the left — show the profile of that area',
    'guide.5': '<kbd>Drag</kbd> — rotate the 3D view; <kbd>Shift+drag</kbd> pan; <kbd>Wheel</kbd> zoom',
    'guide.6': '<kbd>Search</kbd> — highlight the matching notes',

    'tip.synapses.one': '{n} synapse',
    'tip.synapses.many': '{n} synapses',
    'tip.isolated': ' (isolated)',
    'canvas.nodes': 'NOTES',
    'time.now': 'just now',
    'time.min': '{n} min ago',
    'time.hour': '{n} h ago',
    'time.day': '{n} d ago',

    'cmd.open': 'Open Neural Brain Atlas',
    'cmd.rescan': 'Rescan the vault and rebuild Neural Brain Atlas',
    'set.title': 'Neural Brain Atlas · Settings',
    'set.lang': 'Interface language',
    'set.lang.desc': '“Automatic” follows the language of Obsidian. Command names and the ribbon tooltip are updated when Obsidian restarts.',
    'set.lang.auto': 'Automatic',
    'set.classify': 'Enhanced classification (French lexicon and whole-word matching)',
    'set.classify.desc': 'Off by default, to keep the original classification. Turning it on can move notes to another region; turn it off to get the original rules back. The interface language does not change the rules.',
    'set.rate': 'Pulse rate',
    'set.rate.desc': 'Number of new nerve impulses generated per second (0 to 40)',
    'set.pulse': 'Enable nerve impulses',
    'set.pulse.desc': 'When off, the canvas stays still and shows only the static atlas',
    'set.labels': 'Show region names',
    'set.labels.desc': 'Labels each functional area on the 3D canvas (prefrontal cortex / parietal lobe / temporal lobe / occipital lobe / cerebellum / brainstem / motor cortex / limbic system)',
    'set.infer': 'Co-activation synapses by tag',
    'set.infer.desc': 'Adds a weak link between notes that share a tag (3 at most per note), so that notes without wikilinks also join the neural network',
    'set.dim': 'Synapse brightness',
    'set.dim.desc': '0.2 very faint · 1 normal · 2 bright',
    'set.excl': 'Excluded folders',
    'set.excl.desc': 'Path prefixes of the folders to leave out of the atlas, separated by commas (e.g. Templates, Archive)',
    'set.excl.ph': 'Templates, Archive',
    'set.kw.title': 'Custom keywords',
    'set.kw.desc': 'Add your own keywords to each region (words from your tags, titles or folders), separated by commas. They take precedence over the built-in keywords; the atlas is reclassified once you stop typing.',
    'set.kw.ph': 'keyword 1, keyword 2',
    'set.auto': 'Open at startup',
    'set.auto.desc': 'Shows Neural Brain Atlas in a new tab when Obsidian opens',
    'set.rescan': 'Rescan the vault',
    'set.rescan.desc': 'Rebuilds the atlas right away from the current notes',
    'set.rescan.btn': 'Rescan',
  },
};

// 脑区文案翻译（中文原文保留在 10_regions.js 的 REGIONS 中）
//   short = 3D 画布上的大写主标签
const REGION_L10N = {
  fr: {
    prefrontal: {
      name: 'Cortex préfrontal', short: 'PRÉFRONTAL',
      role: 'Décision · Planification · Contrôle exécutif',
      desc: 'Le « poste de commandement » du cerveau : planification des objectifs, prise de décision et autogestion. Accueille les bilans de tâches, les plans d\'activité, les procédures et les méthodes de travail.',
    },
    motor: {
      name: 'Cortex moteur', short: 'MOTEUR',
      role: 'Exécution · Automatisation · Développement',
      desc: 'Transforme les plans en actions. Accueille la RPA, les flux automatisés, les scripts, les compétences d\'agents et l\'intégration de modèles d\'IA : tout ce qui « met les choses en mouvement ».',
    },
    parietal: {
      name: 'Lobe pariétal', short: 'PARIÉTAL',
      role: 'Données · Analyse · Business',
      desc: 'Perception spatiale et intégration d\'informations de sources multiples. Accueille les rapports BI, l\'analyse de données, la chaîne logistique, la tarification, l\'ERP et les systèmes d\'entreprise.',
    },
    temporal: {
      name: 'Lobe temporal', short: 'TEMPORAL',
      role: 'Langage · Apprentissage · Communication',
      desc: 'Centre de la compréhension du langage et de la mémoire. Accueille la rédaction et le marketing, le travail collaboratif, la formation, la synchronisation des bases de connaissances et l\'optimisation de prompts.',
    },
    occipital: {
      name: 'Lobe occipital', short: 'OCCIPITAL',
      role: 'Vision · Design · Image',
      desc: 'Le cortex visuel, qui traite les images et les formes. Accueille l\'image et la vidéo par IA, les logos et l\'identité de marque, la mise en forme des présentations.',
    },
    limbic: {
      name: 'Système limbique', short: 'LIMBIQUE',
      role: 'Émotion · Motivation · Mémoire',
      desc: 'Siège des émotions et de la mémoire à long terme (hippocampe compris). Accueille l\'investissement et les finances personnelles, la vie quotidienne, les voyages, la santé, le sport et les loisirs.',
    },
    cerebellum: {
      name: 'Cervelet', short: 'CERVELET',
      role: 'Coordination · Exploitation · Infrastructure',
      desc: 'Maintient l\'équilibre du système et la coordination fine. Accueille l\'exploitation des infrastructures, le réseau, la sécurité et les tests d\'intrusion, le stockage NAS et la supervision des serveurs.',
    },
    brainstem: {
      name: 'Tronc cérébral', short: 'TRONC',
      role: 'Base · Index · Non classé',
      desc: 'Centre vital qui relie le cerveau au corps. Accueille les index, les archives, les sommaires et les documents bruts pas encore classés.',
    },
  },
  en: {
    prefrontal: {
      name: 'Prefrontal cortex', short: 'PREFRONTAL',
      role: 'Decision · Planning · Executive control',
      desc: 'The brain\'s “command post”: goal planning, decision making and self-management. Holds task reviews, business plans, procedures and working methods.',
    },
    motor: {
      name: 'Motor cortex', short: 'MOTOR',
      role: 'Execution · Automation · Development',
      desc: 'Turns plans into actions. Holds RPA, automated flows, scripts, agent skills and AI model integration: everything that “gets things moving”.',
    },
    parietal: {
      name: 'Parietal lobe', short: 'PARIETAL',
      role: 'Data · Analysis · Business',
      desc: 'Spatial perception and integration of information from many sources. Holds BI reports, data analysis, supply chain, pricing, ERP and business systems.',
    },
    temporal: {
      name: 'Temporal lobe', short: 'TEMPORAL',
      role: 'Language · Learning · Communication',
      desc: 'The center of language comprehension and memory. Holds writing and marketing, collaborative work, training, knowledge base syncing and prompt optimization.',
    },
    occipital: {
      name: 'Occipital lobe', short: 'OCCIPITAL',
      role: 'Vision · Design · Image',
      desc: 'The visual cortex, which processes images and shapes. Holds AI image and video, logos and brand identity, and presentation layout.',
    },
    limbic: {
      name: 'Limbic system', short: 'LIMBIC',
      role: 'Emotion · Motivation · Memory',
      desc: 'The seat of emotions and long-term memory (hippocampus included). Holds investing and personal finance, daily life, travel, health, sport and leisure.',
    },
    cerebellum: {
      name: 'Cerebellum', short: 'CEREBELLUM',
      role: 'Coordination · Operations · Infrastructure',
      desc: 'Keeps the system balanced and finely coordinated. Holds infrastructure operations, networking, security and penetration testing, NAS storage and server monitoring.',
    },
    brainstem: {
      name: 'Brainstem', short: 'BRAINSTEM',
      role: 'Base · Index · Unclassified',
      desc: 'The vital center that links the brain to the body. Holds indexes, archives, tables of contents and raw documents not yet classified.',
    },
  },
};

let LOCALE = 'zh';

function detectObsidianLang() {
  try {
    if (typeof obsidian.getLanguage === 'function') return String(obsidian.getLanguage() || 'en');
    return String(window.localStorage.getItem('language') || 'en');
  } catch (e) {
    return 'en';
  }
}

// zh / fr / en：法语界面用 fr，中文界面用 zh，其余语言用英语界面
function resolveLocale(pref) {
  const raw = String(pref && pref !== 'auto' ? pref : detectObsidianLang()).toLowerCase();
  if (raw.indexOf('fr') === 0) return 'fr';
  if (raw.indexOf('zh') === 0) return 'zh';
  return 'en';
}

function applyRegionLocale() {
  if (typeof REGIONS === 'undefined') return;
  const tr = REGION_L10N[LOCALE] || {};
  for (const r of REGIONS) {
    if (!r._base) r._base = { name: r.name, role: r.role, desc: r.desc };
    const x = tr[r.id] || {};
    r.name = x.name || r._base.name;
    r.role = x.role || r._base.role;
    r.desc = x.desc || r._base.desc;
    r.short = x.short || '';
  }
}

function setLocale(pref) {
  LOCALE = resolveLocale(pref);
  applyRegionLocale();
  return LOCALE;
}

function t(key, vars) {
  let s = LOCALES[LOCALE][key];
  if (s == null) s = LOCALES.zh[key];
  if (s == null) return key;
  if (vars) {
    for (const k in vars) s = s.split('{' + k + '}').join(String(vars[k]));
  }
  return s;
}

function tn(key, n, vars) {
  const one = LOCALES[LOCALE][key + '.one'];
  const v = Object.assign({ n: n }, vars || {});
  // 法语 0 用单数（n < 2）；'plural.zero' 为 'many' 的语言（英语）只有 1 用单数
  const single = LOCALES[LOCALE]['plural.zero'] === 'many' ? n === 1 : n < 2;
  return t(single && one != null ? key + '.one' : key + '.many', v);
}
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
    const sh = this.shell;
    this._setCam();
    const outline = sh.outline, N = outline.length;

    // ---- 1) 切片：沿 z 方向按 θ 切出 9 层轮廓环（法线缩放 cosθ，z = D·sinθ） ----
    const sliceDefs = [-1.20, -0.86, -0.52, -0.18, 0, 0.18, 0.52, 0.86, 1.20];
    const slices = [];
    for (const th of sliceDefs) {
      const sc = Math.max(0.06, Math.cos(th)), z = sh.D * Math.sin(th);
      const proj = [];
      let zsum = 0;
      for (let i = 0; i < N; i++) {
        const p = outline[i];
        const q = this._projPoint(sh.cx + (p.x - sh.cx) * sc, sh.cy + (p.y - sh.cy) * sc, z);
        proj.push(q); zsum += q[2];
      }
      slices.push({ th: th, zavg: zsum / N, proj: proj });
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
      ctx.fillStyle = 'rgba(10,26,52,' + (0.045 + 0.075 * front).toFixed(3) + ')';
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
        const th = -1.42 + (2.84 * k) / RIB_STEPS;
        const sc = Math.cos(th), z = sh.D * Math.sin(th);
        const q = this._projPoint(sh.cx + (p.x - sh.cx) * sc, sh.cy + (p.y - sh.cy) * sc, z);
        tmp.push(q); zsum += q[2];
      }
      const dest = (zsum / tmp.length) >= 0 ? ribFront : ribBack;
      dest.moveTo(tmp[0][0], tmp[0][1]);
      for (let i = 1; i < tmp.length; i++) dest.lineTo(tmp[i][0], tmp[i][1]);
    }
    ctx.save();
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = 'rgba(105,160,250,0.10)';
    ctx.stroke(ribBack);
    ctx.strokeStyle = 'rgba(132,186,255,0.185)';
    ctx.stroke(ribFront);
    ctx.restore();

    // ---- 4) 切片环：越靠前越亮，赤道环单独加辉光 ----
    ctx.save();
    for (const sl of slices) {
      if (sl.th === 0) continue;
      tracePoly(ctx, sl.proj, true);
      const front = clamp((sl.zavg + 280) / 560, 0, 1);
      const a = 0.09 + 0.24 * Math.pow(front, 1.5);
      ctx.strokeStyle = 'rgba(120,176,255,' + a.toFixed(3) + ')';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    const eq = slices.find(sl => sl.th === 0);
    if (eq) {
      ctx.save();
      tracePoly(ctx, eq.proj, true);
      const front = clamp((eq.zavg + 280) / 560, 0, 1);
      ctx.strokeStyle = 'rgba(140,198,255,' + (0.34 + 0.24 * front).toFixed(3) + ')';
      ctx.lineWidth = 1.7;
      ctx.shadowColor = 'rgba(70,150,255,0.85)';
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
    ctx.strokeStyle = 'rgba(120,175,255,0.28)';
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
    ctx.strokeStyle = 'rgba(120,175,250,0.26)';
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
      const en1 = r.short || String(rs.en || '').split(' ')[0];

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
      const subText = rs.name + '  ·  ' + rs.count + ' ' + t('canvas.nodes');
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
  getDisplayText() { return t('app.name'); }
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
    this.contentEl.innerHTML =
      '<div class="nbg-shell">' +
        '<header class="nbg-top">' +
          '<div class="nbg-brand">' +
            '<span class="nbg-live"></span>' +
            '<span class="nbg-brand-t">' + esc(t('app.name')) + '</span>' +
            '<span class="nbg-brand-e">' + esc(t('brand.sub')) + '</span>' +
          '</div>' +
          '<div class="nbg-searchwrap">' +
            '<svg class="nbg-sicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20.5 20.5l-4-4"/></svg>' +
            '<input class="nbg-search" type="text" placeholder="' + esc(t('search.placeholder')) + '" spellcheck="false" autocomplete="off"/>' +
            '<span class="nbg-searchcount"></span>' +
          '</div>' +
          '<div class="nbg-btns">' +
            '<button class="nbg-btn" data-act="fit" title="' + esc(t('btn.fit.tip')) + '">' + esc(t('btn.fit')) + '</button>' +
            '<button class="nbg-btn' + (this.plugin.settings.pulseEnabled ? ' nbg-btn-on' : '') + '" data-act="pulse" title="' + esc(t('btn.pulse.tip')) + '">' + esc(t('btn.pulse')) + '</button>' +
            '<button class="nbg-btn" data-act="rescan" title="' + esc(t('btn.rescan.tip')) + '">' + esc(t('btn.rescan')) + '</button>' +
          '</div>' +
        '</header>' +
        '<div class="nbg-body">' +
          '<aside class="nbg-side nbg-left"></aside>' +
          '<div class="nbg-stage">' +
            '<div class="nbg-tip" hidden></div>' +
            '<div class="nbg-hint">' + esc(t('hint')) + '</div>' +
            '<div class="nbg-vault">' + esc(vaultName) + '</div>' +
          '</div>' +
          '<aside class="nbg-side nbg-right"></aside>' +
        '</div>' +
      '</div>';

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
      }
    });

    // 搜索
    this._searchEl.addEventListener('input', () => {
      window.clearTimeout(this._searchT);
      this._searchT = window.setTimeout(() => {
        const q = this._searchEl.value;
        const countEl = this.contentEl.querySelector('.nbg-searchcount');
        if (!q.trim()) { this._searchHits = []; countEl.textContent = ''; if (this.renderer) this.renderer.setSearch(''); return; }
        this._searchHits = this.renderer ? this.renderer.setSearch(q) : [];
        countEl.textContent = this._searchHits.length ? tn('search.hits', this._searchHits.length) : t('search.none');
      }, 140);
    });
    this._searchEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && this._searchHits.length) {
        this.selectNode(this._searchHits[0].id, true);
      } else if (e.key === 'Escape') {
        this._searchEl.value = '';
        this._searchHits = [];
        this.contentEl.querySelector('.nbg-searchcount').textContent = '';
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

  _mountRenderer() {
    const self = this;
    this.renderer = new BrainRenderer(this._stage, {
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

  // 界面语言切换后：重建骨架与渲染器（保留当前选中的笔记）
  relocalize() {
    if (!this._stage) return;
    if (this.renderer) { this.renderer.destroy(); this.renderer = null; }
    this._buildShell();
    this._mountRenderer();
    this._mounted = false;
    this.rebuild(true);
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
      this._leftEl.innerHTML = '<div class="nbg-card"><div class="nbg-ct"><span>' + esc(t('index.title')) + '</span></div><div class="nbg-footnote">' + esc(t('index.sub')) + '</div></div>';
      return;
    }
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
      '<div class="nbg-ct"><span>' + t('left.overview') + '</span><em>' + esc((this.app.vault.getName && this.app.vault.getName()) || t('left.vault')) + '</em></div>' +
      '<div class="nbg-kpi-grid">' +
        '<div class="nbg-kpi"><b>' + fmtNum(st.totalNotes) + '</b><span>' + t('kpi.notes') + '</span></div>' +
        '<div class="nbg-kpi"><b>' + fmtNum(st.totalLinks) + '</b><span>' + t('kpi.links') + '</span></div>' +
        '<div class="nbg-kpi"><b>' + fmtNum(st.uniqueTags) + '</b><span>' + t('kpi.tags') + '</span></div>' +
        '<div class="nbg-kpi"><b>' + fmtNum(st.avgDeg) + '</b><span>' + t('kpi.avg') + '</span></div>' +
        '<div class="nbg-kpi"><b>' + fmtNum(st.isolated) + '</b><span>' + t('kpi.isolated') + '</span></div>' +
        '<div class="nbg-kpi"><b>' + cov + t('num.pct') + '</b><span>' + t('kpi.coverage') + '</span></div>' +
      '</div>' +
      '<div class="nbg-bar"><i style="width:' + cov + '%"></i></div>' +
      '<div class="nbg-footnote">' + t('left.footnote', {
        real: Math.round(st.coverageReal * 100), recent: st.recent7,
        links: fmtNum(st.realLinks), inferred: fmtNum(st.inferredLinks),
      }) + '</div>' +
    '</section>';

    h += '<section class="nbg-card">' +
      '<div class="nbg-ct"><span>' + t('live.title') + '</span><span class="nbg-live-tag">' + t('live.tag') + '</span></div>' +
      '<div class="nbg-mrow"><span>' + t('live.rate') + '</span><b class="nbg-rt-rate">—</b></div>' +
      '<div class="nbg-mrow"><span>' + t('live.active') + '</span><b class="nbg-rt-active">0</b></div>' +
      '<div class="nbg-mrow"><span>' + t('live.pulses') + '</span><b class="nbg-rt-pulse">0</b></div>' +
      '<div class="nbg-mrow"><span>' + t('live.regions') + '</span><b>' + st.regionsUsed + ' / ' + REGIONS.length + '</b></div>' +
    '</section>';

    h += '<section class="nbg-card">' +
      '<div class="nbg-ct"><span>' + t('regions.title') + '</span><em>' + t('regions.unit', { n: REGIONS.length }) + '</em></div>' +
      '<div class="nbg-regions">';
    for (const rs of d.regionStats) {
      const pct = Math.round(rs.count / maxCount * 100);
      h += '<button class="nbg-regionrow' + (this.selectedRegion === rs.id ? ' is-active' : '') + '" data-region="' + rs.id + '" title="' + esc(rs.role) + '">' +
        '<i class="nbg-rdot" style="background:' + rs.color + ';box-shadow:0 0 7px ' + rs.color + '"></i>' +
        '<span class="nbg-rname">' + esc(rs.name) + '</span>' +
        '<span class="nbg-ren">' + esc(rs.en) + '</span>' +
        '<span class="nbg-rcount">' + rs.count + '</span>' +
        '<span class="nbg-rbar"><i style="width:' + pct + '%;background:' + rs.color + '"></i></span>' +
      '</button>';
    }
    h += '</div></section>';

    if (d.topTags && d.topTags.length) {
      h += '<section class="nbg-card">' +
        '<div class="nbg-ct"><span>' + t('tags.title') + '</span><em>' + t('tags.sub') + '</em></div>' +
        '<div class="nbg-chips">';
      for (const pair of d.topTags.slice(0, 12)) {
        h += '<button class="nbg-chip" data-tag="' + esc(pair[0]) + '" title="' + esc(t('tags.tip')) + '">' + esc(pair[0]) + '<em>' + pair[1] + '</em></button>';
      }
      h += '</div></section>';
    }

    this._leftEl.innerHTML = h;

    // 标签 chip → 搜索
    const self = this;
    this._leftEl.querySelectorAll('.nbg-chip').forEach(function (el) {
      el.addEventListener('click', function () {
        const t = el.getAttribute('data-tag') || '';
        if (self._searchEl) {
          self._searchEl.value = t;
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
    if (rateEl) rateEl.textContent = this.plugin.settings.pulseEnabled ? t('live.rate.value', { n: this.plugin.settings.pulseRate }) : t('live.paused');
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
    const rs = REGION_MAP[node.region];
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
      '<button class="nbg-linkbtn" data-act="back">' + t('detail.back') + '</button>' +
      '<span class="nbg-badge" style="--c:' + rs.color + '"><i style="background:' + rs.color + '"></i>' + esc(rs.name) + ' · ' + esc(rs.en) + '</span>' +
    '</div>';
    h += '<h2 class="nbg-dtitle">' + esc(node.title) + '</h2>';
    h += '<div class="nbg-dpath" title="' + esc(node.path) + '">' + esc(node.path) + '</div>';
    h += '<div class="nbg-dm">' +
      '<div><b>' + node.inD + '</b><span>' + t('detail.in') + '</span></div>' +
      '<div><b>' + node.outD + '</b><span>' + t('detail.out') + '</span></div>' +
      '<div><b>' + node.deg + '</b><span>' + t('detail.total') + '</span></div>' +
      '<div><b data-words>' + (cachedWords == null ? '…' : fmtNum(cachedWords)) + '</b><span>' + t('detail.words') + '</span></div>' +
    '</div>';
    h += '<div class="nbg-drole" style="border-color:' + rgba(rs.color, 0.35) + ';color:' + rs.color + '">' + t('detail.role') + esc(rs.role) + '</div>';
    if (node.secondary && REGION_MAP[node.secondary]) {
      const s2 = REGION_MAP[node.secondary];
      h += '<div class="nbg-dmeta">' + t('detail.secondary') + '<span style="color:' + s2.color + '">' + esc(s2.name) + '</span> · ' + t('detail.modified') + timeAgo(node.mtime) + '</div>';
    } else {
      h += '<div class="nbg-dmeta">' + t('detail.modified') + timeAgo(node.mtime) + '</div>';
    }
    if (dispTags.length) {
      h += '<div class="nbg-chips nbg-chips2">';
      for (const t of dispTags.slice(0, 14)) h += '<span class="nbg-tag">#' + esc(t) + '</span>';
      h += '</div>';
    }
    h += '<div class="nbg-actions2">' +
      '<button class="nbg-btn nbg-btn-primary" data-act="open">' + t('detail.open') + '</button>' +
      '<button class="nbg-btn" data-act="focus">' + t('detail.focus') + '</button>' +
    '</div>';

    h += '<div class="nbg-ct nbg-ct2"><span>' + t('detail.out.title') + '</span><em>' + outLinks.length + '</em></div>';
    h += '<div class="nbg-connlist">' + (outLinks.length ? outLinks.slice(0, 60).map(c => this._connItem(c.n, c.w)).join('') : '<div class="nbg-empty">' + t('detail.out.empty') + '</div>') + '</div>';
    h += '<div class="nbg-ct nbg-ct2"><span>' + t('detail.in.title') + '</span><em>' + inLinks.length + '</em></div>';
    h += '<div class="nbg-connlist">' + (inLinks.length ? inLinks.slice(0, 60).map(c => this._connItem(c.n, c.w)).join('') : '<div class="nbg-empty">' + t('detail.in.empty') + '</div>') + '</div>';
    h += '<div class="nbg-ct nbg-ct2"><span>' + t('detail.co.title') + '</span><em>' + inferLinks.length + '</em></div>';
    h += '<div class="nbg-connlist">' + (inferLinks.length ? inferLinks.slice(0, 24).map(c => this._connItem(c.n, 0, '#' + c.tag)).join('') : '<div class="nbg-empty">' + t('detail.co.empty') + '</div>') + '</div>';

    this._rightEl.innerHTML = h;
    this._flashWordCount(node);
  }

  _renderRegionDetail(rs) {
    const d = this.data;
    let h = '';
    h += '<div class="nbg-dhead">' +
      '<button class="nbg-linkbtn" data-act="back">' + t('detail.back') + '</button>' +
      '<span class="nbg-badge" style="--c:' + rs.color + '"><i style="background:' + rs.color + '"></i>' + esc(rs.en) + '</span>' +
    '</div>';
    h += '<h2 class="nbg-dtitle" style="color:' + rs.color + '">' + esc(rs.name) + '</h2>';
    h += '<div class="nbg-drole" style="border-color:' + rgba(rs.color, 0.35) + ';color:' + rs.color + '">' + esc(rs.role) + '</div>';
    h += '<div class="nbg-rdesc">' + esc(rs.desc) + '</div>';
    h += '<div class="nbg-dm">' +
      '<div><b>' + rs.count + '</b><span>' + t('region.notes') + '</span></div>' +
      '<div><b>' + fmtNum(rs.internal) + '</b><span>' + t('region.internal') + '</span></div>' +
      '<div><b>' + fmtNum(rs.external) + '</b><span>' + t('region.external') + '</span></div>' +
      '<div><b>' + fmtDec(rs.avgDeg) + '</b><span>' + t('region.avg') + '</span></div>' +
    '</div>';
    if (rs.topTags.length) {
      h += '<div class="nbg-ct nbg-ct2"><span>' + t('region.tags') + '</span><em>' + t('tags.sub') + '</em></div><div class="nbg-chips nbg-chips2">';
      for (const pair of rs.topTags) h += '<span class="nbg-tag" style="border-color:' + rgba(rs.color, 0.35) + '">#' + esc(pair[0]) + '<em>' + pair[1] + '</em></span>';
      h += '</div>';
    }
    h += '<div class="nbg-ct nbg-ct2"><span>' + t('region.top') + '</span><em>' + t('region.top.sub') + '</em></div>';
    h += '<div class="nbg-connlist nbg-connlist-tall">';
    for (const n of rs.topNodes) {
      h += '<button class="nbg-conn" data-node="' + n.id + '"><i style="background:' + rs.color + '"></i><span class="nbg-conname">' + esc(n.title) + '</span><em>' + n.deg + '</em></button>';
    }
    if (!rs.topNodes.length) h += '<div class="nbg-empty">' + t('region.empty') + '</div>';
    h += '</div>';
    this._rightEl.innerHTML = h;
  }

  _renderOverview() {
    const d = this.data, st = d.stats;
    let h = '';
    h += '<section class="nbg-card">' +
      '<div class="nbg-ct"><span>' + t('ov.hubs') + '</span><em>' + t('ov.hubs.sub') + '</em></div>' +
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
      '<div class="nbg-ct"><span>' + t('ov.recent') + '</span><em>' + t('ov.recent.sub') + '</em></div>' +
      '<div class="nbg-hubs">';
    d.recent.slice(0, 8).forEach(function (n) {
      h += '<button class="nbg-item" data-node="' + n.id + '">' +
        '<i class="nbg-dot" style="background:' + n.color + ';box-shadow:0 0 8px ' + n.color + '"></i>' +
        '<span class="nbg-itemname">' + esc(n.title) + '</span>' +
        '<span class="nbg-itemtime">' + timeAgo(n.mtime) + '</span>' +
      '</button>';
    });
    h += '</div></section>';

    h += '<section class="nbg-card">' +
      '<div class="nbg-ct"><span>' + t('ov.topology') + '</span><em>' + t('ov.topology.sub') + '</em></div>' +
      '<div class="nbg-mrow"><span>' + t('topo.real') + '</span><b>' + fmtNum(st.realLinks) + '</b></div>' +
      '<div class="nbg-mrow"><span>' + t('topo.inferred') + '</span><b>' + fmtNum(st.inferredLinks) + '</b></div>' +
      '<div class="nbg-mrow"><span>' + t('topo.internal') + '</span><b>' + fmtNum(st.internal) + '</b></div>' +
      '<div class="nbg-mrow"><span>' + t('topo.cross') + '</span><b>' + fmtNum(st.cross) + '</b></div>' +
      '<div class="nbg-mrow"><span>' + t('topo.ratio') + '</span><b>' + fmtDec(st.avgDeg) + '</b></div>' +
      '<div class="nbg-mrow"><span>' + t('topo.maxhub') + '</span><b>' + (d.hubs[0] ? d.hubs[0].deg : 0) + '</b></div>' +
      '<div class="nbg-mrow"><span>' + t('topo.isolated') + '</span><b>' + (st.totalNotes ? Math.round(st.isolated / st.totalNotes * 100) : 0) + t('num.pct') + '</b></div>' +
    '</section>';

    h += '<section class="nbg-card nbg-guide">' +
      '<div class="nbg-ct"><span>' + t('guide.title') + '</span><em>' + t('guide.sub') + '</em></div>';
    for (let gi = 1; gi <= 6; gi++) h += '<div class="nbg-guide-row">' + t('guide.' + gi) + '</div>';
    h += '</section>';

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
    if (!f) { new Notice(t('notice.notfound') + node.path); return; }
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
      '<div class="nbg-tip-meta"><i style="background:' + rs.color + '"></i>' + esc(rs.name) + ' · ' + tn('tip.synapses', node.deg) + (node.deg === 0 ? t('tip.isolated') : '') + '</div>';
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
// 60_plugin.js  —  插件入口 + 设置面板
// ============================================================================

class BrainSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const c = this.containerEl;
    c.empty();
    c.createEl('h2', { text: t('set.title') });

    new Setting(c)
      .setName(t('set.lang'))
      .setDesc(t('set.lang.desc'))
      .addDropdown((d) => d
        .addOption('auto', t('set.lang.auto'))
        .addOption('zh', '中文')
        .addOption('fr', 'Français')
        .addOption('en', 'English')
        .setValue(this.plugin.settings.language || 'auto')
        .onChange((v) => {
          this.plugin.settings.language = v;
          this.plugin.saveSettings();
          this.plugin.applyLocale();
          this.display();
        }));

    new Setting(c)
      .setName(t('set.rate'))
      .setDesc(t('set.rate.desc'))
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
      .setName(t('set.pulse'))
      .setDesc(t('set.pulse.desc'))
      .addToggle((tg) => tg
        .setValue(!!this.plugin.settings.pulseEnabled)
        .onChange((v) => {
          this.plugin.settings.pulseEnabled = v;
          this.plugin.saveSettings();
          this.plugin.applyRendererOptions();
        }));

    new Setting(c)
      .setName(t('set.labels'))
      .setDesc(t('set.labels.desc'))
      .addToggle((tg) => tg
        .setValue(!!this.plugin.settings.showLabels)
        .onChange((v) => {
          this.plugin.settings.showLabels = v;
          this.plugin.saveSettings();
          this.plugin.applyRendererOptions();
        }));

    new Setting(c)
      .setName(t('set.infer'))
      .setDesc(t('set.infer.desc'))
      .addToggle((tg) => tg
        .setValue(this.plugin.settings.inferLinks !== false)
        .onChange((v) => {
          this.plugin.settings.inferLinks = v;
          this.plugin.saveSettings();
          this.plugin.rebuildOpenViews();
        }));

    new Setting(c)
      .setName(t('set.dim'))
      .setDesc(t('set.dim.desc'))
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
      .setName(t('set.excl'))
      .setDesc(t('set.excl.desc'))
      .addText((tx) => tx
        .setPlaceholder(t('set.excl.ph'))
        .setValue(this.plugin.settings.excludedFolders || '')
        .onChange((v) => {
          this.plugin.settings.excludedFolders = v;
          this.plugin.saveSettings();
        }));

    new Setting(c)
      .setName(t('set.classify'))
      .setDesc(t('set.classify.desc'))
      .addToggle((tg) => tg
        .setValue(this.plugin.settings.enhancedClassification === true)
        .onChange((v) => {
          this.plugin.settings.enhancedClassification = v === true;
          this.plugin.saveSettings();
          this.plugin.rebuildOpenViews();
        }));

    // ---- 自定义关键词：每个脑区一个输入框 ----
    c.createEl('h3', { text: t('set.kw.title') });
    c.createEl('p', { text: t('set.kw.desc'), cls: 'setting-item-description' });
    const custom = this.plugin.settings.customKeywords || {};
    for (const r of REGIONS) {
      new Setting(c)
        .setName(r.name)
        .setDesc(r.role)
        .addTextArea((ta) => {
          ta.setPlaceholder(t('set.kw.ph'))
            .setValue(custom[r.id] || '')
            .onChange((v) => {
              const map = Object.assign({}, this.plugin.settings.customKeywords || {});
              if (v.trim()) map[r.id] = v; else delete map[r.id];
              this.plugin.settings.customKeywords = map;
              this.plugin.saveSettings();
              this.plugin.scheduleKeywordRebuild();
            });
          ta.inputEl.rows = 2;
          ta.inputEl.style.width = '100%';
        });
    }

    new Setting(c)
      .setName(t('set.auto'))
      .setDesc(t('set.auto.desc'))
      .addToggle((tg) => tg
        .setValue(!!this.plugin.settings.autoOpen)
        .onChange((v) => {
          this.plugin.settings.autoOpen = v;
          this.plugin.saveSettings();
        }));

    new Setting(c)
      .setName(t('set.rescan'))
      .setDesc(t('set.rescan.desc'))
      .addButton((b) => b
        .setButtonText(t('set.rescan.btn'))
        .onClick(() => {
          this.plugin.rebuildOpenViews();
          new Notice(t('notice.rescanned'));
        }));
  }
}

class NeuralBrainPlugin extends Plugin {
  async onload() {
    await this.loadSettings();
    setLocale(this.settings.language); // 须在注册命令 / 图标之前确定界面语言
    setCustomKeywords(this.settings.customKeywords);
    this._register(); // 供视图调用

    this.registerView(VIEW_TYPE_BRAIN, (leaf) => new BrainView(leaf, this));

    this.addRibbonIcon('brain', t('cmd.open'), () => this.activateView());

    this.addCommand({
      id: 'open-neural-brain-graph',
      name: t('cmd.open'),
      callback: () => this.activateView(),
    });
    this.addCommand({
      id: 'rescan-neural-brain-graph',
      name: t('cmd.rescan'),
      callback: () => {
        this.rebuildOpenViews();
        new Notice(t('notice.rescanned'));
      },
    });
    this.addSettingTab(new BrainSettingTab(this.app, this));

    this.app.workspace.onLayoutReady(() => {
      if (this.settings.autoOpen) {
        const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_BRAIN);
        if (!existing.length) this.activateView();
      }
    });
  }

  _register() {}

  onunload() {
    if (this._kwTimer) clearTimeout(this._kwTimer);
    // Obsidian 会自动回收 registerView 注册的视图
  }

  async loadSettings() {
    const loaded = (await this.loadData()) || {};
    this.settings = Object.assign({}, DEFAULT_SETTINGS, loaded);
    if (this.settings.autoOpen == null) this.settings.autoOpen = true;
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

  // 切换界面语言：已打开的图谱立即以新语言重绘
  applyLocale() {
    setLocale(this.settings.language);
    for (const v of this.getBrainViews()) v.relocalize();
  }

  // 自定义关键词变更：停止输入 0.6 秒后重新分类，避免每敲一个字就重建
  scheduleKeywordRebuild() {
    if (this._kwTimer) clearTimeout(this._kwTimer);
    this._kwTimer = setTimeout(() => {
      this._kwTimer = null;
      setCustomKeywords(this.settings.customKeywords);
      this.rebuildOpenViews();
    }, 600);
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
