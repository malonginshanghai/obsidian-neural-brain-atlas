#!/usr/bin/env python3
"""交互回归：悬停/点击/取消/3D 旋转/Shift 平移/缩放/全览复位/双击打开/搜索/脑区切换/放电开关。"""
import os, json
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'shots')
url = 'file://' + os.path.join(ROOT, 'demo', 'index.html')

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    page = b.new_page(viewport={'width': 1560, 'height': 920}, device_scale_factor=2)
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url)
    page.wait_for_function('window.__READY === true', timeout=15000)
    page.wait_for_timeout(900)

    # 找一个中等度数、前景清晰的节点
    pos = page.evaluate('''() => {
      const v = window.__view, d = v.data, r = v.renderer;
      const cand = d.nodes.filter(n => n.deg >= 4 && n.deg <= 30 && n.region !== 'brainstem' && n.pk > 0.98);
      const n = cand[Math.floor(cand.length / 2)];
      const rect = r.canvas.getBoundingClientRect();
      return { id: n.id, title: n.title, x: rect.left + (r.view.x + n.px * r.view.s), y: rect.top + (r.view.y + n.py * r.view.s) };
    }''')
    page.mouse.move(pos['x'], pos['y'])
    page.wait_for_timeout(400)
    tip_text = page.locator('.nbg-tip').inner_text()
    print('HOVER', page.locator('.nbg-tip').is_visible(), repr(tip_text[:40]))
    page.screenshot(path=os.path.join(OUT, '05_hover.png'))

    page.mouse.click(pos['x'], pos['y'])
    page.wait_for_timeout(500)
    sel = page.evaluate('() => ({ id: window.__view.selectedNodeId, expect: window.__view.data.nodes[window.__view.selectedNodeId].title, dom: (document.querySelector(".nbg-dtitle")||{}).textContent })')
    print('CLICK_SELECT', json.dumps(sel, ensure_ascii=False))
    assert sel['id'] == pos['id'], 'click select mismatch'

    # 空白处点击 → 取消选择
    page.mouse.click(1050, 800)
    page.wait_for_timeout(300)
    cleared = page.evaluate('() => ({ id: window.__view.selectedNodeId, guide: !!document.querySelector(".nbg-guide") })')
    print('CLICK_BLANK', cleared)
    assert cleared['id'] == -1 and cleared['guide']

    # 左键拖拽 → 旋转 3D 视角（轮廓固定，不改 view 平移）
    c0 = page.evaluate('() => ({ yaw: window.__view.renderer.cam.yaw, pitch: window.__view.renderer.cam.pitch, vx: window.__view.renderer.view.x, vy: window.__view.renderer.view.y })')
    page.mouse.move(780, 470)
    page.mouse.down()
    page.mouse.move(900, 520, steps=8)
    page.mouse.up()
    page.wait_for_timeout(500)
    c1 = page.evaluate('() => ({ yaw: window.__view.renderer.cam.yaw, pitch: window.__view.renderer.cam.pitch, vx: window.__view.renderer.view.x, vy: window.__view.renderer.view.y })')
    print('DRAG_ROTATE', {k: round(v, 3) for k, v in c0.items()}, '->', {k: round(v, 3) for k, v in c1.items()})
    assert c1['yaw'] > c0['yaw'] + 0.2 and c1['pitch'] > c0['pitch'] + 0.1
    assert abs(c1['vx'] - c0['vx']) < 1e-6 and abs(c1['vy'] - c0['vy']) < 1e-6
    page.screenshot(path=os.path.join(OUT, '07_rotated.png'))

    # Shift+拖拽 → 平移
    page.keyboard.down('Shift')
    page.mouse.move(780, 470)
    page.mouse.down()
    page.mouse.move(700, 410, steps=6)
    page.mouse.up()
    page.keyboard.up('Shift')
    page.wait_for_timeout(250)
    c2 = page.evaluate('() => ({ yaw: window.__view.renderer.cam.yaw, vx: window.__view.renderer.view.x, vy: window.__view.renderer.view.y })')
    print('SHIFT_PAN', round(c2['vx'] - c1['vx'], 2), round(c2['vy'] - c1['vy'], 2))
    assert abs(c2['vx'] - c1['vx'] + 80) < 3 and abs(c2['vy'] - c1['vy'] + 60) < 3
    assert abs(c2['yaw'] - c1['yaw']) < 1e-6

    # 滚轮缩放
    s0 = page.evaluate('() => window.__view.renderer.view.s')
    page.mouse.move(780, 470)
    page.mouse.wheel(0, -400)
    page.wait_for_timeout(300)
    s1 = page.evaluate('() => window.__view.renderer.view.s')
    print('WHEEL_ZOOM', round(s0, 3), '->', round(s1, 3))
    assert s1 > s0

    # 全览：3D 视角与视口一起复位
    page.click('[data-act="fit"]')
    page.wait_for_timeout(350)
    c3 = page.evaluate('() => ({ yaw: window.__view.renderer.cam.yaw, pitch: window.__view.renderer.cam.pitch, s: window.__view.renderer.view.s })')
    print('FIT_RESET', {k: round(v, 3) for k, v in c3.items()})
    assert abs(c3['yaw'] + 0.40) < 1e-6 and abs(c3['s'] - s0) < 0.01

    # 双击打开笔记
    pos2 = page.evaluate('''() => {
      const v = window.__view, r = v.renderer, d = v.data;
      const n = d.hubs[d.hubs.length - 1];
      const rect = r.canvas.getBoundingClientRect();
      return { id: n.id, path: n.path, x: rect.left + r.view.x + n.px * r.view.s, y: rect.top + r.view.y + n.py * r.view.s };
    }''')
    page.mouse.dblclick(pos2['x'], pos2['y'])
    page.wait_for_timeout(400)
    opened = page.evaluate('() => window.__OPENED || null')
    print('DBLCLICK_OPEN', opened, '| expect', pos2['path'])

    # 搜索 → 回车选中
    page.fill('.nbg-search', '知识')
    page.wait_for_timeout(450)
    cnt = page.locator('.nbg-searchcount').inner_text()
    page.press('.nbg-search', 'Enter')
    page.wait_for_timeout(400)
    sel2 = page.evaluate('() => window.__view.selectedNodeId')
    print('SEARCH', cnt, '| selected after Enter:', sel2)
    assert sel2 >= 0
    page.screenshot(path=os.path.join(OUT, '04_search.png'))

    # 左侧脑区点击
    page.click('.nbg-regionrow[data-region="occipital"]')
    page.wait_for_timeout(400)
    rd = page.evaluate('() => ({ region: window.__view.selectedRegion, title: (document.querySelector(".nbg-dtitle")||{}).textContent })')
    print('REGION_ROW', json.dumps(rd, ensure_ascii=False))
    assert rd['region'] == 'occipital'

    # 放电开关
    page.click('[data-act="pulse"]')
    page.wait_for_timeout(300)
    pe = page.evaluate('() => ({ en: window.__view.plugin.settings.pulseEnabled, r: window.__view.renderer.pulseEnabled })')
    print('PULSE_TOGGLE', pe)
    assert pe['en'] is False and pe['r'] is False
    page.click('[data-act="pulse"]')
    page.wait_for_timeout(300)

    # 旋转后侧视截图（看 3D 深度与固定轮廓）
    page.evaluate('''() => { const v = window.__view; v.clearSelection(); v.renderer.cam.yaw = 0.62; v.renderer.cam.pitch = 0.20; v.renderer._staticDirty = true; }''')
    page.wait_for_timeout(600)
    page.screenshot(path=os.path.join(OUT, '08_3d_side.png'))

    # 缩放特写
    page.evaluate('''() => { const v = window.__view; const r = v.renderer; r.cam.yaw = -0.30; r.cam.pitch = 0.10; const n = v.data.nodes.find(x => x.region === 'parietal'); r.view.s = 1.9; r.view.x = 700 - n.px * 1.9; r.view.y = 440 - n.py * 1.9; r._staticDirty = true; }''')
    page.wait_for_timeout(600)
    page.screenshot(path=os.path.join(OUT, '06_zoomed.png'))

    print('PAGE_ERRORS', json.dumps(errs, ensure_ascii=False))
    b.close()
print('INTERACTION TEST DONE')
