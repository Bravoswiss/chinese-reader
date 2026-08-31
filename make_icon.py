#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 PWA 图标（SVG + 512/192 PNG），仅用标准库。"""
import zlib, struct, math, os

def write_png(path, size, bg, fg):
    # bg, fg: (r,g,b)
    px = bytearray()
    cx = cy = size // 2
    R = size * 0.34
    r2 = size * 0.40
    for y in range(size):
        for x in range(size):
            dx, dy = x - cx, y - cy
            d = math.hypot(dx, dy)
            if d <= R:
                col = fg
            elif d <= r2:
                col = bg
            elif d <= r2 * 0.62:
                col = fg
            else:
                col = bg
            px += bytes(col)
    # 加圆角：四角透明
    img = bytearray()
    for y in range(size):
        img.append(0)
        for x in range(size):
            dx, dy = min(x, size-1-x), min(y, size-1-y)
            corner = size * 0.18
            alpha = 0 if (dx < corner and dy < corner and (corner-dx)**2 + (corner-dy)**2 > corner*corner) else 255
            base = (y*size + x) * 3
            img += bytes([px[base], px[base+1], px[base+2], alpha])
    def chunk(typ, data):
        c = typ + data
        return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xffffffff)
    sig = b'\x89PNG\r\n\x1a\n'
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    idat = zlib.compress(bytes(img), 9)
    with open(path, "wb") as f:
        f.write(sig + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b''))

def write_svg(path, bg, fg):
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<rect width="512" height="512" rx="96" fill="rgb{bg}"/>
<circle cx="256" cy="256" r="174" fill="rgb{fg}"/>
<circle cx="256" cy="256" r="128" fill="rgb{bg}"/>
<circle cx="256" cy="256" r="79" fill="rgb{fg}"/>
</svg>'''
    with open(path, "w", encoding="utf-8") as f:
        f.write(svg)

if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    assets = os.path.join(here, "assets")
    os.makedirs(assets, exist_ok=True)
    bg = (37, 99, 235)   # blue-600
    fg = (255, 255, 255) # white
    write_svg(os.path.join(assets, "icon.svg"), bg, fg)
    write_png(os.path.join(assets, "icon-192.png"), 192, bg, fg)
    write_png(os.path.join(assets, "icon-512.png"), 512, bg, fg)
    print("[ok] icons generated", file=__import__("sys").stderr)
