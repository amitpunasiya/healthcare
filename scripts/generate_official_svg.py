import base64
import os

with open(r'd:\Healthcare\frontend\public\vitlojas-icon.png', 'rb') as f:
    png_data = f.read()

b64 = base64.b64encode(png_data).decode('ascii')

svg_content = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%">
  <image href="data:image/png;base64,{b64}" x="0" y="0" width="512" height="512" />
</svg>'''

for path in [
    r'd:\Healthcare\frontend\public\favicon.svg',
    r'd:\Healthcare\frontend\public\vitlojas-icon.svg',
    r'd:\Healthcare\admin\public\favicon.svg',
    r'd:\Healthcare\admin\public\vitlojas-icon.svg',
]:
    with open(path, 'w', encoding='utf-8') as f:
        f.write(svg_content)
    print(f'Wrote {path}')

