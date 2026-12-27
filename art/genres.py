"""Sculpts and renders GReads' 42 profile characters: a girl, a guy and a creature for each of 14 genres.

    pip install bpy pillow && python art/genres.py [scifi_girl ...]

The body, faces, books and lighting come from characters.py. Set SIZE and SAMPLES for quicker drafts.
chewy.ttf (Apache License 2.0, by Sideshow) letters the POW! character.
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, bmesh, characters as C
from mathutils import Vector
from characters import mat, ball, tube, box, body, face, shell, fringe, above, ease, stick, on_face, star, closed_book, glasses, flower, HEAD, R
V = Vector; F = math.pi / 2
INK, CREAM, GOLD, WINE, RED, BLUE, AQUA, OLIVE = '#22140f', '#fff1dd', '#e3a63c', '#782c39', '#bb4a34', '#296c97', '#83ced1', '#b0af5f'
def H(x, y, z): return HEAD + V((x, y, z))

# ---------------------------------------------------------------- shapes
def add(verts, faces, m, name='m'):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces)
    b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return C.finish(o, m)

def plate(pts, d, m, loc=(0, 0, 0), rot=(F, 0, 0), vox=.02, it=8):
    n = len(pts)
    o = add([(x, y, -d / 2) for x, y in pts] + [(x, y, d / 2) for x, y in pts],
            [list(range(n))[::-1], list(range(n, 2 * n))] + [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)], m)
    o.location, o.rotation_euler = loc, rot
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = vox; r.use_smooth_shade = True
    s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = it
    return o

def lathe(prof, color, z=.42, y=.05, sy=.92, tilt=-.12, bend=0, warp=None, closed=False, rough=.75, bump=.2, x=0, roll=0, base=None):
    n = 72; vs = []; k = len(prof)
    for r, h in prof:
        for i in range(n):
            a = i * math.tau / n; rr, hh = warp(a, max(r, .001), h) if warp else (max(r, .001), h)
            vs.append((math.sin(a) * rr + bend * max(0, h) ** 2, -math.cos(a) * rr * sy, hh))
    fs = [[j * n + i, j * n + (i + 1) % n, ((j + 1) % k) * n + (i + 1) % n, ((j + 1) % k) * n + i] for j in range(k if closed else k - 1) for i in range(n)]
    o = add(vs, fs, mat(color, rough, .05, bump)); o.location = (base or HEAD) + V((x, y, z)); o.rotation_euler = (tilt, roll, 0)
    s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 2; return o

def hat(crown, color, band=None, brim=1.2, bz=.02, **k):
    """crown: profile from the top centre down to the head; the brim is added below it."""
    lathe(crown + [(crown[-1][0] + .03, .03), (brim, bz), (brim + .03, bz - .035), (brim - .02, bz - .07), (.8, -.07), (0, -.07)], color, **k)
    if band:
        r = crown[-1][0]; k.pop('warp', 0); lathe([(r - .06, .05), (r + .035, .05), (r + .02, .19), (r - .08, .19)], band, closed=True, **k)

def ring(z, rx, ry, r, color, y=0, **k): return tube([(math.sin(t) * rx, y + math.cos(t) * ry, z) for t in [i * math.tau / 16 for i in range(17)]], r, mat(color, .6, .05, .2))

def collar(color, r0, r1, z0, z1, gap=.7, th=.06, sy=.8):
    n = 40; vs = []
    for j in range(5):
        t = j / 4
        for i in range(n + 1):
            a = gap + (math.tau - 2 * gap) * i / n; r = r0 + (r1 - r0) * t; vs.append((math.sin(a) * r, -math.cos(a) * r * sy + .04, z0 + (z1 - z0) * t))
    o = add(vs, [[j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i] for j in range(4) for i in range(n)], mat(color, .7, .05, .15))
    s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = th; b = o.modifiers.new('b', 'BEVEL'); b.width = th * .4; b.segments = 3; return o

def cape(color, w=.98): plate([(-.45, .5), (.45, .5), (w, -.42), (-w, -.42)], .12, mat(color, .7, .05, .2), (0, .42, 0))

# ---------------------------------------------------------------- clothes
def by(x, z): return .04 - .4 * math.sqrt(max(0, 1 - (x / .52) ** 2 - ((z - .02) / .56) ** 2))
def shirt(color, w=.19): ball((0, -.29, .16), (w, .12, .36), mat(color, .75, .08, .1))
def lapels(color, w=.25, low=-.12, r=.055):
    for s in (-1, 1): tube([(s * w, by(w, .4) - .02, .4), (s * w * .8, by(w * .8, .15) - .05, .15), (s * .02, by(0, low) - .05, low)], r, mat(color, .7, .05, .2))
def buttons(color, zs=(-.02, -.18, -.32), x=0):
    for z in zs: ball((x, by(x, z) - .02, z), (.04, .025, .04), mat(color, .3, 0, 0, .5), seg=20)
def zipper(color='#e8e2d4'): tube([(0, by(0, z) - .02, z) for z in (.4, .2, 0, -.2, -.38)], .022, mat(color, .4, 0, 0, .4))
def bow(color, z=.3, y=-.42, s=1):
    for k in (-1, 1): ball((k * .12 * s, y, z), (.12 * s, .06, .085 * s), mat(color, .6, .1, .1), (0, k * .25, 0))
    ball((0, y - .03, z), .05 * s, mat(color, .6, .1, .1))
def tie(color): plate([(-.05, .36), (.05, .36), (.09, -.12), (0, -.24), (-.09, -.12)], .06, mat(color, .6, .05, .1), (0, -.43, 0), vox=.012, it=3)
def turtleneck(color): ring(.36, .36, .33, .12, color, .02)
def scarf(color, end=True):
    ring(.36, .45, .42, .13, color, -.02)
    if end: tube([(.2, -.42, .32), (.24, -.5, .1), (.22, -.48, -.14)], .1, mat(color, .7, .05, .3), [1, .95, .9])
def pearls(z=.3):
    for i in range(11): t = -1.1 + i * .22; ball((math.sin(t) * .4, -.08 - math.cos(t) * .34, z - .12 * math.cos(t)), .045, mat('#fffaf0', .25, .2, 0, .6), seg=16)

def skirt(color, trim, r0=.46, r1=.82, tiers=3, folds=14, z0=.06, z1=-.42):
    # stacked ruffles that flare out, each edged with trim
    O = V((0, 0, 0))
    for t in range(tiers):
        a, b = r0 + (r1 - r0) * t / tiers, r0 + (r1 - r0) * (t + 1) / tiers; h0, h1 = z0 + (z1 - z0) * t / tiers, z0 + (z1 - z0) * (t + 1) / tiers
        w = lambda an, r, h, b=b: (r * (1 + (.045 * math.sin(an * folds) if r > b - .03 else 0)), h)
        k = dict(y=.02, sy=.8, tilt=0, base=O, warp=w)
        lathe([(0, h0 + .06), (a - .06, h0 + .06), (a + .02, h0), (b, h1 + .02), (b + .02, h1 - .02), (b - .06, h1 - .02), (0, h1 - .02)], color, z=0, **k)
        lathe([(b - .02, h1 + .035), (b + .035, h1 + .03), (b + .045, h1 - .025), (b - .02, h1 - .03)], trim, z=0, closed=True, **k)
def puffs(color, cuff, r=.2):
    for k in (-1, 1): ball((k * .47, -.06, .2), (r, r * .95, r * .9), mat(color, .65, .08, .25)); ball((k * .56, -.26, .1), (.14, .13, .12), mat(cuff, .8, .1, .2))

# ---------------------------------------------------------------- props: a book in one hand, something from the genre in the other
def tome(color): closed_book(color, (-.62, -.74, .14), (.12, -.12, .14), .7)
def heartpts(s): return [(s * math.sin(t) ** 3, s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16) for t in [i * math.tau / 80 for i in range(80)]]
def mug(color): C.mug(color, (.55, -.74, .12))
def planet(c='#e07a5a', ring_c=GOLD):
    ball((.62, -.74, .3), .17, mat(c, .6, .1, .2)); o = tube([(math.cos(t) * .28, math.sin(t) * .28, 0) for t in [i * math.tau / 16 for i in range(17)]], .025, mat(ring_c, .4, .05, 0, .4)); o.location = (.62, -.74, .3); o.rotation_euler = (.35, .35, 0)
def lens():
    p = V((.68, -.8, .36)); tube([p + V((math.cos(t) * .2, 0, math.sin(t) * .2)) for t in [i * math.tau / 16 for i in range(17)]], .035, mat(GOLD, .3, 0, 0, .6))
    ball(p, (.19, .015, .19), mat('#cdeef0', .08, 0, 0, 1)); tube([(.62, -.76, .16), (.52, -.72, -.1)], .045, mat('#6d3a22', .5, .05, .1))
def quill(color='#fffaf0', x=.6, y=-.76, z=.0, rot=.35):
    old = set(bpy.data.objects)
    plate([(0, .12), (.1, .3), (.13, .55), (.08, .76), (0, .88), (-.07, .74), (-.1, .5), (-.07, .28)], .05, mat(color, .7, .15, .15), vox=.014, it=4); tube([(0, -.03, -.12), (0, -.03, .3), (0, -.03, .8)], .016, mat(GOLD, .4, 0, 0))
    e = bpy.data.objects.new('e', None); bpy.context.collection.objects.link(e)
    for o in set(bpy.data.objects) - old - {e}: o.parent = e
    e.location, e.rotation_euler, e.scale = (x, y, z), (0, rot, 0), (.85,) * 3
def wand():
    tube([(.54, -.74, -.14), (.7, -.78, .34)], .032, mat('#6d3a22', .5, .05, .2)); star((.73, -.8, .46), .17, GOLD)
def candle():
    ball((.56, -.74, .02), (.2, .16, .04), mat(GOLD, .3, 0, 0, .5)); tube([(.56, -.74, .05), (.56, -.74, .3)], .07, mat(CREAM, .5, .3, .1)); ball((.56, -.76, .45), (.05, .045, .1), mat('#f6b23c', .4, .4, 0))
def rose(c='#c23b4b', x=.6, z=.4):
    tube([(x - .04, -.72, -.16), (x, -.76, z)], .025, mat('#5d7a3a', .6, .05, 0))
    ball((x, -.78, z), (.13, .12, .13), mat(c, .6, .15, .1))
    for i in range(6): t = i * math.tau / 6; ball((x + math.cos(t) * .1, -.8, z + math.sin(t) * .1), (.09, .07, .09), mat(c, .6, .15, .1), seg=20)
    ball((x, -.88, z), (.055, .04, .055), mat('#8f2434', .6, .1, 0), seg=16); ball((x + .1, -.74, z - .22), (.1, .03, .05), mat('#5d7a3a', .6, .05, 0), (0, -.5, 0))
def globe():
    ball((.6, -.74, .3), .2, mat(BLUE, .4, .05, .05, .3))
    for p, s in (((.54, -.92, .36), (.09, .03, .07)), ((.68, -.9, .24), (.06, .04, .08)), ((.55, -.91, .2), (.05, .03, .04))): ball(p, s, mat(OLIVE, .7, .05, .1), seg=20)
    tube([(.6 + math.cos(t) * .25, -.74, .3 + math.sin(t) * .25) for t in [1.2, .6, 0, -.6, -1.2, -1.6]], .022, mat(GOLD, .3, 0, 0, .5)); ball((.6, -.74, .03), (.13, .1, .035), mat(GOLD, .3, 0, 0, .5))
def watch(x=.6, z=.24):
    ball((x, -.76, z), (.17, .05, .17), mat(GOLD, .25, 0, 0, .7)); ball((x, -.8, z), (.13, .025, .13), mat('#fffaf0', .4, .05, 0)); ball((x, -.76, z + .2), .04, mat(GOLD, .25, 0, 0, .7))
    tube([(x, -.84, z + .09), (x, -.84, z), (x + .06, -.84, z)], .013, mat(INK, .4, 0, 0)); tube([(x, -.74, z + .22), (x - .16, -.66, z + .1), (.2, -.5, .06)], .014, mat(GOLD, .25, 0, 0, .7))
def phone(): box((.62, -.78, .2), (.24, .05, .42), mat('#3a3a52', .3, 0, 0, .5), (.1, .12, 0), .035); box((.62, -.81, .21), (.19, .02, .34), mat('#f3a6b4', .3, .05, 0, .5), (.1, .12, 0), .02)
def flask():
    k = dict(z=.12, y=-.8, x=.62, sy=1, tilt=0, base=V((0, 0, 0)), bump=0)
    lathe([(0, .14), (.12, .14), (.23, -.14), (.2, -.2), (0, -.2)], '#e07a5a', rough=.15, **k); lathe([(0, .46), (.1, .46), (.1, .42), (.065, .4), (.065, .26), (.125, .13), (0, .13)], '#eefaf8', rough=.15, **k)
    for x, z in ((.58, .1), (.67, .02), (.6, -.04)): ball((x, -1.0 + (.1 - z) * -.2, z), .026, mat('#ffd9c4', .3, .1, 0), seg=16)
def pumpkin(x=.6, y=-.9, z=.12, s=1):
    for i in range(8): t = i * math.tau / 8; ball((x + math.cos(t) * .1 * s, y + math.sin(t) * .1 * s, z), (.13 * s, .13 * s, .17 * s), mat('#e2812e', .6, .1, .1), seg=24)
    tube([(x, y, z + .14 * s), (x + .03, y, z + .25 * s)], .03 * s, mat('#5d7a3a', .6, 0, 0))
    for k in (-1, 1): plate([(-.045 * s, -.03 * s), (.045 * s, -.03 * s), (0, .05 * s)], .05, mat(INK, .5, 0, 0), (x + k * .08 * s, y - .235 * s, z + .04 * s), vox=.007, it=1)
    tube([(x - .1 * s, y - .215 * s, z - .05 * s), (x, y - .25 * s, z - .09 * s), (x + .1 * s, y - .215 * s, z - .05 * s)], .016 * s, mat(INK, .5, 0, 0))

# ---------------------------------------------------------------- faces, hair, hats
def under(f, top=.5): return lambda a, z: f(a, z) * (1 - ease((z - top) / .08))   # hair that stops below a hat
def lashes(ez=-.13, ex=.36):
    for s in (-1, 1):
        for a, b in ((.075, .1), (.1, .05)): tube([on_face(s * (ex + a - .015), ez + b - .01, .02)[0], on_face(s * (ex + a + .055), ez + b + .045, .035)[0]], .014, mat('#2a1a1c', .4, 0, 0))
def brows(c, z=.09, tilt=.02):
    for s in (-1, 1): tube([on_face(s * (.36 + d), z + (.03 if d == 0 else 0) + d * s * 0 + tilt * d * 8, .02)[0] for d in (-.09, 0, .09)], .024, mat(c, .7, .05, .1))
def beard(c, low=-.56, stache=True, grooves=16):
    shell(c, lambda a, z: ease((low + .34 * ease((abs(a) - .72) / .3) - z) / .1) * ease((1.75 - abs(a)) / .15), .1, grooves, .02)
    if stache: moustache(c)
def moustache(c, z=-.3, w=.13):
    for s in (-1, 1): stick(s * .1, z, (w, .06, .05), mat(c, .7, .05, .2), .03).rotation_euler.rotate_axis('Y', s * .25)
def locks(c, side=.8, low=-1.0, r=.24):
    for s in (-1, 1): tube([H(s * side, .1, -.1), H(s * (side + .1), 0, -.6), H(s * (side - .02), -.1, low)], r, mat(c, .6, .05, .25), [1, 1, .5])
def braids(c, tip):
    for s in (-1, 1):
        for i in range(5): ball(H(s * (.86 - .02 * i), -.25 - .06 * i, -.28 - i * .17), (.15 - .012 * i, .14, .12), mat(c, .6, .05, .3), seg=24)
        ball(H(s * .78, -.52, -1.1), .07, mat(tip, .5, .1, 0)); ball(H(s * .78, -.52, -1.2), (.08, .07, .11), mat(c, .6, .05, .3))
def curls(c, n=150, keep=.4, r=.2):
    for i in range(n):
        z = 1 - 1.15 * (i + .5) / n; a = i * 2.39996; h = math.sqrt(1 - z * z); d = V((math.cos(a) * h, math.sin(a) * h, z))
        if d.y < -.2 and z < keep and abs(d.x) < .88: continue
        ball(H(d.x * R.x * 1.08, d.y * R.y * 1.08, d.z * R.z * 1.08), r * (.9 + .25 * ((i * 7) % 5) / 5), mat(c, .65, .05, .4), seg=16)
def cap(c, edge=.42, thick=.15, grooves=0): shell(c, above(edge), thick, grooves, .02, bump=.25)
def bill(c, z=.42, out=1.0): ball(H(0, -.82, z), (.52, .42 * out, .05), mat(c, .65, .05, .2), (.12, 0, 0))
def beanie(c, cuff):
    cap(c, .46, .15, 36); tube([H(math.sin(t) * 1.0, math.cos(t) * .9, .4) for t in [k * math.tau / 16 for k in range(17)]], .11, mat(cuff, .8, .05, .4))
def beret(c): ball(H(.12, .05, .72), (1.0, .88, .3), mat(c, .8, .05, .35), (-.12, .22, 0), 64); ball(H(.2, .05, 1.05), .06, mat(c, .8, .05, .3))
def deerstalker(c, c2):
    cap(c, .4, .17); bill(c2); 
    for s in (-1, 1): ball(H(s * .46, -.12, .86), (.4, .3, .13), mat(c2, .75, .05, .3), (0, s * .45, 0))
    bow(c2, 2.2, -.2, .9)
    for x in (-.5, 0, .5): tube([on_face(x * k, z, .165)[0] for z, k in ((.42, 1.0), (.55, .92), (.7, .7))], .014, mat(c2, .7, 0, 0))
def fedora(c, band): hat([(0, .5), (.25, .56), (.55, .58), (.7, .42), (.84, .04)], c, band, 1.28, warp=lambda a, r, h: (r, h + (.1 * math.sin(a) ** 2 if r > 1 else 0)))
def ears_pt(c, inner, x=.55, z=.72, s=1, y=.0):
    for k in (-1, 1):
        pts = [(-.26 * s, -.2), (.26 * s, -.2), (.05 * s, .42 * s), (-.05 * s, .42 * s)]
        plate(pts, .2, mat(c, .8, .05, .4), H(k * x, y, z), (F, k * .32, 0)); plate([(a * .55, b * .62) for a, b in pts], .1, mat(inner, .8, .1, .2), H(k * x, y - .1, z), (F, k * .32, 0), it=5)
def eyes(z=-.05, x=.38, s=1, c=INK, blush='#d9694a', white=None):
    for k in (-1, 1):
        if white: stick(k * x, z, (.2 * s, .06, .22 * s), mat(white, .35, .1, 0, .3), 0)
        o = .05 if white else .01
        stick(k * x, z, (.085 * s, .045, .12 * s), mat(c, .12, 0, 0, 1), o); stick(k * x - .03, z + .05 * s, (.025, .02, .032), mat('#ffffff', .2, 0, 0), o + .045)
        if blush: stick(k * (x + .28), z - .21, (.12, .02, .08), mat(blush, .7, .2, 0), .004)
def head(c, bump=.4, rough=.75): return ball(HEAD, R, mat(c, rough, .08, bump), seg=96)
def muzzle(c, nose=INK, z=-.34, w=.38, out=.22, nz=-.2):
    stick(0, z, (w, out, .27), mat(c, .75, .1, .3), -.02); p, _ = on_face(0, nz, out - .01); ball(p, (.12, .08, .085), mat(nose, .2, 0, 0, .8))
    tube([on_face(0, nz - .07, out)[0], on_face(0, z - .05, out - .01)[0]], .014, mat(INK, .4, 0, 0))
    for s in (-1, 1): tube([on_face(s * a, z - .05 - b, out - .012 - a * .22)[0] for a, b in ((0, 0), (.07, .04), (.14, .02))], .014, mat(INK, .4, 0, 0))

# ================================================================ the cast
def scifi_girl():
    s = '#c98a5e'; body('#e9edf0', AQUA, s); face(s, blush='#c9553f'); lashes()
    shell('#6a5a9a', fringe(.24, -.2, .95, .05, 5), .12, 18, .02)
    for k in (-1, 1): ball(H(k * .62, .05, .82), .34, mat('#6a5a9a', .6, .05, .35)); ring(0, .2, .2, .04, AQUA).location = H(k * .54, .02, .62)
    ring(.34, .42, .38, .09, '#e07a5a', .02); suit('#e07a5a'); tome(BLUE); planet()
def suit(c):
    box((0, -.4, .08), (.3, .1, .22), mat('#d5dde2', .5, .05, .05), bevel=.03)
    for x, k in ((-.08, RED), (0, GOLD), (.08, AQUA)): ball((x, -.46, .12), .03, mat(k, .3, .1, 0, .5), seg=16)
    tube([(-.09, -.46, .03), (.09, -.46, .03)], .016, mat(c, .4, 0, 0))
def scifi_guy():
    s = '#f1c9aa'; body('#f2f2ee', '#f2f2ee', s); face(s, mouth='open', ears=False); shell('#6d3a22', fringe(.3, -.1, .8, .06, 4), .05, 14, .012); brows('#6d3a22')
    shell('#f4f2ec', fringe(.5, -1.2, .9), .2, bump=.1); r = [H(math.sin(t) * .82, -.92 + .32 * abs(math.sin(t)) ** 2, .02 + math.cos(t) * .62) for t in [i * math.tau / 20 for i in range(21)]]
    tube(r, .055, mat('#e07a5a', .4, .05, 0, .4))
    for k in (-1, 1): ball(H(k * 1.16, 0, -.05), (.12, .24, .24), mat('#e07a5a', .4, .05, .05, .4))
    tube([H(.75, .1, .8), H(.85, .1, 1.15)], .03, mat('#c9ced2', .3, 0, 0, .5)); ball(H(.86, .1, 1.2), .08, mat(RED, .3, .1, 0, .6)); suit(BLUE); tome('#e07a5a'); planet(AQUA, '#f4e3cf')
def scifi_alien():
    c = '#9cc46a'; body('#6a5a9a', skin=c); o = head(c, .15, .5)
    for v in o.data.vertices:
        if v.co.z < 0: k = 1 - .4 * (-v.co.z) ** 1.3; v.co.x *= k; v.co.y *= k
    for k in (-1, 1):
        stick(k * .36, -.02, (.25, .07, .31), mat('#1d1a2e', .1, 0, 0, 1), -.01).rotation_euler.rotate_axis('Y', k * -.45); stick(k * .36 - .07, .1, (.06, .03, .08), mat('#ffffff', .2, 0, 0), .06)
        tube([H(k * .35, 0, .78), H(k * .42, 0, 1.05), H(k * .55, -.05, 1.2)], .045, mat(c, .5, .1, .1)); ball(H(k * .56, -.05, 1.24), .11, mat('#e07a5a', .4, .2, 0, .4))
    tube([on_face(x, -.52 + abs(x) * .4, -.06)[0] for x in (-.1, 0, .1)], .016, mat('#3c4f26', .4, 0, 0)); ring(.34, .42, .38, .09, AQUA, .02); suit(AQUA); tome(GOLD); planet()

def fantasy_girl():  # elf
    s = '#f6d3b4'; body('#5d7a4a', '#7d9a5e', s); face(s, ears=False); lashes(); shell('#e6bd62', fringe(.36, -1.1, .92, .0), .11, 20, .02); braids('#e6bd62', '#5d7a4a')
    for k in (-1, 1): plate([(-.12, -.16), (.1, -.14), (.42, .3), (.36, .34), (-.1, .16)] if k > 0 else [(.12, -.16), (-.1, -.14), (-.42, .3), (-.36, .34), (.1, .16)], .12, mat(s, .5, .22, .1), H(k * 1.05, -.2, -.08))
    tube([on_face(x, .5 - x * x * .25, .13)[0] for x in (-.7, -.45, -.2, 0, .2, .45, .7)], .028, mat(GOLD, .25, 0, 0, .6)); p, _ = on_face(0, .45, .15); ball(p, (.07, .05, .09), mat(AQUA, .1, .1, 0, 1))
    cape('#4c6a43'); ball((0, -.42, .28), (.08, .05, .08), mat(GOLD, .3, 0, 0, .6)); tome(WINE); wand()
def fantasy_guy():  # wizard
    s = '#e9b088'; body('#4a4f93', '#5a60a8', s); face(s, ears=False); shell('#efe9df', under(fringe(.3, -.9, 1.0), .45), .1, 20, .02); beard('#efe9df', -.5); brows('#efe9df')
    tube([H(0, -.6, -.62), H(0, -.62, -.95), H(.04, -.6, -1.2)], .34, mat('#efe9df', .7, .05, .5), [1.2, .8, .15])
    hat([(0, 1.22), (.07, 1.12), (.3, .74), (.6, .42), (.78, .24), (.9, .04)], '#4a4f93', GOLD, 1.3, z=.42, bend=.22)
    for x, z, r in ((-.3, .72, .1), (.22, .95, .08), (.3, .72, .07)): p = H(x + .22 * (z - .4) ** 2, -.8 * (1.02 - (z - .42) * .95) + .02, z + .06); star(p, r * 1.5, GOLD).rotation_euler = (-.6, 0, 0)
    tome('#782c39'); wand()
def fantasy_dragon():
    c, b = '#4fa08f', '#f4dfae'; body(c, skin=c); ball((0, -.1, 0), (.36, .3, .46), mat(b, .7, .1, .2)); head(c, .35)
    stick(0, -.36, (.46, .3, .27), mat('#65b5a2', .7, .08, .3), -.02); eyes(.06, .42, 1.05, white='#fff6d8')
    for k in (-1, 1):
        p, _ = on_face(k * .15, -.24, .26); ball(p, .04, mat('#25564c', .5, 0, 0)); tube([H(k * .42, .1, .72), H(k * .6, .15, 1.0), H(k * .58, .1, 1.25)], .13, mat(b, .5, .1, .15), [1, .7, .15])
        plate([(0, -.12), (.46 * k, .22), (.36 * k, .02), (.42 * k, -.12), (.26 * k, -.16), (.2 * k, -.3)][::k], .1, mat('#e07a5a', .6, .1, .1), H(k * .9, .05, .05))
        plate([(0, 0), (.3 * k, .5), (.95 * k, .62), (.8 * k, .3), (.86 * k, .05), (.55 * k, .08), (.45 * k, -.16)][::k], .08, mat('#e07a5a', .6, .1, .1), (k * .4, .4, .02)); p, _ = on_face(k * .22, -.55, .16); tube([p, p + V((0, -.02, -.08))], .035, mat('#fffaf0', .4, .1, 0), [1, .2])
    for i in range(4): t = -.35 + i * .42; tube([H(0, math.sin(t) * .8, math.cos(t) * .8), H(0, math.sin(t) * 1.12, math.cos(t) * 1.14)], .12, mat('#e07a5a', .6, .1, .1), [1, .15])
    tube([on_face(x, -.47 + abs(x) * .22, .27 - abs(x) * .5)[0] for x in (-.26, -.13, 0, .13, .26)], .015, mat('#25564c', .4, 0, 0)); tome(BLUE)
    for x, z, r in ((.6, .1, .1), (.72, .06, .08), (.5, .04, .08)): ball((x, -.76, z), (r, r, .03), mat(GOLD, .25, 0, 0, .7), seg=24)

def poetry_girl():
    s = '#dba57c'; body('#b79ac4', '#cdb6d6', s); face(s); lashes(); shell('#4a2a20', fringe(.3, -1.1, .9, .04, 4), .13, 12, .03); locks('#4a2a20', .78, -1.05, .27)
    for x, z, c in ((-.62, .5, '#f4e3cf'), (-.42, .66, '#e9a9b8'), (-.76, .3, '#e9a9b8')): flower(on_face(x, z, .2)[0], c, .14)
    collar('#fff1dd', .3, .5, .3, .24, .3, .06); bow('#8a6a9a', .26, -.46, .9); tome('#e9a9b8'); quill()
def poetry_guy():
    s = '#8a5434'; body('#fff1dd', skin=s); face(s, blush='#b5452f', mouth='smile'); shell('#2e1a16', fringe(.36, -.1, 1.02), .06); curls('#2e1a16', 130, .42, .17); brows('#2e1a16')
    for i in range(12):
        t = -1.3 + i * .236
        if abs(t) < .1: continue
        d = V((math.sin(t) * .88, -math.cos(t) * .84, .5)).normalized(); ball(H(d.x * R.x * 1.3, d.y * R.y * 1.3, d.z * R.z * 1.3), (.13, .05, .065), mat('#8f9a4a', .5, .05, .1), (0, -.7 if t > 0 else .7, t), 20)
    lapels('#6b4a7a'); 
    for i, z in enumerate((.3, .18, .06)): ball((0, -.42, z), (.16 - .03 * i, .06, .075), mat('#fffaf0', .8, .1, .2))
    tome('#6b4a7a'); quill('#83ced1')
def poetry_raven():
    c = '#2d3148'; body(c, skin=c); ball((0, -.08, 0), (.36, .3, .46), mat('#454b6b', .7, .05, .6)); head(c, .5); eyes(0, .4, 1, white='#f4e9c8', blush='#e07a5a')
    tube([on_face(0, -.24, -.08)[0], on_face(0, -.27, .2)[0], on_face(0, -.38, .46)[0]], .2, mat(GOLD, .4, .05, .1, .3), [1, .75, .12])
    for x, a in ((-.14, -.3), (0, .05), (.13, .35)): tube([H(x, 0, .8), H(x + a * .5, .05, 1.08), H(x + a * 1.1, .1, 1.2)], .1, mat(c, .6, .05, .3), [1, .7, .15])
    for k in (-1, 1): plate([(0, .3), (.3 * k, .15), (.42 * k, -.3), (.2 * k, -.22), (.08 * k, -.34)][::k], .14, mat(c, .6, .05, .4), (k * .42, .05, .0))
    bow(WINE, .28, -.44, 1.1); tome(WINE); quill()

def mystery_girl():
    s = '#f1c9aa'; body('#c79a5f', skin=s); face(s); lashes(); shell('#8a3324', under(fringe(.2, -.5, .92, .0, 3, .1)), .14, 14, .02); fedora('#7a5a3c', WINE)
    collar('#c79a5f', .36, .6, .28, .5, .55); shirt(WINE, .13); lapels('#b3864d'); ring(-.18, .53, .41, .045, '#7a5a3c', .04); tome(BLUE); lens()
def mystery_guy():
    s = '#c98a5e'; body('#5c5a4a', skin=s); face(s, blush='#c9553f', mouth='none'); shell('#2b1a1e', fringe(.3, -.15, 1.02), .08, 14, .015); moustache('#2b1a1e', -.32, .16)
    deerstalker('#a98455', '#7a5636'); collar('#5c5a4a', .34, .55, .28, .44, .5); shirt(CREAM, .14); tie(RED); lapels('#4b493b'); tome(WINE); lens()
def mystery_hound():
    c, i = '#b97b45', '#f2dcb8'; body('#7a5636', skin=c); head(c, .4); stick(0, .1, (.16, .05, .5), mat(i, .8, .1, .3), .0); muzzle(i, w=.42); eyes(.0, .4)
    for k in (-1, 1): tube([H(k * .82, -.05, .3), H(k * 1.12, -.12, -.1), H(k * 1.08, -.18, -.62)], .27, mat('#7a4524', .8, .05, .4), [.6, .9, 1]); 
    deerstalker('#8b8a5a', '#66663f'); collar('#a98455', .36, .56, .28, .42, .5); lapels('#a98455'); tome(BLUE); lens()

def horror_girl():
    s = '#efe0d6'; body('#2b2430', skin=s); face(s, blush='#c98aa0'); lashes(); shell('#241a22', fringe(.44, -1.2, .82, 0), .12, 22, .02); locks('#241a22', .8, -1.12, .27)
    for k in (-1, 1): tube([on_face(k * .12, .78, .13)[0], on_face(k * .5, .6, .15)[0], on_face(k * .82, .1, .16)[0], H(k * .94, -.24, -.5), H(k * .86, -.34, -.9)], .05, mat('#f3ece6', .6, .05, .2), [.4, 1, 1, 1, .5])
    collar('#fffaf0', .32, .5, .32, .24, .25); ball((0, -.44, .24), (.07, .04, .09), mat('#a02335', .15, .1, 0, 1)); tome('#a02335'); candle()
def horror_guy():
    s = '#e6dcd8'; body('#2b2430', skin=s); face(s, blush='#c98aa0'); brows('#1f171c', .1, -.03)
    shell('#1f171c', lambda a, z: ease((z - .42 + .34 * max(0, 1 - abs(a) / .34)) / .07) if abs(a) < .95 else ease((z + .15) / .08), .1, 24, .014, rough=.35)
    for k in (-1, 1): p, _ = on_face(k * .065, -.4, .012); tube([p, p + V((0, -.01, -.085))], .024, mat('#ffffff', .3, .1, 0), [1, .2])
    collar('#a02335', .4, 1.12, .2, .82, .95, .05); collar('#1f171c', .46, 1.2, .18, .84, 1.0, .05); cape('#1f171c'); shirt('#fffaf0', .16); bow('#a02335', .28, -.44, .9); lapels('#1f171c'); tome('#1f171c'); mug('#a02335')
def horror_ghost():
    C.star = lambda *a: None; keep = C.closed_book; C.closed_book = lambda *a, **k: None; C.ghost(); C.closed_book = keep; C.star = star
    closed_book('#6a5a9a', (-.62, -1.02, .2), (.12, -.12, .1), .72); pumpkin(.55, -1.05, .2, 1.3)

def memoir_girl():
    s = '#8a5434'; body('#d99a5a', skin=s); face(s, blush='#b5452f'); lashes(); shell('#3a221c', fringe(.36, -.1, 1.02, .0), .1, 24, .016); ball(H(0, .1, 1.02), (.42, .4, .34), mat('#3a221c', .6, .05, .35)); glasses('#e3a63c')
    tube([H(-.52, 0, .92), H(.5, 0, 1.18)], .035, mat(GOLD, .5, 0, 0)); tube([H(.5, 0, 1.18), H(.58, 0, 1.2)], .035, mat('#e9a9b8', .5, 0, 0)); shirt(CREAM, .15); lapels('#b97a40'); buttons(CREAM, (-.2, -.32)); tome(WINE); mug(AQUA)
def memoir_guy():
    s = '#f1c9aa'; body('#5f7d8c', skin=s); face(s); shell('#a9a29a', fringe(.34, -.1, 1.0, .0, 3, .14), .12, 16, .02); beard('#a9a29a'); brows('#8f8880'); glasses('#5a3a2a', r=.19)
    shirt(CREAM, .15); lapels('#4d6875'); buttons('#5a3a2a', (-.2, -.32)); tome('#ad6c2a'); quill()
def memoir_typewriter():
    c = '#e07a5a'; box((0, .1, .5), (1.75, 1.1, .95), mat(c, .5, .05, .15, .3), bevel=.2); box((0, -.52, .02), (1.75, .7, .3), mat('#c9603f', .5, .05, .15, .3), (.32, 0, 0), .11)
    for r in range(3):
        for i in range(8 - r): x = (i - (7 - r) / 2) * .19; ball((x, -.42 - r * .16, .26 - r * .055), (.07, .07, .05), mat(CREAM, .4, .1, 0, .3), seg=20)
    tube([(-1.05, .2, 1.05), (1.05, .2, 1.05)], .14, mat('#4a3a3e', .4, 0, .05, .3)); box((0, .16, 1.62), (1.15, .05, 1.1), mat('#fffaf0', .8, .1, .1), (-.1, 0, 0), .025)
    for i, w in enumerate((.8, .8, .8, .45)): tube([(-.4, .08 - .015 * i, 1.98 - i * .17), (-.4 + w, .08 - .015 * i, 1.98 - i * .17)], .022, mat('#8a6a5a', .6, 0, 0))
    flat(-.47, .62, .3); 
    for k in (-1, 1): ball((k * 1.08, .2, 1.05), (.07, .18, .18), mat(GOLD, .3, 0, 0, .5))
    for k in (-1, 1): tube([(k * .86, 0, .42), (k * 1.12, -.2, .3), (k * 1.02, -.45, .5)], .085, mat(c, .5, .05, .15, .3)); ball((k * 1.02, -.5, .53), .12, mat(c, .5, .05, .15, .3))
def flat(y, z, ex=.3, s=1, mouth='#6e2430', blush='#f6a58f'):
    """A face on a flat front."""
    for k in (-1, 1):
        ball((k * ex, y, z), (.09 * s, .04, .13 * s), mat('#2a1a1c', .12, 0, 0, 1)); ball((k * ex - .03, y - .035, z + .05 * s), (.028, .02, .035), mat('#ffffff', .2, 0, 0)); ball((k * (ex + .23 * s), y + .01, z - .13), (.11 * s, .03, .07 * s), mat(blush, .7, .3, 0))
    tube([(x, y - .02, z - .15 * s + abs(x) * .5) for x in (-.1 * s, -.05 * s, 0, .05 * s, .1 * s)], .018, mat(mouth, .4, .1, 0))

def thriller_girl():
    s = '#f1c9aa'; body('#2f3138', skin=s); face(s, blush='#e07a6a'); lashes(); shell('#1f1a20', fringe(.2, -.62, .86, .0), .14, 26, .012, rough=.4); 
    collar('#2f3138', .38, .7, .26, .56, .6); shirt('#b3283a', .14); lapels('#3f424b'); ring(-.18, .53, .41, .045, '#b3283a', .04); shades(.56); tome('#b3283a'); phone()
def shades(z, r=.2):
    for k in (-1, 1): stick(k * .28, z, (r * 1.2, .06, r * .85), mat('#17151c', .1, 0, 0, 1), .17)
    tube([on_face(x, z + .06, .2)[0] for x in (-.1, 0, .1)], .025, mat('#17151c', .2, 0, 0, .8))
def thriller_guy():
    s = '#8a5434'; body('#26282f', skin=s); face(s, blush='#b5452f', mouth='smile'); shell('#1c1416', fringe(.4, .0, 1.04), .07, bump=.6); brows('#1c1416', .09, -.02); shirt('#fffaf0', .17); tie('#17151c'); lapels('#3a3d47')
    tube([H(1.03, -.18, -.14), H(1.03, -.12, -.32), H(.9, -.1, -.52), H(.6, -.1, -.78)], .025, mat('#f2f2ee', .4, 0, 0)); ball(H(.99, -.2, -.12), .07, mat('#f2f2ee', .3, 0, 0, .5)); shades(.5); tome('#b3283a'); box((.62, -.76, .06), (.46, .16, .32), mat('#6d3a22', .5, .05, .15, .2), bevel=.04); tube([(.52, -.76, .22), (.54, -.76, .32), (.7, -.76, .32), (.72, -.76, .22)], .03, mat('#4a2616', .5, 0, 0)); ball((.62, -.85, .1), (.04, .02, .04), mat(GOLD, .3, 0, 0, .6))
def thriller_shark():
    c, w = '#6d8a9c', '#f4f1ea'; body('#2f3138', skin=c); head(c, .15, .5); stick(0, -.42, (.72, .2, .36), mat(w, .6, .1, .15), -.09); eyes(.08, .5, .95, blush=None)
    plate([(-.3, 0), (.34, 0), (.4, .56), (.3, .62), (-.02, .4)], .16, mat(c, .5, .08, .15), H(0, .15, .74), (F, 0, 0), it=12)
    p = lambda x, z, o=.1: on_face(x, z, o)[0]; stick(0, -.4, (.44, .1, .15), mat('#6e2430', .5, .1, 0), .05)
    for i in range(7): x = (i - 3) * .115; q = p(x, -.3 - .0 * abs(x), .13 - abs(x) * .12); tube([q, q + V((0, -.005, -.11))], .05, mat('#ffffff', .3, .1, 0, .3), [1, .1])
    for k in (-1, 1):
        for i in range(3): tube([on_face(k * (.8 + i * .045), z - .02, .01)[0] for z in (-.02, -.14, -.26)], .014, mat('#4c6575', .5, 0, 0))
        q = p(k * .12, .02, .01); ball(q, .028, mat('#3d5361', .5, 0, 0))
    collar('#2f3138', .38, .66, .26, .5, .6); shirt(w, .15); tie('#b3283a'); lapels('#3f424b'); tome('#b3283a'); phone()

def nonfiction_girl():
    s = '#dba57c'; body('#fbfaf5', skin=s); face(s, mouth='open'); lashes(); shell('#2b1a1e', fringe(.34, -.15, 1.0, .0, 3, .12), .1, 22, .016); tube([H(.1, .7, .7), H(.45, .75, 1.0), H(1.0, .6, .75), H(1.12, .5, .2)], .26, mat('#2b1a1e', .6, .05, .3), [.8, 1, .9, .3])
    for k in (-1, 1): stick(k * .28, .58, (.25, .09, .2), mat('#9fd9db', .1, .05, 0, 1), .13); tube([on_face(k * .28 + math.cos(t) * .24, .58 + math.sin(t) * .19, .19)[0] for t in [i * math.pi / 6 for i in range(13)]], .03, mat('#e07a5a', .4, 0, 0, .4))
    tube([on_face(x, .56 - x * x * .1, .13)[0] for x in (-.86, -.7, -.5)], .04, mat('#4a3a3e', .5, 0, 0)); tube([on_face(x, .56 - x * x * .1, .13)[0] for x in (.86, .7, .5)], .04, mat('#4a3a3e', .5, 0, 0))
    shirt(AQUA, .16); lapels('#e9e6dc'); tome(OLIVE); flask()
def nonfiction_guy():
    s = '#f1c9aa'; body('#c9ae7a', skin=s); face(s); shell('#ad6c2a', under(fringe(.26, -.1, 1.0, .05, 4)), .09, 16, .018); brows('#ad6c2a')
    hat([(0, .52), (.35, .5), (.68, .34), (.86, .04)], '#d9c28f', '#7a5a3c', 1.2, -.08); beard('#ad6c2a', -.6, False); scarf(RED, False); buttons('#7a5a3c', (-.05, -.2, -.33)); 
    for k in (-1, 1): box((k * .27, -.33, -.02), (.18, .06, .16), mat('#b89a63', .7, .05, .1), (0, 0, k * .4), .02)
    tome(BLUE); globe()
def nonfiction_owl():
    c = '#9a7350'; body(c, skin=c); ball((0, -.1, 0), (.38, .3, .46), mat('#ead2a8', .8, .1, .6)); head(c, .6)
    for k in (-1, 1):
        stick(k * .36, -.04, (.36, .07, .38), mat('#ead2a8', .8, .1, .4), -.01); plate([(-.14, -.1), (.14, -.1), (.12 * k, .34)][::1], .16, mat(c, .8, .05, .5), H(k * .66, -.05, .68), (F, k * .3, 0))
        plate([(0, .3), (.3 * k, .15), (.38 * k, -.34), (.1 * k, -.34)][::k], .14, mat('#7a5636', .7, .05, .5), (k * .42, .05, .0))
        for i in range(3): tube([(k * .1 * i, -.42 + .03 * i, .1 - .13 * i + dz) for dz in (.03, 0)], .03, mat(c, .7, 0, 0))
    eyes(-.03, .36, 1.15, white='#fffaf0', blush=None); glasses('#782c39', -.03, .36, .27); tube([on_face(0, -.2, .02)[0], on_face(0, -.36, .16)[0]], .1, mat(GOLD, .4, .05, .05, .3), [1, .2])
    ball(H(0, .05, .72), (.62, .56, .3), mat('#2b3f4e', .7, .05, .15)); box(H(0, .0, 1.0), (1.35, 1.15, .07), mat('#2b3f4e', .7, .05, .15), (.16, 0, .5)); ball(H(0, -.02, 1.05), .05, mat(GOLD, .4, 0, 0)); tube([H(0, -.02, 1.06), H(.4, -.5, .98), H(.58, -.6, .62)], .02, mat(GOLD, .5, 0, 0)); tube([H(.58, -.6, .64), H(.58, -.6, .42)], .055, mat(GOLD, .6, 0, .2), [.7, 1])
    tome(BLUE); globe()

def historical_girl():  # 1920s
    s = '#8a5434'; body('#3f7f78', skin=s); face(s, blush='#b5452f'); lashes(); shell('#231518', fringe(.22, -.42, .9, .03, 3), .13, 14, .03, rough=.4)
    tube([H(math.sin(t) * 1.04, -math.cos(t) * .94, .36) for t in [i * math.tau / 16 for i in range(17)]], .08, mat(GOLD, .3, 0, .05, .5)); ball(on_face(.62, .4, .24)[0], (.1, .07, .1), mat(AQUA, .1, .1, 0, 1))
    quill('#fffaf0', .74, -.72, 1.5, .25); pearls(.32); pearls(.2); 
    for i in range(7): x = (i - 3) * .13; tube([(x, by(x, -.2) - .02, -.2), (x, by(x, -.2) - .04, -.38)], .03, mat(GOLD, .4, 0, 0, .4))
    tome(WINE); fan()
def fan():
    for i in range(7): t = -.8 + i * .27; box((.62 + math.sin(t) * .2, -.76 - .004 * i, .1 + math.cos(t) * .2), (.1, .02, .4), mat(CREAM if i % 2 else '#e07a5a', .7, .1, .05), (0, t, 0), .008)
    ball((.62, -.8, .06), .04, mat(GOLD, .3, 0, 0, .5))
def historical_guy():
    s = '#f1c9aa'; body('#2f4f7a', skin=s); face(s); shell('#efe9df', under(fringe(.3, -.2, 1.0)), .1, 12, .02); brows('#8a7a6a')
    for k in (-1, 1):
        for z in (-.02, -.24): tube([H(k * .98, -.28, z), H(k * 1.08, .1, z)], .13, mat('#efe9df', .7, .05, .3))
    def w(a, r, h):
        if r < .95: return r, h
        u = abs(math.sin(1.5 * a)); return r * (1.05 - .22 * u), h + .46 * u ** 1.3
    hat([(0, .42), (.4, .42), (.72, .3), (.84, .04)], '#2b2a33', None, 1.34, warp=w)
    star(H(-.62, -.86, .72), .13, GOLD); shirt('#fffaf0', .15); lapels(GOLD, r=.04); buttons(GOLD, (.2, .05, -.1), .3); buttons(GOLD, (.2, .05, -.1), -.3)
    for i, z in enumerate((.3, .19)): ball((0, -.42, z), (.14 - .03 * i, .06, .07), mat('#fffaf0', .8, .1, .2))
    tome('#ad6c2a'); quill()
def historical_horse():
    c, d = '#a9683c', '#4a2a20'; body('#a83c2c', skin=d); head(c, .3)
    stick(0, -.42, (.46, .4, .34), mat('#e8c49c', .75, .1, .25), .0); stick(0, .22, (.12, .04, .32), mat('#fff1dd', .8, .1, .2), .0); eyes(.0, .46, 1)
    for k in (-1, 1): p, _ = on_face(k * .17, -.36, .37); ball(p, (.05, .03, .065), mat('#6d3a22', .5, 0, 0)); ears_h(k, c)
    tube([on_face(x, -.58 + abs(x) * .3, .34 - abs(x) * .3)[0] for x in (-.14, 0, .14)], .016, mat('#6d3a22', .4, 0, 0))
    for i in range(6): tube([H(-.1 + .05 * i, -.5 + .24 * i, .8 - .02 * i * i), H(.18, -.75 + .3 * i, .62 - .02 * i * i), H(.3, -.84 + .3 * i, .4)], .13, mat(d, .6, .05, .3), [1, .9, .2])
    def w(a, r, h): return (r * (1 + .22 * abs(math.sin(a)) ** 3), h + (.3 * math.cos(a) ** 2 if r > .5 else 0) - .12 * abs(math.sin(a)) ** 3 * (r > .5))
    lathe([(0, .5), (.35, .48), (.6, .3), (.82, .1), (.86, .02), (.7, -.04), (0, -.04)], '#2b3f4e', z=.78, sy=.5, y=-.05, warp=w); ball(H(0, -.5, 1.15), (.12, .05, .12), mat(RED, .5, .1, 0)); ball(H(0, -.54, 1.15), (.06, .04, .06), mat('#fffaf0', .5, .1, 0))
    for k in (-1, 1): ball((k * .42, -.02, .32), (.2, .2, .07), mat(GOLD, .4, .05, .3, .3), (0, k * .4, 0)); buttons(GOLD, (.2, .05, -.1), k * .16)
    tome(BLUE); watch()
def ears_h(k, c): plate([(-.13, -.15), (.13, -.15), (.06, .3), (0, .42), (-.06, .3)], .16, mat(c, .8, .05, .3), H(k * .78, .05, .68), (F, k * .5, 0))

def romance_girl():
    s, p, l = '#f6d3b4', '#f08fa8', '#fff4f0'; body(p, s, s); face(s, blush='#ee7a78'); lashes(); shell('#a8432c', fringe(.34, -1.1, .9, 0, 3, .1), .14, 10, .035); locks('#a8432c', .8, -1.1, .3)
    skirt(p, l); puffs(p, l); ring(.05, .5, .4, .05, '#c23b4b', .03); bow('#c23b4b', .05, -.46, .75)
    pearls(.27)
    q = on_face(-.42, .66, .22)[0]   # a big satin bow in her hair
    for k in (-1, 1): ball(q + V((k * .24, 0, .06)), (.25, .11, .19), mat('#f08fa8', .4, .12, .1, .2), (0, -k * .3, 0)); tube([q, q + V((k * .1, -.13, -.13)), q + V((k * .2, -.2, -.3))], .065, mat('#f08fa8', .4, .12, .1, .2), [.8, 1, .7])
    ball(q + V((0, -.08, .03)), (.09, .08, .1), mat('#c23b4b', .4, .1, .05, .2)); tome('#c23b4b'); letter()
def letter(): box((.62, -.78, .18), (.44, .04, .3), mat('#fffaf0', .8, .1, .05), (.1, .14, 0), .012); tube([(.42, -.82, .34), (.63, -.82, .18), (.8, -.82, .28)], .012, mat('#c9b49a', .6, 0, 0)); plate(heartpts(.07), .04, mat('#c23b4b', .4, .1, 0), (.63, -.83, .19), vox=.008, it=2)
def romance_guy():
    s = '#c98a5e'; body('#fbf4ea', skin=s); face(s, blush='#c9553f'); brows('#2b1a1e'); shell('#2b1a1e', fringe(.36, -.1, 1.02, .0, 3, .2), .13, 12, .025, rough=.45)
    [tube([on_face(x0, .42, .02)[0], H(x0 + .02, -.8, .82), H(x0 + .3, -.55, 1.0 - .08 * j), H(x0 + .62, -.1, .86 - .1 * j)], .2, mat('#2b1a1e', .45, .05, .15), [.5, 1, 1, .3]) for j, x0 in enumerate((-.42, -.14, .14))]; shirt(s, .13); lapels('#e9dcc6', .22, .0); tome('#e08a9a'); rose(); 
    for x, z in ((.76, .3), (.48, .26)): rose(x=x, z=z)
def romance_heart():
    c = '#d9485a'; plate([(x, y + .1) for x, y in heartpts(1.05)], .62, mat(c, .45, .12, .12, .3), (0, 0, 1.0), vox=.035, it=22); flat(-.42, 1.1, .32, 1.15, blush='#ffb0a8')
    for k in (-1, 1):
        for i, (l, a) in enumerate(((.62, .55), (.55, .2), (.42, -.15))): ball((k * (1.0 + math.cos(a) * l * .4), .22, 1.1 + math.sin(a) * l), (l * .55, .1, .14), mat('#fffaf0', .8, .15, .2), (0, -k * a, 0))
        tube([(k * .66, -.1, .62), (k * .72, -.4, .4), (k * .5, -.56, .32)], .1, mat(c, .45, .12, .12, .3)); tube([(k * .24, 0, .12), (k * .26, -.04, -.25)], .1, mat(c, .45, .12, .12, .3)); ball((k * .27, -.12, -.32), (.15, .2, .1), mat('#8f2434', .5, .1, .1))
    closed_book('#e9a9b8', (-.5, -.66, .4), (.12, -.12, .14), .7); tube([(.28, -.68, .18), (.72, -.7, .6)], .034, mat('#fffaf0', .4, .1, 0)); plate(heartpts(.15), .1, mat(WINE, .4, .1, 0), (.8, -.7, .68), (F, .75, 0), vox=.012, it=3)
    ring(2.08, .32, .28, .04, GOLD)

def ya_girl():  # the dystopian heroine
    s, h, j = '#e9b088', '#4a2a20', '#3f4a45'; body(j, skin=s); face(s); lashes(); shell(h, fringe(.3, -.25, .98, .0, 3, .22), .12, 18, .024)
    for i in range(7): ball(H(.78 - .02 * i, -.3 - .07 * min(i, 4), -.2 - i * .15), (.17 - .011 * i, .15, .12), mat(h, .6, .05, .3), (0, .35 if i % 2 else -.35, 0), seg=24)
    ball(H(.66, -.6, -1.18), .06, mat(RED, .5, .1, 0)); ball(H(.65, -.6, -1.28), (.08, .07, .1), mat(h, .6, .05, .3))
    collar(j, .36, .56, .28, .46, .5); shirt('#a83c2c', .13); lapels('#2c3531'); tube([(-.34, -.22, .4), (-.05, -.46, .1), (.3, -.36, -.22)], .045, mat('#7a4a2a', .6, .05, .1))
    p = V((-.27, -.36, .24)); ball(p, (.09, .035, .09), mat(GOLD, .25, 0, 0, .7)); star(p + V((0, -.04, 0)), .055, '#fff1cf')
    tube([(-.55, .5, .3), (-1.02, .5, 1.42)], .17, mat('#7a4a2a', .65, .05, .2)); tube([(-1.0, .5, 1.36), (-1.03, .5, 1.44)], .19, mat('#5a321c', .65, .05, .1))
    for i, c in enumerate((RED, CREAM, GOLD)):
        a = V((-1.12 + .11 * i, .46, 1.46)); e = a + V((-.16 + .02 * i, 0, .42)); tube([a, e], .02, mat('#c9a06a', .6, 0, 0))
        for k in (-1, 1): ball(e + V((k * .045, 0, -.06)), (.05, .025, .13), mat(c, .7, .1, .1), (0, -.35, 0), 20)
    B = lambda x, z: (x - .13, -.8, .1 + (z - .2) * .86)
    tube([B(*q) for q in ((.6, .86), (.84, .66), (.8, .42), (.7, .2), (.8, -.02), (.84, -.2), (.6, -.36))], .042, mat('#8a5228', .45, .05, .1, .2), [.6, 1, 1, 1.2, 1, 1, .6]); tube([B(.6, .86), B(.6, -.36)], .01, mat('#f4ead6', .5, 0, 0)); ball((.55, -.86, .1), (.1, .07, .1), mat(s, .5, .22, .1))
    tome(RED)
def hoodie(c, cord):
    ring(.36, .5, .44, .13, c, .06)
    for k in (-1, 1): tube([(k * .12, -.43, .28), (k * .13, -.46, .1), (k * .12, -.45, -.02)], .022, mat(cord, .5, 0, 0)); ball((k * .12, -.45, -.03), .033, mat(cord, .5, 0, 0), seg=16)
def blazer(c, trim, a, b):
    """School blazer with piping, a crest and a striped tie."""
    shirt('#fffaf0', .16); tie(a)
    for z in (.2, .06, -.08): tube([(-.055, -.475, z - .02), (.055, -.475, z + .03)], .02, mat(b, .5, 0, 0))
    lapels(c, .27, -.3, .07); lapels(trim, .2, -.27, .02); buttons(trim, (-.37,)); x = .3; y = by(x, .1) - .03
    plate([(-.08, .08), (.08, .08), (.08, -.02), (0, -.1), (-.08, -.02)], .05, mat(b, .4, .05, 0, .3), (x, y, .1), (F, 0, .5), vox=.01, it=2); star((x + .01, y - .04, .11), .045, WINE)
def ya_guy():  # the chosen one at a secret academy
    s, h = '#a86c44', '#231518'; body('#26406b', skin=s); face(s, blush='#b5452f'); shell(h, fringe(.24, -.12, 1.0, .1, 4, .1), .12, 12, .03); brows(h)
    tube([H(.1, -.1, .84), H(.42, -.12, 1.12), H(.86, -.12, 1.16)], .24, mat(h, .6, .05, .15), [1, .75, .06]); tube([H(-.15, -.05, .88), H(.02, -.05, 1.14), H(.34, -.08, 1.3)], .2, mat(h, .6, .05, .15), [1, .7, .06])
    blazer('#26406b', GOLD, WINE, GOLD); tome(WINE); key()
def key():
    m = mat(GOLD, .25, 0, .05, .6); c = V((.64, -.8, .6))
    for a in range(3): t = a * math.tau / 3 + F; q = c + V((math.cos(t) * .1, 0, math.sin(t) * .1)); tube([q + V((math.cos(u) * .085, 0, math.sin(u) * .085)) for u in [i * math.tau / 12 for i in range(13)]], .032, m)
    tube([c + V((0, 0, -.12)), (.57, -.78, -.06)], .04, m)
    for z in (.05, -.04): tube([(.58, -.78, z), (.73, -.79, z - .02)], .035, m)
    ball(c + V((0, -.03, .02)), .055, mat(AQUA, .1, .1, 0, 1))
def moon():
    n = 24; a = [(.24 * math.cos(t), .24 * math.sin(t)) for t in [math.radians(50 + 260 * i / n) for i in range(n + 1)]]; b = [(.1 + .19 * math.cos(t), .19 * math.sin(t)) for t in [math.radians(285 - 210 * i / n) for i in range(n + 1)]]
    plate(a + b, .13, mat('#ffe9a6', .4, .25, .15, .2), (.68, -.78, .36), (F, .3, 0), vox=.014, it=5); star((.8, -.84, .4), .07, GOLD)
def ya_werewolf():
    c, i = '#7d7a88', '#e9e0d6'; body('#2f5f8a', '#f2ead8', c); head(c, .7); ears_pt(c, '#e0a6a0', .6, .78, 1.1); muzzle(i, w=.4); eyes(.02, .38, 1, c='#2a1a1c')
    for k in (-1, 1):
        stick(k * .37, .02, (.15, .03, .17), mat('#f4c44a', .3, .1, 0, .4), -.005)
        for j, z in enumerate((-.12, -.32, -.52)): tube([H(k * .8, -.3, z), H(k * (1.16 - .05 * j), -.35, z - .14)], .15, mat(c, .8, .05, .5), [1, .12])
        p, _ = on_face(k * .13, -.42, .2); tube([p, p + V((0, -.02, -.1))], .035, mat('#ffffff', .3, .1, 0, .3), [1, .15]); brw = tube([on_face(k * .24, .2, .03)[0], on_face(k * .5, .25, .03)[0]], .04, mat('#5c5a68', .8, 0, .3))
    for x, h in ((-.18, 1.05), (0, 1.16), (.18, 1.05)): tube([H(x * .6, -.2, .76), H(x * 1.4, -.25, h)], .15, mat('#5c5a68', .8, .05, .5), [1, .15])
    ring(.36, .4, .36, .09, '#f2ead8', .0); zipper(); plate(letterW(), .05, mat('#f2ead8', .6, .05, .1), (.25, -.37, .06), (F, 0, .4), vox=.012, it=2); tome(GOLD); moon()
def letterW(): return [(-.09, .1), (-.05, .1), (-.035, -.02), (0, .07), (.035, -.02), (.05, .1), (.09, .1), (.06, -.1), (.02, -.1), (0, -.02), (-.02, -.1), (-.06, -.1)]

def comic_girl():
    s = '#dba57c'; body(BLUE, skin=s); face(s); shell('#d64f7a', fringe(.26, -.35, .95, .08, 4, .08), .15, 12, .03); locks('#d64f7a', .84, -.62, .2); mask('#f0b93a'); lashes(); hero('#d64f7a', GOLD); tome(RED); bolt()
def comic_guy():
    s = '#f1c9aa'; body(RED, skin=s); face(s, mouth='open'); shell('#26305a', fringe(.26, -.05, 1.0, .12, 5), .1, 10, .03)
    for i in range(16): t = i * 2.4; r = .28 + .55 * (i / 16); a, b = math.cos(t) * r, math.sin(t) * r; z = math.sqrt(max(.1, 1 - r * r)); tube([H(a * .9, b * .8, z * .85), H(a * 1.45 + .08, b * 1.2, z * 1.12 + .28 * (1 - r * .5))], .24, mat('#26305a', .6, .05, .15), [1, .06])
    mask(BLUE); hero(BLUE, GOLD); tome(GOLD); bolt()
def mask(c):
    for k in (-1, 1): stick(k * .36, -.12, (.27, .05, .2), mat(c, .5, .05, .1, .2), -.022).rotation_euler.rotate_axis('Y', -k * .15)
    stick(0, -.09, (.2, .05, .09), mat(c, .5, .05, .1, .2), -.02)
def hero(c, e): cape(c); collar(c, .4, .56, .26, .36, .5); plate([(0, .13), (.13, .06), (.1, -.08), (0, -.15), (-.1, -.08), (-.13, .06)], .07, mat(e, .4, .05, .05, .4), (0, -.4, .12), vox=.012, it=3); ring(-.2, .53, .41, .05, e, .04)
def bolt(): plate([(.02, .3), (.14, .3), (.05, .08), (.17, .08), (-.08, -.28), (-.01, -.03), (-.12, -.03)], .1, mat('#f6c544', .35, .1, 0, .5), (.64, -.78, .32), (F, .2, 0), vox=.012, it=3)
def comic_pow():
    def burst(r1, r2, n=11): return [((r1 if i % 2 == 0 else r2) * (1 + .1 * ((i * 5) % 3 - 1)) * math.sin(i * math.pi / n), (r1 if i % 2 == 0 else r2) * (1 + .1 * ((i * 5) % 3 - 1)) * math.cos(i * math.pi / n) * .92) for i in range(2 * n)]
    cape(BLUE, 1.0); plate(burst(1.4, .98), .2, mat(RED, .5, .08, .12, .2), (0, .12, 1.12), it=5); plate(burst(1.18, .84), .3, mat('#f8c93f', .5, .1, .12, .2), (0, -.02, 1.12), it=5)
    t = bpy.data.curves.new('w', 'FONT'); t.body, t.font, t.size, t.extrude, t.bevel_depth, t.align_x = 'POW!', bpy.data.fonts.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'chewy.ttf')), .62, .05, .02, 'CENTER'
    o = bpy.data.objects.new('w', t); bpy.context.collection.objects.link(o); o.location = (0, -.22, 1.32); o.rotation_euler = (F, -.08, 0); t.materials.append(mat(RED, .4, .05, .05, .3))
    for k in (-1, 1): ball((k * .3, -.17, 1.02), (.26, .06, .19), mat(BLUE, .5, .05, .1, .2), (0, k * .15, 0)); tube([(k * .8, -.05, .62), (k * .88, -.35, .3), (k * .6, -.6, .2)], .1, mat('#f8c93f', .5, .1, .12)); ball((k * .58, -.64, .2), .13, mat('#fffaf0', .5, .1, .1)); tube([(k * .26, 0, .35), (k * .28, 0, -.25)], .1, mat('#f8c93f', .5, .1, .12)); ball((k * .29, -.08, -.32), (.16, .21, .11), mat(RED, .5, .1, .1))
    flat(-.24, 1.02, .3, .95); closed_book(BLUE, (-.62, -.78, .32), (.12, -.12, .14), .7); bolt(); bpy.context.view_layer.update(); bpy.data.objects[-1].name

def literary_girl():
    s = '#f1c9aa'; body('#2b2b33', skin=s); face(s); lashes(); shell('#3a221c', fringe(.2, -.45, .9, .0), .12, 24, .014); beret('#782c39'); glasses('#22140f'); turtleneck('#2b2b33'); tome('#ead2a8'); mug('#fffaf0')
def literary_guy():
    s = '#dba57c'; body('#a35f3c', skin=s); face(s); shell('#4a2a20', fringe(.24, -.15, 1.0, .06, 5), .1, 14, .02); beard('#4a2a20', -.56); brows('#4a2a20'); beanie('#5f6d4a', '#4f5c3d'); glasses('#5a3a2a', r=.19); turtleneck('#a35f3c')
    for z in (-.05, -.2): ring(z, .535, .415, .022, '#8c4d2f', .04)
    tome('#2b3f4e'); mug('#83ced1')
def literary_cat():
    c = '#3a3640'; body('#c98a3e', skin='#fffaf0'); head(c, .5); ears_pt(c, '#e0a6a0', .6, .76, 1.1); stick(0, -.36, (.34, .13, .23), mat('#fffaf0', .75, .1, .3), -.02); eyes(-.02, .38, 1.1, white='#cfe08a', blush='#d9694a')
    p, _ = on_face(0, -.27, .11); ball(p, (.06, .045, .045), mat('#e58a8a', .3, .1, 0, .5))
    for k in (-1, 1):
        tube([on_face(k * a, -.36 + b, .115 - a * .15)[0] for a, b in ((0, 0), (.06, -.045), (.13, -.01))], .014, mat(INK, .4, 0, 0))
        for j in range(3): tube([on_face(k * .32, -.3 - .07 * j, .08)[0], H(k * 1.02, -.72, -.24 - .13 * j)], .01, mat('#fffaf0', .5, 0, 0))
    glasses('#e3a63c', -.02, .38, .25); turtleneck('#c98a3e'); tube([(.3, .4, -.3), (.95, .45, -.2), (1.12, .4, .25), (.98, .4, .55)], .1, mat(c, .8, .05, .5)); tome(WINE); mug(BLUE)

def classics_girl():
    s, g, t = '#c98a5e', '#7a2340', '#e3b04a'; body(g, skin=s); face(s, blush='#c9553f'); lashes()
    shell('#4a2a20', fringe(.36, -.1, 1.0, .0), .12, 22, .022)
    for k in (-1, 1): ball(H(k * .4, .12, .92), (.4, .34, .3), mat('#4a2a20', .6, .05, .35)); ball(H(k * .98, -.2, -.3), .05, mat(t, .25, 0, 0, .7)); ball(H(k * .98, -.2, -.4), (.05, .05, .07), mat('#fffaf0', .25, .2, 0, .6))
    for i in range(11): a = -1.25 + i * .25; d = V((math.sin(a) * .86, -math.cos(a) * .8, .62)).normalized(); ball(H(d.x * R.x * 1.17, d.y * R.y * 1.17, d.z * R.z * 1.17), .062, mat('#fffaf0', .25, .2, 0, .6), seg=20)
    j = on_face(0, .72, .18)[0]; ball(j, (.12, .07, .14), mat(t, .25, 0, 0, .7)); ball(j + V((0, -.06, 0)), (.07, .05, .09), mat('#c22840', .1, .1, 0, 1))
    skirt(g, t, .46, .9, 1, 9)
    plate([(-.08, .06), (.08, .06), (.26, -.44), (-.26, -.44)], .08, mat('#fbe9cf', .7, .1, .1), (0, -.56, 0), (F - .42, 0, 0), vox=.018, it=5)
    puffs(g, '#fffaf0', .23)
    for k in (-1, 1):
        for i in range(3): tube([(k * (.36 + .1 * i), -.24 + .02 * i, .28 - .03 * i), (k * (.42 + .1 * i), -.26 + .05 * i, .1)], .022, mat(t, .4, 0, 0, .4))
    plate([(-.2, .34), (.2, .34), (0, -.1)], .07, mat('#fbe9cf', .7, .1, .1), (0, -.39, 0), vox=.014, it=3)
    for z in (.2, .1, .0): ball((0, -.45, z), .03, mat(t, .3, 0, 0, .6), seg=16)
    w = lambda a, r, h: (r, h + (.055 * math.sin(a * 17) if r > .45 else 0))
    lathe([(.3, .05), (.5, .04), (.66, .03), (.68, 0), (.66, -.03), (.5, -.04), (.3, -.05)], '#fffaf0', z=.38, y=.0, sy=.86, tilt=.2, warp=w, closed=True, base=V((0, 0, 0)), bump=.05)
    tome('#5f7d5a'); rose('#c23b4b')
def classics_guy():
    s = '#f6d3b4'; body('#4b3a55', skin=s); face(s); shell('#6d3a22', under(fringe(.28, -.15, 1.0, .08, 4), .58), .1, 12, .025); brows('#6d3a22')
    for k in (-1, 1): stick(k * .84, -.24, (.1, .1, .26), mat('#6d3a22', .7, .05, .35), .0)
    hat([(0, .84), (.6, .84), (.76, .8), (.72, .45), (.76, .04)], '#2b2a33', WINE, 1.12, z=.5); collar('#fffaf0', .32, .44, .3, .46, .45); shirt('#a9854a', .17); lapels('#3c2e45')
    for i, z in enumerate((.3, .19)): ball((0, -.44, z), (.15 - .04 * i, .06, .07), mat('#fffaf0', .8, .1, .2))
    tome(WINE); watch()
def classics_rabbit():
    c = '#f4ece2'; body(BLUE, skin=c); head(c, .5)
    for k in (-1, 1): tube([H(k * .36, .1, .65), H(k * .46, .1, 1.15), H(k * (.56 if k < 0 else .66), .05, 1.6)], .24, mat(c, .8, .1, .4), [.8, 1.1, .6]); tube([H(k * .37, -.1, .85), H(k * .46, -.14, 1.15), H(k * (.53 if k < 0 else .6), -.12, 1.5)], .13, mat('#e9a9a6', .8, .2, .2), [.7, 1, .6])
    stick(0, -.36, (.3, .13, .2), mat('#fffaf0', .75, .1, .3), -.02); eyes(-.02, .4, 1.05, c='#5a1f28', blush='#ee9a92'); p, _ = on_face(0, -.26, .11); ball(p, (.07, .045, .05), mat('#e07a7a', .3, .1, 0, .5)); box(on_face(0, -.47, .1)[0], (.12, .05, .1), mat('#ffffff', .3, .1, 0), bevel=.015)
    tube([on_face(x, -.41 + abs(x) * .3, .11 - abs(x) * .15)[0] for x in (-.13, 0, .13)], .014, mat(INK, .4, 0, 0)); tube([on_face(.4 + math.cos(t) * .2, -.02 + math.sin(t) * .2, .09)[0] for t in [i * math.pi / 6 for i in range(13)]], .022, mat(GOLD, .3, 0, 0, .5))
    shirt('#d98a3c', .2); buttons(GOLD, (.0, -.13)); lapels('#1f5876'); bow(RED, .3, -.44, 1.1); tome(RED); watch()

GENRES = [  # key, name, backdrop, the girl, the guy, the creature, zoom-out for tall ones
    ('scifi', 'Sci-fi', '#7f8fc0', 'Star pilot', 'Astronaut', 'Alien', 'alien'), ('fantasy', 'Fantasy', '#a9c7a0', 'Elf', 'Wizard', 'Dragon', 'dragon'),
    ('poetry', 'Poetry', '#cfb4d6', 'Lyric poet', 'Laurel poet', 'Raven', 'raven'), ('mystery', 'Mystery', '#83b5b0', 'Private eye', 'Detective', 'Bloodhound', 'hound'),
    ('horror', 'Horror', '#8d7fae', 'Gothic heroine', 'Vampire', 'Ghost', 'ghost'), ('memoir', 'Memoir, essays & biography', '#efc98c', 'Essayist', 'Biographer', 'Typewriter', 'typewriter'),
    ('thriller', 'Thriller', '#d4826e', 'Spy', 'Secret agent', 'Shark', 'shark'), ('nonfiction', 'Nonfiction', '#9fd3d3', 'Scientist', 'Explorer', 'Wise owl', 'owl'),
    ('historical', 'Historical fiction', '#e2b878', '1920s flapper', 'Naval captain', 'War horse', 'horse'), ('romance', 'Romance', '#f0b8ae', 'Sweetheart', 'Heartthrob', 'Cupid heart', 'heart'),
    ('ya', 'Young adult', '#f2cf72', 'Rebel archer', 'Academy student', 'Werewolf', 'werewolf'), ('comic', 'Graphic novels', '#6fb7d6', 'Superheroine', 'Manga hero', 'POW! burst', 'pow'),
    ('literary', 'Literary fiction', '#c9b59a', 'Cafe novelist', 'Indie bookseller', 'Bookish cat', 'cat'), ('classics', 'Classics', '#bccfa8', 'Shakespearean lady', 'Victorian gent', 'White rabbit', 'rabbit')]
ZOOM = dict(fantasy_guy=1.2, historical_horse=1.1, poetry_raven=1.06, classics_rabbit=1.2, classics_guy=1.16, scifi_alien=1.12, scifi_guy=1.08, fantasy_dragon=1.1, memoir_typewriter=1.05, comic_pow=1.12, historical_girl=1.15, ya_werewolf=1.08, nonfiction_owl=1.06, comic_guy=1.12, ya_girl=1.12, ya_guy=1.06, classics_girl=1.2, romance_girl=1.16, romance_heart=1.08, memoir_girl=1.06, thriller_shark=1.08)
NAMES = [f'{g[0]}_{k}' for g in GENRES for k in ('girl', 'guy', g[6])]
C.CAST = [(globals()[n], GENRES[i // 3][2], *([ZOOM[n]] if n in ZOOM else [])) for i, n in enumerate(NAMES)]
C.AIM = {NAMES.index(n): z for n, z in dict(romance_girl=.9, classics_girl=1.0, ya_girl=1.02, ya_guy=1.1).items()}

def save(n):
    from PIL import Image
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets', 'characters'); os.makedirs(out, exist_ok=True)
    Image.open(f'/tmp/characters/{NAMES.index(n)}.png').convert('RGB').resize((320, 320), Image.LANCZOS).save(f"{out}/{n.replace('_', '-')}.webp", quality=86)

if __name__ == '__main__':
    import traceback
    for n in sys.argv[1:] or NAMES:
        try: C.render(NAMES.index(n)); save(n)
        except Exception: print('FAILED', n); traceback.print_exc()
