"""Glossy black wooden hanger with a chrome hook. Pivot (inside top of hook) = (600, 44)."""
import numpy as np, pathlib
from PIL import Image, ImageDraw, ImageFilter
S, W, H = 3, 1200, 400
def spline(p, n=16):
    p = np.array(p, float); m = len(p)
    return [tuple(S * .5 * (2*p[i] + (p[(i+1)%m]-p[i-1])*t + (2*p[i-1]-5*p[i]+4*p[(i+1)%m]-p[(i+2)%m])*t*t
            + (-p[i-1]+3*p[i]-3*p[(i+1)%m]+p[(i+2)%m])*t**3)) for i in range(m) for t in np.linspace(0, 1, n, False)]
wood = spline([(600,146),(636,152),(700,182),(790,224),(866,260),(892,288),(884,310),(856,310),(780,278),(690,250),(600,242),
               (510,250),(420,278),(344,310),(316,310),(308,288),(334,260),(410,224),(500,182),(564,152)])
mask = Image.new('L', (W*S, H*S), 0); ImageDraw.Draw(mask).polygon(wood, fill=255)
a = np.asarray(mask, np.float32) / 255
bev = np.asarray(mask.filter(ImageFilter.GaussianBlur(9*S)), np.float32) / 255
gy, gx = np.gradient(bev)
light = np.clip((gy*.9 + gx*.35) * S * 14, -1, 1)          # lit from above
x = np.arange(W*S) / S
grain = np.sin(x*.21 + np.sin(x*.017)*5) * 3
rgb = np.zeros((H*S, W*S, 3), np.float32) + np.array([24, 22, 23]) + grain[None, :, None]
rgb += np.clip(light, 0, 1)[..., None] * 120 - np.clip(-light, 0, 1)[..., None] * 18
rgb += (np.clip(light - .45, 0, 1) * 150)[..., None]       # gloss
im = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), a*255]).astype(np.uint8), 'RGBA')
d = ImageDraw.Draw(im)
hook = [(600+34*np.cos(t), 70+34*np.sin(t)) for t in np.radians(np.linspace(160, 405, 70))] + [(614,108),(603,122),(600,134),(600,156)]
for width, col, off in [(14,(58,62,68),0), (10,(128,134,142),0), (5,(196,202,208),-1), (2,(255,255,255),-2)]:
    pts = [((px+off)*S, (py+off)*S) for px, py in hook]
    d.line(pts, fill=col+(255,), width=width*S, joint='curve')
    for px, py in (pts[0], pts[-1]): d.ellipse([px-width*S/2, py-width*S/2, px+width*S/2, py+width*S/2], fill=col+(255,))
for i, c in enumerate([60,110,190,235,170,120,90,60]):     # chrome collar where hook enters the wood
    d.rectangle([(586+i*3.5)*S, 141*S, (589.5+i*3.5)*S, 160*S], fill=(c, c+4, c+10, 255))
im.resize((W, H), Image.LANCZOS).save(pathlib.Path(__file__).resolve().parent.parent/'assets/garments/hanger.png', optimize=True)
