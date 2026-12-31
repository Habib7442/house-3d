"""Living and dining room: which model goes where. Positions come from src/house.js through export.mjs."""
import math
from mathutils import Matrix, Vector
from lib import *

def bounds(parts, i): v = [q.co[i] for p in parts for q in p.data.vertices]; return min(v), max(v)

def build(d):
    F = {f['type']: f for f in d['furniture']}; mid = lambda f: ((f['x0'] + f['x1']) / 2, (f['y0'] + f['y1']) / 2); top = d['top']; R = .02 # floor finish
    # ---------- seats: one CC0 armchair, and a three-seat sofa made from the same frame and cushions ----------
    chair = model('modern_arm_chair_01')[0]
    frame, pad = split_faces(copy(chair), 'legs'), recover(split_faces(copy(chair), 'pillow'), 'weave')
    teakish(frame)
    x, y = mid(F['armchair']); place('seats', [frame, pad], x, y - .25, R, 180 + 14)
    W = F['sofa']['y1'] - F['sofa']['y0']; grow = (W - 2.7) / 2; wide = copy(frame)
    for v in wide.data.vertices: v.co.x += grow * max(-1, min(1, v.co.x / .95)) # only the rails between the arms get longer
    p0, p1 = bounds([pad], 0); step = (W - (2.7 - (p1 - p0))) / 3; k = step / (p1 - p0) * .995
    x, y = F['sofa']['x0'] + 1.35, mid(F['sofa'])[1]; x = F['sofa']['x0'] + 1.88; place('seats', [wide], x, y, R, 90)
    for i in (-1, 0, 1):
        c = copy(pad); c.data.transform(Matrix.Diagonal((k, 1, 1, 1)) @ Matrix.Translation((-(p0 + p1) / 2, 0, 0))); recover(c, 'weave'); place('seats', [c], x, y + i * step, R, 90)
    sx = F['sofa']['x0'] + 1.3
    cushion('seats', 'ochre', (sx, y - 2.55, 2.28), 1.45, 1.45, .5, -20, 90 + 12, 6); cushion('seats', 'sage', (sx + .22, y - 1.75, 2.2), 1.3, 1.3, .45, -24, 90 - 6, -9); cushion('seats', 'linen', (sx, y + 2.5, 2.28), 1.45, 1.45, .5, -20, 90 - 14, -5)
    # ---------- dining set ----------
    x, y = mid(F['dining']); t = model('wooden_table_02')[0]
    for v in t.data.vertices: v.co.x += math.copysign(5.5 / 2 - 1.86, v.co.x); v.co.y += math.copysign(1.5 - 1.16, v.co.y)
    recover(t, 'teak', 0); place('wood', [t], x, y, R, 0, (1, 1, .95))
    ch = model('dining_chair_02', .17); retone(ch, (.47, .385, .30), 1.0)
    tz = 2.49 + R
    for i, (cx, cy, a) in enumerate([(-1.13, 1.95, 0), (1.13, 1.9, 3), (-1.13, -1.9, 178), (1.13, -1.95, 181), (-2.6, 0, 91), (2.65, .05, -88)]): place('seats', ch, x + cx, y + cy, R, a)
    # Runner, bowl with apples left out on purpose: plain stoneware instead
    grid('small', 'linen', lambda u, v: (x + (u - .5) * 3.6, y + (v - .5) * 1.1, tz + .006 + .003 * math.sin(u * 40) * math.sin(v * 9)), 12, 4, uv=(3.6, 1.1))
    place('small', model('wooden_bowl_01', .15, size=512), x + .1, y, tz + .012); place('small', model('ceramic_vase_01', .12, size=256), x - 1.0, y + .05, tz + .012, 30, .8)
    # ---------- TV wall and sideboard ----------
    cab = model('modern_wooden_cabinet', .22); retone(cab, (.40, .275, .18), 1.0)
    f = F['tv']; place('wood', cab, f['x1'] - .62, mid(f)[1], R, -90, ((f['y1'] - f['y0']) / 8, .66, .7)); s = F['sideboard']; place('wood', cab, mid(s)[0], s['y1'] - .69, R, 0, ((s['x1'] - s['x0']) / 8, .76, 1.12))
    n = 12; a, b = f['y0'] - .2, f['y1'] + .2; w = (b - a) / n; wx = f['x1'] + .01
    for i in range(n): box('wood', 'teak', wx - .07, wx, a + i * w + .006, a + (i + 1) * w - .006, 2.0, 7.2, .02, grain=2)
    c = mid(f)[1]; box('small', 'metal', wx - .2, wx - .07, c - 1.95, c + 1.95, 2.75, 4.95, .02); box('small', 'screen', wx - .206, wx - .19, c - 1.92, c + 1.92, 2.79, 4.92, .002)
    bk = sorted(model('book_encyclopedia_set_01', .1, size=512), key=lambda o: o.name); z = R + 2.23 * .7
    place('small', bk[2:9], wx - .5, c + 1.4, z, -90, .95); place('small', model('ceramic_vase_03', .1, size=256), wx - .55, c - 2.0, z, 20, .9)
    # ---------- coffee table ----------
    f = F['coffee']; x, y = mid(f); ct = model('modern_coffee_table_01', .7); retone(ct, None, .55); place('wood', ct, x, y, R, 0, ((f['x1'] - f['x0']) / 1.96, (f['y1'] - f['y0']) / 3.94, .92)); z = R + 1.28 * .92
    place('small', model('potted_plant_04', size=512), x + .1, y + .75, z, 40, .9)
    for i, g in enumerate([bk[0], bk[14]]):
        g = copy(g); q = bounds([g], 0), bounds([g], 1); g.data.transform(Matrix.Translation((-sum(q[0]) / 2, -sum(q[1]) / 2, -.39))); th = q[0][1] - q[0][0]
        place('small', [g], x - .1 + i * .03, y - .8, z + .06 + i * .117, 12 + i * 17, 1, Matrix.Rotation(math.radians(90), 4, 'Y'))
    # ---------- plant and lamps ----------
    f = F['plant']; x, y = mid(f); pl = model('potted_plant_01', {'leaves': .16, 'stem': .3, 'pot': .4}, drop=('pebbles',)); leaf = [p for p in pl if 'leaves' in p.name]; place('leaves', leaf, x, y, R, 25, .84); place('small', [p for p in pl if p not in leaf], x, y, R, 25, .84); lathe('small', 'soil', x, y, R, [(.001, 1.28), (.5, 1.25)], 16)
    f = F['lamp']; x, y = mid(f); lathe('small', 'metal', x, y, R, [(.001, 0), (.46, 0), (.48, .02), (.48, .05), (.45, .075), (.05, .09), (.03, .12), (.03, 4.2), (.001, 4.22)])
    lathe('small', 'shade', x, y, R, [(.62, 4.0), (.625, 4.02), (.47, 5.13), (.465, 5.15), (.455, 5.13), (.605, 4.02), (.62, 4.0)], 32); lathe('small', 'lampwarm', x, y, R + 4.35, [(.001, 0), (.1, .06), (.13, .18), (.09, .3), (.001, .36)], 14)
    lamp = model('modern_ceiling_lamp_01', .35, size=256); f = next(l for l in d['lights'] if l.get('hang')); sc = .72; lo, hi = bounds(lamp, 2)
    for p in lamp:
        for v in p.data.vertices: v.co.z = v.co.z - hi + (0 if v.co.z > (lo + hi) / 2 + .2 else -(f['hang'] / sc - (hi - lo))) # longer cord, canopy at the ceiling
        for m in p.data.materials:
            if 'globe' in m.name or 'glass' in m.name: b = m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1, .74, .46, 1); b.inputs['Emission Strength'].default_value = 1.1
    for dx in (-1.25, 1.25): place('small', lamp, f['x'] + dx, f['y'], top - .012, 0, sc)
    for l in d['lights']:
        if not l.get('hang'): lathe('small', 'white', l['x'], l['y'], top - .012, [(.42, -.085), (.46, -.09), (.5, -.06), (.5, 0)], 32); lathe('small', 'lampwarm', l['x'], l['y'], top - .012, [(.001, -.08), (.42, -.08)], 28)
    # Ceiling fan with teak-coloured blades
    for q in d['fans']:
        x, y, z = q['x'], q['y'], top - .012; lathe('small', 'white', x, y, z, [(.17, 0), (.17, -.08), (.05, -.16), (.05, -1.0), (.3, -1.06), (.35, -1.16), (.33, -1.3), (.2, -1.38), (.001, -1.4)])
        for i in range(3): box('small', 'white', x + .3, x + 2.0, y - .2, y + .2, z - 1.24, z - 1.21, .01, rot=i * 120 + 25, at=Vector((x, y, 0)))
    # ---------- rug, curtains, pictures, switches ----------
    for r in d['rugs']:
        e = .28; box('floor', 'rugedge', r['x0'], r['x1'], r['y0'], r['y1'], R, R + .035, .015); box('floor', 'rug', r['x0'] + e, r['x1'] - e, r['y0'] + e, r['y1'] - e, R + .01, R + .042, .012)
    o = next(q for q in d['openings'] if q['type'] == 'sliding'); ry = o['rect']['y1'] + .3; z = 7.5
    curtain('soft', 'linen', .82, 2.0, ry, .06, z, 7, seed=2); curtain('soft', 'linen', 8.75, 9.62, ry, .06, z, 6, seed=9)
    rod = lambda x0, x1, y: (box('small', 'metal', x0, x1, y - .035, y + .035, z + .02, z + .09, .03, 3), [lathe('small', 'metal', q, y, z + .055 - .07, [(.001, 0), (.07, .02), (.08, .07), (.07, .12), (.001, .14)], 14) for q in (x0, x1)])
    rod(.86, 9.68, ry)
    for q in d['openings']: # side window: curtain drawn back on both sides
        if q['type'] == 'window' and q['along'] == 'y' and q['rect']['x0'] < .1:
            y0, y1, wx = q['from'], q['from'] + q['w'], q['rect']['x1'] + .25; top_ = 7.45
            for i, (a, b) in enumerate([(y0 - .55, y0 + .35), (y1 - .35, y1 + .55)]):
                c = curtain('soft', 'linen', a, b, 0, 2.4, top_, 6, .1, 20 + i); c.data.transform(Matrix.Translation((wx, 0, 0)) @ Matrix(((0, 1, 0, 0), (1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))); c.data.flip_normals()
            box('small', 'metal', wx - .035, wx + .035, y0 - .7, y1 + .7, top_ + .02, top_ + .09, .03, 3)
    art = model('hanging_picture_frame_01', .5, size=512); picture(art)
    for y_, h in ((7.1, 5.6), (9.9, 5.6)): place('small', art, .77 + .012, y_, h, 90, .95)
    place('small', art, 7.0, 24.81 - .012, 5.3, 0, .9)
    def switch(x, y, face, z=4.0): # white plate with four rockers
        w, h = .5, .3; ax = face in 'NS'; s = 1 if face in 'NE' else -1
        def b(m, u0, u1, z0, z1, t0, t1, bv): 
            lo, hi = sorted((s * t0, s * t1)); box('small', m, *((x + u0, x + u1, y + lo, y + hi) if ax else (x + lo, x + hi, y + u0, y + u1)), z0, z1, bv)
        b('white', -w / 2, w / 2, z - h / 2, z + h / 2, 0, .035, .012)
        for i in range(4): u = -w / 2 + .045 + i * .105; b('white', u, u + .095, z - .09, z + .09, .03, .05, .008)
    switch(13.8, 13.72, 'W'); switch(9.62, 24.8, 'S'); switch(4.35, 24.8, 'S'); switch(13.8, 10.02, 'W', 1.6); switch(.78, 22.9, 'E')
    # Trim that hides the inner half of the main door frame, whose outside must keep its look
    o = next(q for q in d['openings'] if q.get('main')); r = o['rect']; a, b, h, t = o['from'], o['from'] + o['w'], o['h'], 2 / 12; y0, y1 = r['y1'] - .22, r['y1'] + .055
    for q in ((a - .012, a + t + .012, 0, h), (b - t - .012, b + .012, 0, h), (a - .012, b + .012, h - t - .012, h + .012)): box('wood', 'teak', q[0], q[1], y0, y1, q[2], q[3], .015)

def retone(parts, target, sat):
    """Shifts the average colour of a model's colour texture (sRGB) and its saturation; the pattern stays."""
    import numpy as np
    for m in {m for p in parts for m in p.data.materials}:
        i = m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].links[0].from_node.image; a = np.empty(i.size[0] * i.size[1] * 4, 'f'); i.pixels.foreach_get(a); c = a.reshape(-1, 4)[:, :3]
        g = c.mean(1, keepdims=True); u = g.ravel() > .02; c[:] = g + (c - g) * sat
        if target: mean = c[u].mean(0); c[:] = np.clip(np.array(target) + (c - mean) * 1.15, .01, .95)
        i.pixels.foreach_set(a); i.update(); i.pack()

