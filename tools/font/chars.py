"""Which characters the dialogue fonts must hold: everything written in the game and in the Android app's own script."""
import os, re
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
FILES = ['game/index.html', 'app/src/main/res/raw/inject.js']
def used_chars():
    s = ''.join(open(os.path.join(ROOT, f), encoding='utf8').read() for f in FILES)
    s += ''.join(chr(int(h, 16)) for h in re.findall(r'\\u([0-9a-fA-F]{4})', s))
    return {c for c in s if c.isprintable()} | {chr(i) for i in range(32, 127)} | set('“”‘’，。！？…、—·《》「」（）：；')
def common_chars():
    """GB2312 level one, the 3755 everyday characters, so that a line added later still shows"""
    return {bytes([a, b]).decode('gb2312') for a in range(0xB0, 0xD8) for b in range(0xA1, 0xFF) if not (a == 0xD7 and b > 0xF9)}
