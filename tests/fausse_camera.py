"""Fabrique une vidéo de fausse webcam à partir d'un portrait : python fausse_camera.py portrait.jpg sortie.mjpeg"""
import io, math, sys
from PIL import Image, ImageFilter
src = Image.open(sys.argv[1]).convert("RGB"); out = open(sys.argv[2], "wb"); N = 150
for i in range(N):
    a = i / N * 2 * math.pi; s = 1.0 + .16 * math.sin(a); w, h = int(src.width * s), int(src.height * s)
    im = src.resize((w, h)).rotate(9 * math.sin(a), resample=Image.BICUBIC, fillcolor=(120, 120, 120))
    bg = src.resize((1280, 1600)).crop((0, 400, 1280, 1120)).filter(ImageFilter.GaussianBlur(40))
    bg.paste(im, (640 - w // 2 + int(110 * math.sin(a * 2)), 20 - int(60 * s)))
    b = io.BytesIO(); bg.save(b, "JPEG", quality=88); out.write(b.getvalue())
