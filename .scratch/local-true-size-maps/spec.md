# Spec: Local true-size maps with snap

Handoff from wayfinder map [Local true-size maps with snap](./map.md). Glossary: [`CONTEXT.md`](../../CONTEXT.md).

## Goal

A local Vite + React + TypeScript web app for geographic size/fit comparison via Place tabs, True-size Placement, optional Snap, Area readout, Ruler, and Share URL.

## Session model (locked)

- **Session**: ordered Place tabs, active tab, Basemap backend; Share URL ↔ Session.
- **Place tab**: name + camera + Home Shapes + targeting Placements + per-tab visibility.
- **Shape**: one fixed Home; Outline edit only (no whole drag / no rotation on Home); delete cascades Placements.
- **Placement**: non-Home only; pose = center + rotation°; derived from live Home geometry; ≤1 per (Shape, target); create at target map center / 0°; drag+rotate on target.
- **Apply**: ephemeral UI command → creates Placements; stay on current tab after apply.

## Basemap (locked)

- Adapters: Mapbox GL, MapLibre, Leaflet — full tool parity.
- Default: Mapbox if token present, else MapLibre; Leaflet explicit.
- No-token MapLibre/Leaflet: public OSM-style + attribution.
- Mapbox without token: keep current backend + token entry; switch only after token exists.

## UX chrome (locked)

- Place tabs on top; left sidebar tools + lists + visibility; map canvas.
- Modes: Draw | Outline edit | Placement pose | Ruler; Snap toggle assists Draw/Outline/Pose.
- Apply: Shape selected → checklist of other tabs → Apply.
- Rotate: handle + degrees on Placement.
- New tab: placeholder name, default camera, inline rename; optional search-to-center.

## Share URL (locked)

- Hash fragment (`#v1.…`), URI-safe compression, ~32 KiB soft budget; simplify geometries when over budget.

## Mapbox token (from standing preferences)

- Read `VITE_MAPBOX_TOKEN` from env.
- If missing and user wants Mapbox: UI collects token; local Vite middleware/API writes `.env` safely; reload so Vite picks it up.
- MapLibre/Leaflet remain usable without a token.

## External data

- Loaded boundaries: Nominatim `polygon_geojson`, Polygon/MultiPolygon only, ODbL attribution, ≤1 rps.
- Snap: viewport Overpass roads/coasts, client cache, degrade on 429/504.

## True-size math

- Geodesic bearing + distance relocate (Turf); rotation via bearing offset; GeoJSON shared across backends.

## Tooling

- `make` targets: local run; Cloudflare quick tunnel that opens the browser.

## Out of scope

Accounts, cloud save, multi-pane grid, basemap rotation, full offline, full GIS, mobile polish.

## Test seams (v1)

1. **Session API** — tabs, shapes, apply, cascades, visibility.
2. **True-size geometry** — relocate + rotate preserve area intent (Turf).
3. **Share URL codec** — round-trip Session through hash encode/decode.
