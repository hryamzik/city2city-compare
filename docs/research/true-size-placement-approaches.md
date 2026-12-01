# True-size Placement approaches for Web Mercator web maps

**Question:** What proven approaches exist for True-size Placement of polygons on Web Mercator web maps (preserve real-world area/outline when moving a Shape to another latitude), and which libraries or algorithms fit a Vite + React app that must also support rotation and work across Mapbox GL, MapLibre, and Leaflet?

**Date:** 2026-08-04  
**Domain terms:** Shape, Placement, True-size Placement, Basemap backend (see `CONTEXT.md`)

---

## Verdict

Use a **basemap-agnostic geodesic polar-offset**: store each Shape vertex as `(bearing, geodesic distance)` from a Placement center (Home place), then rebuild WGS84 lon/lat at the target center with the direct geodesic (or spherical Haversine) problem. Optionally add a rotation angle to every bearing. Feed the resulting GeoJSON to Mapbox GL / MapLibre / Leaflet as ordinary GeoJSON overlays.

This is the algorithm behind [leaflet-truesize](https://github.com/wbkd/leaflet-truesize) (Turf `bearing` + `distance` + `destination`) and is the spherical form of recentering an **azimuthal equidistant** representation. Do **not** copy Mercator screen/pixel coordinates. Prefer **Turf** for city-scale Shapes in a Vite + React app; use **GeographicLib** only if ellipsoidal fidelity matters. Keep **`leaflet-truesize` itself Leaflet-only**—reuse the idea, not the plugin, for multi-backend support.

---

## Why Web Mercator needs special Placement

All three target Basemap backends render (or default to) **Web Mercator / Pseudo-Mercator (EPSG:3857)** for tiles and map display:

- EPSG registry: scope is “Web mapping and visualisation”; CRS uses spherical Mercator development of ellipsoidal coordinates ([epsg.io/3857](https://epsg.io/3857)).
- Mapbox GL JS: default projection is Web Mercator (`mercator`) ([Mapbox projections guide](https://docs.mapbox.com/mapbox-gl-js/guides/projections/)).
- Overlay data for Mapbox/MapLibre GeoJSON sources and Leaflet `L.geoJSON` is **WGS84 lon/lat** (EPSG:4326 / GeoJSON), not projected meters—the map projects on draw.

Classic Mercator scale at latitude φ (radians) is linear factor \(k = \sec\phi = 1/\cos\phi\); **area** scales as \(k^2 = \sec^2\phi\) ([Wikipedia: Mercator projection](https://en.wikipedia.org/wiki/Mercator_projection)). At 60° latitude, linear scale ≈ 2 and area ≈ 4× relative to the equator. Pasting a Shape by copying Mercator screen coordinates therefore **inflates or shrinks** its apparent size with latitude—the opposite of True-size Placement.

---

## Proven approaches

### 1. Geodesic polar-offset (bearing + distance) — **recommended**

**Idea:** Treat the Shape as a star of great-circle (or geodesic) rays from an anchor (typically the polygon center / centroid). At the Home place, for each vertex record:

- `bearing` from center → vertex  
- `distance` (e.g. kilometers) from center → vertex  

At a new Placement center \(C'\), rebuild each vertex with the **direct** problem: destination\((C', distance, bearing + rotation)\).

**Why this preserves “true size” on Mercator:** Geometry stays in geographic lon/lat with fixed ground distances/azimuths from the anchor. When the Basemap projects those coordinates to Web Mercator, the on-screen footprint shrinks near the equator and grows toward the poles **exactly as a real landmass of that size would**—you are not counteracting Mercator in screen space; you are placing a geographically consistent outline.

**Proven implementation:** [wbkd/leaflet-truesize](https://github.com/wbkd/leaflet-truesize) (v3.1.0) does exactly this on drag:

1. On add: `_initialBearingDistance = coordAll(feature).map(coord => ({ bearing: turf.bearing(center, coord), distance: turf.distance(center, coord) }))`  
2. On move: `turf.destination(newCenter, distance, bearing)` for each vertex, then replace the GeoJSON layer  

Source: [src/index.js](https://raw.githubusercontent.com/wbkd/leaflet-truesize/master/src/index.js); deps documented in [package.json](https://unpkg.com/leaflet-truesize@3.1.0/package.json) (`@turf/bearing`, `@turf/distance`, `@turf/destination`, `@turf/meta`). Docs/demo: [wbkd.github.io/leaflet-truesize](https://wbkd.github.io/leaflet-truesize/). Inspiration cited: [thetruesize.com](https://thetruesize.com/).

**Geometric meaning:** Distances and azimuths from the center are preserved—the defining property of the **azimuthal equidistant** projection ([Wikipedia: Azimuthal equidistant projection](https://en.wikipedia.org/wiki/Azimuthal_equidistant_projection); [d3.geoAzimuthalEquidistant](https://d3js.org/d3-geo/azimuthal#azimuthalEquidistant)). Relocating the center is “re-anchor and invert,” not a Mercator paste.

**Rotation:** Add Placement rotation \(α\) to every stored bearing before `destination`. Equivalent geodesic rotation around the Placement center. (Turf’s `transformRotate` is a close cousin but uses **rhumb** bearing/distance—see approach 2.)

**Libraries:**

| Piece | Primary API | Notes |
| --- | --- | --- |
| Spherical direct/inverse | [@turf/destination](https://turfjs.org/docs/api/destination), [@turf/bearing](https://turfjs.org/docs/api/bearing), [@turf/distance](https://turfjs.org/docs/api/distance) | Haversine; city-scale fine |
| Rotation helper | [@turf/transformRotate](https://turfjs.org/docs/api/transformRotate) | Rhumb-based (see caveats) |
| Area readout | [@turf/area](https://turfjs.org/docs/api/area) | Geodesic area in m² |
| Ellipsoidal geodesic | [geographiclib-geodesic](https://www.npmjs.com/package/geographiclib-geodesic) `Geodesic.WGS84.Direct` / `Inverse` | Higher fidelity ([GeographicLib JS docs](https://geographiclib.sourceforge.io/html/js/index.html)) |

**Caveats:**

- Shape is exact only relative to the **chosen center**. Far from the center, pairwise edge lengths/angles are not globally isometric (azimuthal equidistant is perfect from the center only). For city/region Shapes this is the industry-standard tradeoff used by leaflet-truesize / True Size-style tools.
- Very large multipolygons (country-scale vertex counts) need simplification for drag performance (noted by consumers such as [citysize](https://github.com/x8BitRain/citysize)).
- `leaflet-truesize` is **Leaflet-coupled** (draggable path hooks). For Mapbox/MapLibre, run the same Turf math and `setData` / `L.geoJSON` update yourself.

---

### 2. Rhumb-line translate / rotate (Turf transforms)

**Idea:** Move or rotate every vertex along a **rhumb line** (constant compass bearing)—natural on Mercator charts.

- [`transformTranslate`](https://turfjs.org/docs/api/transformTranslate): each point via `rhumbDestination`; docs warn that moving points individually **can change overall shape**, depending on distance and projection.
- [`transformRotate`](https://turfjs.org/docs/api/transformRotate): source uses `rhumbBearing` + `rhumbDistance` + `rhumbDestination` around a pivot ([turf-transform-rotate/index.ts](https://github.com/Turfjs/turf/blob/master/packages/turf-transform-rotate/index.ts)).

**Fit:** Good for **rotation after** a geodesic Placement, or for small shifts. Weaker as the sole True-size relocate over long north–south moves versus approach 1 (rhumb ≠ great-circle; Turf’s own translate docs acknowledge shape change).

---

### 3. Mercator scale-factor correction in projected space

**Idea:** In EPSG:3857 meters, scale geometry about its center by \(\cos\phi_{\text{target}} / \cos\phi_{\text{home}}\) (linear) so **screen** size matches what a true-area feature would have at the target latitude—because Mercator linear scale is \(\sec\phi\).

**When used:** Educational demos that drag country outlines on a fixed Mercator canvas and resize by latitude (scale factor \(1/\cos\phi\)). Matches the math in [Wikipedia Mercator](https://en.wikipedia.org/wiki/Mercator_projection) but is a **display correction**, not a geographic Placement of lon/lat vertices.

**Fit for this app:** Inferior to approach 1 when Basemap backends expect WGS84 GeoJSON and already apply Web Mercator. Avoid applying [`transformScale`](https://turfjs.org/docs/api/transformScale) on lon/lat degrees as a “Mercator fix”—that scales geographic coordinates as if planar, which is not the Mercator meter scale factor.

---

### 4. Local meter CRS: project → rigid motion → unproject

**Idea:** Project Home-place vertices to a local projected CRS (azimuthal equidistant, azimuthal equal-area, or UTM), apply 2D translate/rotate in meters, unproject to WGS84.

**Libraries:** [d3-geo](https://d3js.org/d3-geo/azimuthal) `geoAzimuthalEquidistant` / `geoAzimuthalEqualArea`; [Proj4js](https://github.com/proj4js/proj4js) with EPSG definitions; GeographicLib azimuthal helpers on the ellipsoid.

**Fit:** Correct and flexible for GIS-grade work; heavier than Turf polar-offset for a Vite + React comparison app. Approach 1 is the lightweight special case of “azimuthal equidistant about the Placement center” without a full projection pipeline.

---

## Basemap backend fit (Mapbox GL, MapLibre, Leaflet)

| Requirement | Implication |
| --- | --- |
| Shared geometry model | Keep Shapes/Placements as **GeoJSON Polygon/MultiPolygon in WGS84**. MapLibre [`GeoJSONSource.setData`](https://maplibre.org/maplibre-gl-js/docs/API/classes/GeoJSONSource/), Mapbox GeoJSON sources, and [Leaflet GeoJSON](https://leafletjs.com/reference.html#geojson) all consume that. |
| True-size math | Pure functions (Turf / GeographicLib)—**no** map API in the transform. Swap Basemap backend without changing Placement math. |
| Drag / rotate UX | Map-specific pointer handlers; on each update, recompute GeoJSON and push to the active source/layer. |
| Do not use | `leaflet-truesize` as a shared dependency (Leaflet-only). Screen-space copy across Place tabs. |

---

## Recommendation for map-compare (Vite + React + TS)

1. **Canonical Placement model:** `{ homeGeoJSON, center, rotationDeg }` or precomputed `{ center, rotationDeg, vertices: [{ bearing, distanceKm }] }`.  
2. **Relocate:** approach 1 (`bearing` / `distance` / `destination`), then optional rotation by offsetting bearings (preferred for consistency) or `transformRotate` for rhumb rotation.  
3. **Render:** one GeoJSON adapter per Basemap backend.  
4. **Area readout:** `turf.area` (or GeographicLib `PolygonArea`) on the geographic polygon—not pixel area.  
5. **Dependencies:** `@turf/bearing`, `@turf/distance`, `@turf/destination`, `@turf/area`, optionally `@turf/transform-rotate` / `@turf/centroid`; add `geographiclib-geodesic` only if city-scale Haversine proves insufficient.

---

## Sources (primary)

1. [EPSG:3857 — WGS 84 / Pseudo-Mercator](https://epsg.io/3857) — CRS definition and web-mapping scope.  
2. [Wikipedia: Mercator projection](https://en.wikipedia.org/wiki/Mercator_projection) — scale \(k=\sec\phi\), area \(hk=\sec^2\phi\).  
3. [Mapbox GL JS projections guide](https://docs.mapbox.com/mapbox-gl-js/guides/projections/) — Web Mercator default.  
4. [MapLibre GeoJSONSource](https://maplibre.org/maplibre-gl-js/docs/API/classes/GeoJSONSource/) — WGS84 GeoJSON overlays.  
5. [Leaflet GeoJSON](https://leafletjs.com/reference.html#geojson) — GeoJSON layer API.  
6. [leaflet-truesize source](https://github.com/wbkd/leaflet-truesize/blob/master/src/index.js) + [npm package](https://www.npmjs.com/package/leaflet-truesize) — production True Size algorithm (Turf bearing/distance/destination).  
7. [Turf destination](https://turfjs.org/docs/api/destination) / [bearing](https://turfjs.org/docs/api/bearing) / [transformRotate](https://turfjs.org/docs/api/transformRotate) / [transformTranslate](https://turfjs.org/docs/api/transformTranslate) / [area](https://turfjs.org/docs/api/area) — official APIs and Haversine/rhumb behavior.  
8. [Turf transform-rotate source](https://github.com/Turfjs/turf/blob/master/packages/turf-transform-rotate/index.ts) — rhumb rotate implementation.  
9. [Wikipedia: Azimuthal equidistant projection](https://en.wikipedia.org/wiki/Azimuthal_equidistant_projection) — center-correct distance and azimuth.  
10. [d3-geo azimuthal projections](https://d3js.org/d3-geo/azimuthal#azimuthalEquidistant) — `geoAzimuthalEquidistant`.  
11. [GeographicLib JavaScript](https://geographiclib.sourceforge.io/html/js/index.html) / [geographiclib-geodesic](https://www.npmjs.com/package/geographiclib-geodesic) — ellipsoidal Direct/Inverse.  
12. [webkid: Leaflet Truesize](https://webkid.io/blog/leaflet-truesize/) — author note; inspired by thetruesize.com.
