"""Is every character that can be spoken in the dialogue fonts?   python tools/font/check.py      (exit code 1 when one is missing)"""
import os, sys, re
from chars import used_chars, ROOT
try: import brotli
except ImportError:   # no brotli module here: let Node unpack the files
    import types, subprocess
    def dec(d): return subprocess.run(['node', '-e', "const b=[];process.stdin.on('data',d=>b.push(d)).on('end',()=>process.stdout.write(require('zlib').brotliDecompressSync(Buffer.concat(b))))"], input=bytes(d), stdout=subprocess.PIPE, check=True).stdout
    brotli = types.ModuleType('brotli'); brotli.decompress = dec; brotli.error = Exception; brotli.version = brotli.__version__ = '1.1.0'; sys.modules['brotli'] = brotli
from fontTools.ttLib import TTFont, woff2
woff2.haveBrotli = True; woff2.brotli = brotli
def cmap(f): return set(map(chr, TTFont(os.path.join(ROOT, 'game', 'art', 'fonts', f), lazy=True).getBestCmap()))
# signs that are drawn by the phone's own fonts, before and after: buttons, arrows, music notes. None of them is a word.
SIGNS = set('Ⅱ♪⛶▾▸▼→×')
need = used_chars(); kai, brush = cmap('kai.woff2'), cmap('brush.woff2'); gone = {c for c in need - kai if ord(c) > 0x20}
words = ''.join(sorted(gone - SIGNS))
print('kai.woff2 holds', len(kai), 'of', len(need), 'needed characters; missing words:', words or 'none', '; signs left to the system:', ''.join(sorted(gone & SIGNS)) or 'none')
print('brush.woff2 holds', len(brush), '; the page takes these from the kai instead:', ''.join(sorted(c for c in need - brush if ord(c) > 0x20 and c in kai)) or 'none')
sys.exit(1 if words else 0)
