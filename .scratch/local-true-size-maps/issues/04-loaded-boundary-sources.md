# Loaded boundary sources and editability

Type: research  
Status: resolved  
Blocked by:

## Question

What is the best primary source and API pattern for Loaded boundaries (city/country/etc. polygons) suitable for Outline edit afterward — Nominatim and alternatives, polygon availability gaps, nonsense-area failure modes (as on comparecitysizes-style tools), and licensing/usage constraints for a local app?

## Answer

**Nominatim** `search`/`lookup` with `polygon_geojson=1`, accepting only `Polygon`/`MultiPolygon` (prefer admin relations), then copy into an editable Shape for Outline edit. Filter Points, keep MultiPolygons intact, simplify large geometries, show a pick-list for ambiguous admin units. Public API: ≤1 rps, identify UA, no autocomplete, cache, switchable endpoint, OSM/ODbL attribution. Photon ≠ outlines; Overpass secondary; Natural Earth country fallback; Mapbox Boundaries paid/poor fit for editable loads.

Full write-up: [docs/research/loaded-boundary-sources.md](../../../docs/research/loaded-boundary-sources.md)
