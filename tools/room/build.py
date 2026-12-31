"""Builds a room in Blender, bakes its light and exports it for the website. Runs without a window:
  blender -b --factory-startup -P tools/room/build.py -- <room> <step> [options]
Steps:  scene                      builds the room and saves cache/<room>.blend
        bake <samples> <size>      one lightmap per object group, denoised, into cache/<room>/ (add group names to bake only those)
        still <samples> <file> [width height camera]
        view <samples>             public/rooms/<room>-view.hdr, the reflections
        export                     public/rooms/<room>.glb and its lightmaps
Night:  add "night" as the last word of bake, clean, still, view or export. Same model and light coordinates, daylight off, lamps on.
        export night writes only the night lightmaps, never the GLB."""
import math, os, sys, time, importlib
sys.path.insert(0, os.path.dirname(__file__)); sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'rooms'))
import bpy, bmesh
import numpy as np
from mathutils import Vector
from lib import *

args = sys.argv[sys.argv.index('--') + 1:]; NIGHT = args[-1] == 'night'; room, step, opt = args[0], args[1], args[2:len(args) - NIGHT]; TAG = '-night' if NIGHT else ''
BLEND = CACHE / f'{room}.blend'; OUT = CACHE / room; OUT.mkdir(exist_ok=True); WEB = HERE.parent.parent / 'public' / 'rooms'
RANGE = 1.5   # brightest light a lightmap can hold; the website multiplies by it
t0 = time.time(); say = lambda *a: print('ROOM', f'{time.time() - t0:6.1f}s', *a, flush=True)

