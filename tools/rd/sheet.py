import sys
from PIL import Image
# contact sheet of given files, scaled x2 on dark bg
paths = sys.argv[2:]; out = sys.argv[1]
ims = [Image.open(p).convert('RGBA') for p in paths]
sc = 2 if max(i.width for i in ims) <= 200 else 1
W = sum(i.width * sc + 6 for i in ims); H = max(i.height for i in ims) * sc
c = Image.new('RGBA', (W, H), (40, 40, 60, 255)); x = 0
for i in ims:
    j = i.resize((i.width * sc, i.height * sc), Image.NEAREST); c.alpha_composite(j, (x, 0)); x += j.width + 6
c.convert('RGB').save(out)