def teakish(o):
    """Tones the frame's own oak texture to the same brown as the teak."""
    for m in o.data.materials:
        if 'legs' not in m.name: continue
        nt = m.node_tree; b = nt.nodes['Principled BSDF']; l = b.inputs['Base Color'].links[0]; x = nt.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1
        nt.links.new(l.from_socket, x.inputs[6]); x.inputs[7].default_value = (.62, .55, .50, 1); nt.links.new(x.outputs[2], b.inputs['Base Color'])

def picture(parts):
    """Swaps the sample poster for a plain print made here."""
    import numpy as np
    n = 512; y, x = np.mgrid[0:n, 0:n] / n; a = np.ones((n, n, 4), 'f'); a[..., :3] = (.70, .64, .54)
    def blob(cx, cy, rx, ry, col, p=2.6): k = np.clip((1 - (abs((x - cx) / rx) ** p + abs((y - cy) / ry) ** p)) * 40, 0, 1)[..., None]; a[..., :3] = a[..., :3] * (1 - k) + np.array(col) * k
    blob(.44, .40, .24, .19, (.33, .34, .24)); blob(.60, .56, .19, .22, (.52, .25, .13)); blob(.47, .68, .10, .075, (.62, .44, .19), 2); a[..., :3] *= 1 + .05 * (np.random.default_rng(3).random((n, n, 1)) - .5)
    i = bpy.data.images.new('print', n, n); i.pixels.foreach_set(a.ravel()); i.pack()
    for p in parts:
        for k, m in enumerate(p.data.materials):
            b = m.node_tree.nodes['Principled BSDF']
            if 'artwork' in m.name:
                for s in ('Base Color', 'Normal', 'Roughness', 'Metallic'):
                    for l in list(b.inputs[s].links): m.node_tree.links.remove(l)
                t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = i; m.node_tree.links.new(t.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .8; b.inputs['Metallic'].default_value = 0
                me = p.data; f = [q for q in me.polygons if q.material_index == k]; vs = [me.vertices[v].co for q in f for v in q.vertices]; lo = [min(v[c] for v in vs) for c in (0, 2)]; hi = [max(v[c] for v in vs) for c in (0, 2)]
                for q in f:
                    for l in q.loop_indices: v = me.vertices[me.loops[l].vertex_index].co; me.uv_layers[0].data[l].uv = ((v.x - lo[0]) / (hi[0] - lo[0]), (v.z - lo[1]) / (hi[1] - lo[1]))
        bm = bmesh.new(); bm.from_mesh(p.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if 'glass' in p.data.materials[f.material_index].name], context='FACES'); bm.to_mesh(p.data); bm.free() # glass costs more than it shows
