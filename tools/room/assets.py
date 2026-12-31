"""Downloads the CC0 models, and textures for the baked rooms and prepares the surface textures.
Run: python tools/room/assets.py      Needs: Python with Pillow and numpy.
Everything lands in tools/room/cache/ (not part of the website)."""
import io, json, pathlib, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

HERE = pathlib.Path(__file__).parent; C = HERE / 'cache'; C.mkdir(exist_ok=True)
MODELS = ['modern_arm_chair_01', 'dining_chair_02', 'wooden_table_02', 'modern_wooden_cabinet', 'modern_ceiling_lamp_01', 'potted_plant_01', 'potted_plant_04',
          'modern_coffee_table_01', 'book_encyclopedia_set_01', 'ceramic_vase_01', 'ceramic_vase_03', 'hanging_picture_frame_01', 'wooden_bowl_01']
PH_TEX = ['teak_veneer', 'rough_linen', 'beige_wall_001']
ACG = ['Marble014', 'Fabric061', 'Carpet016']

def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=90).read()
def save(u, p):
    if not p.exists(): p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(get(u))

jobs = []
for m in MODELS:
    if (C / m / f'{m}.gltf').exists(): continue
    f = json.loads(get(f'https://api.polyhaven.com/files/{m}'))
    if 'gltf' not in f: print(m, 'has no glTF, only', list(f)); continue
    q = f['gltf']['1k']['gltf']; jobs.append((q['url'], C / m / f'{m}.gltf'))
    jobs += [(v['url'], C / m / k) for k, v in q['include'].items()]
for t in PH_TEX: jobs += [(f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{t}/{t}_{k}_1k.jpg', C / t / f'{k}.jpg') for k in ['diff', 'nor_gl', 'rough']]
list(ThreadPoolExecutor(6).map(lambda j: save(*j), jobs))
for a in ACG:
    if not (C / a).exists(): zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={a}_1K-JPG.zip'))).extractall(C / a)

# ---------- surface textures, at a known size in feet (see TEX in build.py) ----------
T = C / 'tex'; T.mkdir(exist_ok=True)
load = lambda p: np.asarray(Image.open(p).convert('RGB').resize((1024, 1024), Image.LANCZOS)).astype(float) / 255
def out(name, a): Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('uint8')).save(T / f'{name}.png')
def tone(a, target, sat=1.0, contrast=1.0):
    """Moves the average colour to `target` and keeps the pattern."""
    m = a.mean((0, 1)); d = (a - m) * contrast; g = d.mean(2, keepdims=True)
    return np.array(target) + g + (d - g) * sat
acg = lambda a, k: C / a / f'{a}_1K-JPG_{k}.jpg'
# Teak: natural brown, not orange
out('teak_c', tone(load(C / 'teak_veneer/diff.jpg'), [.545, .385, .255], .78, 1.0)); out('teak_n', load(C / 'teak_veneer/nor_gl.jpg')); out('teak_r', load(C / 'teak_veneer/rough.jpg') * .75 + .12)
# Matt wall paint, off-white
out('paint_c', tone(load(C / 'beige_wall_001/diff.jpg'), [.845, .82, .775], .5, .5)); out('paint_n', load(C / 'beige_wall_001/nor_gl.jpg')); out('paint_r', load(C / 'beige_wall_001/rough.jpg') * .2 + .75)
# Vitrified tiles: 2 x 2 tiles of 2 ft, each cut from a different part of the stone, 2.5 mm grout
s = load(acg('Marble014', 'Color')); n = 512; tile = np.zeros((1024, 1024, 3)); y, x = np.mgrid[0:1024, 0:1024]
for j in range(2):
    for i in range(2):
        cut = np.roll(s, (-(j * 397 + i * 211), -(i * 563 + j * 131)), (0, 1)); cut = np.rot90(cut, (i + 2 * j) % 4)[:n, :n]
        tile[j * n:(j + 1) * n, i * n:(i + 1) * n] = tone(cut, [.80, .765, .70], .9, .42) + [-.012, .008, .004, -.006][j * 2 + i]
e = np.minimum.reduce([x % n, n - 1 - x % n, y % n, n - 1 - y % n]); grout = np.clip((1.6 - e) / 1.0, 0, 1)[..., None]
out('tile_c', tile * (1 - grout) + np.array([.50, .45, .385]) * grout)
out('tile_r', np.repeat(.17 * (1 - grout) + .8 * grout, 3, 2) + (s.mean(2, keepdims=True) - s.mean()) * .06)
h = np.clip(e / 3.0, 0, 1); gx, gy = np.gradient(h, axis=1), np.gradient(h, axis=0); nn = np.dstack([-gx * .8, gy * .8, np.ones_like(h)]); nn /= np.linalg.norm(nn, axis=2, keepdims=True); out('tile_n', nn * .5 + .5)
# Fabrics
out('weave_c', tone(load(acg('Fabric061', 'Color')), [.56, .515, .45], .6, 1.1)); out('weave_n', load(acg('Fabric061', 'NormalGL')))
out('linen_c', tone(load(C / 'rough_linen/diff.jpg'), [.74, .69, .60], .3, 1.1)); out('linen_n', load(C / 'rough_linen/nor_gl.jpg'))
out('rug_c', tone(load(acg('Carpet016', 'Color')), [.60, .545, .46], .7, 1.2)); out('rug_n', load(acg('Carpet016', 'NormalGL')))
print('done', sum(f.stat().st_size for f in C.rglob('*') if f.is_file()) // 1_000_000, 'MB in cache')
