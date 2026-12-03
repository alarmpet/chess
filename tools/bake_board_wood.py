"""Blender의 절차적 노이즈를 게임용 체스판 테두리 알베도로 굽는다.

blender --background --python tools/bake_board_wood.py -- public/packs/legend/board-walnut.png
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector, noise


def wood_pixel(u, v):
    bend = noise.noise(Vector((u * 2.0, v * 4.0, 0.9)))
    fibre = noise.noise(Vector((u * 5.0, v * 88 + bend * 4, 2.8)))
    fine = noise.noise(Vector((u * 32, v * 310, 4.1)))
    rings = math.sin(v * 120 + bend * 12 + u * 1.3)
    shade = 0.79 + 0.10 * fibre + 0.065 * rings + 0.04 * fine
    return (shade, shade * 0.79, shade * 0.60, 1.0)


def main():
    output = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
    width, height = 512, 96
    image = bpy.data.images.new('Wild Crown · walnut grain', width, height, alpha=False)
    pixels = [channel for y in range(height) for x in range(width)
              for channel in wood_pixel(x / (width - 1), y / (height - 1))]
    image.pixels.foreach_set(pixels)
    image.filepath_raw = str(output)
    image.file_format = 'PNG'
    image.save()


if __name__ == '__main__':
    main()
