# Palisades Free Ski

A local browser skiing game set on Palisades Tahoe and Alpine Meadows. Start at Shirley Bowl, ski freely, board a chair near its lower station, or use the trail map to drop in elsewhere.

From the repository root, run `python3 -m http.server 8080 --bind 127.0.0.1` and open [Free Ski](http://127.0.0.1:8080/?play=1). Mapbox GL JS renders both sides of the resort and Three.js renders the skier, lift chairs, and effects. The renderer requires WebGL and an internet connection. The standalone renderer remains available at [the Three.js view](http://127.0.0.1:8080/free-ski/?renderer=three).

A/D or the arrow keys build ski edge pressure through a turn. Finish the turn across the slope to manage speed. Hold S for progressive braking, or steer while braking for a stronger skid. On steep terrain, start speed checks before a hard turn. If the skis chatter, release the edge and brake before linking the next turn. After a fall, the skier slides to a stop and gets up in place. W tucks at speed and pushes at walking pace on gentle ground. Carry speed over rises, and use S to hold your position if you stall. A fast crest can lift the skis clear of the snow. Drag to look around. Space hops.

Hard turns, long tucks, and rough landings tire the skier’s legs and reduce the grip available for the next turn. Easy gliding, resting, and riding lifts restore leg energy. The HUD shows leg energy as it drops. The ski instruments fade above 12 MPH and reappear as you slow to 8 MPH. Press I or tap the MPH readout to pin or unpin the panels. The speedometer uses distance traveled along the slope during simulation time and displays a dash during loading, riding, and unloading.

Slow down near a lift and press E to glide to the marked loading line. The camera eases to the side while you wait. Chairs and cabins slow for pickup, and beginners’ conveyors carry you with your skis on the belt. Hold W to speed up a ride. At the summit, the lift slows while you stand and bring the skis to the snow. The skier rolls off at lift speed and follows the marked exit toward a nearby run. Turn or brake once clear of the platform to take over the glide. R returns to your drop-in, and P pauses. Escape exits Free Ski from the chase camera. Touch controls are available.

## Original resort map

Scroll, pinch, or use **+ / −** to zoom between the skier and the surrounding slopes and lifts. Press **M** to open the nearby map or return to the chase camera. Select **Full resort** in the sidebar to see both mountains. The original Palisades Tahoe 3D Ski Map is the game’s Mapbox canvas throughout. Free skiing pauses while you zoom or browse and resumes at the same spot when you return.

In the trail map, pick a suggested trail, search by name, or click the trail itself to preview it. **Ski this trail** starts a guided descent near the top. **Guide from here** keeps your starting position. Follow the turquoise gates, trail line, and direction cue with distance remaining. After a run, guidance points to a nearby lift when its base is within reach of the trail finish. All 44 mapped lifts and 315 downhill centerlines are playable. Press **N** or use **Stop guidance** to clear the route. Lift cards still let you visit the base or drop at the summit. **Return to skier** or **Esc** goes back to your current location. [Map source](../index.html)

## Verification

The same skiing simulation applies to every run and open slope at both mountains. Both renderers use the same elevation grid for physics. The default chase camera points at a stable nearby terrain anchor during descents. The visual ski pose uses the height Mapbox reports while the simulation uses the original grid.

From `free-ski/`, run `node tools/check-ski-mechanics.mjs` for shared grip, falls, recovery, momentum, and leg fatigue on the elevation grid, including Bailey’s, Shirley Bowl, and Scott Chute. Run `node tools/check-lift-pickup.mjs` for all 44 lifts and `node tools/check-shirley-simulation.mjs` for the deterministic Shirley lap, MPH, and guidance. Run `python3 tools/check-mapbox-lap.py "Bailey's" "Shirley Bowl" "Scott Chute"` with the server running and Playwright Chromium installed to check Mapbox ski contact, camera framing, the Shirley Bowl lift lap, and Scott Chute fall recovery. To regenerate the terrain tiles after an elevation data change, run `python3 tools/build-terrain.py` with NumPy and Pillow.

## Sources

- Resort layout adapted with permission from [Palisades Ski Map, revision 5ce36ae](https://github.com/kmccann17/palisades-ski-map/tree/5ce36aeb371ebebc11e542f9670c3fe430320c89). Trail and aerialway geometries in `assets/resort.json` are derived from © OpenStreetMap contributors and distributed under [ODbL 1.0](https://www.openstreetmap.org/copyright).
- Local and distant elevation grids are derived from [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) accessed December 8, 2026, including USGS elevation data. [Terrain attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- Winter ground textures and tree coverage use locally processed public-domain [USDA NAIP aerial imagery served by USGS](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer).
- Three.js r160 is distributed under the included MIT license. Barlow Condensed is distributed under the included SIL Open Font License.
