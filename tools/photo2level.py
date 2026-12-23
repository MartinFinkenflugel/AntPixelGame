#!/usr/bin/env python3
"""Turn a photo or image into a hard (pack 2) level: background removal, palette-reduced
pixel grid, then solver-verified stacks from engine.js via tools/hardgen.js.

  python3 tools/photo2level.py mug.jpg --id mug --name "Red mug"

A zip of pixel art gives one level per image, with ids and names taken from the file names:

  python3 tools/photo2level.py sprites.zip --theme animals --no-stacks
  python3 tools/photo2level.py sprites.zip --theme animals --only fox,owl --insert

Pixel art (64 pixels or smaller, also when saved enlarged) keeps its exact pixels.
Writes <out>/<id>.png (photo next to pixel art), <out>/<id>.txt (the levels.js entry) and
<out>/<id>.json (hardgen input). Look at the PNG first; --no-stacks skips the slow part while
you tune the picture. --insert puts the entry into levels.js at its hardness.
Needs Python 3 with Pillow, and Node. See docs/level-generation-guide.md.
"""
import argparse, io, json, os, re, subprocess, sys, zipfile
from collections import Counter, deque
from math import atan2, cos, degrees, exp, gcd, hypot, radians, sin
from PIL import Image, ImageDraw, ImageEnhance, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = 240                          # photos are analysed at this size (longest side)
SPRITE = 64                         # images up to this size are pixel art and keep their pixels
MAX_COLS, MAX_ROWS, MIN_BLOCKS, MAX_BLOCKS = 44, 46, 350, 1080
IMAGES = ('.png', '.gif', '.bmp', '.webp', '.jpg', '.jpeg')
MAX_ZIP_IMAGES, MAX_FILE = 300, 20 * 2 ** 20
DARK = 18                           # lightness under which a colour can serve as the outline
NEAR = 14                           # Lab distance under which two palette colours are merged
ALIKE = 12.1                        # least difference() between two colours; engine.test.js refuses levels under 12
OUTLINE = (34, 34, 34)
LETTERS = 'abcdefghijklmnopqrstuvwxyz'
N4 = ((0, -1), (0, 1), (-1, 0), (1, 0))
N8 = N4 + ((-1, -1), (-1, 1), (1, -1), (1, 1))


