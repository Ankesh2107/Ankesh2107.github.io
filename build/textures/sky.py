"""Makes site/assets/sky.hdr, the light of the scene, from two free (CC0) Poly Haven HDRIs:
the sky of belfast_sunset_puresky over the desert floor of goegap.
Run: python textures/sky.py <folder with the two 1k .hdr files> ../site/assets/sky.hdr"""
import sys, numpy as np, cv2
src, out = sys.argv[1:3]
read = lambda n: cv2.imread(f'{src}/{n}_1k.hdr', cv2.IMREAD_UNCHANGED)[..., ::-1].astype(np.float64)
sky, land = read('belfast_sunset_puresky'), read('goegap')
H, W = sky.shape[:2]; lum = lambda a: a @ [0.2126, 0.7152, 0.0722]
v = (np.arange(H) + 0.5) / H; up = np.cos(np.pi * v); area = np.sin(np.pi * v)          # rows: height and solid angle

# The scene has its own sun, so the photographed one is held down to a glow, on the same side as that sun.
cap = 6 * np.average(lum(sky[: H // 2]).mean(1), weights=area[: H // 2])
sky *= np.minimum(1, cap / np.maximum(lum(sky), 1e-6))[..., None]
glow = np.argmax(cv2.GaussianBlur(lum(sky[: H // 2]), (0, 0), 12).max(0)); sun = (np.arctan2(74, -78) / (2 * np.pi) + 0.5) * W
sky = np.roll(sky, int(round(sun - glow)), 1)

# Irradiance on level ground from the sky, and on a downward face from the land, in the units three.js uses.
face = lambda img, side: (img.mean(1) * (np.clip(side * up, 0, None) * area)[:, None]).sum(0) * 2 * np.pi * np.pi / H
sky *= 0.55 / lum(face(sky, 1)); land = cv2.GaussianBlur(land, (0, 0), 6); land *= 0.42 / lum(face(land, -1))
t = np.clip((v - 0.5) / 0.03, 0, 1)[:, None, None]; img = sky * (1 - t) + land * t
print('light from above', face(img, 1).round(3), 'from below', face(img, -1).round(3), 'brightest', img.max().round(2))
img = cv2.resize(img, (512, 256), interpolation=cv2.INTER_AREA).astype(np.float32)
cv2.imwrite(out, img[..., ::-1])
cv2.imwrite(f'{src}/preview.png', (np.clip(img[..., ::-1] * 1.6, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8))
