import json, re, os

with open('data.json') as f:
    data = f.read()
with open('template.html') as f:
    html = f.read()

assert '__DATA__' in html, "placeholder missing"
html = html.replace('__DATA__', data)

with open('index.html','w') as f:
    f.write(html)

size = os.path.getsize('index.html')
print(f"index.html written: {size:,} bytes")
# self-contained checks
bad = re.findall(r'(?:src|href)\s*=\s*["\'](?!#)([^"\']+)', html)
ext = [u for u in bad if u.startswith(('http','//'))]
print("external refs:", ext if ext else "none")
for pat in ['fetch(', 'XMLHttpRequest', 'import(']:
    print(f"  {pat:16} -> {html.count(pat)}")
