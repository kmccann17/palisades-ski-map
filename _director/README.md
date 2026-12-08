# Director build (offline, not published)

This is the promo-video build of the Palisades Tahoe 3D ski map. It has a director panel with a scripted 1:27 camera cut, a letterbox, a recorder and still export.

GitHub Pages skips folders whose names start with `_`, so nothing here appears on the live site.

## Run it locally

```bash
cd _director
python3 -m http.server 8766
```

Then open http://localhost:8766/ and keep the tab in front.

- Use port 8766, because the Mapbox token only allows the Pages URL and localhost:8766.
- Opening `index.html` directly from disk (file://) won't work.
- The map still needs an internet connection for Mapbox tiles, terrain and snow data.

The full recording guide, shot list and music brief are in [PROMO-KIT.md](PROMO-KIT.md).
