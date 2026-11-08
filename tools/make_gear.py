"""Builds the builder's looks (skin sets) from data/skins/source/skin_sheet.jpg (the adventurer) and data/skins/source/gear_sheet.jpg (base,
leather, iron, heavy, mage) into data/skins/sets.js. Run from the repo root: python3 tools/make_gear.py [contact.png]
Each set is a dictionary of named pieces (see skin.js). A piece a set does not have falls back to the adventurer's."""
import base64, io, os, sys
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
from PIL import Image, ImageDraw
import make_skin as ms   # the adventurer's pieces, as PIL images in ms.PIECES

gear = Image.open('data/skins/source/gear_sheet.jpg').convert('RGB')
S = gear.size[0] / 2000.0
# wipe the sheet's labels (HEAD, ARM, LEG) so they do not end up in the pictures
_d = ImageDraw.Draw(gear)
for x0, y0, x1, y1 in [(527, 140, 607, 168), (963, 140, 1043, 168), (1250, 140, 1330, 168), (1650, 140, 1730, 168), (90, 140, 170, 168),
                       (88, 668, 160, 698), (527, 668, 590, 698), (1250, 668, 1315, 698), (1012, 668, 1080, 698),
                       (90, 1030, 145, 1062), (527, 1030, 585, 1062), (965, 1030, 1020, 1062), (1250, 1030, 1305, 1062), (1650, 1030, 1705, 1062)]:
    _d.rectangle([int(x0 * S), int(y0 * S), int(x1 * S), int(y1 * S)], fill=(48, 52, 64))
INK = (26, 20, 16)
ADV = ms.PIECES

def crop_rgba(box, hole=None):
    """A part of the gear sheet with the dark blue background made transparent."""
    t = gear.crop([int(v * S) for v in box]).convert('RGBA')
    a = np.asarray(t).astype(int)
    r, g_, b = a[..., 0], a[..., 1], a[..., 2]
    bg = (np.abs(r - g_) < 14) & (b - r >= 9) & (b - r <= 28) & (a[..., :3].sum(axis=2) < 215)   # the sheet's dark blue-grey, not blue cloth or steel
    alpha = np.where(bg, 0, 255).astype('uint8')
    if hole:   # an opening (a hood, a cap) that is near black inside: flood it from a point so the face shows through
        rgb = Image.fromarray(a[..., :3].astype('uint8'))
        hx, hy = int((hole[0] - box[0]) * S), int((hole[1] - box[1]) * S)
        mark = (255, 0, 255)
        ImageDraw.floodfill(rgb, (hx, hy), mark, thresh=45)
        m = (np.asarray(rgb) == np.array(mark)).all(axis=2)
        alpha[m] = 0
    a = a.astype('uint8'); a[..., 3] = alpha
    return Image.fromarray(a, 'RGBA')

def over(base, top, size=None):
    """top (RGBA) stretched over base (RGB) -> RGB."""
    size = size or base.size
    b = base.convert('RGB').resize(size, Image.LANCZOS).convert('RGBA')
    t = top.resize(size, Image.LANCZOS)
    b.alpha_composite(t)
    return b.convert('RGB')

def median_colour(rgba):
    a = np.asarray(rgba)
    m = a[..., 3] > 200
    px = a[..., :3][m]
    return tuple(int(v) for v in np.median(px, axis=0)) if len(px) else (90, 90, 90)

def solid(rgba, size=(64, 64)):
    """A plain panel in the main colour of a piece, with a lighter top-left edge, a darker bottom-right edge and the ink outline."""
    c = np.array(median_colour(rgba))
    w, h = size
    img = np.zeros((h, w, 3))
    yy, xx = np.mgrid[0:h, 0:w]
    k = (xx / w + yy / h) / 2
    img[:] = (c[None, None, :] * (1.12 - 0.3 * k)[..., None])
    img[:5] = img[:5] * 0.8 + 255 * 0.2
    img[:, :5] = img[:, :5] * 0.8 + 255 * 0.2
    img[-5:] *= 0.78
    img[:, -5:] *= 0.78
    img[:3] = INK; img[-3:] = INK; img[:, :3] = INK; img[:, -3:] = INK
    return Image.fromarray(img.clip(0, 255).astype('uint8'))

def sub(rgba, x0, y0, x1, y1):
    w, h = rgba.size
    return rgba.crop((int(w * x0), int(h * y0), int(w * x1), int(h * y1)))

# the bare face (the no-helmet base's head), seen through helmets and hoods
BARE = gear.crop([int(v * S) for v in (222, 232, 412, 362)]).resize((96, 96), Image.LANCZOS)

SETS_DEF = {
    'leather': dict(head=(625, 150, 840, 340), hole=(727, 262), torso=(560, 330, 905, 580), arms=[(590, 680, 730, 945), None], legs=(560, 1030, 950, 1425)),
    'iron': dict(head=(1005, 150, 1182, 328), torso=(995, 330, 1190, 520), arms=[(968, 682, 1092, 990), (1100, 682, 1230, 990)], greave=(975, 1045, 1112, 1420)),
    'heavy': dict(head=(1352, 162, 1522, 338), torso=(1290, 340, 1580, 535), arms=[(1280, 680, 1415, 990), (1450, 680, 1600, 990)], legs=(1245, 1065, 1560, 1420)),
    'mage': dict(head=(1650, 128, 1922, 342), hole=(1775, 262), torso=(1675, 345, 1895, 610), arms=[(1650, 680, 1760, 985), (1805, 680, 1930, 985)], legs=(1650, 1070, 1850, 1420)),
}

