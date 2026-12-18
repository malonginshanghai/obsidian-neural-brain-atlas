#!/bin/bash
# ============================================================================
# 一键发布到 Obsidian 社区插件市场
# 用法：
#   export GH_TOKEN=github_pat_xxx   # 需要 repo + public_repo 权限（classic token 勾选 repo；fine-grained 勾选 All repositories: Contents/Administration/Issues/Pull requests 读写）
#   ./tools/publish-community.sh
# 它会：建 GitHub 仓库 → 推送代码 → 创建 1.1.0 Release 并上传三件套 →
#       fork obsidianmd/obsidian-releases → 在 community-plugins.json 末尾追加条目 → 开 PR
# ============================================================================
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"
TOKEN="${GH_TOKEN:-${GITHUB_TOKEN:-}}"
if [ -z "$TOKEN" ]; then echo "缺少 GH_TOKEN（GitHub Personal Access Token）"; exit 1; fi
REPO="obsidian-neural-brain-atlas"
PLUGIN_ID="neural-brain-graph"
VERSION="$(python3 -c "import json;print(json.load(open('manifest.json'))['version'])")"
API="https://api.github.com"
UPL="https://uploads.github.com"
AUTH=(-H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" -H "X-GitHub-Api-Version: 2022-11-28")

api() { curl -sS -m 60 "${AUTH[@]}" "$@"; }
code() { curl -sS -m 60 -o /dev/null -w "%{http_code}" "${AUTH[@]}" "$@"; }

echo "1/7 校验 Token…"
LOGIN="$(api "$API/user" | python3 -c "import sys,json;print(json.load(sys.stdin).get('login',''))")"
[ -n "$LOGIN" ] || { echo "Token 无效"; exit 1; }
echo "    已登录 GitHub：$LOGIN"

echo "2/7 准备仓库 $LOGIN/$REPO …"
ST="$(code "$API/repos/$LOGIN/$REPO")"
if [ "$ST" != "200" ]; then
  api -X POST "$API/user/repos" -d "{\"name\":\"$REPO\",\"description\":\"Neural Brain Atlas — an Obsidian plugin that turns your vault into a glowing 3D brain with functional regions, neural links and firing pulses.\",\"private\":false,\"has_issues\":true,\"has_wiki\":false}" >/dev/null
  echo "    已创建公开仓库"
else
  echo "    仓库已存在，继续更新"
fi

# 修正 manifest 作者主页为真实 GitHub 账号
python3 - "$LOGIN" <<'PY'
import json,sys
login=sys.argv[1]
p='manifest.json'; d=json.load(open(p,encoding='utf-8'))
d['authorUrl']='https://github.com/'+login
json.dump(d,open(p,'w',encoding='utf-8'),ensure_ascii=False,indent=2); open(p,'a').write('\n')
PY
./build.sh >/dev/null
cp main.js manifest.json styles.css release/
(cd release && rm -f neural-brain-atlas-*.zip && zip -q -r "neural-brain-atlas-$VERSION.zip" main.js manifest.json styles.css)

echo "3/7 提交并推送代码…"
[ -d .git ] || git init -q -b main
git config user.name "Long Ge"
git config user.email "$LOGIN@users.noreply.github.com"
git add -A
git commit -q -m "Release Neural Brain Atlas $VERSION" || true
git tag -f "$VERSION" >/dev/null
git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/$LOGIN/$REPO.git"
PUSH_URL="https://x-access-token:${TOKEN}@github.com/$LOGIN/$REPO.git"
push_retry() {
  local ref="$1" ok=0 i
  for i in 1 2 3 4 5; do
    if git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push -f "$PUSH_URL" "$ref" 2>&1 | sed "s/${TOKEN}/***/g" | tail -3; then :; fi
    local probe="$ref"; [ "$ref" = "HEAD:main" ] && probe="refs/heads/main"
    if [ "$(GIT_TERMINAL_PROMPT=0 git ls-remote "$PUSH_URL" "$probe" 2>/dev/null | wc -l | tr -d ' ')" != "0" ]; then ok=1; break; fi
    echo "    推送 $ref 第 $i 次失败，重试…"; sleep 3
  done
  [ "$ok" = "1" ] || { echo "推送 $ref 失败（网络到 github.com 不稳定）"; return 1; }
}
push_retry "HEAD:main" || exit 1
push_retry "refs/tags/$VERSION" || true
# 清理带 token 的 remote，避免 token 落盘在 .git/config
git remote set-url origin "https://github.com/$LOGIN/$REPO.git"

echo "4/7 创建 Release $VERSION 并上传 main.js / manifest.json / styles.css …"
REL_ID="$(api "$API/repos/$LOGIN/$REPO/releases/tags/$VERSION" | python3 -c "import sys,json;d=json.load(sys.stdin);print(d.get('id',''))" 2>/dev/null || true)"
if [ -z "$REL_ID" ]; then
  REL_ID="$(api -X POST "$API/repos/$LOGIN/$REPO/releases" -d "{\"tag_name\":\"$VERSION\",\"name\":\"$VERSION\",\"body\":\"Neural Brain Atlas $VERSION — 3D brain view with fixed silhouette, perspective depth, glowing neurons and firing pulses.\"}" | python3 -c "import sys,json;print(json.load(sys.stdin).get('id',''))")"
fi
[ -n "$REL_ID" ] || { echo "创建 Release 失败"; exit 1; }
# 删除旧资产后重新上传
api "$API/repos/$LOGIN/$REPO/releases/$REL_ID/assets" | python3 -c "import sys,json;[print(a['id']) for a in json.load(sys.stdin)]" | while read -r aid; do api -X DELETE "$API/repos/$LOGIN/$REPO/releases/assets/$aid" >/dev/null; done
for f in main.js manifest.json styles.css; do
  CT="text/plain"; [ "$f" = "manifest.json" ] && CT="application/json"; [ "$f" = "styles.css" ] && CT="text/css"
  curl -sS -m 120 "${AUTH[@]}" -H "Content-Type: $CT" --data-binary "@release/$f" "$UPL/repos/$LOGIN/$REPO/releases/$REL_ID/assets?name=$f" >/dev/null
done
echo "    Release 资产已上传"

echo "5/7 Fork obsidianmd/obsidian-releases …"
api -X POST "$API/repos/obsidianmd/obsidian-releases/forks" >/dev/null || true
for i in $(seq 1 20); do
  ST="$(code "$API/repos/$LOGIN/obsidian-releases")"
  [ "$ST" = "200" ] && break
  sleep 2
done

echo "6/7 追加插件条目到 community-plugins.json …"
python3 - "$LOGIN" "$TOKEN" "$PLUGIN_ID" "$REPO" "$ROOT" <<'PY'
import json, sys, base64, urllib.request, urllib.error
login, token, pid, repo, root = sys.argv[1:6]
man = json.load(open(root + '/manifest.json', encoding='utf-8'))
entry = {"id": pid, "name": man["name"], "author": man["author"], "description": man["description"], "repo": login + "/" + repo}
API = "https://api.github.com"
def req(method, url, body=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(url, data=data, method=method, headers={
        "Authorization": "Bearer " + token, "Accept": "application/vnd.github+json",
        "User-Agent": "neural-brain-atlas-publisher", "Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=60) as resp:
        return json.loads(resp.read().decode())
path = "/repos/%s/obsidian-releases/contents/community-plugins.json" % login
for _ in range(10):
    try:
        cur = req("GET", API + path)
        break
    except urllib.error.HTTPError as e:
        if e.code == 404:
            import time; time.sleep(3); continue
        raise
sha = cur["sha"]
plugins = json.loads(base64.b64decode(cur["content"]).decode("utf-8"))
if any(p.get("id") == pid for p in plugins):
    print("    条目已存在，跳过追加")
else:
    plugins.append(entry)
    body = {"message": "Add plugin: %s" % man["name"], "content": base64.b64encode(json.dumps(plugins, ensure_ascii=False, indent=2).encode()).decode(), "sha": sha, "branch": "main"}
    req("PUT", API + path, body)
    print("    已提交 community-plugins.json 更新")
json.dump(entry, open(root + '/release/community-plugin-entry.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
PY

echo "7/7 创建 Pull Request …"
PR_TITLE="Add plugin: Neural Brain Atlas"
PR_BODY="Adds **Neural Brain Atlas** (\`$PLUGIN_ID\`), a desktop plugin that maps vault notes to functional brain regions and renders them as a glowing 3D brain with perspective depth, depth-sorted synapses and animated firing pulses, plus live vault metrics panels.\n\n- Repo: https://github.com/$LOGIN/$REPO\n- Release $VERSION: https://github.com/$LOGIN/$REPO/releases/tag/$VERSION\n- Fixed brain silhouette, draggable 3D orbit, zoom/pan, search, region profiles\n- Tested on Obsidian 1.15.1 with a 2,396-note vault (16k+ synapses, ~16 ms/frame)\n- No network requests, no telemetry, no obfuscation; MIT licensed"
PR_RES="$(api -X POST "$API/repos/obsidianmd/obsidian-releases/pulls" -d "$(python3 -c "import json,sys;print(json.dumps({'title':sys.argv[1],'head':'%s:main'%sys.argv[3],'base':'main','body':sys.argv[2]}))" "$PR_TITLE" "$PR_BODY" "$LOGIN")")"
PR_URL="$(printf '%s' "$PR_RES" | python3 -c "import sys,json;d=json.load(sys.stdin);print(d.get('html_url',''))")"
if [ -n "$PR_URL" ]; then echo "🎉 已提交社区 PR：$PR_URL"; else echo "PR 创建返回：$PR_RES" | head -5; fi
