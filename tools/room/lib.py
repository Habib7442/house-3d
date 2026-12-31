"""Shared Blender helpers for baked rooms. Units are feet in house coordinates: x right, y back, z up from the finished floor."""
import json, math, pathlib, random
import bpy, bmesh
from mathutils import Matrix, Vector, noise

HERE = pathlib.Path(__file__).parent; CACHE = HERE / 'cache'; M = 1 / .3048
# Surface textures: size in feet, roughness (number or map), strength of the bumps, colour factor
TEX = {
    'teak':  dict(img='teak', ft=3.28, rough=True, bump=.6),
    'tile':  dict(img='tile', ft=4.0, rough=True, bump=.8),
    'paint': dict(color=(.82, .80, .755), n='paint', ft=6.0, rough=.88, bump=.35),
    'ceiling': dict(color=(.86, .85, .82), n='paint', ft=6.0, rough=.92, bump=.35),
    'weave': dict(img='weave', ft=1.31, rough=.92, bump=1.0),
    'linen': dict(img='linen', ft=.9, rough=.9, bump=.8),
    'rug':   dict(img='rug', ft=3.6, rough=.97, bump=1.6),
    'stone': dict(color=(.56, .49, .40), rough=.35),
    'metal': dict(color=(.018, .018, .02), rough=.42), 'brass': dict(color=(.52, .37, .17), rough=.32, metal=1),
    'white': dict(color=(.78, .78, .75), rough=.35), 'screen': dict(color=(.006, .006, .008), rough=.22), 'soil': dict(color=(.035, .022, .014), rough=.95),
    'ochre': dict(img='linen', ft=.9, rough=.9, bump=.8, tint=(.80, .47, .16)), 'sage': dict(img='linen', ft=.9, rough=.9, bump=.8, tint=(.46, .50, .36)), 'rugedge': dict(img='rug', ft=3.6, rough=.97, bump=1.6, tint=(.42, .36, .30)),
    'lampwarm': dict(color=(.8, .74, .62), rough=.5, emit=((1, .72, .42), 2.2)), 'shade': dict(img='linen', ft=.9, rough=.9, bump=.6, emit=((1, .75, .5), .25)),
}
_img = {}
def image(name, data):
    k = (name, data)
    if k not in _img:
        i = bpy.data.images.load(str(CACHE / 'tex' / f'{name}.png')); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; _img[k] = i
    return _img[k]

def mat(name):
    if name in bpy.data.materials: return bpy.data.materials[name]
    t = TEX[name]; m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    def tex(n, data):
        x = nt.nodes.new('ShaderNodeTexImage'); x.image = image(n, data); return x
    if 'img' in t:
        c = tex(t['img'] + '_c', False).outputs['Color']
        if 'tint' in t: # multiply, written so the glTF exporter turns it into a colour factor
            x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; nt.links.new(c, x.inputs[6]); x.inputs[7].default_value = (*t['tint'], 1); c = x.outputs[2]
        nt.links.new(c, b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*t['color'], 1)
    n = t.get('n') or t.get('img')
    if n:
        k = nt.nodes.new('ShaderNodeNormalMap'); k.inputs['Strength'].default_value = t.get('bump', 1); nt.links.new(tex(n + '_n', True).outputs['Color'], k.inputs['Color']); nt.links.new(k.outputs['Normal'], b.inputs['Normal'])
    if t['rough'] is True: # glTF reads roughness from green
        s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tex(t['img'] + '_r', True).outputs['Color'], s.inputs[0]); nt.links.new(s.outputs[1], b.inputs['Roughness'])
    else: b.inputs['Roughness'].default_value = t['rough']
    b.inputs['Metallic'].default_value = t.get('metal', 0)
    if 'emit' in t: b.inputs['Emission Color'].default_value = (*t['emit'][0], 1); b.inputs['Emission Strength'].default_value = t['emit'][1]
    m.use_backface_culling = False
    return m

GROUPS = {}
def add(group, o):
    GROUPS.setdefault(group, []).append(o); return o

def seams(bm, key):
    """Cuts for the light coordinates: between faces that `key` puts in different classes."""
    bm.normal_update(); k = {f: key(f) for f in bm.faces}
    for e in bm.edges:
        if len({k[f] for f in e.link_faces}) > 1: e.seam = True
def side(f): n = f.normal; i = max(range(3), key=lambda a: abs(n[a])); return i, n[i] > 0