def build(name, d):
    P = {}
    # head: the helmet over the bare face; the sides, top and back in the helmet's colour
    helm = crop_rgba(d['head'], d.get('hole'))
    P['head_front'] = over(BARE, helm, (96, 96))
    side = solid(helm)
    for n in ('head_left', 'head_right', 'head_top'):
        P[n] = side
    P['head_bottom'] = ADV['head_bottom']
    # torso
    chest = crop_rgba(d['torso'])
    P['torso_front'] = over(ADV['torso_front'], chest, (96, 112))
    sd = solid(chest)
    for n in ('torso_left', 'torso_right', 'torso_top', 'torso_bottom'):
        P[n] = sd
    # arms: sleeve, forearm and hand, from the arm pictures (the right arm is the left one mirrored if there is only one)
    arms = [crop_rgba(b) if b else None for b in d['arms']]
    if arms[1] is None:
        arms[1] = arms[0].transpose(Image.FLIP_LEFT_RIGHT)
    for side_, img in zip('lr', arms):
        for part, (y0, y1) in {'sleeve': (0, 0.38), 'forearm': (0.38, 0.75), 'hand': (0.75, 1.0)}.items():
            P['%s_%s' % (part, side_)] = over(ADV['%s_%s' % (part, side_)], sub(img, 0, y0, 1, y1), (96, max(24, int(96 * (y1 - y0) * 1.4))))
    # legs
    if 'legs' in d:
        pair = crop_rgba(d['legs'])
        for side_, (x0, x1) in {'l': (0, 0.5), 'r': (0.5, 1.0)}.items():
            half = sub(pair, x0, 0, x1, 1)
            for part, (y0, y1) in {'thigh': (0.0, 0.52), 'shin': (0.52, 0.78), 'boot': (0.78, 1.0)}.items():
                for view in ('front', 'back'):
                    key = '%s_%s_%s' % (part, view, side_)
                    P[key] = over(ADV[key], sub(half, 0, y0, 1, y1), (96, max(24, int(96 * (y1 - y0) * 1.1))))
        P['belt_front'] = over(ADV['belt_front'], sub(pair, 0, 0, 1, 0.1), (96, 20))
        P['belt_back'] = P['belt_front']
    else:
        g = crop_rgba(d['greave'])
        for side_ in 'lr':
            for view in ('front', 'back'):
                P['shin_%s_%s' % (view, side_)] = over(ADV['shin_%s_%s' % (view, side_)], sub(g, 0, 0, 1, 0.66), (96, 70))
                P['boot_%s_%s' % (view, side_)] = over(ADV['boot_%s_%s' % (view, side_)], sub(g, 0, 0.66, 1, 1), (96, 40))
    return P

def jpeg(t):
    buf = io.BytesIO(); t.convert('RGB').save(buf, 'JPEG', quality=86)
    return base64.b64encode(buf.getvalue()).decode()

sets = {'adventurer': dict(ADV)}
# the no-helmet base: the bare head and the adventurer's own clothes
base = dict(ADV)
face = gear.crop([int(v * S) for v in (215, 160, 415, 362)])
base['head_front'] = face.resize((96, 96), Image.LANCZOS)
hair = solid(crop_rgba((235, 165, 395, 230)))
for n in ('head_left', 'head_right', 'head_top'):
    base[n] = hair
sets['base'] = base
for name, d in SETS_DEF.items():
    P = dict(ADV); P.update(build(name, d)); sets[name] = P

lines = ['// Made by tools/make_gear.py from data/skins/source/skin_sheet.jpg and data/skins/source/gear_sheet.jpg. Do not edit.',
         '// Each look is a dictionary of named pieces (JPEG pictures in base64); see skin.js. Order of looks as in the debug menu.', 'export const SETS = {']
for n, P in sets.items():
    lines.append("  %s: {" % n)
    for k, t in P.items():
        lines.append("    %s: '%s'," % (k, jpeg(t)))
    lines.append("  },")
lines.append('};')
open('data/skins/sets.js', 'w').write('\n'.join(lines) + '\n')

if len(sys.argv) > 1:
    names = list(sets)
    cell = 110
    keys = ['head_front', 'torso_front', 'sleeve_l', 'forearm_l', 'hand_l', 'thigh_front_l', 'shin_front_l', 'boot_front_l']
    sheet = Image.new('RGB', (len(keys) * cell, len(names) * (cell + 8)), (30, 40, 60))
    for r, n in enumerate(names):
        for c, k in enumerate(keys):
            t = sets[n][k].copy(); t.thumbnail((cell - 6, cell - 6)); sheet.paste(t, (c * cell + 3, r * (cell + 8) + 3))
    sheet.save(sys.argv[1])
