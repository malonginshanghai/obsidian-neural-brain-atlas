#!/usr/bin/env python3
"""多语言回归：逐个切换 8 种界面语言，验证顶栏 / 左右面板 / 脑区详情 / 节点详情 / 搜索计数 / 画布标签刷新。"""
import os, json
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'shots')
url = 'file://' + os.path.join(ROOT, 'demo', 'index.html')
LOCALES = ['zh', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'ru']

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    page = b.new_page(viewport={'width': 1560, 'height': 920}, device_scale_factor=1)
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url)
    page.wait_for_function('window.__READY === true', timeout=15000)
    page.wait_for_timeout(800)

    for loc in LOCALES:
        page.evaluate("(loc) => { setLocale(loc); window.__view.refreshLocale(); }", loc)
        page.wait_for_timeout(260)
        ui = page.evaluate('''() => {
          const v = window.__view;
          const text = s => { const el = document.querySelector(s); return el ? el.textContent.trim() : null; };
          return {
            locale: getLocale(),
            brand: text('.nbg-brand-t'),
            overview: text('.nbg-left .nbg-ct span'),
            guide: text('.nbg-guide .nbg-guide-row'),
            region: text('.nbg-regionrow .nbg-rname'),
            placeholder: document.querySelector('.nbg-search').getAttribute('placeholder'),
            expect: {
              brand: t('top.brand'), overview: t('left.overview'), guide: t('guide.drag'),
              region: i18nRegion('prefrontal', 'name'), placeholder: t('top.searchPlaceholder'),
            },
          };
        }''')
        assert ui['locale'] == loc, ui
        for k in ['brand', 'overview', 'guide', 'region', 'placeholder']:
            assert ui[k] == ui['expect'][k], (loc, k, ui[k], ui['expect'][k])
        print('UI', loc, '|', ui['brand'], '|', ui['region'], '|', ui['overview'])

        # 节点详情
        page.evaluate("() => { const v = window.__view; v.selectNode(v.data.hubs[0].id, false); }")
        page.wait_for_timeout(180)
        nd = page.evaluate('''() => {
          const v = window.__view, d = v.data, n = d.nodes[v.selectedNodeId];
          const text = s => { const el = document.querySelector(s); return el ? el.textContent.trim() : null; };
          return {
            title: text('.nbg-dtitle'), noteTitle: n.title,
            back: text('[data-act="back"]'), open: text('[data-act="open"]'),
            role: text('.nbg-drole'), out: Array.from(document.querySelectorAll('.nbg-ct2 span')).map(e => e.textContent),
            expect: { back: t('right.back'), open: t('right.openNote'), role: t('right.role', { role: i18nRegion(n.region, 'role') }) },
          };
        }''')
        assert nd['title'] == nd['noteTitle']
        assert nd['back'] == nd['expect']['back'] and nd['open'] == nd['expect']['open'] and nd['role'] == nd['expect']['role'], (loc, nd)
        assert nd['out'][0] == page.evaluate("() => t('right.outLinks')"), (loc, nd['out'])

        # 脑区详情
        page.evaluate("() => { window.__view.selectRegion('prefrontal'); }")
        page.wait_for_timeout(180)
        rd = page.evaluate('''() => {
          const text = s => { const el = document.querySelector(s); return el ? el.textContent.trim() : null; };
          return { title: text('.nbg-dtitle'), role: text('.nbg-drole'), desc: text('.nbg-rdesc'),
                   expectName: i18nRegion('prefrontal', 'name'), expectRole: i18nRegion('prefrontal', 'role'), expectDesc: i18nRegion('prefrontal', 'desc') };
        }''')
        assert rd['title'] == rd['expectName'] and rd['role'] == rd['expectRole'] and rd['desc'] == rd['expectDesc'], (loc, rd)

        # 搜索计数
        page.evaluate("() => { window.__view.clearSelection(); }")
        page.fill('.nbg-search', '知识')
        page.wait_for_timeout(320)
        count = page.locator('.nbg-searchcount').inner_text()
        expect_count = page.evaluate("() => t('search.matches', { n: window.__view._searchHits.length })")
        assert count == expect_count, (loc, count, expect_count)
        page.fill('.nbg-search', '')
        page.wait_for_timeout(220)

        # 悬停提示
        pos = page.evaluate('''() => {
          const v = window.__view, r = v.renderer, d = v.data;
          const n = d.hubs[0]; const rect = r.canvas.getBoundingClientRect();
          return { x: rect.left + r.view.x + n.px * r.view.s, y: rect.top + r.view.y + n.py * r.view.s };
        }''')
        page.mouse.move(pos['x'], pos['y'])
        page.wait_for_timeout(220)
        tip = page.evaluate('''() => {
          const el = document.querySelector('.nbg-tip-meta');
          return { text: el ? el.textContent.trim() : null, region: i18nRegion(window.__view.data.hubs[0].region, 'name'), syn: t('tooltip.synapses', { n: window.__view.data.hubs[0].deg }) };
        }''')
        assert tip['text'] and tip['region'] in tip['text'] and tip['syn'] in tip['text'], (loc, tip)
        page.mouse.move(4, 4)
        page.wait_for_timeout(120)

        if loc in ('en', 'ja', 'de', 'ru'):
            page.screenshot(path=os.path.join(OUT, 'i18n_' + loc + '.png'))

    # 刷新后回到会话语言（自动解析）
    page.evaluate("() => localStorage.setItem('language', 'ja')")
    page.reload()
    page.wait_for_function('window.__READY === true', timeout=15000)
    page.wait_for_timeout(700)
    auto = page.evaluate("() => ({ loc: getLocale(), brand: document.querySelector('.nbg-brand-t').textContent.trim() })")
    assert auto['loc'] == 'ja' and auto['brand'] == 'ニューラル脳アトラス', auto
    print('AUTO_DETECT', json.dumps(auto, ensure_ascii=False))
    print('PAGE_ERRORS', json.dumps(errs, ensure_ascii=False))
    assert not errs, errs
    b.close()
print('I18N TEST DONE')
