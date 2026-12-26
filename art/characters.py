"""Sculpts and renders GReads' ten default profile characters as little clay toys.

    pip install bpy pillow && python art/characters.py [numbers...]

Every figure is built from code: a squashed head, a hair shell whose edge is cut by a
hairline function, dot eyes low on the face, and a small body holding something bookish.
"""
import math, os, sys
import bpy
from mathutils import Vector, noise

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets', 'characters')
SIZE, SAMPLES = int(os.environ.get('SIZE', 512)), int(os.environ.get('SAMPLES', 96))

def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]

mats = {}
def mat(color, rough=.55, sss=.12, bump=.12, coat=0):
    key = (color, rough, sss, bump, coat)
    if key in mats: return mats[key]
    m = bpy.data.materials.new(color); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Subsurface Weight'].default_value = sss
    b.inputs['Subsurface Radius'].default_value = (.12, .06, .04)
    b.inputs['Coat Weight'].default_value = coat
    if bump:  # faint thumb marks and grain, as in modelling clay
        t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 7; t.inputs['Detail'].default_value = 9
        k = n.new('ShaderNodeBump'); k.inputs['Strength'].default_value = bump; k.inputs['Distance'].default_value = .06
        c = n.new('ShaderNodeTexCoord'); l.new(c.outputs['Object'], t.inputs['Vector'])
        l.new(t.outputs['Fac'], k.inputs['Height']); l.new(k.outputs['Normal'], b.inputs['Normal'])
    mats[key] = m
    return m

def finish(o, m):
    o.data.materials.append(m)
    for p in o.data.polygons: p.use_smooth = True
    return o

def ball(loc, scale, m, rot=(0, 0, 0), seg=48):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = scale if hasattr(scale, '__len__') else (scale,) * 3
    return finish(o, m)

def tube(points, r, m, taper=None):
    c = bpy.data.curves.new('t', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 8; c.use_fill_caps = True; c.resolution_u = 16
    s = c.splines.new('BEZIER'); s.bezier_points.add(len(points) - 1)
    for i, (p, q) in enumerate(zip(s.bezier_points, points)):
        p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'
        p.radius = taper[i] if taper else 1
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o); c.materials.append(m)
    ends = [(points[0], taper[0] if taper else 1), (points[-1], taper[-1] if taper else 1)]
    for p, k in ends:
        if k * r > .012: ball(p, r * k, m, seg=24)
    return o

def box(loc, size, m, rot=(0, 0, 0), bevel=.03):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 4
    return finish(o, m)

# The head is centred at HEAD and faces -Y.
HEAD, R = Vector((0, 0, 1.12)), Vector((.98, .88, .86))

def on_face(x, z, out=0):
    """A point on the front of the head."""
    y = -math.sqrt(max(0, 1 - (x / R.x) ** 2 - (z / R.z) ** 2)) * R.y
    p = Vector((x, y, z)); n = Vector((x / R.x ** 2, y / R.y ** 2, z / R.z ** 2)).normalized()
    return HEAD + p + n * out, n

def stick(x, z, scale, m, out=0):
    p, n = on_face(x, z, out)
    return ball(p, scale, m, rot=n.to_track_quat('-Y', 'Z').to_euler())

