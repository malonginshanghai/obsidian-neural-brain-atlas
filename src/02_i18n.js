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
