# Live OSM roads and coasts for Snap

Type: research  
Status: resolved  
Blocked by:

## Question

How feasible is live OpenStreetMap querying (Overpass or equivalent) for road centerlines and coast/water-edge geometry to power viewport-local Snap — rate limits, query shapes, geometry quality, caching expectations, and failure modes for a local web app?

## Answer

Feasible for a local/low-traffic app: viewport-bounded Overpass QL (`highway=*` centerlines + `natural=coastline` / `natural=water` with `out geom`), soft ~10k queries / 1 GB/day and ~2 concurrent slots on overpass-api.de, client cache + debounce required, expect 429/504 and degrade Snap. Not suitable as an uncached public-backend. Details: [docs/research/osm-snap-feasibility.md](../../../docs/research/osm-snap-feasibility.md).
