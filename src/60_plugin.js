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
    c.createEl('h2', { text: '神经脑图谱 · 设置' });

    new Setting(c)
      .setName('神经放电速度')
      .setDesc('每秒新生成的神经冲动数量（0 - 40）')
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
      .setName('启用神经放电')
      .setDesc('关闭后画布静止，仅显示静态神经图谱')
      .addToggle((t) => t
        .setValue(!!this.plugin.settings.pulseEnabled)
        .onChange((v) => {
          this.plugin.settings.pulseEnabled = v;
          this.plugin.saveSettings();
          this.plugin.applyRendererOptions();
        }));

    new Setting(c)
      .setName('显示脑区名称')
      .setDesc('在 3D 画布上标注各功能脑区（前额叶 / 顶叶 / 颞叶 / 枕叶 / 小脑 / 脑干 / 运动皮层 / 边缘系统）')
      .addToggle((t) => t
        .setValue(!!this.plugin.settings.showLabels)
        .onChange((v) => {
          this.plugin.settings.showLabels = v;
          this.plugin.saveSettings();
          this.plugin.applyRendererOptions();
        }));

    new Setting(c)
      .setName('同标签共激活突触')
      .setDesc('为同一标签下的知识点自动建立弱连接（每个知识点最多 3 条），让没有被 wikilink 连接的知识点也融入神经网络')
      .addToggle((t) => t
        .setValue(this.plugin.settings.inferLinks !== false)
        .onChange((v) => {
          this.plugin.settings.inferLinks = v;
          this.plugin.saveSettings();
          this.plugin.rebuildOpenViews();
        }));

    new Setting(c)
      .setName('突触连线亮度')
      .setDesc('0.2 很淡 · 1 标准 · 2 明亮')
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
      .setName('排除文件夹')
      .setDesc('不参与图谱的文件夹路径前缀，多个用英文逗号分隔（如：Templates, 归档）')
      .addText((t) => t
        .setPlaceholder('Templates, 归档')
        .setValue(this.plugin.settings.excludedFolders || '')
        .onChange((v) => {
          this.plugin.settings.excludedFolders = v;
          this.plugin.saveSettings();
        }));

    new Setting(c)
      .setName('启动时自动打开')
      .setDesc('打开 Obsidian 后自动在新标签页呈现神经脑图谱')
      .addToggle((t) => t
        .setValue(!!this.plugin.settings.autoOpen)
        .onChange((v) => {
          this.plugin.settings.autoOpen = v;
          this.plugin.saveSettings();
        }));

    new Setting(c)
      .setName('重新扫描知识库')
      .setDesc('立即按最新笔记重建大脑神经图谱')
      .addButton((b) => b
        .setButtonText('重新扫描')
        .onClick(() => {
          this.plugin.rebuildOpenViews();
          new Notice('神经脑图谱：已重新扫描知识库');
        }));
  }
}

class NeuralBrainPlugin extends Plugin {
  async onload() {
    await this.loadSettings();
    this._register(); // 供视图调用

    this.registerView(VIEW_TYPE_BRAIN, (leaf) => new BrainView(leaf, this));

    this.addRibbonIcon('brain', '打开神经脑图谱', () => this.activateView());

    this.addCommand({
      id: 'open-neural-brain-graph',
      name: '打开神经脑图谱',
      callback: () => this.activateView(),
    });
    this.addCommand({
      id: 'rescan-neural-brain-graph',
      name: '重新扫描并重建神经脑图谱',
      callback: () => {
        this.rebuildOpenViews();
        new Notice('神经脑图谱：已重新扫描知识库');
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
