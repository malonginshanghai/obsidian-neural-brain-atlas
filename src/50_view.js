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
