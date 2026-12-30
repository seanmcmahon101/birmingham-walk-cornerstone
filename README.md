# Birmingham Morning Walk — Cornerstone Reconstruction

Interactive 2D route map and 3D point-cloud views generated with [Cornerstone](https://github.com/kieran514/Cornerstone) from an 85-minute Birmingham walking tour (`01:20`–`1:25:00`, no GPS recorded).

**Live interactive viewer:** https://seanmcmahon101.github.io/birmingham-walk-cornerstone/

## Summary
- **Sections:** 11 (`walk01`–`walk11`, reconstructed independently from landmark start estimates)
- **Estimated distance:** 4.81 km
- **Track samples:** 50,200 positions at 10 Hz (`track.csv` and `walk.gpx`)
- **3D point cloud:** 23.82 million points across 11 binary scenes (`walkNN/scene/video.bin`)
- **Source video:** [Birmingham Walking Tour in the Morning](https://youtu.be/IlzFH4yE2Z8)

## Using the viewer
- **Sections** opens each part of the walk. **To check** lists the places most likely to be wrong, worst first: gaps of 25 m or more between sections, peaks of 4 m/s or more, and confidence below 0.5 for 30 s or more. The limits are at the top of `assets/app.js`.
- The strip under the map shows confidence, speed and gaps for the whole walk. Click or drag to go to a moment.
- **Copy link** gives a link to the current moment, such as `#t=2813` (seconds in the source video). The same link works on the section map and 3D pages.

## Editing the pages
- The overview is `index.html` with `assets/app.js` and `assets/app.css`. The 3D pages share `assets/scene3d.js`.
- `python tools/build_pages.py` rewrites the 3D pages and adapts new Cornerstone 2D pages. Run it after copying in new Cornerstone output.

## Notes & Known Limitations
- **Visual-only positioning:** No GPS track was recorded; positions are estimated from camera motion (MapAnything-Apache) and OpenStreetMap (Cornerstone-Compass v2). Each section starts from a landmark estimate, so small gaps appear at section boundaries.
- **Heights:** UK Environment Agency 1 m lidar rate-limited requests (HTTP 429), so Cornerstone fell back to Copernicus 30 m DEM elevations.
- **Indoor & open-square drift:**
  - `walk05` compressed while passing indoors through Grand Central / New Street station past Ozzy the Bull (`132 m` south of the New Street pin).
  - `walk06` has a brief ~3 s speed spike while nearly stationary in Victoria Square before finishing facing Chamberlain Memorial.
  - `walk07` drifted north toward Cambridge Street while panning in Chamberlain Square (`167 m` from the `walk08` pin).
  - `walk11` has higher uncertainty under the Broad Street canal bridge/towpath before finishing at Gas Street Basin.
