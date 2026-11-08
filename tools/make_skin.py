"""Cuts the builder's skin pieces out of data/skins/source/skin_sheet.jpg into data/skins/sets_adventurer_unused.js. Run: python3 tools/make_skin.py [contact.png]
Boxes are in the sheet's displayed coordinates (2000 wide)."""
import base64, io, sys
import numpy as np
from PIL import Image, ImageDraw
im = Image.open('data/skins/source/skin_sheet.jpg').convert('RGB')
S = im.size[0] / 2000.0

def box(x0, y0, x1, y1): return (x0, y0, x1, y1)
R = {
    'head_top': box(315, 160, 512, 348), 'head_left': box(120, 352, 308, 538), 'head_front': box(310, 352, 515, 540),
    'head_right': box(517, 352, 708, 538), 'head_bottom': box(330, 560, 495, 700),
    'torso_top': box(1003, 157, 1188, 305), 'torso_front': box(1003, 312, 1190, 560), 'torso_left': box(824, 312, 1002, 560),
    'torso_right': box(1190, 312, 1368, 560), 'torso_bottom': box(1003, 565, 1188, 740),
    'pack_front': box(1172, 1100, 1378, 1372), 'pack_left': box(1032, 1112, 1170, 1370), 'pack_right': box(1388, 1118, 1525, 1370), 'pack_top': box(1172, 932, 1376, 1083),
    'arm_top': box(1620, 153, 1760, 285), 'arm_bottom': box(1622, 607, 1760, 740),
    'belt_front': box(88, 1020, 512, 1085), 'belt_back': box(528, 1020, 950, 1085),
}
# arms: the sleeve, the cuff and bracer, and the glove, from the left and right arm pictures
ARMS = {'l': {'sleeve': (1465, 1610), 'forearm': (1465, 1620), 'hand': (1465, 1620)},
        'r': {'sleeve': (1785, 1925), 'forearm': (1775, 1925), 'hand': (1770, 1925)}}
ROWS = {'sleeve': (312, 470), 'forearm': (470, 600), 'hand': (600, 770)}
for side, parts in ARMS.items():
    for part, (x0, x1) in parts.items():
        R['%s_%s' % (part, side)] = box(x0, ROWS[part][0], x1, ROWS[part][1])
# legs: the pair of legs seen from the front and from the back; the left half is one leg, the right half the other
for view, (a, m, b) in {'front': (88, 300, 512), 'back': (528, 738, 950)}.items():
    for side, (x0, x1) in {'l': (a, m), 'r': (m, b)}.items():
        R['thigh_%s_%s' % (view, side)] = box(x0, 1085, x1, 1235)
        R['shin_%s_%s' % (view, side)] = box(x0, 1235, x1, 1335)
        R['boot_%s_%s' % (view, side)] = box(x0, 1335, x1, 1428)

MAXD = 96
out = ['// Made by tools/make_skin.py from data/skins/source/skin_sheet.jpg. Do not edit. name: a JPEG picture, in base64.', 'export const SKIN = {']
thumbs = []
PIECES = {}
for name, b in R.items():
    t = im.crop([int(v * S) for v in b])
    k = MAXD / max(t.size)
    t = t.resize((max(8, round(t.size[0] * k)), max(8, round(t.size[1] * k))), Image.LANCZOS)
    if name.split('_')[0] in ('sleeve', 'forearm', 'hand', 'thigh', 'shin', 'boot', 'pack', 'belt'):
        # the sheet's dark blue background becomes the outline ink
        a = np.asarray(t).astype(int)
        bg = (a[..., 2] > a[..., 0] + 4) & (a.sum(axis=2) < 330)
        a[bg] = (26, 20, 16)
        t = Image.fromarray(a.astype('uint8'))
    buf = io.BytesIO()
    t.save(buf, 'JPEG', quality=88)
    out.append("  %s: '%s'," % (name, base64.b64encode(buf.getvalue()).decode()))
    thumbs.append((name, t))
    PIECES[name] = t
out.append('};')
if __name__ == '__main__':
  open('data/skins/sets_adventurer_unused.js', 'w').write('\n'.join(out) + '\n')
if __name__ == '__main__' and len(sys.argv) > 1:
    W = 8; cell = 130
    sheet = Image.new('RGB', (W * cell, ((len(thumbs) + W - 1) // W) * (cell + 14)), (30, 40, 60)); d = ImageDraw.Draw(sheet)
    for i, (n, t) in enumerate(thumbs):
        x = (i % W) * cell + 4; y = (i // W) * (cell + 14) + 12
        sheet.paste(t, (x, y)); d.text((x, y - 11), n, fill=(255, 255, 255))
    sheet.save(sys.argv[1])
