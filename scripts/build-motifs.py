"""Motifleri gerçek çizim sınırına kırpar ve ölçülerini src/lib/motif-sizes.ts dosyasına yazar.

Kaynak dosyaların kenarlarında farklı miktarda saydam boşluk vardı; aynı genişlik verilen iki motif bu yüzden
farklı büyüklükte ve kaymış görünüyordu. Kırpılan dosyada görselin kutusu çizimin kendisidir.
Kullanım (efsanebaharat/ içinden): python scripts/build-motifs.py
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'public/artwork/transparent'
TARGET = ROOT / 'public/artwork/motif'
MAX_SIDE = 480
TARGET.mkdir(exist_ok=True)


def trim(file):
    image = Image.open(file).convert('RGBA')
    solid = np.asarray(image)[:, :, 3] > 40
    height, width = solid.shape
    columns, lines = solid.sum(axis=0), solid.sum(axis=1)
    # Tek tük saydam kalıntılar kutuyu büyütmesin: satır/sütunda en az %0,6 dolu piksel aranır.
    filled_x, filled_y = np.flatnonzero(columns > height * .006), np.flatnonzero(lines > width * .006)
    left, right, top, bottom = filled_x[0], filled_x[-1] + 1, filled_y[0], filled_y[-1] + 1
    # Kaynağında düz kesilmiş kenarlar (çerçeveye yaslanması gerekenler).
    edges = {'l': columns[left:left + 4].max() / (bottom - top), 'r': columns[right - 4:right].max() / (bottom - top),
             't': lines[top:top + 4].max() / (right - left), 'b': lines[bottom - 4:bottom].max() / (right - left)}
    cut = ''.join(name for name, share in edges.items() if share > .22)
    art = image.crop((int(left), int(top), int(right), int(bottom)))
    art.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    art.save(TARGET / f'{file.stem}.webp', quality=86, method=4)
    return file.stem, art.width, art.height, cut


with ThreadPoolExecutor(3) as pool:
    rows = list(pool.map(trim, sorted(SOURCE.glob('*.png'))))
for name, w, h, cut in rows:
    print(f'{name:18} {w}x{h}  kesik kenar: {cut or "-"}')

body = ''.join(f"  '{name}': [{w}, {h}, '{cut}'],\n" for name, w, h, cut in rows)
(ROOT / 'src/lib/motif-sizes.ts').write_text(
    "// scripts/build-motifs.py üretir; elle değiştirmeyin. [genişlik, yükseklik, kaynağında düz kesilmiş kenarlar]\n"
    f"export const MOTIF_SIZES = {{\n{body}}} as const\n\nexport type MotifName = keyof typeof MOTIF_SIZES\n", encoding='utf-8')
