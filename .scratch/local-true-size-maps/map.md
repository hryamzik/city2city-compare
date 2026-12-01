# Local true-size maps with snap

Label: `wayfinder:map`

## Destination

A working local Vite + React + TypeScript web app: Place tabs for cities; load/draw editable Shapes; True-size Placement onto any target Place tab(s) with optional rotation; Snap to roads/coasts via live OSM; Area readout + Ruler; full-session Share URL; Basemap backends Mapbox (required), MapLibre, and Leaflet; `Makefile` targets for local run and a Cloudflare temporary URL that opens the browser.

## Notes

- Domain: geographic size/fit comparison; glossary in `CONTEXT.md` — keep it current via domain-modeling.
- Skills every session should consult: `grilling`, `domain-modeling`, `prototype`, `research`; tracker is local markdown (see `docs/agents/issue-tracker.md`).
- Standing preferences: desktop-first; online tiles/OSM/Nominatim OK; Mapbox token from env with UI→local-server write to `.env` if missing; `make` for local + Cloudflare quick tunnel that opens the browser.
- **Handoff:** destination build started from [spec.md](./spec.md); remaining open tickets (token grilling detail, prototypes) inform polish, not blockers for scaffold.
- Inspired by map2maps / comparecitysizes / thetruesize, but Place-tab UX is this product’s own shape.

## Decisions so far

- [Share URL encoding and size limits](.scratch/local-true-size-maps/issues/05-share-url-encoding.md) — Prefer hash + URI-safe compression (~32 KiB soft); simplify geometries when over budget
- [Live OSM roads and coasts for Snap](.scratch/local-true-size-maps/issues/03-osm-snap-feasibility.md) — Feasible via viewport Overpass + cache; soft 10k/1GB/day, ~2 slots; expect 429/504
- [Loaded boundary sources and editability](.scratch/local-true-size-maps/issues/04-loaded-boundary-sources.md) — Nominatim polygon_geojson → filter Polygon/MultiPolygon admin relations → editable Shape; ≤1 rps + ODbL attribution
- [True-size Placement approaches for web maps](.scratch/local-true-size-maps/issues/02-true-size-placement-approaches.md) — Geodesic bearing+distance relocate (Turf); GeoJSON shared across Mapbox/MapLibre/Leaflet; rotate via bearing offset
- [Session domain model for Shape, Placement, and Place tab](.scratch/local-true-size-maps/issues/01-session-domain-model.md) — Session root; fixed Home; Placements = pose on other tabs; apply creates Placements only; visibility per tab view
- [Basemap backend abstraction across Mapbox, MapLibre, and Leaflet](.scratch/local-true-size-maps/issues/06-basemap-backend-abstraction.md) — Adapter-only backends, full parity; default Mapbox w/ token else MapLibre; OSM tiles when no token
- [Place, rotate, and multi-target apply UX](.scratch/local-true-size-maps/issues/07-place-apply-rotate-ux.md) — Left sidebar tools; apply via tab checklist; rotate handle on Placement; visibility per active tab; Snap as mode toggle

## Not yet specified

- Snap details: which OSM highway/coast tags, tolerance, whole-outline vs edge-segment snap, performance at city scale.
- Whether session also mirrors into `localStorage` in addition to Share URL.
- How Area readout behaves during live rotate/drag.
- Automated test strategy and packaging beyond Makefile/tunnel.

## Out of scope

- Accounts, cloud save, billing, articles, social share product surface.
- map2maps-style multi-pane grid (replaced by Place tabs).
- Rotating the basemap (maps stay north-up); only Shapes/Placements rotate.
- Fully offline tiles/boundaries.
- Mobile polish beyond “not broken.”
- Full GIS (merge, lasso cut, topology).
