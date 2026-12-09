# Palisades Tahoe 3D Ski Map

This is the permitted upstream overview from [Palisades Ski Map at revision 5ce36ae](https://github.com/kmccann17/palisades-ski-map/tree/5ce36aeb371ebebc11e542f9670c3fe430320c89). Free Ski runs its chase camera, terrain, and Three.js player on this map’s Mapbox instance. Open the game from the project root, or open this directory directly to browse the original map on its own.

The game uses its existing elevation grid at true scale for both Mapbox terrain and ski contact. Zoom out to browse trails and lifts around the skier, or choose **Full resort** to see both mountains. Trail and lift cards add actions to drop in, and the player marker returns you to the chase camera. The original snow compositor starts while you browse, with the game’s winter imagery in place while it loads.

The ski camera uses a side angle while you load and unload. Building footprints near the station lanes become low cutaways at ski zoom. Their full elevations return at wider zoom levels.
