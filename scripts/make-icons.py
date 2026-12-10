#!/usr/bin/env python3
"""Draws the extension icons (no dependencies). Usage: python3 scripts/make-icons.py"""
import os
import struct
import zlib

OUT = os.path.join(os.path.dirname(__file__), '..', 'extension', 'icons')


def pixel(x, y):
    """Colour at a point of a 128x128 canvas."""
    r = 26
    cx, cy = min(max(x, r), 128 - r), min(max(y, r), 128 - r)
    if (x - cx) ** 2 + (y - cy) ** 2 > r * r:
        return (0, 0, 0, 0)
    for top, right in ((34, 100), (56, 92), (78, 100), (100, 72)):
        if 28 <= x <= right and top - 5 <= y <= top + 5:
            return (255, 255, 255, 255)
    return (37, 99, 235, 255)


def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))


for size in (48, 96, 128):
    raw = b''.join(
        b'\0' + bytes(c for x in range(size) for c in pixel(x * 128 / size, y * 128 / size))
        for y in range(size))
    with open(os.path.join(OUT, f'icon{size}.png'), 'wb') as file:
        file.write(b'\x89PNG\r\n\x1a\n'
                   + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
                   + chunk(b'IDAT', zlib.compress(raw))
                   + chunk(b'IEND', b''))
