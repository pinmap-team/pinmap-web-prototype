"""Refresh local asset URLs from their content. Run after map, CSS, or JS edits."""
from pathlib import Path
import hashlib
import re
root=Path(__file__).resolve().parents[1]
def version(match):
    name=match.group(1)
    file=root/name
    return name+'?v='+hashlib.sha256(file.read_bytes()).hexdigest()[:12] if file.is_file() else match.group()
# 로컬 미리보기(.local/*.html, <base href="../">)도 같은 버전으로 맞춰야 브라우저가 옛 파일을 쓰지 않아요.
local_pages=[str(p.relative_to(root)) for p in sorted((root/'.local').glob('*.html'))] if (root/'.local').is_dir() else []
for name in ['app.html','index.html','auth.html','checkout.html','plans.html','terms.html','terms-ios.html','privacy.html','refunds.html','delete-account.html','support.html','native-auth.html',*local_pages]:
    file=root/name
    text=file.read_text()
    text=re.sub(r'(?<=["\'])([^"\'?<>]+\.(?:css|js))(?:\?v=[^"\'<>]+)?(?=["\'])',version,text)
    file.write_text(text)
