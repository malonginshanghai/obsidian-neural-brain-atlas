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