def cycles(samples):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = .02
    p = bpy.context.preferences.addons['cycles'].preferences
    try:
        p.compute_device_type = 'CUDA'; p.refresh_devices()
        for q in p.devices: q.use = q.type in ('CUDA', 'CPU') # both together: neither is fast here
        c.device = 'GPU' if any(q.use for q in p.devices) else 'CPU'
    except TypeError: c.device = 'CPU'
    c.max_bounces = 8; c.diffuse_bounces = 6; c.glossy_bounces = 2; c.transparent_max_bounces = 6; c.sample_clamp_indirect = 6; c.caustics_reflective = c.caustics_refractive = False; c.blur_glossy = 1
    say('device', c.device); return s

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; d = scene_data(room)
    for f in d['faces']: q = quad('shell', 'ceiling' if f['kind'] in ('ceiling', 'beam') else 'paint', f['p']); a = q.data.attributes.new('plane', 'INT', 'FACE'); a.data[0].value = f['plane']
    KIND = {'teak': 'teak', 'tileIn': 'tile', 'skirting': 'tile', 'metal': 'metal', 'stair': 'stone', 'wall': 'paint'}
    for q in d['own']:
        if q['mat'] not in KIND: continue
        m = KIND[q['mat']]; g = 'floor' if q['mat'] == 'tileIn' or 'sill' in q['id'] else 'stairs' if q['mat'] in ('stair', 'wall') else 'wood'
        if not q['box']: tris(g, m, q['tri'], .02 if q['mat'] == 'stair' else 0)
        else: box(g, m, q['x0'], q['x1'], q['y0'], q['y1'], q['z0'], q['z1'], 0 if g == 'floor' else .012, 1 if m == 'metal' else 2)
    for q in d['leaves']:
        for b in q['parts'].get('teak', []): box('doors', 'teak', *b, .012)
    importlib.import_module(room.replace('-', '_')).build(d)
    say('placed')
    # Join each group into one mesh with a second, non-overlapping set of texture coordinates for the light
    for g, l in GROUPS.items():
        for o in l:
            if o.modifiers: apply(o)
        bpy.ops.object.select_all(action='DESELECT')
        for o in l:
            if o.name not in s.collection.objects: s.collection.objects.link(o)
            o.select_set(True)
        bpy.context.view_layer.objects.active = l[0]
        if len(l) > 1: bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active; o.name = o.data.name = g; o.data.uv_layers.new(name='LM'); o.data.uv_layers.active = o.data.uv_layers['LM']
        if g == 'shell': pack_planes(o); say(g, 'packed'); continue
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        if g in ('seats', 'small', 'leaves'):
            bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=.002); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, margin=.0025, shape_method='CONCAVE' if g != 'leaves' else 'AABB')
        else:
                   bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.0025, area_weight=0, correct_aspect=True, scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT'); say(g, len(o.data.polygons), 'faces', sum(len(p.vertices) - 2 for p in o.data.polygons), 'triangles')
    # The rest of the house: only blocks and bounces light
    tone = {'paving': .42, 'yard': .42, 'stone': .42, 'wall': .74, 'teak': .25, 'frame': .03, 'metal': .03}; by = {}
    for q in d['block']: by.setdefault(tone.get(q['mat'], .45), []).extend(q['tri'])
    G = -d['base']
    for k, (v, tr) in enumerate(by.items()):
        n = len(tr) // 9; me = bpy.data.meshes.new('block'); me.from_pydata([tr[i:i + 3] for i in range(0, len(tr), 3)], [], [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(n)]); m = bpy.data.materials.new(f'block{k}'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (v, v * .97, v * .92, 1); me.materials.append(m); s.collection.objects.link(bpy.data.objects.new('block', me))
    for q in d['scenery'] + [{'color': (.06, .06, .065), 'tri': [-200, -41, G - .15, 220, -41, G - .15, 220, -18.6, G - .15, -200, -41, G - .15, 220, -18.6, G - .15, -200, -18.6, G - .15]}]:
        n = len(q['tri']) // 9; tr = q['tri']; me = bpy.data.meshes.new('block'); me.from_pydata([tr[i:i + 3] for i in range(0, len(tr), 3)], [], [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(n)]); m = bpy.data.materials.new('far'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*q['color'], 1); me.materials.append(m); s.collection.objects.link(bpy.data.objects.new('block', me))
    bpy.ops.mesh.primitive_plane_add(size=600, location=(12, 0, G - .2)); o = bpy.context.object; o.name = 'block land'; m = bpy.data.materials.new('land'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.22, .23, .17, 1); o.data.materials.append(m)
    # Daylight: the same sun as the website, a soft sky, and light portals in the openings so the bake is less grainy
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 4.2; l.angle = .012; l.color = (1, .93, .82); o = bpy.data.objects.new('sun', l); o.rotation_euler = Vector(d['sun']).to_track_quat('Z', 'Y').to_euler(); s.collection.objects.link(o)
    w = s.world = bpy.data.worlds.new('sky'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.88, .94, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.6
    for q in d['openings']:
        if q['type'] not in ('sliding', 'window', 'high-window'): continue
        r = q['rect']; x, y = (r['x0'] + r['x1']) / 2, (r['y0'] + r['y1']) / 2; l = bpy.data.lights.new('portal', 'AREA'); l.shape = 'RECTANGLE'; l.size = q['w']; l.size_y = q['h']; l.cycles.is_portal = True; o = bpy.data.objects.new('portal', l)
        inward = Vector((0, 1 if y < 18 else -1, 0)) if q['along'] == 'x' else Vector((1 if x < 12 else -1, 0, 0)); o.location = (x - inward.x * .5, y - inward.y * .5, q['sill'] + q['h'] / 2); o.rotation_euler = (-inward).to_track_quat('Z', 'Y').to_euler(); s.collection.objects.link(o)
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND), compress=True); say('saved')

def pack_planes(o):
    """One rectangle of light per wall, however many pieces the wall is cut into."""
    me = o.data; pl = me.attributes['plane'].data; uv = me.uv_layers['LM'].data; P = {}
    for f in me.polygons:
        n = f.normal; a = (0, 1) if abs(n.z) > .5 else (1, 2) if abs(n.x) > .5 else (0, 2)
        for l in f.loop_indices: c = me.vertices[me.loops[l].vertex_index].co; P.setdefault(pl[f.index].value, []).append((l, c[a[0]], c[a[1]]))
    R = []
    for k, v in P.items():
        x0, y0 = min(q[1] for q in v), min(q[2] for q in v); w, h = max(q[1] for q in v) - x0, max(q[2] for q in v) - y0; R.append([h > w, v, x0, y0, w, h])
    R.sort(key=lambda r: -min(r[4], r[5])); gap = .35; width = 20
    while True: # widen the sheet until it is square
        x = y = row = 0; pos = []
        for t, v, x0, y0, w, h in R:
            a, b = (h, w) if t else (w, h)
            if x + a + gap > width and x: x = 0; y += row; row = 0
            pos.append((x + gap / 2, y + gap / 2)); x += a + gap; row = max(row, b + gap)
        if y + row <= width: break
        width *= 1.02
    for (t, v, x0, y0, w, h), (px, py) in zip(R, pos):
        for l, a, b in v: a, b = a - x0, b - y0; uv[l].uv = ((px + (b if t else a)) / width, (py + (a if t else b)) / width)

