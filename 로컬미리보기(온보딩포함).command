#!/bin/bash
# 핀맵 로컬 미리보기(온보딩 포함): 열 때마다 온보딩 → 튜토리얼부터 시작해요. 로그인 없이 이 폴더의 앱을 그대로 띄워요.
cd "$(dirname "$0")" || exit 1
mkdir -p .local
python3 - <<'PY'
import re
src=open('environment.js',encoding='utf-8').read()
env=src.replace('const requiresAuth = true;','const requiresAuth = false;').replace('const development = true;','const development = false;')
env=re.sub(r"storageKey:'[^']*'","storageKey:'pinmap.preview.onboarding.v1'",env)
open('.local/env-onboarding.js','w',encoding='utf-8').write(env)
html=open('app.html',encoding='utf-8').read()
html=re.sub(r'<script src="app-entry-guard\.js[^"]*"></script>','',html)
reset='<script>try{localStorage.removeItem("pinmap.preview.onboarding.v1");sessionStorage.clear();}catch(e){}</script>'
html=re.sub(r'<script src="environment\.js[^"]*"></script>',reset+'<script src=".local/env-onboarding.js"></script>',html)
html=html.replace('<head>','<head><base href="../">',1)
boot='''<script>
// 미리보기 전용: 로그인한 첫 사용자와 같은 순서로 소개 화면 → 온보딩(관심사) → 튜토리얼을 보여줘요.
// 로그인 없는 미리보기에서는 저장 결과가 비어 있어 온보딩이 닫히지 않으므로, 이 창 안에서는 저장 성공으로 처리해요.
if(typeof persist==='function'){const basePersist=persist;persist=function(){const r=basePersist.apply(this,arguments);return r===undefined?true:r;};}
window.addEventListener('load',()=>setTimeout(()=>{
  const app=document.getElementById('app');
  if(typeof showPinmapIntro!=='function'){ if(typeof openOnboarding==='function')openOnboarding(1); return; }
  const panel=document.createElement('div');panel.id='account-story';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','핀맵 소개');
  document.body.append(panel);if(app)app.inert=true;
  showPinmapIntro(panel,()=>{panel.remove();if(app)app.inert=false;openOnboarding(1);});
},300));
</script>'''
html=html.replace('</body>',boot+'</body>',1)
open('.local/app-onboarding.html','w',encoding='utf-8').write(html)
open('.local/preview-onboarding.html','w',encoding='utf-8').write('''<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>핀맵 미리보기 (온보딩 포함)</title>
<style>html,body{margin:0;height:100%;background:#e9e9e9;font-family:-apple-system,BlinkMacSystemFont,sans-serif}main{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;box-sizing:border-box}
p{margin:0;color:#6c6c6c;font-size:14px}
.phone{width:402px;height:874px;border-radius:44px;overflow:hidden;isolation:isolate;clip-path:inset(0 round 44px);background:#f4f4f4;box-shadow:0 20px 60px rgba(0,0,0,.18)}.phone iframe{display:block;width:100%;height:100%;border:0}button{font:inherit;font-size:14px;padding:8px 16px;border-radius:999px;border:0;background:#333;color:#fff;cursor:pointer}</style></head>
<body><main><div class="phone"><iframe id="app" src="app-onboarding.html" title="핀맵 앱"></iframe></div><p>새로고침하거나 아래 버튼을 누르면 온보딩부터 다시 시작해요.</p><button onclick="document.getElementById('app').src='app-onboarding.html?t='+Date.now()">온보딩부터 다시 보기</button></main></body></html>''')
PY
PORT=8766
while lsof -i :$PORT >/dev/null 2>&1; do PORT=$((PORT+1)); done
URL="http://127.0.0.1:$PORT/.local/preview-onboarding.html"
echo "핀맵 미리보기(온보딩 포함): $URL"
echo "끝내려면 이 창에서 Ctrl+C 를 누르세요."
(sleep 1; open "$URL") &
python3 -m http.server $PORT --bind 127.0.0.1
