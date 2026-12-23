#!/usr/bin/env python3
"""配色方案回归：逐一校验 6 套主题的界面 CSS 变量、3D 画布调色板、节点/连线颜色、顶栏切换与像素级背景变化。"""
import os, json
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'shots')
url = 'file://' + os.path.join(ROOT, 'demo', 'index.html')

THEMES = {
    'abyss':   {'accent': '110,160,255', 'bg': '#050a14', 'prefrontal': '#7c9cff'},
    'aurora':  {'accent': '60,200,175',  'bg': '#04100f', 'prefrontal': '#58d8c0'},
    'nebula':  {'accent': '162,125,255', 'bg': '#0c0618', 'prefrontal': '#9d8cff'},
    'ember':   {'accent': '235,160,80',  'bg': '#140b04', 'prefrontal': '#ffb86b'},
    'crimson': {'accent': '240,100,125', 'bg': '#13050a', 'prefrontal': '#ff8fa3'},
    'ice':     {'accent': '120,195,230', 'bg': '#081218', 'prefrontal': '#8fd8ff'},
}

def hex_to_rgb(h):
    h = h.lstrip('#')
    return 'rgb(%d, %d, %d)' % (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    page = b.new_page(viewport={'width': 1560, 'height': 920}, device_scale_factor=1)
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url)
    page.wait_for_function('window.__READY === true', timeout=15000)
    page.wait_for_timeout(900)

    seen_pixels = {}
    for tid, exp in THEMES.items():
        page.evaluate("(tid) => { const v = window.__view; v.plugin.settings.theme = tid; v.applyTheme(); }", tid)
        page.wait_for_timeout(650)
        info = page.evaluate('''() => {
          const v = window.__view, r = v.renderer, d = v.data, sh = document.querySelector('.nbg-shell');
          const cs = getComputedStyle(sh);
          const pref = d.regionStats.find(x => x.id === 'prefrontal');
          const nd = pref.nodes[0];
          const cv = r.canvas, ctx = cv.getContext('2d');
          const px = Array.from(ctx.getImageData(cv.width - 4, cv.height - 4, 1, 1).data).slice(0, 3);
          return {
            attr: sh.getAttribute('data-nbg-theme'),
            iconTheme: sh.getAttribute('data-nbg-theme') === r.theme.id,
            rendererTheme: r.theme.id,
            cssAccent: cs.getPropertyValue('--nbg-accent').trim(),
            bg: getComputedStyle(sh).backgroundColor,
            cardBg: getComputedStyle(document.querySelector('.nbg-card')).backgroundImage,
            regionColor: pref.color,
            nodeColor: nd.color,
            linksThemed: d.links.every(l => Object.values(r.theme.regions).indexOf(l.color) !== -1),
            canvasBg0: r.theme.canvas.bg[0],
            cornerPixel: px,
            title: document.querySelector('.nbg-dtitle') ? document.querySelector('.nbg-dtitle').textContent : '',
            leftFirstRow: (document.querySelector('.nbg-regionrow .nbg-rname') || {}).textContent || '',
          };
        }''')
        assert info['attr'] == tid and info['iconTheme'] and info['rendererTheme'] == tid, (tid, info)
        assert info['cssAccent'] == exp['accent'], (tid, info['cssAccent'], exp['accent'])
        assert info['regionColor'] == exp['prefrontal'] and info['nodeColor'] == exp['prefrontal'], (tid, info)
        assert info['linksThemed'], (tid, info)
        assert info['bg'] == hex_to_rgb(exp['bg']), (tid, info['bg'], hex_to_rgb(exp['bg']))
        px = tuple(info['cornerPixel'])
        seen_pixels[tid] = px
        # 圆角像素应贴近该主题背景深色端，而不是其他主题色
        bg_rgb = tuple(int(exp['bg'][i:i + 2], 16) for i in (1, 3, 5))
        assert all(abs(px[i] - bg_rgb[i]) < 40 for i in range(3)), (tid, px, bg_rgb)
        print('THEME', tid, '| accent', info['cssAccent'], '| region', info['regionColor'], '| bg', info['bg'], '| corner', px)
        page.screenshot(path=os.path.join(OUT, 'theme_%s.png' % tid))

    # 各主题角落像素应至少 4 种明显不同的颜色（非同一画面）
    uniq = len(set(seen_pixels.values()))
    print('UNIQUE_CORNER_PIXELS', uniq, seen_pixels)
    assert uniq >= 5, seen_pixels

    # 切回默认主题：颜色、画布与面板恢复
    page.evaluate("() => { const v = window.__view; v.plugin.settings.theme = 'abyss'; v.applyTheme(); }")
    page.wait_for_timeout(500)
    restored = page.evaluate('''() => ({
      attr: document.querySelector('.nbg-shell').getAttribute('data-nbg-theme'),
      region: window.__view.data.rsMap.prefrontal.color,
      node: window.__view.data.rsMap.prefrontal.nodes[0].color,
      shellBg: getComputedStyle(document.querySelector('.nbg-shell')).backgroundColor,
    })''')
    assert restored['attr'] == 'abyss' and restored['region'] == '#7c9cff' and restored['node'] == '#7c9cff', restored
    assert restored['shellBg'] == hex_to_rgb(THEMES['abyss']['bg']), restored
    print('RESTORED', restored)

    # 顶栏配色按钮循环：abyss → aurora
    page.click('[data-act="theme"]')
    page.wait_for_timeout(500)
    cycled = page.evaluate('''() => ({
      attr: document.querySelector('.nbg-shell').getAttribute('data-nbg-theme'),
      setting: window.__view.plugin.settings.theme,
      renderer: window.__view.renderer.theme.id,
      region: window.__view.data.rsMap.prefrontal.color,
      title: document.querySelector('[data-act="theme"]').title,
    })''')
    assert cycled['attr'] == 'aurora' and cycled['setting'] == 'aurora' and cycled['renderer'] == 'aurora', cycled
    assert cycled['region'] == THEMES['aurora']['prefrontal'], cycled
    print('CYCLED', cycled)

    # 切换主题后选中的节点详情仍正常渲染
    page.evaluate("() => { const v = window.__view; v.selectNode(v.data.hubs[0].id, false); }")
    page.wait_for_timeout(250)
    detail = page.evaluate('''() => {
      const v = window.__view, n = v.data.nodes[v.selectedNodeId];
      const el = document.querySelector('.nbg-dtitle');
      return { title: el ? el.textContent : null, expect: n.title, color: n.color };
    }''')
    assert detail['title'] == detail['expect'], detail
    print('DETAIL_AFTER_THEME', detail)
    page.screenshot(path=os.path.join(OUT, 'theme_aurora_detail.png'))

    print('PAGE_ERRORS', json.dumps(errs, ensure_ascii=False))
    assert not errs, errs
    b.close()
print('THEME TEST DONE')
