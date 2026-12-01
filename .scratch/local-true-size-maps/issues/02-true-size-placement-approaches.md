# True-size Placement approaches for web maps

Type: research  
Status: resolved  
Blocked by:

## Question

What proven approaches exist for True-size Placement of polygons on Web Mercator web maps (preserve real-world area/outline when moving a Shape to another latitude), and which libraries or algorithms fit a Vite + React app that must also support rotation and work across Mapbox GL, MapLibre, and Leaflet?

## Answer

**Use geodesic polar-offset (bearing + distance from Placement center → rebuild with `destination`), plus rotation by offsetting bearings.** That is the leaflet-truesize / True Size pattern: geographic WGS84 GeoJSON stays correct under Web Mercator, so on-screen size tracks real latitude scale instead of a Mercator paste. Keep the math in Turf (`bearing` / `distance` / `destination`, optional `transformRotate` for rhumb rotation; `area` for Area readout); do not depend on the Leaflet-only `leaflet-truesize` plugin—feed the same GeoJSON into Mapbox GL, MapLibre, and Leaflet adapters. Skip screen-space copy and lon/lat `transformScale` “Mercator fixes.” GeographicLib is optional for ellipsoidal precision.

Full write-up with citations: [docs/research/true-size-placement-approaches.md](../../../docs/research/true-size-placement-approaches.md)