WARM = (1, .70, .43) # about 3000 K, as a camera set for indoor light sees it
def opened():
    """The saved room, with its lamps switched to night if asked."""
    bpy.ops.wm.open_mainfile(filepath=str(BLEND))
    if not NIGHT: return
    d = scene_data(room); s = bpy.context.scene
    for o in [q for q in s.objects if q.type == 'LIGHT' and not q.data.cycles.is_portal]: bpy.data.objects.remove(o)
    b = s.world.node_tree.nodes['Background'].inputs; b[0].default_value = (.16, .28, .62, 1); b[1].default_value = .06
    for m in bpy.data.materials: # ceiling panels, dining globes, lampshade
        k = 9 if m.name == 'lampwarm' else 2 if m.name == 'shade' else 9 if m.use_nodes and any(w in m.name for w in ('globe', 'glass')) and 'lamp' in m.name else 0
        if k: n = m.node_tree.nodes['Principled BSDF'].inputs; n['Emission Color'].default_value = (*WARM, 1); n['Emission Strength'].default_value = k
    def bulb(x, y, z, w, r=.25): l = bpy.data.lights.new('bulb', 'POINT'); l.energy = w; l.color = WARM; l.shadow_soft_size = r; o = bpy.data.objects.new('bulb', l); o.location = (x, y, z); s.collection.objects.link(o)
    f = next((q for q in d['furniture'] if q['type'] == 'lamp'), None)
    if f: bulb((f['x0'] + f['x1']) / 2, (f['y0'] + f['y1']) / 2, 4.95, 130, .12)
    for q in d['lights']: # ceiling panels throw most of their light down, in pools
        if not q.get('hang'): l = bpy.data.lights.new('pool', 'AREA'); l.shape = 'DISK'; l.size = .84; l.spread = math.radians(105); l.energy = 95; l.color = WARM; o = bpy.data.objects.new('pool', l); o.location = (q['x'], q['y'], d['top'] - .11); s.collection.objects.link(o)
    for q in d.get('nightFill', []): bulb(q['x'], q['y'], q['z'], q['w'], .5)

def groups(): return [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.startswith(('block', 'doors'))]

def blur(a, k):
    """Box average over (2k+1) texels each way."""
    for ax in (0, 1):
        p = [(0, 0)] * a.ndim; p[ax] = (k + 1, k); c = np.cumsum(np.pad(a, p), axis=ax, dtype='d'); n = a.shape[ax]; c = np.moveaxis(c, ax, 0); a = np.moveaxis(c[2 * k + 1:2 * k + 1 + n] - c[:n], 0, ax) / (2 * k + 1)
    return a

def fill(a, mask, k=4):
    """Fills the empty gaps between patches with a smooth continuation of their edges, so nothing noisy bleeds in or out."""
    m = mask.astype('f'); near = blur(a * m[..., None], k) / np.maximum(blur(m, k), 1e-6)[..., None]; lv = [(near * m[..., None], m)]
    while lv[-1][1].shape[0] > 1:
        c, w = lv[-1]; n = w.shape[0] // 2; w4 = w.reshape(n, 2, n, 2).sum((1, 3)); c4 = c.reshape(n, 2, n, 2, 3).sum((1, 3)); k = np.maximum(w4, 1e-6); lv.append((c4 / k[..., None] * (w4 > 0)[..., None], (w4 > 0).astype('f')))
    out = lv[-1][0]
    for c, w in reversed(lv[:-1]): out = np.where(w[..., None] > 0, c, blur(out.repeat(2, 0).repeat(2, 1), 1))
    return np.where(mask[..., None], a, out)

