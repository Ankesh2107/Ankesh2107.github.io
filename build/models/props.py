# Builds the pavilion, oil lamp, marigold and bird from smooth curves and writes props.glb.
# blender -b --factory-startup --python props.py -- out.glb
import bpy, sys, math, random
from math import sin, cos, pi
out = sys.argv[sys.argv.index('--') + 1]; random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
def catmull(p, n):
    r = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
        for k in range(n):
            t = k / n; r.append(tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in range(len(b))))
    return r + [p[-1]]
class M:
    def __init__(s): s.v = []; s.f = []; s.c = []; s.t = []
    def grid(s, nu, nv, fn, wrap=False, col=(1, 1, 1)):
        o = len(s.v)
        for j in range(nv):
            for i in range(nu): u, v = i / (nu if wrap else nu - 1), j / (nv - 1); s.v.append(fn(u, v)); s.t.append((u * 3, v * 2)); s.c.append(col(u, v) if callable(col) else col)
        for j in range(nv - 1):
            for i in range(nu if wrap else nu - 1): a, b = o + j * nu + i, o + j * nu + (i + 1) % nu; s.f.append((a, b, b + nu, a + nu))
    def lathe(s, prof, seg, at=(0, 0, 0), ribs=None, col=(1, 1, 1)):
        n = len(prof)
        def fn(u, v):
            r, z = prof[round(v * (n - 1))][:2]; a = u * 2 * pi; k = ribs(a, z) if ribs else 1; return (at[0] + cos(a) * r * k, at[1] + sin(a) * r * k, at[2] + z)
        s.grid(seg, n, fn, True, col)
    def done(s, name, sharp=40, uv=False):
        me = bpy.data.meshes.new(name); me.from_pydata(s.v, [], s.f); me.validate(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(s.c): ca.data[i].color = (*c, 1)
        if uv:
            l = me.uv_layers.new(name='UV')
            for k in me.loops: l.data[k.index].uv = s.t[k.vertex_index]
        for x in bpy.context.view_layer.objects: x.select_set(x is o)
        bpy.context.view_layer.objects.active = o; bpy.ops.object.shade_smooth_by_angle(angle=math.radians(sharp))
        m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = False; me.materials.append(m); print('PROP', name, sum(len(p.vertices) - 2 for p in me.polygons)); return o

# Pavilion: ribbed dome, deep eave, eight turned columns joined by cusped arches.
p = M()
p.lathe([(0, 0), (4.5, 0), (4.5, .22), (4.36, .3), (4.36, .5), (4.05, .58), (4.05, .78), (3.95, .84), (0, .84)], 64)
col = catmull([(.36, .84), (.36, 1.02), (.27, 1.1), (.34, 1.24), (.3, 1.42), (.235, 1.7), (.215, 2.8), (.2, 3.7), (.205, 3.86), (.3, 4.0), (.22, 4.12), (.34, 4.32), (.38, 4.46)], 2)
for k in range(8):
    a = (k + .5) * pi / 4; p.lathe(col, 16, (cos(a) * 3.15, sin(a) * 3.15, 0), lambda t, z: 1 + (.045 * cos(t * 8) if 1.5 < z < 3.75 else 0))
    a0, a1 = a, a + pi / 4
    def arch(u, v, a0=a0, a1=a1):
        w = abs(u - .5) * 2; cusp = 4.12 - 1.05 * w ** 2.6 - .1 * abs(sin(w * pi * 2.5)) + .16 * max(0, 1 - w * 7)
        x0, y0, x1, y1 = cos(a0) * 3.15, sin(a0) * 3.15, cos(a1) * 3.15, sin(a1) * 3.15; am = (a0 + a1) / 2
        x, y = x0 + (x1 - x0) * u, y0 + (y1 - y0) * u; pr = [(-.13, cusp + .03), (-.09, cusp), (.09, cusp), (.13, cusp + .03), (.13, 4.55), (-.13, 4.55), (-.13, cusp + .03)][round(v * 6)]
        return (x + cos(am) * pr[0], y + sin(am) * pr[0], pr[1])
    p.grid(33, 7, arch)
p.lathe([(2.7, 4.46), (3.5, 4.46), (3.5, 4.74), (3.62, 4.8), (4.75, 4.42), (4.8, 4.47), (4.75, 4.54), (3.7, 5.02), (3.55, 5.08), (3.55, 5.3), (3.3, 5.36), (3.3, 5.56), (3.12, 5.6)], 64, (0, 0, 0))
dome = catmull([(3.0, 5.6), (3.2, 5.95), (3.3, 6.45), (3.12, 7.15), (2.6, 7.9), (1.75, 8.5), (.95, 8.85), (.5, 9.02)], 3)
p.lathe(dome, 120, (0, 0, 0), lambda t, z: 1 + .028 * abs(sin(t * 12)) * min(1, (9.02 - z) / .8))
p.lathe(catmull([(.5, 9.0), (.92, 9.08), (.98, 9.17), (.6, 9.28), (.26, 9.36), (.2, 9.5), (.42, 9.68), (.42, 9.82), (.16, 10.0), (.12, 10.12), (.24, 10.26), (.2, 10.42), (.07, 10.6), (.035, 11.0), (0, 11.35)], 2), 18)
p.done('pavilion', 38)

# Clay lamp: a bowl pinched into a spout, with oil and a wick. The flame is a separate shape.
d = M(); prof = catmull([(0, 0), (.3, 0), (.4, .03), (.62, .16), (.78, .36), (.84, .5), (.83, .54), (.78, .53), (.7, .4), (.5, .27), (0, .24)], 2); n = len(prof)
def bowl(u, v):
    r, z = prof[round(v * (n - 1))]; a = u * 2 * pi; f = max(0, cos(a)) ** 7 * min(1, z / .5); return (cos(a) * r * (1 + .62 * f), sin(a) * r * (1 - .1 * f), z + .1 * f)
d.grid(26, n, bowl, True, lambda u, v: (.62, .24, .10) if v < .62 else (.36, .12, .05))
d.lathe([(0, .4), (.35, .4), (.69, .405)], 18, col=(.30, .13, .02))
d.grid(6, 6, lambda u, v: (.55 + v * .55, cos(u * 2 * pi) * .05, .41 + v * v * .24 + sin(u * 2 * pi) * .05), True, (.85, .78, .62))
d.done('lamp', 50, True)
fl = M(); fl.lathe(catmull([(0, 0), (.09, .06), (.14, .2), (.12, .38), (.06, .62), (.015, .84), (0, .92)], 2), 12, (1.1, 0, .62), col=(1, .72, .28)); fl.done('flame', 180)

# Marigold: seven rings of ruffled petals, each petal its own curved sheet.
g = M()
for l in range(7):
    up = l / 6 * 1.35; cnt = 21 - l * 2; R = .36 * cos(up) + .03
    for i in range(cnt):
        t0 = (i + (l % 2) / 2) / cnt * 2 * pi + random.uniform(-.08, .08); w = pi / cnt * 1.5; lift = .02 + .17 * sin(up); o = random.uniform(.92, 1.06)
        def petal(u, v, t0=t0, w=w, lift=lift, o=o, l=l):
            s = (u - .5) * 2; r = R * o * (.12 + .88 * v) * (1 - .13 * s * s * v); a = t0 + s * w * (.35 + .65 * v); frill = .012 * sin(u * pi * 4 + i) * v * v
            return (cos(a) * r, sin(a) * r, lift + (.055 + l * .016) * sin(v * pi * .62) - .045 * v * v * (1 - l / 9) - .03 * s * s * v + frill)
        k = l / 6; g.grid(7, 4, petal, False, lambda u, v, k=k: ((.90 + .1 * k) * (.55 + .45 * v), (.20 + .28 * k) * (.42 + .58 * v), .012))
g.lathe(catmull([(0, -.05), (.1, -.04), (.13, .02), (.08, .06), (0, .07)], 3), 16, col=(.10, .22, .04)); g.done('marigold', 60)

# Bird: smooth body, fanned tail, cambered wings with separate flight feathers. x is across the wings.
b = M(); body = catmull([(0, 1.0), (.035, .93), (.075, .84), (.13, .72), (.155, .55), (.2, .3), (.205, .05), (.16, -.25), (.085, -.5), (.04, -.62), (0, -.66)], 3); n = len(body)
b.grid(18, n, lambda u, v: (cos(u * 2 * pi) * body[round(v * (n - 1))][0], -body[round(v * (n - 1))][1], sin(u * 2 * pi) * body[round(v * (n - 1))][0] * .86), True)
for sd in (-1, 1):
    def wing(u, v, sd=sd):
        x = .1 + u * 1.95; lead = -.34 + .16 * sin(u * pi) - .55 * u ** 2.2 * -1; ch = .52 * (1 - u ** 3 * .55) * (1 - .45 * u); tip = .07 * abs(sin(u * pi * 9)) * u * v
        y = lead + ch * v * (1 + .0) + tip; return (sd * x, y, .12 * sin(u * pi * .9) + .055 * sin(v * pi) * (1 - u * .5) - .02 * v)
    b.grid(40, 7, wing)
b.grid(25, 5, lambda u, v: ((u - .5) * (.12 + .62 * v), .45 + .62 * v - .10 * abs(u - .5) * v - .02 * abs(sin(u * pi * 6)) * v, .02 + .015 * cos((u - .5) * pi) * v)); b.done('bird', 60)

bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_texcoords=True, export_animations=False,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7, export_draco_position_quantization=13, export_draco_normal_quantization=9, export_draco_color_quantization=8)
print('WROTE', out)
