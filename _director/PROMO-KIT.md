# Palisades Tahoe 3D Ski Map: promo kit

**Runtime:** 1:27, 16:9 at 1920×1080. The picture has a 2.39:1 letterbox, which you can turn off.

**Style:** ten moving shots, each one an orbit around a peak or a flyover along a line. The camera stays low and oblique to show off the 3D terrain. It's all daylight, with no on-screen titles.

## 1. Recording the video

1. From a copy of the repo, run `python3 -m http.server 8766` inside the `_director` folder, then open **http://localhost:8766/**. Director mode is always on in this build. It is not on the live site. Port 8766 matters, because the Mapbox token only allows the Pages URL and localhost:8766. A few street-map tiles can fail on localhost, so roads and place labels may be missing; the terrain, runs, lifts and 3D layers all load.
2. Make the browser window large, ideally full screen at 1920 px wide or more. Keep the tab in front the whole time, because browsers pause animation in background tabs.
3. Wait for the clouds to clear and the panel to show **Ready**.
4. Click **Warm up**. It visits every shot once so all the map tiles are loaded.
5. Click **● Record**. It restarts from shot 1 and records the full 1:27, then saves `palisades-promo.mp4`. On browsers that can't record MP4 it saves `palisades-promo.webm`.

The recording is a real-time capture, so a fast machine gives smoother motion. If a shot stutters, run **Warm up** again and re-record. You can also record shots one at a time and join them in an editor.

### Director panel

| Control | What it does |
|---|---|
| Space | Play or pause |
| ← / → | Previous or next shot |
| Shot list | Click a shot to jump to it |
| R | Restart from shot 1 |
| H | Hide or show the panel (it's never captured in recordings) |
| Letterbox / 16:9 guide | Turn the overlays on or off |
| Still 1080p / Thumb 720p | Save the current frame as a PNG |
| Copy cam | Copies the current camera position so you can paste it into a new shot |

## 2. Shot list

| # | Time | Shot | Move |
|---|---|---|---|
| 1 | 0:00–0:07 | **Through the clouds** | Descends through parting clouds while turning about 35° |
| 2 | 0:07–0:16 | **Olympic Valley flyover** | Flies from the village up the valley toward High Camp, turning to look west |
| 3 | 0:16–0:24 | **Granite Chief orbit** | Orbits 90° around the 9,006 ft summit |
| 4 | 0:24–0:33 | **Palisades ridge flyover** | Tracks east along the Palisades cliffs to KT-22 |
| 5 | 0:33–0:41 | **KT-22 orbit** | Orbits 100° around KT-22 with the run lines on |
| 6 | 0:41–0:54 | **Snow season orbit** | Wide 80° orbit of Olympic Valley while the snow depth climbs from 2″ to 140″ and the mountain turns white (the centrepiece) |
| 7 | 0:54–1:02 | **Alpine Meadows orbit** | Orbits 90° around the Ward and Estelle bowls |
| 8 | 1:02–1:10 | **Base to base flyover** | Flies north from Alpine Meadows over the ridge into Olympic Valley |
| 9 | 1:10–1:18 | **Olympic Village** | Starts close on the Olympic rings wall, then pulls back and up over the village |
| 10 | 1:18–1:27 | **Finale pull-back** | Rotating pull-back to the whole range and Lake Tahoe, then a fade to black |

Each cut has a short dip to black, and the video fades out at the end.

## 3. Titles (add them in your editor if you want them)

The recording has no text. If you want text:
- **Open card:** "Palisades Tahoe: a living 3D ski map", over shot 1 or shot 2.
- **End card:** "kmccann17.github.io/palisades-ski-map · Built with Mapbox", over the last 4 seconds of shot 10.

## 4. Music brief

- **Mood:** big, warm, alpine. Cinematic electronic or post-rock, not EDM.
- **Tempo:** about **100 BPM**, so a bar is 2.4 s. The shots are 7–9 s long, about three bars each, which leaves room to cut on the downbeat.
- **Structure:**
  - **0:00–0:07:** sparse intro under the clouds.
  - **0:07:** the beat comes in on the first flyover.
  - **0:41–0:54:** build through the snow-season orbit as the mountain turns white.
  - **1:18:** final swell on the pull-back, then a fade by 1:27.
- **Licensing:** use a track you have clear rights to, such as one from a stock music library (Artlist, Musicbed, Epidemic) or the YouTube Audio Library.

## 5. Cut-downs

| Format | Shots | Length |
|---|---|---|
| **30 s teaser** | 1 → 3 → 6 (first 8 s) → 8 → 10 | about 0:30 |
| **15 s vertical** | 6 (snow season) → 10, cropped to 9:16 | about 0:15 |
| **GIF / loop** | 6, 10 s at 720p | loops cleanly |

For vertical versions, record with **Letterbox** off and crop the centre of the 16:9 frame.

## 6. Social copy

**LinkedIn / long form**
> I built a living 3D ski map of Palisades Tahoe with Mapbox GL JS and three.js: 242 runs, 44 lifts, thousands of animated skiers and riders, live snow depth from mountain sensors, all on real terrain. Explore it: kmccann17.github.io/palisades-ski-map

**X / short**
> A living 3D ski map of Palisades Tahoe 🏔️ Real terrain, live snow depth, every lift running. Built with @Mapbox + three.js → kmccann17.github.io/palisades-ski-map

## 7. Thumbnails and stills

Go to a shot, pause it, and click **Still 1080p** (or **Thumb 720p**). Turn off **Letterbox** first for a full frame. Good frames:
- **Granite Chief:** about 0:20.
- **Palisades ridge:** about 0:28.
- **Snow season:** about 0:52, with the snow at full depth.
- **Olympic rings:** about 1:10.

To make a before/after pair, take one still at 0:42 and another at 0:53.

## 8. Credits and attribution (required)

Every frame must show the map attribution. The recorder draws "© Mapbox © OpenStreetMap © Maxar" and the Mapbox wordmark into the bottom corners automatically. If you crop or reframe the video, keep them visible or add them back. Add to the video description:

> Map data © Mapbox, © OpenStreetMap contributors. Imagery © Maxar. Snow data: USDA NRCS SNOTEL. Built with Mapbox GL JS and three.js.