def model_seams(me):
    """Keeps the cuts the artist made."""
    bm = bmesh.new(); bm.from_mesh(me); u = bm.loops.layers.uv.active
    for e in bm.edges:
        l = e.link_loops
        if len(l) == 2:
            a, b = l[0], l[1]; same = a.vert is b.link_loop_next.vert
            if not same or (a[u].uv - b.link_loop_next[u].uv).length > 1e-4 or (a.link_loop_next[u].uv - b[u].uv).length > 1e-4: e.seam = True
    bm.to_mesh(me); bm.free()

def obj(name, bm, material):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(mat(material)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def box_uv(me, ft, grain=None, seed=0):
    """Real-size texture coordinates from the side each face looks at; wood grain (u) follows `grain`."""
    uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap'); r = random.Random(seed); du, dv = (r.random(), r.random()) if grain is not None else (0, 0)
    for p in me.polygons:
        n = [abs(v) for v in p.normal]; a = (0, 1) if n[2] >= max(n[0], n[1]) else (1, 2) if n[0] > n[1] else (0, 2)
        if grain is not None and a[1] == grain: a = (a[1], a[0])
        for l in p.loop_indices: v = me.vertices[me.loops[l].vertex_index].co; uv.data[l].uv = (v[a[0]] / ft + du, v[a[1]] / ft + dv)

def finish(o, material, grain=None, seed=0, smooth=True):
    box_uv(o.data, TEX[material].get('ft', 1), grain, seed)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
        w = o.modifiers.new('wn', 'WEIGHTED_NORMAL'); w.keep_sharp = True; w.weight = 80
    return o

_seed = [0]
def box(group, material, x0, x1, y0, y1, z0, z1, bevel=.014, seg=2, grain='auto', rot=0, at=None):
    """A solid with softened edges. rot turns it about its own middle (or `at`), degrees."""
    _seed[0] += 1; d = (x1 - x0, y1 - y0, z1 - z0); c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=d, verts=bm.verts)
    b = min(bevel, min(d) * .3)
    if b > .001: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, profile=.6, affect='EDGES')
    seams(bm, side); o = obj(material, bm, material)
    if grain == 'auto': grain = d.index(max(d)) if material == 'teak' else None
    o.data.transform(Matrix.Translation(c)); finish(o, material, grain, _seed[0], b > .001)
    if rot: o.data.transform(Matrix.Translation(at or c) @ Matrix.Rotation(math.radians(rot), 4, 'Z') @ Matrix.Translation(-Vector(at or c)))
    return add(group, o)

def quad(group, material, p):
    bm = bmesh.new(); bm.faces.new([bm.verts.new(v) for v in p]); return add(group, finish(obj(material, bm, material), material, smooth=False))

def tris(group, material, flat, bevel=0):
    bm = bmesh.new(); v = [bm.verts.new(flat[i:i + 3]) for i in range(0, len(flat), 3)]
    for i in range(0, len(v), 3): bm.faces.new(v[i:i + 3])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005); bmesh.ops.dissolve_limit(bm, angle_limit=.01, verts=bm.verts, edges=bm.edges)
    if bevel: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.is_manifold and e.calc_face_angle(0) > .5], offset=bevel, segments=2, profile=.6, affect='EDGES')
    return add(group, finish(obj(material, bm, material), material, 0 if material == 'teak' else None, 1, bool(bevel)))

