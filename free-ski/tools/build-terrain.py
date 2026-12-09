"""Build the Mapbox DEM tiles from the same elevation grid the ski simulation uses."""
from pathlib import Path
import math

import numpy as np
from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / "assets"
ORIGIN_LON, ORIGIN_LAT = -120.252, 39.175
LAT_METRES = 111319.49
LON_METRES = LAT_METRES * math.cos(math.radians(ORIGIN_LAT))
RADIUS, TILE_SIZE = 8000, 512
NEAR = np.fromfile(ASSETS / "terrain.bin", dtype="<u2").reshape(601, 601)
FAR = np.fromfile(ASSETS / "skyline.bin", dtype="<u2").reshape(351, 351)


def sample(grid, step, x, z):
    u = np.clip(x / step + (len(grid) - 1) / 2, 0, len(grid) - 1.001)
    v = np.clip(z / step + (len(grid) - 1) / 2, 0, len(grid) - 1.001)
    i, j = u.astype(int), v.astype(int)
    fx, fz = u - i, v - j
    a, b, c, d = (g.astype(float) for g in (grid[j, i], grid[j, i + 1], grid[j + 1, i], grid[j + 1, i + 1]))
    return .25 * np.where(fx + fz <= 1, a + (b - a) * fx + (c - a) * fz,
                          d + (c - d) * (1 - fx) + (b - d) * (1 - fz))


def elevation(x, z):
    blend = np.clip((np.maximum(abs(x), abs(z)) - 4450) / 350, 0, 1)
    return sample(NEAR, 16, x, z) * (1 - blend) + sample(FAR, 160, x, z) * blend


def tile_coords(lon, lat, zoom):
    n = 1 << zoom
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


def generate():
    # Mapbox interpolates from samples at integer DEM pixel coordinates.
    samples = np.arange(TILE_SIZE) / TILE_SIZE
    count = 0
    for zoom in range(10, 15):
        n = 1 << zoom
        west, north = tile_coords(ORIGIN_LON - RADIUS / LON_METRES, ORIGIN_LAT + RADIUS / LAT_METRES, zoom)
        east, south = tile_coords(ORIGIN_LON + RADIUS / LON_METRES, ORIGIN_LAT - RADIUS / LAT_METRES, zoom)
        for x in range(int(west), math.ceil(east)):
            for z in range(int(north), math.ceil(south)):
                local_x = (((x + samples) / n * 360 - 180) - ORIGIN_LON) * LON_METRES
                lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * (z + samples) / n))))
                local_z = (ORIGIN_LAT - lat) * LAT_METRES
                heights = elevation(local_x[None, :], local_z[:, None])
                packed = np.round((heights + 32768) * 32).astype(np.uint32) * 8
                rgb = np.stack((packed >> 16, (packed >> 8) & 255, packed & 255), axis=-1).astype(np.uint8)
                directory = ASSETS / "dem" / str(zoom) / str(x)
                directory.mkdir(parents=True, exist_ok=True)
                Image.fromarray(rgb).save(directory / f"{z}.png")
                count += 1
    print(f"Built {count} terrain tiles.")


if __name__ == "__main__":
    generate()
