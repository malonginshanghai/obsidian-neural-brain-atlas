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
