"""Draws the dialogue's brush strokes (original artwork, made by this script): game/art/ui_ink.webp and ui_blot.webp.
   python tools/ink/make_ink.py [game/art]      needs numpy and Pillow
A stroke is a bundle of horizontal bristles. Each bristle carries its own amount of ink; near the two ends and along the top
and bottom edge the brush runs dry, and a bristle leaves paper showing once the dryness passes the ink it has left (飞白).
The page stretches the picture with border-image: the ends keep their shape, only the solid middle grows with the text."""
import sys, os
import numpy as np
from PIL import Image

def noise(rng, h, w, cy, cx):
    """smooth value noise: one random value every cy rows and cx columns"""
    gy, gx = max(2, int(h / cy) + 2), max(2, int(w / cx) + 2)
    g = rng.random((gy, gx)).astype(np.float32)
    y, x = np.linspace(0, gy - 1.001, h), np.linspace(0, gx - 1.001, w)
    y0, x0 = y.astype(int), x.astype(int); fy, fx = (y - y0)[:, None], (x - x0)[None, :]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a = g[y0][:, x0] * (1 - fx) + g[y0][:, x0 + 1] * fx
    b = g[y0 + 1][:, x0] * (1 - fx) + g[y0 + 1][:, x0 + 1] * fx
    return a * (1 - fy) + b * fy

def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def stroke(seed, W, H, left, right, edge, bend, alpha, specks, point):
    S = 2; w, h = W * S, H * S; rng = np.random.default_rng(seed)
    X, Y = np.meshgrid(np.linspace(0, 1, w, dtype=np.float32), np.linspace(-1, 1, h, dtype=np.float32))
    px = X * w / S
    yy = Y + bend * np.sin(X * 3.1 + .4) - bend * .7 + (noise(rng, 1, w, 1, w / 7) - .5) * .06   # the hand is never quite straight
    r = np.abs(yy)
    row = noise(rng, h, 1, 2.2, 1) * .5 + noise(rng, h, 1, 7, 1) * .3 + noise(rng, h, 1, 26, 1) * .2      # ink left on each bristle
    row = (row - row.min()) / (row.max() - row.min())
    lx = left * (.25 + point * r ** 1.6 + .75 * noise(rng, h, 1, 30, 1)[:, :1])                      # where each bristle lands and lifts
    rx = right * (.2 + point * r ** 1.6 + .95 * noise(rng, h, 1, 22, 1)[:, :1])
    dl = 1 - (px - lx * .55) / np.maximum(lx * 1.15, 8)
    dr = 1 - (W - px - rx * .45) / np.maximum(rx * 1.5, 8)
    top = .78 + (noise(rng, 1, w, 1, w / 9) - .5) * .24
    de = (r - top) / edge
    dry = np.maximum(np.maximum(dl, dr), de) + .35 * np.clip(np.minimum(np.maximum(dl, dr) + .6, de + .6), 0, 1)
    grain = noise(rng, h, w, 1.7, 90) * .6 + noise(rng, h, w, 3.2, 22) * .4
    ink = smooth(-.10, .10, (row * .62 + grain * .62 - .12) - dry * 1.05)
    ink *= smooth(0, .03, X) * smooth(0, .03, 1 - X) * smooth(0, .06, 1 - np.abs(Y))
    body = .93 + .07 * noise(rng, h, w, 5, 200)                                                       # faint bristle marks inside the black
    a = ink * body
    for _ in range(specks):                                                                              # a few drops flung off the tail
        cx = rng.uniform(.80, .99) if rng.random() < .75 else rng.uniform(.01, .12); cy = rng.choice([-1, 1]) * rng.uniform(.55, .92); q = rng.uniform(1.2, 3.6)
        d = np.hypot((X - cx) * w / S / 1.5, (Y - cy) * h / 2 / S); a = np.maximum(a, smooth(q + .8, q - .8, d) * .9)
    im = Image.fromarray((np.clip(a, 0, 1) * 255 * alpha).astype(np.uint8)).resize((W, H), Image.LANCZOS)
    rgb = Image.new('RGB', (W, H), (9, 8, 8)); rgb.putalpha(im); return rgb

out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '..', 'game', 'art')
for name, im in {
    'ui_ink': stroke(41, 1200, 200, 200, 290, .30, .05, .80, 6, .55).crop((80, 0, 1150, 200)),   # the long stroke under a spoken line
    'ui_blot': stroke(12, 520, 200, 70, 95, .24, .02, .84, 2, .45).crop((30, 4, 500, 196)),    # a short dab: small lines, buttons, comic balloons
}.items():
    p = os.path.join(out, name + '.webp'); im.save(p, 'WEBP', quality=60, alpha_quality=70, method=6); print(p, im.size, os.path.getsize(p), 'bytes')