# ---- colour ----------------------------------------------------------------
def lab(rgb):
    """sRGB 0-255 -> CIE Lab, where distance roughly matches how different colours look.
    Hue counts more than lightness here, so shading does not use up the palette."""
    r, g, b = ((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (v / 255 for v in rgb))
    f = lambda t: t ** (1 / 3) if t > .008856 else 7.787 * t + 16 / 116
    x = f((.4124 * r + .3576 * g + .1805 * b) / .95047)
    y = f(.2126 * r + .7152 * g + .0722 * b)
    z = f((.0193 * r + .1192 * g + .9505 * b) / 1.08883)
    return .8 * (116 * y - 16), 1.3 * 500 * (x - y), 1.3 * 200 * (y - z)


def dist(a, b):
    return sum((p - q) ** 2 for p, q in zip(a, b)) ** .5


def difference(rgb1, rgb2):
    """How different two colours look (CIEDE2000): about 10 is a shade of the same colour, 100 is black and white."""
    (l1, a1, b1), (l2, a2, b2) = ((l / .8, a / 1.3, b / 1.3) for l, a, b in (lab(rgb1), lab(rgb2)))
    pow7 = lambda c: (c ** 7 / (c ** 7 + 25 ** 7)) ** .5
    g = 1.5 - .5 * pow7((hypot(a1, b1) + hypot(a2, b2)) / 2)
    c1, c2 = hypot(a1 * g, b1), hypot(a2 * g, b2)
    h1, turn = degrees(atan2(b1, a1 * g)), (degrees(atan2(b2, a2 * g)) - degrees(atan2(b1, a1 * g)) + 540) % 360 - 180
    l, c, h = (l1 + l2) / 2, (c1 + c2) / 2, (h1 + turn / 2) % 360
    wave = lambda k, shift: cos(radians(k * h + shift))
    t = 1 - .17 * wave(1, -30) + .24 * wave(2, 0) + .32 * wave(3, 6) - .2 * wave(4, -63)
    dl = (l2 - l1) / (1 + .015 * (l - 50) ** 2 / (20 + (l - 50) ** 2) ** .5)
    dc = (c2 - c1) / (1 + .045 * c)
    dh = 2 * (c1 * c2) ** .5 * sin(radians(turn / 2)) / (1 + .015 * c * t)
    return (dl ** 2 + dc ** 2 + dh ** 2 - 2 * pow7(c) * sin(radians(60 * exp(-((h - 275) / 25) ** 2))) * dc * dh) ** .5


def hexof(rgb):
    return '#%02x%02x%02x' % tuple(rgb)


def make_palette(pixels, k):
    """k-means in Lab on [(rgb, count)]. Seeds are picked far apart, so small vivid details
    keep a colour of their own. Returns at most k rgb colours, look-alikes merged."""
    pts = [(rgb, lab(rgb), n) for rgb, n in pixels]
    total = sum(n for _, _, n in pts)
    centres = [max(pts, key=lambda p: p[2])[1]]
    while len(centres) < min(k, len(pts)):
        # squared distance, damped by rarity, so a single odd pixel does not claim a colour
        centres.append(max(pts, key=lambda p: min(dist(p[1], c) for c in centres) ** 2 * (p[2] / total) ** .5)[1])
    for _ in range(12):
        groups = [[] for _ in centres]
        for p in pts:
            groups[min(range(len(centres)), key=lambda i: dist(p[1], centres[i]))].append(p)
        groups = [g for g in groups if g]
        new = [tuple(sum(p[1][i] * p[2] for p in g) / sum(p[2] for p in g) for i in range(3)) for g in groups]
        if new == centres:
            break
        centres = new
    cols = [[sum(p[2] for p in g), tuple(sum(p[0][i] * p[2] for p in g) / sum(p[2] for p in g) for i in range(3))] for g in groups]
    while len(cols) > 1:
        flat = [tuple(round(v) for v in c) for _, c in cols]
        d, i, j = min((min(dist(lab(a), lab(b)) / NEAR, difference(a, b) / ALIKE), i, j)
                      for i, a in enumerate(flat) for j, b in enumerate(flat) if i < j)
        if d >= 1:
            break
        a, b = cols[i], cols.pop(j)
        n = a[0] + b[0]
        cols[i] = [n, tuple((a[1][c] * a[0] + b[1][c] * b[0]) / n for c in range(3))]
    return [tuple(round(v) for v in c) for _, c in sorted(cols, reverse=True)]


# ---- subject ---------------------------------------------------------------
def native_size(im):
    """Undo whole-number enlargement: pixel art saved at 10x comes back at 1x."""
    im = im.copy()
    im.paste((0, 0, 0, 0), mask=im.getchannel('A').point(lambda a: 255 * (a < 128)))
    k = gcd(*im.size)
    for turned in (im, im.transpose(Image.TRANSPOSE)):
        raw, n = turned.tobytes(), turned.width * 4
        for y in range(1, turned.height):
            if k == 1:
                return im
            if raw[y * n:(y + 1) * n] != raw[(y - 1) * n:y * n]:
                k = gcd(k, y)
    return im.resize((im.width // k, im.height // k), Image.NEAREST)


def read_zip(path):
    """[(id, name, file)] for the images in a zip, read in memory: nothing is unpacked to disk."""
    out, taken = [], Counter()
    with zipfile.ZipFile(path) as z:
        for info in sorted(z.infolist(), key=lambda i: i.filename):
            path_parts = info.filename.split('/')
            stem, ext = os.path.splitext(path_parts[-1])
            if info.is_dir() or ext.lower() not in IMAGES or stem.startswith('.') or '__MACOSX' in path_parts:
                continue
            if info.file_size > MAX_FILE:
                print('skipped %s: over %d MB' % (info.filename, MAX_FILE >> 20))
                continue
            if len(out) == MAX_ZIP_IMAGES:
                raise ValueError('more than %d images in the zip: split it' % MAX_ZIP_IMAGES)
            words = re.findall('[a-z0-9]+', stem.lower()) or ['picture']
            slug = '-'.join(words)
            taken[slug] += 1
            if taken[slug] > 1:
                slug += '-%d' % taken[slug]
            out.append((slug, ' '.join(words).capitalize(), io.BytesIO(z.read(info))))
    if not out:
        raise ValueError('no images in the zip')
    return out


def load(path, crop=None):
    im = ImageOps.exif_transpose(Image.open(path)).convert('RGBA')
    if crop:
        x, y, w, h = crop
        if w < 1 or h < 1 or x < 0 or y < 0 or x + w > im.width or y + h > im.height:
            raise ValueError('--crop is outside the %dx%d image' % im.size)
        im = im.crop((x, y, x + w, y + h))
    small = native_size(im)
    if max(small.size) <= SPRITE:
        return small
    if max(im.size) > WORK:
        im.thumbnail((WORK, WORK), Image.LANCZOS)
    return im


def subject_mask(im, bg='auto', tol=18):
    """Set of (x, y) pixels that belong to the subject. auto: the alpha channel if the image has
    one, else everything that is not joined to the photo's edge by background-like colours."""
    w, h = im.size
    px = im.load()
    solid = {(x, y) for y in range(h) for x in range(w) if px[x, y][3] >= 128}
    if bg == 'none' or (bg == 'auto' and len(solid) < w * h * .98):
        return solid
    labs = {p: lab(px[p][:3]) for p in solid}
    edge = [p for p in solid if p[0] in (0, w - 1) or p[1] in (0, h - 1)]
    if bg == 'auto':
        cols = make_palette(Counter(tuple(v // 8 * 8 + 4 for v in px[p][:3]) for p in edge).items(), 4)
        near = [lab(c) for c in cols]
    else:
        near = [lab(tuple(int(bg[i:i + 2], 16) for i in (1, 3, 5)))]
    is_bg = lambda p: min(dist(labs[p], c) for c in near) < tol
    seen = {p for p in edge if is_bg(p)}
    todo = deque(seen)
    while todo:
        x, y = todo.popleft()
        for dx, dy in N4:
            q = x + dx, y + dy
            if q in labs and q not in seen and is_bg(q):
                seen.add(q)
                todo.append(q)
    return solid - seen


def parts(cells, steps=N8):
    """Connected groups of cells, biggest first."""
    left, out = set(cells), []
    while left:
        start = left.pop()
        group, todo = [start], [start]
        while todo:
            x, y = todo.pop()
            for dx, dy in steps:
                q = x + dx, y + dy
                if q in left:
                    left.remove(q)
                    group.append(q)
                    todo.append(q)
        out.append(group)
    return sorted(out, key=len, reverse=True)


def drop_scraps(cells, share=.04):
    """Remove loose bits much smaller than the subject (shadow flecks, background noise)."""
    groups = parts(cells)
    return {p for g in groups if len(g) >= share * len(groups[0]) for p in g} if groups else set()


# ---- grid ------------------------------------------------------------------
def shrink(labels, share, cols):
    """Majority vote per cell on {(x, y): colour index}; rare colours count a bit extra so eyes
    and buttons survive. Returns {(col, row): index} for a picture `cols` cells wide."""
    xs, ys = [p[0] for p in labels], [p[1] for p in labels]
    x0, y0, w, h = min(xs), min(ys), max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
    rows = max(1, round(cols * h / w))
    votes = {}
    for cy in range(rows):
        y_from, y_to = cy * h // rows, max(cy * h // rows + 1, (cy + 1) * h // rows)
        for cx in range(cols):
            x_from, x_to = cx * w // cols, max(cx * w // cols + 1, (cx + 1) * w // cols)
            got = Counter(labels[p] for p in ((x0 + x, y0 + y) for y in range(y_from, y_to) for x in range(x_from, x_to)) if p in labels)
            if 2 * sum(got.values()) >= (y_to - y_from) * (x_to - x_from):
                votes[cx, cy] = max(sorted(got), key=lambda i: got[i] * share[i] ** -.25)
    return votes


def despeckle(cells, labs, scale):
    """Repaint tiny spots in the colour around them: always under 3 blocks, and up to 6 blocks
    when they hardly stand out."""
    out = dict(cells)
    for colour in sorted(set(cells.values())):
        for spot in parts([p for p, c in cells.items() if c == colour]):
            blocks = len(spot) * scale ** 2
            around = Counter(out[q] for x, y in spot for q in ((x + dx, y + dy) for dx, dy in N8) if q in cells and cells[q] != colour)
            if blocks > 6 or not around:
                continue
            top = max(sorted(around), key=around.get)
            if blocks < 3 or dist(labs[colour], labs[top]) < 38:
                out.update(dict.fromkeys(spot, top))
    return out


def add_outline(cells, colour):
    ring = {(x + dx, y + dy) for x, y in cells for dx, dy in N4} - set(cells)
    return {**cells, **{p: colour for p in ring}}


def to_rows(cells, letters, scale):
    xs, ys = [p[0] for p in cells], [p[1] for p in cells]
    return [''.join((letters[cells[x, y]] if (x, y) in cells else '.') * scale for x in range(min(xs), max(xs) + 1))
            for y in range(min(ys), max(ys) + 1) for _ in range(scale)]


def buried(rows):
    """Colours with no block touching the outside at the start (enclosed pockets do not count)."""
    h, w = len(rows) + 2, len(rows[0]) + 2
    g = ['.' * w] + ['.' + r + '.' for r in rows] + ['.' * w]
    outside = next(p for p in parts([(x, y) for y in range(h) for x in range(w) if g[y][x] == '.'], N4) if (0, 0) in p)
    touch = {g[y + dy][x + dx] for x, y in outside for dx, dy in N4 if 0 <= x + dx < w and 0 <= y + dy < h}
    return sorted(set(''.join(rows)) - touch - {'.'})


def flat_pixels(px, mask, step=2, limit=12):
    """Pixels that look like their surroundings. Blurry edges between two colours are left out,
    so the blends found there do not take up places in the palette."""
    labs = {p: lab(px[p][:3]) for p in mask}
    flat = [(x, y) for x, y in mask if all((x + dx * step, y + dy * step) in labs and dist(labs[x, y], labs[x + dx * step, y + dy * step]) < limit for dx, dy in N4)]
    return flat if len(flat) >= .3 * len(mask) else mask


def clean_rim(labels, depth=2):
    """Give the pixels along the cut-out edge, tinted by the background, the colour just inside."""
    inner = set(labels)
    for _ in range(depth):
        inner = {(x, y) for x, y in inner if all((x + dx, y + dy) in inner for dx, dy in N4)}
    out = {p: labels[p] for p in inner}
    todo = deque(sorted(inner))
    while todo:
        x, y = todo.popleft()
        for dx, dy in N4:
            q = x + dx, y + dy
            if q in labels and q not in out and any((q[0] + i, q[1] + j) in inner for i in range(-depth, depth + 1) for j in range(-depth, depth + 1)):
                out[q] = out[x, y]
                todo.append(q)
    return {**labels, **out}        # parts too thin to have an inside keep their own colour


def convert(im, colors=6, cols=None, scale=None, bg='auto', tol=18, outline=True, vivid=None):
    """Image -> (palette {letter: hex}, rows)."""
    sprite = max(im.size) <= SPRITE
    mask = subject_mask(im, bg, tol)
    if not sprite:
        mask = drop_scraps(mask)
    if vivid is None:
        vivid = 1 if sprite else 1.3
    if len(mask) < (20 if sprite else 50):
        raise ValueError('found no subject: try --bg none, a lower --tolerance, or --crop')
    px = ImageEnhance.Color(im.convert('RGB')).enhance(vivid).load()
    coarse = lambda p: tuple(v // 8 * 8 + 4 for v in px[p])
    count = Counter(coarse(p) for p in mask)
    basis = Counter(coarse(p) for p in (mask if sprite else flat_pixels(px, mask)))

    def paint(k):
        pal = make_palette(basis.items(), k)
        labs = [lab(c) for c in pal]
        index = {c: min(range(len(pal)), key=lambda i: dist(lab(c), labs[i])) for c in count}
        return pal, labs, {p: index[coarse(p)] for p in mask}

    pal, labs, labels = paint(colors)
    if sprite and outline:          # pixel art often has its own dark outline already
        rim = [labels[x, y] for x, y in mask if any((x + dx, y + dy) not in mask for dx, dy in N4)]
        outline = sum(labs[i][0] < 25 for i in rim) < .7 * len(rim)
    dark = lambda i: labs[i][0] < DARK or difference(pal[i], OUTLINE) < ALIKE
    if outline and len(pal) == colors and not any(map(dark, range(len(pal)))):
        pal, labs, labels = paint(colors - 1)       # make room for the outline colour
    if not sprite:
        labels = clean_rim(labels)
    n = Counter(labels.values())
    share = {i: n[i] / len(labels) for i in n}
    line = None
    if outline:                     # reuse a very dark palette colour, else add one
        darkest = min(range(len(pal)), key=lambda i: labs[i][0])
        line = darkest if dark(darkest) else len(pal)
        if line == len(pal):
            pal.append(OUTLINE)
            labs.append(lab(pal[-1]))

    def draw(c, k):
        cells = despeckle(shrink(labels, share, c), labs, k)
        cells = {p: cells[p] for p in drop_scraps(cells)}
        return add_outline(cells, line) if outline and cells else cells

    def fits(cells, k):
        xs, ys = {x for x, _ in cells}, {y for _, y in cells}
        return (0 < len(cells) * k * k <= MAX_BLOCKS and (max(xs) - min(xs) + 1) * k <= MAX_COLS
                and (max(ys) - min(ys) + 1) * k <= MAX_ROWS)

    cells = None
    if sprite and not cols:         # exact pixels, at the biggest scale that fits
        exact = add_outline(labels, line) if outline else labels
        scale = next((k for k in ([scale] if scale else [3, 2, 1]) if fits(exact, k)), None)
        cells = exact if scale else None
    if not cells:
        scale, border = scale or 1, 2 if outline else 0
        if cols:
            cells = draw(cols - border, scale)
        else:                       # biggest picture that fits the size limits
            for c in range(MAX_COLS // scale - border, 3, -1):
                cells = draw(c, scale)
                if fits(cells, scale):
                    break
    if not cells:
        raise ValueError('the picture vanished at this size: try a larger --cols')
    used = [i for i, _ in Counter(cells.values()).most_common()]
    letters = dict(zip(used, LETTERS))
    return {letters[i]: hexof(pal[i]) for i in used}, to_rows(cells, letters, scale)


# ---- output ----------------------------------------------------------------
def preview(im, palette, rows, path, size=480):
    photo = Image.new('RGBA', im.size, '#f4ead8')
    photo.alpha_composite(im)
    photo = ImageOps.contain(photo.convert('RGB'), (size, size), Image.NEAREST if max(im.size) <= SPRITE else Image.LANCZOS)
    art = Image.new('RGB', (len(rows[0]), len(rows)), '#f4ead8')
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch != '.':
                art.putpixel((x, y), tuple(int(palette[ch][i:i + 2], 16) for i in (1, 3, 5)))
    k = max(1, size // max(art.size))
    art = art.resize((art.width * k, art.height * k), Image.NEAREST)
    sheet = Image.new('RGB', (photo.width + art.width + 60, max(photo.height, art.height) + 40), '#f4ead8')
    sheet.paste(photo, (20, 20))
    sheet.paste(art, (photo.width + 40, 20))
    sheet.save(path)


def hardest_layout(level, out, tries):
    """Run tools/hardgen.js on this level and return its hardest candidate layout."""
    src, dst = os.path.join(out, level['id'] + '.json'), os.path.join(out, level['id'] + '.hard.json')
    # the candidates also carry the tile count and time that make_level prints
    subprocess.run(['node', os.path.join(ROOT, 'tools', 'hardgen.js'), src, dst], check=True,
                   env={**os.environ, 'K': str(tries)}, stderr=subprocess.DEVNULL)
    with open(dst + '.cands.json') as f:
        cands = json.load(f)[0]['cands']
    for p in (dst, dst + '.cands.json'):
        os.remove(p)
    if not cands:
        raise ValueError('the generator found no solvable layout: try fewer --colors or a smaller --cols')
    return cands[-1]


def entry(level, best):
    q = lambda s: json.dumps(s, ensure_ascii=False)
    extra = ''.join(' %s: %s,' % (k, q(level[k])) for k in ('emoji', 'theme') if level.get(k))
    js = lambda b: 'true' if b else 'false'
    return '\n'.join([
        '  {',
        '    id: %s, name: %s, pack: 2,%s' % (q(level['id']), q(level['name']), extra),
        '    palette: {%s},' % ', '.join('%s: %s' % (k, q(v)) for k, v in level['palette'].items()),
        '    rows: [', *('      %s,' % q(r) for r in level['rows']), '    ],',
        '    stacks: %s,' % q(best['stacks']),
        '    hard: { score: %d, randomFail: %d, greedyWins: %s, lookaheadWins: %s },' % (best['H'], best['diff'], js(best['g1']), js(best['g2'])),
        '  },', ''])


def insert(source, text, hardness):
    """Put a level entry after the last pack-2 level that is not harder than it."""
    ends = [m for m in re.finditer(r'^    hard: \{ score: (\d+),.*\n  \},\n', source, re.M)]
    if not ends:
        raise ValueError('no pack-2 levels found in levels.js')
    at = max((m.end() for m in ends if int(m[1]) <= hardness), default=None)
    if at is None:
        at = source.rindex('  {\n', 0, ends[0].start())
    return source[:at] + text + source[at:]


def existing_ids():
    js = "console.log(JSON.stringify(require(process.argv[1]).LEVELS.map(l=>l.id)))"
    return json.loads(subprocess.run(['node', '-e', js, os.path.join(ROOT, 'levels.js')], check=True, capture_output=True, text=True).stdout)


def themes():
    """The theme names of the game: the keys of the THEMES map in src/shell.html."""
    with open(os.path.join(ROOT, 'src', 'shell.html'), encoding='utf-8') as f:
        return re.findall(r"^  (\w+): '", re.search(r'^const THEMES = \{\n(.*?)^\};', f.read(), re.M | re.S)[1], re.M)


def make_level(a, source, id, name):
    """One image to a drawn (and, unless --no-stacks, solved) level. Returns its preview path."""
    im = load(source, [int(v) for v in a.crop.split(',')] if a.crop else None)
    palette, rows = convert(im, a.colors, a.cols, a.scale, a.bg, a.tolerance, not a.no_outline, a.vivid)
    level = dict(id=id, name=name, emoji=a.emoji, theme=a.theme, palette=palette, rows=rows)
    base = os.path.join(a.out, id)
    preview(im, palette, rows, base + '.png')
    with open(base + '.json', 'w') as f:
        json.dump([level], f)
    blocks, deep = sum(len(r) - r.count('.') for r in rows), buried(rows)
    print('\n'.join(rows))
    print('%s: %d x %d, %d blocks, %d colours %s, buried: %s' % (id, len(rows[0]), len(rows), blocks, len(palette), palette, ' '.join(deep) or 'none'))
    print('preview:', base + '.png')
    if not MIN_BLOCKS <= blocks <= MAX_BLOCKS:
        print('warning: pack 2 wants %d to %d blocks' % (MIN_BLOCKS, MAX_BLOCKS))
    if len(palette) < 4:
        print('warning: fewer than 4 clearly different colours; try --colors 7 or a more colourful picture')
    if len(deep) < 2:
        print('warning: fewer than 2 buried colours, so the level may be easy')
    if a.no_stacks:
        return base + '.png'
    best = hardest_layout(level, a.out, a.tries)
    text = entry(level, best)
    with open(base + '.txt', 'w', encoding='utf-8') as f:
        f.write(text)
    print('hardness H %d (random play fails %d%%), %d tiles, about %d s' % (best['H'], best['diff'], best['taps'], best['est']))
    if best['H'] < 100:
        print('warning: H is under 100; try another crop or more colours')
    print('level entry:', base + '.txt')
    if a.insert:
        path = os.path.join(ROOT, 'levels.js')
        with open(path, encoding='utf-8') as f:
            source = f.read()
        with open(path, 'w', encoding='utf-8') as f:
            f.write(insert(source, text, best['H']))
        print('added to levels.js')
    return base + '.png'


def contact_sheet(paths, path, across=4):
    """All previews of a zip on one picture, in file-name order."""
    w, h = 400, 220
    sheet = Image.new('RGB', (w * min(across, len(paths)), h * -(-len(paths) // across)), '#f4ead8')
    for i, p in enumerate(paths):
        with Image.open(p) as im:
            im = ImageOps.contain(im, (w, h - 16))
        x, y = i % across * w, i // across * h
        sheet.paste(im, (x, y + 16))
        ImageDraw.Draw(sheet).text((x + 8, y + 4), os.path.basename(p)[:-4], fill='#3a2a12')
    sheet.save(path)


def main():
    ap = argparse.ArgumentParser(description='Turn a photo, an image or a zip of pixel art into pack-2 levels.')
    ap.add_argument('image', help='an image, or a .zip of images')
    ap.add_argument('--id', help='unique, lowercase letters, digits and dashes (zip: taken from the file names)')
    ap.add_argument('--name', help='1 to 3 words (zip: taken from the file names)')
    ap.add_argument('--emoji', help='optional label in levels.js; the game does not show it')
    ap.add_argument('--only', help='zip: just these ids, comma-separated')
    ap.add_argument('--theme', choices=themes(), help='group in the level picker (default: none, which lists it under Other)')
    ap.add_argument('--colors', type=int, default=6, help='most colours, outline included (4 to 7, default 6)')
    ap.add_argument('--cols', type=int, help='art width in cells before scaling (default: the biggest that fits)')
    ap.add_argument('--scale', type=int, choices=(1, 2, 3), help='blocks per art cell side (default: 1 for photos, the biggest that fits for pixel art)')
    ap.add_argument('--bg', default='auto', help='auto (default), none to keep everything, or the background as #rrggbb')
    ap.add_argument('--tolerance', type=float, default=18, help='how unlike the background still counts as background (default 18)')
    ap.add_argument('--crop', help='x,y,w,h in photo pixels')
    ap.add_argument('--vivid', type=float, help='colour boost, 1 leaves the colours as they are (default: 1.3 for photos, 1 for pixel art)')
    ap.add_argument('--no-outline', action='store_true', help='leave out the dark outline')
    ap.add_argument('--tries', type=int, default=4, help='layouts per difficulty target (default 4)')
    ap.add_argument('--no-stacks', action='store_true', help='only draw the picture')
    ap.add_argument('--insert', action='store_true', help='also add the level to levels.js')
    ap.add_argument('--out', default='photo-levels', help='output folder (default photo-levels, git-ignored)')
    a = ap.parse_args()
    zipped = a.image.lower().endswith('.zip')
    if zipped and (a.id or a.name or a.crop):
        ap.error('--id, --name and --crop are for one image, not a zip')
    if a.only and not zipped:
        ap.error('--only is for a zip')
    if not zipped and not (a.id and a.name):
        ap.error('--id and --name are required')
    if not zipped and not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', a.id):
        ap.error('--id: use lowercase letters, digits and dashes')
    if not 4 <= a.colors <= 7:
        ap.error('--colors must be 4 to 7')
    if a.bg not in ('auto', 'none') and not re.fullmatch(r'#[0-9a-fA-F]{6}', a.bg):
        ap.error('--bg must be auto, none or #rrggbb')
    if a.cols is not None and not 6 <= a.cols * (a.scale or 1) <= MAX_COLS:
        ap.error('--cols times --scale must be 6 to %d' % MAX_COLS)
    if a.crop and not re.fullmatch(r'\d+,\d+,\d+,\d+', a.crop):
        ap.error('--crop must be x,y,w,h')
    if a.insert and a.no_stacks:
        ap.error('--insert needs stacks')
    known = set(existing_ids())
    if a.id in known:
        ap.error('--id %s is already in levels.js' % a.id)
    os.makedirs(a.out, exist_ok=True)
    if not zipped:
        make_level(a, a.image, a.id, a.name)
    else:
        items, done, failed = read_zip(a.image), [], []
        if a.only:
            want = set(a.only.split(','))
            missing = want - {i for i, _, _ in items}
            if missing:
                raise ValueError('not in the zip: ' + ', '.join(sorted(missing)))
            items = [i for i in items if i[0] in want]
        for id, name, data in items:
            try:                    # one bad image does not stop the rest
                if id in known:
                    raise ValueError('this id is already in levels.js')
                done.append(make_level(a, data, id, name))
            except (ValueError, OSError, Image.DecompressionBombError) as e:
                failed.append('%s: %s' % (id, e))
        if done:
            contact_sheet(done, os.path.join(a.out, 'all.png'))
            print('%d of %d images done, all previews: %s' % (len(done), len(items), os.path.join(a.out, 'all.png')))
        if failed:
            sys.exit('failed:\n  ' + '\n  '.join(failed))
    if a.insert:
        print('now check the name in levels.js, then run: node engine.test.js && python3 src/build.py')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, zipfile.BadZipFile, Image.DecompressionBombError, subprocess.CalledProcessError) as e:
        sys.exit('error: %s' % e)
