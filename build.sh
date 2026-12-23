#!/bin/bash
# 拼接 src/*.js → main.js（无构建依赖，纯 CommonJS）
set -e
cd "$(dirname "$0")"
cat src/00_prelude.js src/05_utils.js src/10_regions.js src/12_theme.js src/15_i18n.js src/20_data.js src/30_layout.js src/40_canvas.js src/50_view.js src/60_plugin.js > main.js
node --check main.js && echo "main.js 语法检查通过 ($(wc -l < main.js) 行, $(du -h main.js | cut -f1))"
