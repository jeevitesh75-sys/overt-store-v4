"""Put the images from assets/garments into dist/index.html. Run: python tools/swap.py (no installs needed)"""
import base64, json, pathlib, re
root = pathlib.Path(__file__).resolve().parent.parent
assets, files = {}, []
for key in re.findall(r"'(assets/garments/[^']+)'", (root / 'src/config.js').read_text(encoding='utf-8')):
    stem = pathlib.Path(key).stem
    found = [p for p in (root / 'assets/garments').glob(stem + '.*') if p.suffix in ('.png', '.webp')]
    assert found, 'missing image for ' + stem
    p = max(found, key=lambda f: f.stat().st_mtime)  # newest wins, so a new core-tee.png replaces core-tee.webp
    assets[key] = f'data:image/{p.suffix[1:]};base64,' + base64.b64encode(p.read_bytes()).decode()
    files.append(p)
page = root / 'dist/index.html'
html, n = re.subn(r'window\.__ASSETS__=\{.*?\}</script>', lambda m: 'window.__ASSETS__=' + json.dumps(assets) + '</script>',
                  page.read_text(encoding='utf-8'), count=1)
assert n == 1, 'dist/index.html not recognised'
page.write_text(html, encoding='utf-8')
print('Updated', page, 'with', len(files), 'images')
