"""Cuts the two dialogue fonts down to the characters the game uses: game/art/fonts/*.woff2.
   python tools/font/subset.py <folder with LXGWWenKai-Regular.ttf and MaShanZheng-Regular.ttf> [--exact]
Run it again after new text is written, then check with  python tools/font/check.py
The kai, which every spoken line uses, also keeps the 3755 everyday characters, so a line added later still shows (--exact leaves them out).
Needs fontTools; the brotli packing uses the brotli module, or Node when that is not installed.
Sources (both SIL OFL 1.1): https://github.com/lxgw/LxgwWenKai  https://github.com/googlefonts/mashanzheng
The cut fonts carry their own names (Luodeng Kai / Luodeng Brush) so no reserved name is used; the copyright lines stay inside."""
import sys, os, subprocess, types
from chars import used_chars, common_chars, ROOT
try: import brotli
except ImportError:   # fontTools only needs compress()
    def compress(data, mode=0, quality=11, **k):
        js = "const z=require('zlib'),c=z.constants,b=[];process.stdin.on('data',d=>b.push(d)).on('end',()=>process.stdout.write(z.brotliCompressSync(Buffer.concat(b),{params:{[c.BROTLI_PARAM_QUALITY]:11,[c.BROTLI_PARAM_MODE]:c.BROTLI_MODE_FONT,[c.BROTLI_PARAM_LGWIN]:24}})))"
        return subprocess.run(['node', '-e', js], input=bytes(data), stdout=subprocess.PIPE, check=True).stdout
    m = types.ModuleType('brotli'); m.compress = compress; m.MODE_FONT = 2; m.error = Exception; m.version = m.__version__ = '1.1.0'; sys.modules['brotli'] = m
from fontTools import subset
from fontTools.ttLib import TTFont, woff2
woff2.haveBrotli = True; woff2.brotli = sys.modules['brotli']

src = sys.argv[1]; need = used_chars(); extra = set() if '--exact' in sys.argv else common_chars()
os.makedirs(os.path.join(ROOT, 'game', 'art', 'fonts'), exist_ok=True)
for file, name, out, chars in [('LXGWWenKai-Regular.ttf', 'Luodeng Kai', 'kai.woff2', need | extra), ('MaShanZheng-Regular.ttf', 'Luodeng Brush', 'brush.woff2', need)]:
    f = TTFont(os.path.join(src, file)); have = set(f.getBestCmap())
    o = subset.Options(); o.layout_features = ['kern', 'locl', 'ccmp', 'mark', 'mkmk']; o.hinting = False; o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]; o.notdef_outline = True
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in chars if ord(c) in have]); s.subset(f)
    ps = name.replace(' ', '')
    f['name'].names = [n for n in f['name'].names if n.platformID == 3 and n.langID == 0x409 or n.nameID not in (1, 3, 4, 6, 16, 17)]
    for n in f['name'].names:
        if n.nameID in (1, 16): n.string = name
        elif n.nameID == 4: n.string = name
        elif n.nameID == 3: n.string = ps + '-subset'
        elif n.nameID == 6: n.string = ps + '-Regular'
    f.flavor = 'woff2'; p = os.path.join(ROOT, 'game', 'art', 'fonts', out); f.save(p)
    print(out, len(f.getBestCmap()), 'characters', os.path.getsize(p), 'bytes')