def pixels(img): a = np.empty(img.size[0] * img.size[1] * 4, 'f'); img.pixels.foreach_get(a); return a.reshape(img.size[1], img.size[0], 4)

def save(name, rgb):
    n = rgb.shape[0]; q = bpy.data.images.new(name, n, n, float_buffer=True, alpha=False); q.colorspace_settings.name = 'Non-Color'; q.pixels.foreach_set(np.dstack([rgb, np.ones((n, n))]).astype('f').ravel()); f = OUT / f'{name}.exr'; q.filepath_raw = str(f); q.file_format = 'OPEN_EXR'; q.save(); bpy.data.images.remove(q); return f

def clean(name):
    """Raw bake + mask -> smooth lightmap. Can be run again without baking."""
    z = np.load(OUT / f'{name}.npz'); mask = z['mask'] & (blur((z['light'].max(-1) > 0).astype('f'), 2) > .09); load = lambda f: (lambda i: (setattr(i.colorspace_settings, 'name', 'Non-Color'), i)[1])(bpy.data.images.load(str(f)))
    n = mask.shape[0]; p = save(name, fill(z['light'], mask)); out = denoise(p, {'Normal': load(save('guide_n', fill(z['normal'], mask))), 'Albedo': load(save('guide_a', np.full((n, n, 3), .5)))})
    a = pixels(load(out))[..., :3]; save(name + '_dn', fill(a, mask, 1))

def denoise(path, guides):
    """Runs Blender's denoiser over a finished lightmap."""
    s = bpy.context.scene; i = bpy.data.images.load(str(path)); i.colorspace_settings.name = 'Non-Color'; g = bpy.data.node_groups.new('dn', 'CompositorNodeTree'); g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    a, b, c = g.nodes.new('CompositorNodeImage'), g.nodes.new('CompositorNodeDenoise'), g.nodes.new('NodeGroupOutput'); a.image = i; g.links.new(a.outputs[0], b.inputs[0])
    for k, q in guides.items(): e = g.nodes.new('CompositorNodeImage'); e.image = q; g.links.new(e.outputs[0], b.inputs[k])
    g.links.new(b.outputs[0], c.inputs[0])
    sc = bpy.data.scenes.new('dn'); sc.compositing_node_group = g; sc.render.resolution_x, sc.render.resolution_y = i.size; sc.render.resolution_percentage = 100; sc.render.engine = 'BLENDER_WORKBENCH'; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    f = sc.render.image_settings; f.file_format = 'OPEN_EXR'; f.color_depth = '16'; out = str(path).replace('.exr', '_dn.exr'); sc.render.filepath = out; bpy.ops.render.render(write_still=True, scene=sc.name); bpy.data.scenes.remove(sc); return out

def bake(samples, size, only):
    opened(); s = cycles(samples); s.render.bake.margin = 0; s.render.bake.use_clear = False; times = {}
    for o in groups():
        if only and o.name not in only: continue
        t = time.time(); n = size // 2 if o.name in ('stairs', 'soft', 'leaves') else size; img = bpy.data.images.new('lm', n, n, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Non-Color'
        nodes = []
        for m in {q.material for q in o.material_slots if q.material}:
            x = m.node_tree.nodes.new('ShaderNodeTexImage'); u = m.node_tree.nodes.new('ShaderNodeUVMap'); u.uv_map = 'LM'; m.node_tree.links.new(u.outputs[0], x.inputs[0]); x.image = img; m.node_tree.nodes.active = x; nodes.append((m, x, u))
            b = m.node_tree.nodes.get('Principled BSDF') # bumps are added again on the website; without them the bake is cleaner
            if b:
                for k in list(b.inputs['Normal'].links): m.node_tree.links.remove(k)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; o.data.uv_layers.active = o.data.uv_layers['LM']
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0); light = pixels(img)[..., :3]
        q = bpy.data.images.new('n', n, n, float_buffer=True, alpha=False); q.colorspace_settings.name = 'Non-Color'
        for m, x, u in nodes: x.image = q
        s.cycles.samples = 1; bpy.ops.object.bake(type='NORMAL', normal_space='OBJECT', margin=0); s.cycles.samples = samples; a = pixels(q)[..., :3]; mask = a.max(-1) > 0
        np.savez(OUT / f'{o.name}{TAG}.npz', light=light, normal=a * 2 - 1, mask=mask); clean(o.name + TAG); times[o.name] = round(time.time() - t, 1); say('baked', o.name, n, times[o.name], 's', f'{mask.mean():.0%} used')
        for m, x, u in nodes: m.node_tree.nodes.remove(x); m.node_tree.nodes.remove(u)
    say('BAKE TOTAL', round(sum(times.values()), 1), 's', times)

