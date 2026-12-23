"""Tests for photo2level.py: python3 tools/photo2level.test.py"""
import io, json, os, subprocess, sys, tempfile, unittest, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw
import photo2level as p2l


def fruit(bg=(210, 208, 200, 255)):
    """A red fruit with a green leaf, a highlight and two yellow seeds, drawn as a photo-sized image."""
    im = Image.new('RGBA', (600, 800), bg)
    d = ImageDraw.Draw(im)
    d.ellipse((100, 200, 500, 700), fill=(205, 35, 40))
    d.rectangle((250, 100, 350, 260), fill=(60, 140, 60))
    d.ellipse((160, 300, 280, 440), fill=(245, 235, 235))
    for x, y in ((380, 400), (300, 560)):
        d.ellipse((x - 30, y - 30, x + 30, y + 30), fill=(250, 215, 60))
    return im


class Photo2Level(unittest.TestCase):
    def picture(self, im, **opts):
        im.thumbnail((p2l.WORK, p2l.WORK))
        return p2l.convert(im, **opts)

    def check(self, palette, rows):
        self.assertEqual(len({len(r) for r in rows}), 1)
        self.assertEqual(set(''.join(rows)) - {'.'}, set(palette))
        self.assertLessEqual(len(rows[0]), p2l.MAX_COLS)
        self.assertLessEqual(sum(len(r) - r.count('.') for r in rows), p2l.MAX_BLOCKS)

    def test_background_removed_and_details_kept(self):
        palette, rows = self.picture(fruit())
        self.check(palette, rows)
        self.assertEqual(len(palette), 5)       # outline, red, green, white, yellow
        self.assertEqual(rows[0][0], '.')
        self.assertEqual(len(p2l.buried(rows)), 4)

    def test_transparent_background(self):
        palette, rows = self.picture(fruit((0, 0, 0, 0)))
        self.check(palette, rows)
        self.assertEqual(len(palette), 5)

    def test_scale_2_makes_2x2_blocks(self):
        palette, rows = self.picture(fruit(), scale=2)
        self.check(palette, rows)
        self.assertEqual(rows[0::2], rows[1::2])
        self.assertTrue(all(r[0::2] == r[1::2] for r in rows))

    def test_same_photo_gives_same_picture(self):
        self.assertEqual(self.picture(fruit()), self.picture(fruit()))

    def test_plain_image_has_no_subject(self):
        with self.assertRaises(ValueError):
            self.picture(Image.new('RGBA', (300, 300), 'white'))

    def test_enclosed_pocket_does_not_count_as_outside(self):
        self.assertEqual(p2l.buried(['aaaaa', 'abbba', 'ab.ba', 'abbba', 'aaaaa']), ['b'])

    def sprite(self, k=1):
        art = ['.kkkkkk.', 'krrrrrrk', 'krwrrgrk', 'krrrrrrk', 'krryyrrk', '.kkkkkk.']
        hexes = {'k': (20, 20, 20), 'r': (220, 40, 40), 'w': (255, 255, 255), 'g': (40, 160, 60), 'y': (250, 210, 60)}
        im = Image.new('RGBA', (10, 8), (0, 0, 0, 0))
        for y, row in enumerate(art):
            for x, c in enumerate(row):
                if c != '.':
                    im.putpixel((x + 1, y + 1), hexes[c] + (255,))
        return art, im.resize((10 * k, 8 * k), Image.NEAREST)

    def test_pixel_art_keeps_its_exact_pixels(self):
        for k in (1, 12):                       # as drawn, and saved enlarged
            art, im = self.sprite(k)
            data = io.BytesIO()
            im.save(data, 'PNG')
            palette, rows = p2l.convert(p2l.load(data))
            self.assertEqual(len(palette), 5)   # it has an outline already, so none is added
            back = [r[::3] for r in rows[::3]]  # shown at scale 3
            pairs = {(a, b) for r, q in zip(art, back) for a, b in zip(r, q)}
            self.assertEqual((len(back), len(back[0]), len(pairs)), (6, 8, 6))

    def test_no_look_alike_colours(self):
        self.assertAlmostEqual(p2l.difference((0, 0, 0), (255, 255, 255)), 100, 1)
        self.assertAlmostEqual(p2l.difference((255, 159, 181), (255, 143, 171)), 3.6, 1)
        shades = lambda n: [(255 - 9 * n, 159 - 9 * n, 181 - 9 * n), (90 + 9 * n, 150, 60 + 9 * n), (30 + 4 * n,) * 3]
        for size in (40, 200):                  # pixel art, and a photo
            im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
            d, k = ImageDraw.Draw(im), size // 20
            for y in range(1, 19):
                for x in range(1, 19):
                    d.rectangle((x * k, y * k, x * k + k - 1, y * k + k - 1), fill=shades(x // 3)[y // 7])
            palette, _ = p2l.convert(im)
            colours = [tuple(bytes.fromhex(h[1:])) for h in palette.values()]
            self.assertGreater(len(colours), 2)
            for i, a in enumerate(colours):
                for b in colours[i + 1:]:
                    self.assertGreaterEqual(p2l.difference(a, b), p2l.ALIKE, palette)

    def test_zip(self):
        _, im = self.sprite()
        png = io.BytesIO()
        im.save(png, 'PNG')
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, 'pack.zip')
            with zipfile.ZipFile(path, 'w') as z:
                for name in ('a/Red Fox_1.png', 'b/red-fox-1.png', '../owl.PNG', '__MACOSX/._owl.png', 'license.txt'):
                    z.writestr(name, png.getvalue())
            self.assertEqual([i[:2] for i in p2l.read_zip(path) if i[0] != 'owl'], [('red-fox-1', 'Red fox 1'), ('red-fox-1-2', 'Red fox 1')])
            self.assertEqual(len(p2l.read_zip(path)), 3)
            self.assertEqual(os.listdir(d), ['pack.zip'])

    def test_every_theme_of_the_game_is_accepted(self):
        self.assertEqual(p2l.themes(), 'dutch food animals horses pirates nature winter things'.split())

    def test_hardgen_keeps_the_hardest_layout_in_the_format_of_levels_js(self):
        root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        rows = [''.join('krkyrgkyrg'[min(x, y, 19 - x, 19 - y)] for x in range(20)) for y in range(20)]   # rings inside rings
        level = {'id': 'zz', 'name': 'Zz', 'palette': {'k': '#222222', 'r': '#e0262f', 'y': '#ffd400', 'g': '#43a047'}, 'rows': rows}
        with tempfile.TemporaryDirectory() as d:
            src, dst = os.path.join(d, 'new.json'), os.path.join(d, 'out.json')
            with open(src, 'w') as f:
                json.dump([level], f)
            subprocess.run(['node', os.path.join(root, 'tools', 'hardgen.js'), src, dst], check=True,
                           env={**os.environ, 'K': '1'}, stderr=subprocess.DEVNULL)
            with open(dst) as f:
                best = json.load(f)[0]
            with open(dst + '.cands.json') as f:
                scores = [c['H'] for c in json.load(f)[0]['cands']]
        self.assertGreater(max(scores), min(scores))
        self.assertEqual(best['hard']['score'], max(scores))
        self.assertEqual(set(best['hard']), {'score', 'randomFail', 'greedyWins', 'lookaheadWins'})

    def test_insert_keeps_hardness_order(self):
        level = lambda i, h: '  {\n    id: "%s",\n    hard: { score: %d, randomFail: 1 },\n  },\n' % (i, h)
        source = 'const LEVELS = [\n' + level('a', 40) + level('b', 90) + '];\n'
        for h, order in ((10, 'xab'), (40, 'axb'), (90, 'abx')):
            out = p2l.insert(source, level('x', h), h)
            self.assertEqual(''.join(c for c in out.split('"')[1::2]), order)


if __name__ == '__main__':
    unittest.main()
