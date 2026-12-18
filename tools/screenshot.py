#!/usr/bin/env python3
"""离线视觉验收：用 Playwright 打开 demo harness 并截取多个交互状态。"""
import os, sys, json, time
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'shots')
os.makedirs(OUT, exist_ok=True)

url = 'file://' + os.path.join(ROOT, 'demo', 'index.html')

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport={'width': 1560, 'height': 920}, device_scale_factor=2)
    errors = []
    logs = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: logs.append(m.type + ': ' + m.text))
    page.goto(url)
    try:
        page.wait_for_function('window.__READY === true', timeout=15000)
    except Exception as e:
        print('READY TIMEOUT', e)
    page.wait_for_timeout(1800)
    page.screenshot(path=os.path.join(OUT, '01_overview.png'))

    # 选中一个枢纽节点
    info = page.evaluate('''() => {
      const v = window.__view; const d = v.data;
      const hub = d.hubs && d.hubs.find(n => n.deg > 3) || d.nodes.find(n => n.deg > 0);
      v.selectNode(hub.id, true);
      return { hub: hub.title, deg: hub.deg, region: hub.region, stats: d.stats, links: d.links.length };
    }''')
    print('HUB INFO', json.dumps(info, ensure_ascii=False))
    page.wait_for_timeout(900)
    page.screenshot(path=os.path.join(OUT, '02_node_detail.png'))

    # 区域详情
    page.evaluate('''() => { window.__view.selectRegion('parietal'); }''')
    page.wait_for_timeout(700)
    page.screenshot(path=os.path.join(OUT, '03_region_detail.png'))

    # 搜索
    page.evaluate('''() => {
      window.__view.clearSelection();
      const inp = document.querySelector('.nbg-search');
      inp.value = '投资';
      inp.dispatchEvent(new Event('input'));
    }''')
    page.wait_for_timeout(1100)
    page.screenshot(path=os.path.join(OUT, '04_search.png'))

    # 性能采样：恢复总览，测 120 帧的耗时
    perf = page.evaluate('''() => new Promise(resolve => {
      const v = window.__view; const r = v.renderer;
      const inp = document.querySelector('.nbg-search'); inp.value = ''; inp.dispatchEvent(new Event('input'));
      v.clearSelection();
      let n = 0; const t0 = performance.now();
      const stat0 = { links: v.data.links.length, nodes: v.data.nodes.length };
      function tick() {
        n++;
        if (n < 60) requestAnimationFrame(tick);
        else resolve(Object.assign({ fps_avg_frame_ms: +((performance.now() - t0) / 60).toFixed(2), pulses: r.pulses.length, flash: r.flash.size }, stat0));
      }
      requestAnimationFrame(tick);
    })''')
    print('PERF', json.dumps(perf, ensure_ascii=False))

    # 静态层重绘耗时（强行触发一次 zoom）
    stat_cost = page.evaluate('''() => {
      const r = window.__view.renderer;
      const t0 = performance.now(); r.zoomAt(100, 100, 1.05); r.drawStatic(); const t1 = performance.now();
      r.fitAll(); r.drawStatic(); return +(t1 - t0).toFixed(2);
    }''')
    print('STATIC_DRAW_MS', stat_cost)
    print('ERRORS', json.dumps(errors, ensure_ascii=False))
    if errors:
        print('LOGS_TAIL', json.dumps(logs[-8:], ensure_ascii=False))
    browser.close()
print('shots ->', OUT)