def lathe(group, material, x, y, z, pts, seg=28):
    bm = bmesh.new(); rows = [[bm.verts.new((x + r * math.cos(a), y + r * math.sin(a), z + h)) for a in [i / seg * math.tau for i in range(seg)]] for r, h in pts]
    for a, b in zip(rows, rows[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    if pts[-1][1] < pts[0][1]: bmesh.ops.reverse_faces(bm, faces=bm.faces[:]) # listed from the top down
    bm.normal_update(); seams(bm, lambda f: 0 if abs(f.normal.z) < .75 else 1 if f.normal.z > 0 else 2)
    for a, b in zip(rows, rows[1:]):
        e = bm.edges.get((a[0], b[0]))
        if e: e.seam = True
    o = obj(material, bm, material); finish(o, material)
    o.data.set_sharp_from_angle(angle=math.radians(40)); return add(group, o)

def grid(group, material, f, nu, nv, ft=None, uv=None):
    bm = bmesh.new(); v = [[bm.verts.new(f(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
    for j in range(nv):
        for i in range(nu): bm.faces.new((v[j][i], v[j][i + 1], v[j + 1][i + 1], v[j + 1][i]))
    o = obj(material, bm, material); me = o.data; l = me.uv_layers.new(name='UVMap'); t = TEX[material].get('ft', 1); w, h = uv
    for p in me.polygons:
        p.use_smooth = True
        for k in p.loop_indices: n = me.loops[k].vertex_index; l.data[k].uv = (n % (nu + 1) / nu * w / t, n // (nu + 1) / nv * h / t)
    return add(group, o)

def curtain(group, material, x0, x1, y, z0, z1, folds, deep=.13, seed=1):
    """Hanging cloth: folds are tight at the rod and open and wander towards the hem."""
    def f(u, v):
        a = u * folds * math.tau + noise.noise((u * 3, v * 1.2, seed)) * 1.6 * v; s = .55 + .45 * v
        return (x0 + (x1 - x0) * (u + .012 * math.cos(a) * s) + .05 * v * math.sin(u * 5 + seed), y + deep * s * math.sin(a) + .03 * noise.noise((u * 8, v * 4, seed + 5)), z1 - (z1 - z0) * v)
    return grid(group, material, f, folds * 10, 14, uv=((x1 - x0) * 2.4, z1 - z0))

def cushion(group, material, centre, w, h, t, rx=0, rz=0, rn=0):
    """Square scatter cushion with pulled corners and light creases; stands up, front looks to -y."""
    mt = Matrix.Translation(centre) @ Matrix.Rotation(math.radians(rz), 4, 'Z') @ Matrix.Rotation(math.radians(rx), 4, 'X') @ Matrix.Rotation(math.radians(rn), 4, 'Y')
    for s in (-1, 1):
        def f(u, v):
            a, b = u * 2 - 1, v * 2 - 1; puff = max(0, (1 - a ** 4) * (1 - b ** 4)) ** .42; pull = 1 - .07 * (1 - abs(a) ** 2 * abs(b) ** 2) * max(abs(a), abs(b)) ** 6
            c = noise.noise((a * 2.3 + s, b * 2.3, w * 7)) * .06 * t * puff
            return mt @ Vector((a * w / 2 * pull * (1 if s < 0 else -1), s * (puff * t / 2 + c), b * h / 2 * pull))
        grid(group, material, f, 16, 16, uv=(w, h))

# ---------- downloaded models ----------
def model(name, reduce=1.0, drop=(), size=None):
    """Imports once and returns its meshes in feet, joined per source object, ready to be copied."""
    before = set(bpy.data.objects); images = set(bpy.data.images); bpy.ops.import_scene.gltf(filepath=str(CACHE / name / f'{name}.gltf')); bpy.context.view_layer.update(); parts = []
    for i in set(bpy.data.images) - images:
        if size and i.size[0] > size: i.scale(size, size); i.pack()
    for o in list(set(bpy.data.objects) - before):
        if o.type != 'MESH' or any(d in o.name for d in drop): bpy.data.objects.remove(o); continue
        me = o.data; me.transform(Matrix.Scale(M, 4) @ o.matrix_world); o.parent = None; o.matrix_world = Matrix()
        while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])
        if me.uv_layers: me.uv_layers[0].name = 'UVMap'
        for a in list(me.color_attributes): me.color_attributes.remove(a)
        k = reduce if isinstance(reduce, (int, float)) else next((v for q, v in reduce.items() if q in o.name), 1)
        if k < 1: thin(o, k)
        if me.uv_layers: model_seams(o.data)
        bpy.context.scene.collection.objects.unlink(o) if o.name in bpy.context.scene.collection.objects else None
        parts.append(o)
    return parts

def apply(o):
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg); o.modifiers.clear(); o.data = me

def thin(o, k):
    if o.name not in bpy.context.scene.collection.objects: bpy.context.scene.collection.objects.link(o)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = k; bpy.context.view_layer.update(); apply(o)

def place(group, parts, x, y, z=0, turn=0, scale=1, tilt=None):
    """Copies a model. Fronts look to -y (the road) before turning. scale: number or (x, y, z)."""
    s = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    mt = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ (tilt or Matrix()) @ Matrix.Diagonal((*s, 1)); r = []
    for p in parts:
        o = bpy.data.objects.new(p.name, p.data.copy()); o.data.transform(mt); bpy.context.scene.collection.objects.link(o); r.append(add(group, o))
    return r

def split_faces(o, keep):
    """Deletes the faces whose material name does not contain `keep`."""
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if keep not in o.data.materials[f.material_index].name], context='FACES'); bm.to_mesh(o.data); bm.free(); return o

def copy(o):
    c = bpy.data.objects.new(o.name, o.data.copy()); return c

def recover(o, material, grain=None):
    """New surface material at real scale on a downloaded shape."""
    o.data.materials.clear(); o.data.materials.append(mat(material))
    for p in o.data.polygons: p.material_index = 0
    box_uv(o.data, TEX[material].get('ft', 1), grain); return o

def scene_data(room): return json.loads((CACHE / f'{room}.json').read_text())