CAMS = {'corner': ((13.1, 1.3, 5.25), (3.6, 12.6, 3.2), 82), 'back': ((1.5, 23.4, 5.25), (10, 4, 3.6), 64), 'entry': ((7.2, 1.6, 5.25), (8.2, 18, 4.0), 64)}
def still(samples, path, w=1600, h=900, cam='corner'):
    opened(); s = cycles(samples); s.cycles.use_denoising = True; s.cycles.glossy_bounces = 4
    e, a, fov = CAMS[cam]; c = bpy.data.cameras.new('c'); c.angle = math.radians(fov); o = bpy.data.objects.new('c', c); o.location = e; o.rotation_euler = (Vector(a) - Vector(e)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o); s.camera = o
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = int(w), int(h), 100; s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = EXPOSE
    s.render.image_settings.file_format = 'PNG'; s.render.filepath = os.path.abspath(path); bpy.ops.render.render(write_still=True); say('still', path)
EXPOSE = 2.8

def view(samples):
    """An HDRI taken from the middle of this room, for its own reflections."""
    opened(); s = cycles(samples); s.cycles.use_denoising = True; d = scene_data(room); z = d['zone']
    c = bpy.data.cameras.new('p'); c.type = 'PANO'; c.panorama_type = 'EQUIRECTANGULAR'; o = bpy.data.objects.new('p', c); o.location = ((z['x0'] + z['x1']) / 2, 11, 5); o.rotation_euler = (math.pi / 2, 0, -math.pi / 2); s.collection.objects.link(o); s.camera = o
    WEB.mkdir(parents=True, exist_ok=True); s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = 512, 256, 100; s.render.image_settings.file_format = 'HDR'; s.render.filepath = str(WEB / f'{room}{TAG}-view.hdr'); bpy.ops.render.render(write_still=True); say('view')

def export():
    bpy.ops.wm.open_mainfile(filepath=str(BLEND)); WEB.mkdir(parents=True, exist_ok=True)
    s = bpy.context.scene; s.render.image_settings.file_format = 'WEBP'; s.render.image_settings.quality = 88; s.view_settings.view_transform = 'Standard'
    for o in groups():
        i = bpy.data.images.load(str(OUT / f'{o.name}{TAG}_dn.exr')); a = np.empty(i.size[0] * i.size[1] * 4, 'f'); i.pixels.foreach_get(a); a = np.clip(a.reshape(-1, 4) / RANGE, 0, 1); a[:, 3] = 1
        a[:, :3] = np.where(a[:, :3] <= .0031308, a[:, :3] * 12.92, 1.055 * np.maximum(a[:, :3], 1e-6) ** (1 / 2.4) - .055)
        j = bpy.data.images.new(o.name, *i.size); j.pixels.foreach_set(a.ravel()); j.filepath_raw = str(WEB / f'{room}{TAG}-{o.name}.webp'); j.file_format = 'WEBP'; j.save(filepath=j.filepath_raw, quality=97)
    if NIGHT: return say({f.name: f.stat().st_size // 1024 for f in WEB.glob('*night*')}, 'KB')
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in groups()]
    bpy.ops.export_scene.gltf(filepath=str(WEB / f'{room}.glb'), export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=80, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14, export_draco_normal_quantization=10, export_draco_texcoord_quantization=14, export_animations=False, export_apply=False)
    say({f.name: f.stat().st_size // 1024 for f in WEB.iterdir()}, 'KB')

if step == 'scene': build()
elif step == 'bake': bake(int(opt[0]), int(opt[1]), opt[2:])
elif step == 'clean': [clean(g + TAG) for g in opt]
elif step == 'still': still(int(opt[0]), *opt[1:])
elif step == 'view': view(int(opt[0]))
elif step == 'export': export()
