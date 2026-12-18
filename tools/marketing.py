#!/usr/bin/env python3
"""生成社区发布用的英文配图（离线 harness，真实库数据）。"""
import os
from playwright.sync_api import sync_playwright
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'docs', 'screenshots')
os.makedirs(OUT, exist_ok=True)
url = 'file://' + os.path.join(ROOT, 'demo', 'index.html')

def save(page, name):
    raw = os.path.join('/tmp', 'nbg_' + name + '.png')
    page.screenshot(path=raw)
    im = Image.open(raw).convert('RGB')
    w = 1600
    im = im.resize((w, int(im.size[1] * w / im.size[0])), Image.LANCZOS)
    im.save(os.path.join(OUT, name), 'JPEG', quality=90, optimize=True, progressive=True)
    print('saved', name, im.size)

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    page = b.new_page(viewport={'width': 1680, 'height': 1020}, device_scale_factor=1.5)
    errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(url)
    page.wait_for_function('window.__READY === true', timeout=15000)
    page.wait_for_timeout(2600)
    save(page, 'overview.jpg')

    # 3D 旋转视角（固定轮廓不动，神经元云侧转）
    page.evaluate('''() => { const r = window.__view.renderer; r.cam.yaw = 0.58; r.cam.pitch = 0.20; r._staticDirty = true; }''')
    page.wait_for_timeout(900)
    save(page, 'rotated-3d.jpg')

    # 节点选中详情
    page.evaluate('''() => {
      const v = window.__view; const r = v.renderer;
      r.cam.yaw = -0.40; r.cam.pitch = 0.14;
      const cand = v.data.nodes.filter(n => n.deg >= 5 && n.deg <= 12 && (n.region === 'parietal' || n.region === 'occipital'));
      const n = cand[Math.floor(cand.length / 2)];
      v.selectNode(n.id, false);
    }''')
    page.wait_for_timeout(1100)
    save(page, 'node-detail.jpg')

    # 局部特写
    page.evaluate('''() => {
      const v = window.__view; v.clearSelection();
      const r = v.renderer; const n = v.data.nodes.find(x => x.region === 'cerebellum' && x.deg > 2);
      r.view.s = 1.85; r.view.x = 840 - n.px * 1.85; r.view.y = 520 - n.py * 1.85; r._staticDirty = true;
    }''')
    page.wait_for_timeout(1000)
    save(page, 'zoomed.jpg')
    print('ERRORS', errs)
    b.close()