def shell(color, cover, thick=.1, grooves=0, depth=.02, lumps=0, rough=.6, bump=.15):
    """Hair, hood or hat: a shell over the head, tucked under the skin wherever cover(angle, z) is 0."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=384, ring_count=192)
    o = bpy.context.object
    for v in o.data.vertices:
        d = v.co.normalized(); a = math.atan2(d.x, -d.y)
        t = thick
        if grooves: t += depth * math.sin(a * grooves + 3 * math.sin(d.z * 2.5)) * (1 - abs(d.z)) ** .4
        if lumps: t += lumps * (.5 - abs(noise.noise(d * 3.4))) * 1.6
        k = cover(a, d.z)
        v.co = Vector((d.x * R.x, d.y * R.y, d.z * R.z)) * (1 + t * k - .09 * (1 - k))
    o.location = HEAD
    return finish(o, mat(color, rough, .05, bump))

def ease(x):
    x = max(0, min(1, x + .5)); return x * x * (3 - 2 * x)

def above(edge): return lambda a, z: ease((z - edge) / .07)

def fringe(front, side, width=1.0, zig=0, n=5, tilt=0):
    """Leaves an opening for the face: up to `front`, `width` radians to each side; the rest hangs down to `side`."""
    def f(a, z):
        top = ease((z - front - tilt * a - zig * abs(math.sin(a * n))) / .08)
        return (1 - (1 - top) * (1 - ease((abs(a) - width) / .13))) * ease((z - side) / .08)
    return f

def face(skin, eye='#2a1a1c', blush='#e8785f', mouth='smile', ez=-.13, ex=.36, es=1, ears=True, nose=True):
    ball(HEAD, R, mat(skin, .5, .22, .1), seg=96)
    if ears:
        for s in (-1, 1): ball(HEAD + Vector((s * .97, .02, -.14)), (.13, .1, .17), mat(skin, .5, .22, .1))
    for s in (-1, 1):
        stick(s * ex, ez, (.085 * es, .045, .125 * es), mat(eye, .12, 0, 0, 1), .01)
        stick(s * ex - .03, ez + .05 * es, (.024 * es, .02, .03 * es), mat('#ffffff', .2, 0, 0), .055)
        if blush: stick(s * (ex + .19), ez - .2, (.13, .022, .085), mat(blush, .7, .3, 0), .002)
    if nose: stick(0, ez - .1, (.05, .045, .038), mat(skin, .5, .3, 0), .015)
    z, m = ez - .24, mat('#6e2430', .4, .1, 0)
    if mouth == 'smile':
        tube([on_face(x, z + abs(x) ** 1.6 * 1.6, .004)[0] for x in (-.1, -.05, 0, .05, .1)], .014, m)
    elif mouth == 'open':
        stick(0, z - .02, (.075, .03, .06), m, .004); stick(0, z - .045, (.045, .025, .025), mat('#e8785f', .5, .2, 0), .018)
    elif mouth == 'cat':
        for s in (-1, 1): tube([on_face(s * x, z + y, .006)[0] for x, y in ((0, .03), (.045, -.01), (.1, .02))], .013, m)

def body(color, sleeve=None, skin='#f2c39c', hold='book'):
    ball((0, .04, .02), (.52, .4, .56), mat(color, .7, .08, .2), seg=64)
    x = .53 if hold == 'book' else .27
    for s in (-1, 1):
        tube([(s * .4, .0, .28), (s * (x + .1 if x > .4 else .56), -.22, .06), (s * x, -.5, .02)], .125, mat(sleeve or color, .7, .08, .2), [.9, 1, .9])
        ball((s * x, -.6, .03), .115, mat(skin, .5, .22, .1))

def book(cover, tilt=.5, z=.03, y=-.62, w=.5):
    for s in (-1, 1):
        r = (tilt - math.pi / 2 + 1.1, 0, s * .28)
        box((s * w * .48, y + .02, z), (w, .06, .56), mat(cover, .6, .05, .1), r)
        box((s * w * .46, y + .075, z + .035), (w * .9, .07, .5), mat('#fff6e2', .8, .1, .1), r, .02)

def closed_book(color, loc, rot, s=1):
    e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e)
    a = box((0, 0, 0), (.46 * s, .15 * s, .6 * s), mat(color, .6, .05, .12)); p = box((.03 * s, 0, 0), (.45 * s, .11 * s, .56 * s), mat('#fff6e2', .8, .1, .05), bevel=.01)
    b = box((-.02, -.08 * s, .08 * s), (.24 * s, .012, .16 * s), mat('#fff1cf', .7, .05, 0), bevel=.005)
    for o in (a, p, b): o.parent = e
    e.location, e.rotation_euler = loc, rot

def mug(color, loc=(0, -.66, .08)):
    x, y, z = loc
    bpy.ops.mesh.primitive_cylinder_add(radius=.19, depth=.3, location=loc, vertices=64); o = bpy.context.object
    b = o.modifiers.new('b', 'BEVEL'); b.width = .035; b.segments = 4; finish(o, mat(color, .3, .05, .05, .4))
    ball((x, y, z + .145), (.155, .155, .02), mat('#5b3018', .25, 0, 0))
    tube([(x + .17, y, z + .09), (x + .31, y, z + .06), (x + .28, y, z - .07), (x + .16, y, z - .08)], .032, mat(color, .3, .05, .05, .4))

def glasses(color, ez=-.13, ex=.36, r=.2):
    for s in (-1, 1):
        pts = [on_face(s * ex + math.cos(t) * r, ez + math.sin(t) * r * .95, .085)[0] for t in [i * math.pi / 6 for i in range(13)]]
        tube(pts, .022, mat(color, .3, 0, 0, .5))
    tube([on_face(x, ez + .03, .1)[0] for x in (-ex + r, 0, ex - r)], .02, mat(color, .3, 0, 0, .5))

def flower(p, color, s=.11):
    n = (p - HEAD).normalized(); u = n.orthogonal().normalized(); v = n.cross(u)
    for i in range(5):
        t = i * math.tau / 5; ball(p + (u * math.cos(t) + v * math.sin(t)) * s * .8, s * .55, mat(color, .7, .2, .05), seg=20)
    ball(p + n * s * .3, s * .42, mat('#e3a63c', .6, .1, 0), seg=20)

def star(loc, r, color):
    vs = [(math.sin(i * math.pi / 5) * (r if i % 2 == 0 else r * .5), 0, math.cos(i * math.pi / 5) * (r if i % 2 == 0 else r * .5)) for i in range(10)]
    me = bpy.data.meshes.new('s'); d = r * .3
    me.from_pydata([(x, -d / 2, z) for x, _, z in vs] + [(x, d / 2, z) for x, _, z in vs], [],
                   [list(range(10))[::-1], list(range(10, 20))] + [[i, (i + 1) % 10, 10 + (i + 1) % 10, 10 + i] for i in range(10)])
    o = bpy.data.objects.new('s', me); o.location = loc; bpy.context.collection.objects.link(o)
    b = o.modifiers.new('b', 'BEVEL'); b.width = r * .13; b.segments = 3
    return finish(o, mat(color, .45, .1, .05, .3))

# ------------------------------------------------------------------ the cast

def hood():  # 0: red-hooded reader
    skin = '#f4b78c'; body('#a83c2c', skin=skin); face(skin, mouth='smile')
    shell('#4a2a20', fringe(.2, -.1, .95, .08, 7), .05, 22, .012)
    shell('#bb4a34', fringe(.42, -.75, .98), .17, bump=.35)
    tube([HEAD + Vector((0, .25, .98)), HEAD + Vector((.05, .4, 1.12)), HEAD + Vector((.2, .55, 1.1))], .14, mat('#bb4a34', .6, .05, .35), [1, .8, .35])
    book('#296c97')

def horn():  # 1: boy with a flick of hair, gripping a paperback
    skin = '#e9b088'; body('#2b3f4e', '#83ced1', skin, 'one'); face(skin, mouth='open')
    shell('#8a3324', fringe(.18, -.02, 1.05, .1, 3, .16), .13, 14, .022)
    tube([HEAD + Vector((.35, .05, .86)), HEAD + Vector((.62, .02, 1.12)), HEAD + Vector((1.0, .0, 1.2))], .24, mat('#8a3324', .6, .05, .15), [1, .7, .05])
    closed_book('#b0af5f', (0, -.68, .1), (.15, .12, .1))

def crown():  # 2: long dark hair and a flower crown
    skin = '#c98a5e'; body('#782c39', '#fff1dd', skin); face(skin, blush='#c9553f')
    shell('#2b1a1e', fringe(.3, -1.2, .92, 0), .12, 20, .02)
    for s in (-1, 1): tube([HEAD + Vector((s * .8, .1, -.2)), HEAD + Vector((s * .86, .0, -.72)), Vector((s * .74, -.12, -.1))], .24, mat('#2b1a1e', .6, .05, .3), [1, 1, .45])
    for i, t in enumerate([-1.15, -.75, -.36, .02, .4, .78, 1.15]):
        d = Vector((math.sin(t) * .86, -math.cos(t) * .8, .62)).normalized()
        flower(HEAD + Vector((d.x * R.x, d.y * R.y, d.z * R.z)) * 1.14, ['#f4e3cf', '#e07a5a', '#83ced1'][i % 3], .15)
    book('#ad6c2a')

def granny():  # 3: silver bun, round glasses, tea
    skin = '#f1c9aa'; body('#8a6a9a', skin=skin, hold='one'); face(skin, mouth='smile', es=.8); glasses('#782c39')
    shell('#e6ded6', fringe(.4, -.1, 1.02, .0, 2, 0), .11, 26, .018)
    ball(HEAD + Vector((0, .12, 1.12)), (.36, .34, .3), mat('#e6ded6', .6, .05, .35))
    tube([HEAD + Vector((-.4, .0, 1.02)), HEAD + Vector((.42, .05, 1.26))], .028, mat('#bb5c40', .4, 0, 0))
    mug('#83ced1')

def curls():  # 4: cloud of curls and headphones
    skin = '#8a5434'; body('#d99a32', skin=skin); face(skin, eye='#160d0c', blush='#b5452f', mouth='open')
    shell('#2e1a16', fringe(.34, -.35, 1.0, .05, 6), .1)
    import random; rnd = random.Random(5)
    for i in range(210):
        z = 1 - 1.42 * (i + .5) / 210; a = i * 2.39996; h = math.sqrt(1 - z * z)
        d = Vector((math.cos(a) * h, math.sin(a) * h, z))
        if d.y < -.25 and z < .42 + .1 * math.sin(a * 5) and abs(d.x) < .84: continue
        ball(HEAD + Vector((d.x * R.x, d.y * R.y, d.z * R.z)) * 1.16, .17 + rnd.random() * .06, mat('#2e1a16', .65, .05, .5), seg=20)
    tube([HEAD + Vector((math.cos(t) * 1.3, -.05, math.sin(t) * 1.27 + .02)) for t in [i * math.pi / 8 for i in range(9)]], .07, mat('#83ced1', .35, .05, 0, .5))
    for s in (-1, 1): ball(HEAD + Vector((s * 1.2, -.08, -.12)), (.17, .27, .3), mat('#bb5c40', .4, .05, .05, .4))
    book('#782c39')

def scarf():  # 5: headscarf in Aqua Splash
    skin = '#dba57c'; body('#296c97', skin=skin, hold='one'); face(skin, ears=False)
    shell('#83ced1', fringe(.36, -1.2, .82), .12, 9, .018, bump=.3)
    ball(HEAD + Vector((0, .02, -.78)), (.7, .62, .3), mat('#83ced1', .6, .05, .3))
    tube([HEAD + Vector((.5, -.52, -.62)), HEAD + Vector((.05, -.8, -.82)), HEAD + Vector((-.5, -.5, -.74))], .13, mat('#74bfc3', .6, .05, .3))
    ball(HEAD + Vector((.42, -.72, -.58)), .06, mat('#e3a63c', .25, 0, 0, .6))
    closed_book('#e07a5a', (0, -.7, -.02), (.12, -.1, -.08))

def sprout():  # 6: seed sprite with a curled stem
    c = '#8a5a3c'; body(c, skin=c); o = ball(HEAD, R, mat(c, .75, .08, .5), seg=96)
    for v in o.data.vertices:
        if v.co.z > .2: k = (v.co.z - .2) / .8; v.co.x *= 1 - .45 * k ** 1.5; v.co.y *= 1 - .45 * k ** 1.5; v.co.z += .4 * k ** 2
    pts = [HEAD + Vector((0, 0, 1.1)), HEAD + Vector((-.05, 0, 1.4))] + [HEAD + Vector((.12 + math.cos(t) * r, 0, 1.5 + math.sin(t) * r)) for t, r in ((2.6, .25), (1.3, .25), (0, .22), (-1.3, .17), (-2.6, .1))]
    tube(pts, .1, mat('#b0af5f', .6, .1, .2), [1.3, 1, .9, .8, .7, .6, .5])
    for s in (-1, 1):
        stick(s * .33, -.1, (.2, .05, .24), mat('#fff1cf', .35, .1, 0, .3), .0); stick(s * .31, -.12, (.085, .04, .12), mat('#22140f', .12, 0, 0, 1), .05)
        stick(s * .31 - .03, -.06, (.026, .02, .032), mat('#ffffff', .2, 0, 0), .092); stick(s * .6, -.34, (.12, .02, .075), mat('#d9694a', .7, .2, 0), .002)
    tube([on_face(x, -.42 + abs(x) * .35, .004)[0] for x in (-.1, 0, .1)], .016, mat('#3a1d14', .4, .1, 0))
    book('#b0af5f')

def bear():  # 7: bear in a bobble hat
    c, i = '#6d4632', '#c99a72'; body('#e3a63c', skin=c, hold='one'); ball(HEAD, R, mat(c, .8, .05, .6), seg=96)
    stick(0, -.32, (.36, .2, .26), mat(i, .75, .1, .4), -.02); p, _ = on_face(0, -.2, .2); ball(p, (.12, .08, .085), mat('#22140f', .2, 0, 0, .8))
    tube([on_face(0, -.27, .2)[0], on_face(0, -.38, .19)[0]], .014, mat('#22140f', .4, 0, 0))
    for s in (-1, 1):
        ball(HEAD + Vector((s * .8, .05, .62)), (.29, .18, .29), mat(c, .8, .05, .6)); ball(HEAD + Vector((s * .8, -.09, .62)), (.17, .08, .17), mat(i, .8, .1, .4))
        stick(s * .38, -.05, (.08, .045, .11), mat('#22140f', .12, 0, 0, 1), .01); stick(s * .38 - .03, 0, (.024, .02, .03), mat('#ffffff', .2, 0, 0), .055)
        stick(s * .66, -.26, (.12, .02, .08), mat('#d9694a', .7, .2, 0), .004)
    shell('#296c97', above(.52), .16, 40, .022, bump=.3)
    tube([HEAD + Vector((math.sin(t) * .9, math.cos(t) * .8, .47)) for t in [k * math.tau / 12 for k in range(13)]], .13, mat('#fff1dd', .8, .1, .6))
    ball(HEAD + Vector((0, 0, 1.12)), .23, mat('#fff1dd', .85, .1, .9))
    mug('#bb5c40')

def ghost():  # 8: small ghost with a bookmark star
    c = '#f3ece2'; o = ball(HEAD, R, mat(c, .6, .3, .15), seg=128)
    for v in o.data.vertices:  # the lower half falls straight down like a sheet
        if v.co.z < 0:
            a, t = math.atan2(v.co.y, v.co.x), -v.co.z; h = max(1 - max(0, t - .93) * 14, 0) * (1 + .1 * t + .05 * t * math.sin(a * 9))
            v.co = Vector((math.cos(a) * h, math.sin(a) * h, -t * 1.75))
    for s in (-1, 1):
        ball((s * .9, -.3, .22), (.2, .24, .16), mat(c, .6, .3, .15), rot=(0, 0, s * .5))
        stick(s * .33, -.08, (.1, .045, .15), mat('#2a1a1c', .12, 0, 0, 1), .01); stick(s * .33 - .035, -.01, (.03, .02, .036), mat('#ffffff', .2, 0, 0), .056)
        stick(s * .56, -.3, (.14, .02, .09), mat('#f09a83', .7, .3, 0), .1)
    stick(0, -.32, (.055, .03, .07), mat('#782c39', .4, .1, 0), .085)
    closed_book('#782c39', (.02, -1.04, .14), (.1, .1, .06), 1.05); star((.72, -.72, 1.86), .27, '#e3a63c')

def frog():  # 9: child in a frog hat
    skin = '#f6d3b4'; g = '#a3a84e'; body('#e07a5a', skin=skin); face(skin, mouth='cat')
    shell('#c98a3e', fringe(.16, -.3, 1.0, .07, 6), .06, 18, .014)
    shell(g, fringe(.44, -.25, 1.0), .19, bump=.35)
    for s in (-1, 1):
        ball(HEAD + Vector((s * .5, -.2, 1.02)), .3, mat(g, .6, .05, .35)); p = HEAD + Vector((s * .5, -.4, 1.08))
        ball(p, (.2, .13, .2), mat('#fffaf0', .3, .1, 0, .5)); ball(p + Vector((0, -.115, 0)), (.09, .04, .12), mat('#22140f', .12, 0, 0, 1))
    tube([HEAD + Vector((x * R.x * 1.21, -math.sqrt(1 - x * x - .58 ** 2) * R.y * 1.21, .58 * R.z * 1.21 - .06 + x * x * .22)) for x in (-.42, -.2, 0, .2, .42)], .018, mat('#5c6126', .5, 0, 0))
    book('#83ced1')

CAST = [(hood, '#efc98c'), (horn, '#e9c27a'), (crown, '#a9c7b0'), (granny, '#e6a48c'), (curls, '#c5dfe0'),
        (scarf, '#e8b26a'), (sprout, '#83ced1', 1.25), (bear, '#d98a6c'), (ghost, '#4f93b8'), (frog, '#d8a6a0')]

def area(loc, power, size, color):
    bpy.ops.object.light_add(type='AREA', location=loc); o = bpy.context.object
    o.data.energy, o.data.size, o.data.color = power, size, color
    o.rotation_euler = (Vector((0, 0, .9)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

def render(i):
    bpy.ops.wm.read_factory_settings(use_empty=True); mats.clear()
    sc = bpy.context.scene; make, ground, *back = CAST[i]; make()
    # a seamless paper sweep
    me = bpy.data.meshes.new('g'); prof = [(-6, -.42), (1.2, -.42)] + [(1.2 + math.sin(t) * 1.6, 1.18 - math.cos(t) * 1.6) for t in [k * math.pi / 24 for k in range(1, 13)]] + [(2.8, 9)]
    me.from_pydata([(x, y, z) for y, z in prof for x in (-9, 9)], [], [[2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2] for k in range(len(prof) - 1)])
    g = bpy.data.objects.new('g', me); bpy.context.collection.objects.link(g); finish(g, mat(ground, .9, 0, .06))
    area((-3.2, -4, 5), 330, 2.4, (1, .87, .72)); area((4, -3, 2.2), 80, 4, (.92, .95, 1)); area((1.5, 2.2, 4.6), 130, 1.5, (1, .8, .62))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.8, .85, .95, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .38
    bpy.ops.object.camera_add(location=(0, -8.4, 1.75)); cam = bpy.context.object; sc.camera = cam; cam.data.lens = 98 / (back or [1])[0]
    cam.rotation_euler = (Vector((0, 0, 1.06 + .22 * len(back))) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.engine = 'CYCLES'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5
    sc.render.resolution_x = sc.render.resolution_y = SIZE
    sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = f'/tmp/characters/{i}.png'
    bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    for i in [int(a) for a in sys.argv[1:]] or range(len(CAST)): render(i)
    if not sys.argv[1:]:
        from PIL import Image
        os.makedirs(OUT, exist_ok=True)
        for i in range(len(CAST)): Image.open(f'/tmp/characters/{i}.png').convert('RGB').resize((320, 320), Image.LANCZOS).save(f'{OUT}/{i}.webp', quality=86)
