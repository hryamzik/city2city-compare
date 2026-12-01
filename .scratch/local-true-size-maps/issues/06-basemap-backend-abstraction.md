# Basemap backend abstraction across Mapbox, MapLibre, and Leaflet

Type: grilling  
Status: resolved  
Blocked by: 01

## Question

How should one app session abstract Mapbox GL, MapLibre, and Leaflet so Place tabs, Shapes, Placements, Outline edit, Snap, Ruler, and Area readout behave as one product — what must be shared vs backend-specific, and what is the default when the Mapbox token is missing?

## Answer

Basemap backend is a **Session-level render/input adapter** only: Session state, GeoJSON, True-size math, Area readout, Snap, and Ruler are shared; each backend owns tiles/style, camera, overlays, and pointer hit-testing. **Full tool parity** across Mapbox GL, MapLibre, and Leaflet. **Defaults:** Mapbox GL when a token is present, otherwise MapLibre (Leaflet explicit). No-token MapLibre/Leaflet use a public OSM-style basemap + attribution. Choosing Mapbox without a token keeps the current backend and opens token entry (see Mapbox token UI ticket); switch only after a token exists. Switching backend remounts the map without rewriting Session contents.

Glossary: [`CONTEXT.md`](../../../CONTEXT.md).
