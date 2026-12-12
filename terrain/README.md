# Palisades Tahoe terrain

The continuous grid spans Olympic Valley and Alpine Meadows, about 7.6 by
9.5 km. It covers Web Mercator zoom 14 columns 2717–2720 and rows
6249–6253. The outer 122 m blend into the bundled terrain. The browser
uses the detailed mesh for close views and keeps the existing basin
terrain at lower zooms.

## Rebuild

Use Python 3.11 with bpy 4.5.3, numpy 1.26.4, rasterio, pyproj, scipy
and pillow. From the repository root, download the four USGS 3DEP
one-meter bare-earth DEMs in NAD83 UTM zone 10N and run the builder.

```sh
base=https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/CA_SierraNevada_B22/TIFF
for tile in x73y435 x73y434 x74y434 x74y435; do
  curl -fL "$base/USGS_1M_10_${tile}_CA_SierraNevada_B22.tif" -o "/tmp/$tile.tif"
done
python terrain/resort_survey.py /tmp/x73y435.tif /tmp/x73y434.tif /tmp/x74y434.tif /tmp/x74y435.tif /tmp/resort.npz
KT_PREVIEW=/tmp/Palisades.png python terrain/blender_build.py /tmp/resort.npz /tmp/Palisades.blend free-ski/assets/palisades.bin
node free-ski/tools/check-kt22.mjs
```

The script computes snow retention on a 1.85 m grid before splitting
tiles. The editable Blender surface has 5,242,880 quads at about 3.7 m
spacing. The browser and Free Ski share the same spacing and a 20 MiB
binary grid. Each sample stores bare height, accumulation and drift.
Update the revision in free-ski/resort-snow.js after changing these fields
to invalidate derived map caches. The original KT-22 pilot used survey.py
and kt22.bin. The live map uses palisades.bin.

## Editing snow

Select the mountain and change **Snow (in)** in Object Properties →
Custom Properties. Frames 1 through 4 show dawn, daylight, dusk and night.
The two shape keys model linear accumulation and quadratic drift growth
using slope, canopy, elevation, curvature and assumed southwest wind.
Depth is a simulated reference value. The Blender scene contains the
ground and snow. The app adds trees, lifts, cliffs and skiers at runtime.
