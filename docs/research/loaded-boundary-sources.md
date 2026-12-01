# Loaded boundary sources and editability

Research for **Loaded boundary** polygons (city / country / admin outlines) that become editable **Shapes** via **Outline edit**. Domain terms: `CONTEXT.md`. Primary sources cited inline.

## Verdict

**Best primary source for this local app:** OpenStreetMap via **Nominatim** `search` (and occasional `lookup`) with `polygon_geojson=1`, accepting only `Polygon` / `MultiPolygon` results—preferably `osm_type=relation` administrative boundaries. Treat Nominatim as **name → OSM object + geometry**, then copy the geometry into an editable Shape (vertices/rings) for Outline edit.

**Do not** rely on Photon/Mapbox Geocoding for outlines (points / bbox only). Reserve **Overpass** for known OSM IDs or repairs; **Natural Earth** as a public-domain country-scale fallback; **Mapbox Boundaries** / **Who’s On First** only if you accept paid access or multi-source licensing complexity.

## Recommended API pattern

### 1. Search → filter → load Shape

User-triggered (not bulk) Nominatim search:

```http
GET https://nominatim.openstreetmap.org/search
  ?q={name}
  &format=jsonv2
  &polygon_geojson=1
  &addressdetails=1
  &limit=5
  &featureType=city   # or state | country | settlement as appropriate
```

Documented parameters: free-form / structured search, `featureType`, `polygon_geojson` / `polygon_threshold`, layer filters. ([Nominatim Search API](https://nominatim.org/release-docs/latest/api/Search/))

**Client rules before creating a Loaded boundary:**

| Rule | Why |
| --- | --- |
| Keep results whose `geojson.type` is `Polygon` or `MultiPolygon` | Points cannot become an outline ([citysize README](https://github.com/x8BitRain/citysize); Output docs: without polygon params you get centroid only — [Place Output Formats](https://nominatim.org/release-docs/latest/api/Output/)) |
| Prefer `osm_type=relation` (then closed `way`) over `node` | Admin areas are modeled as `boundary` relations with outer/inner rings ([OSM wiki: Relation:boundary](https://wiki.openstreetmap.org/wiki/Relation:boundary); [Tag:boundary=administrative](https://wiki.openstreetmap.org/wiki/Tag:boundary%3Dadministrative)) |
| Prefer `category=boundary` + `type=administrative` when present | Matches OSM admin polygons, not POIs or place labels |
| Show a short pick-list (not silent first-hit) | Same name → different admin levels / countries (e.g. Greater London vs City of London; Paris FR vs Paris TX) — observed on live Nominatim `featureType=city` for “London” / “Paris” |
| Optional `polygon_threshold` (degrees) | Server-side simplify with topology preserved ([Search API](https://nominatim.org/release-docs/latest/api/Search/)) — good default before Outline edit / Share URL size |
| Persist `osm_type` + `osm_id` (+ `class` if needed), not `place_id` | `place_id` is installation-local and unstable ([Output notes](https://nominatim.org/release-docs/latest/api/Output/)) |

`format=geojson` also works; still pass `polygon_geojson=1` to get full geometry instead of the centroid ([Output Formats](https://nominatim.org/release-docs/latest/api/Output/)).

### 2. Lookup when OSM id is already known

```http
GET https://nominatim.openstreetmap.org/lookup
  ?osm_ids=R175342
  &format=jsonv2
  &polygon_geojson=1
```

Same polygon parameters as search ([Lookup API](https://nominatim.org/release-docs/latest/api/Lookup/)). Useful after the user picks a search hit, or for Share URL rehydration by OSM id + cached geometry.

### 3. Hand off to Outline edit

Copy GeoJSON coordinates into the Shape model:

- Preserve **MultiPolygon** and **inner rings** (holes / enclaves) — OSM boundaries use outer/inner members ([Relation:boundary](https://wiki.openstreetmap.org/wiki/Relation:boundary)).
- Enable vertex add/move/delete and ring delete so users can remove nonsense parts (product definition of Loaded boundary / Outline edit in `CONTEXT.md`).
- Optionally further simplify client-side for drag performance and Share URL budgets (see `docs/research/share-url-encoding.md`).

### 4. Public Nominatim usage constraints (hard)

Applies to `nominatim.openstreetmap.org` only ([Nominatim Usage Policy](https://operations.osmfoundation.org/policies/nominatim/)):

- Absolute max **1 request/second**; limits apply **per application** (sum of all users).
- Valid **User-Agent** or **Referer** identifying the app (stock library agents rejected).
- **No client-side autocomplete** against the public API.
- No systematic scraping (complete lists of towns, grid reverse, etc.).
- Apps must be able to **switch service without a software update** (proxy/config ideal); cache results.
- Include contact `email=` when making larger volumes.
- Display attribution suitable for the medium.

For a moderate local / desktop-first tool with user-triggered loads, public Nominatim is explicitly OK under those rules. Bulk or productized geocoding → self-host or commercial Nominatim hosts listed on the [OSM Nominatim wiki](https://wiki.openstreetmap.org/wiki/Nominatim).

**Do not use** the public **Details** endpoint in the app: “may not [be] used in scripts or bots at all.” It documents that Nominatim **links place nodes to administrative boundaries** (`linkedplaces`), which explains why search can return a node *or* a boundary for the “same” city—but Details is debug-only on the public instance ([Details API](https://nominatim.org/release-docs/latest/api/Details/)). Prefer filtering search/lookup geometries instead.

## Polygon availability gaps

| Gap | What happens | Mitigation |
| --- | --- | --- |
| Place is only a **node** (`place=city` etc.) | `polygon_geojson` yields a **Point**; no outline | Filter out Points; if only Points, tell user “no boundary in OSM” or try Overpass/other name |
| Wrong / tiny admin unit ranked first | e.g. City of London ≪ Greater London | Pick-list + `featureType`; show bbox/area preview before commit |
| Name ambiguity | Multiple cities worldwide | `countrycodes`, address display, map preview |
| Incomplete / disputed OSM mapping | Missing suburbs, weird coastal cuts, outdated imports | Outline edit; OSM is best-effort community data ([boundary tagging](https://wiki.openstreetmap.org/wiki/Tag:boundary%3Dadministrative)) |
| Huge vertex counts | Countries / detailed coasts (Spain ~29k verts, Tokyo ~15k in spot checks) | `polygon_threshold` + client simplify |
| Antimeridian / world-wrapping bbox | Bounding boxes can explode near ±180° ([Output notes / issue 184](https://nominatim.org/release-docs/latest/api/Output/)) | Prefer polygon area over bbox for Area readout |

Live spot checks (Nominatim public API, 2026-08-04, `polygon_geojson=1`): Berlin, Tokyo, Spain, Singapore, New York City, Paris returned relation **Polygon/MultiPolygon** geometries. That does **not** mean every settlement has a boundary—coverage is OSM-dependent.

## Nonsense-area failure modes (comparecitysizes-style)

Documented by Nominatim-powered **citysize** (comparecitysizes-class tool) ([README](https://raw.githubusercontent.com/x8BitRain/citysize/master/README.md)) and OSM community reports:

1. **Accepting Point / first hit without geometry filter** — Singapore example in citysize: first result Point, second has Polygon; Points “can’t be rendered as a shape.”
2. **Flattening MultiPolygon to the first ring** — Spain / Tokyo rendered as “small islands” or missing regions when only the first coordinates array is kept.
3. **No simplify on large GeoJSON** — Russia-scale outlines fail or lag; “minifier” / simplify required.
4. **Using bounding box as the “shape”** — rectangular nonsense area vs true outline (common geocoder pitfall; Nominatim always has `boundingbox`, full geometry only with `polygon_*`).
5. **Admin-level mismatch** — loading a downtown/label node or small borough and treating it as the metro city (community: Berlin node vs boundary relation — [OSM forum thread](https://community.openstreetmap.org/t/wrong-boundingbox-coordinates-for-some-cities/67869)).
6. **Water / exclaves / enclaves** — OSM admin polygons may include water or complex enclaves; looks “wrong” for casual size comparison → Outline edit is the product fix.

**App guardrails:** reject non-area geometries; full MultiPolygon support; preview + area estimate before commit; default simplify; Outline edit mandatory path for Loaded boundaries.

## Alternatives (when to use)

| Source | Polygons? | Role for this app |
| --- | --- | --- |
| **Nominatim** | Yes (`polygon_geojson`) | **Primary** — search + geometry, OSM-aligned with Snap |
| **Overpass API** | Yes (`out geom` on boundary relations) | Secondary — fetch/rebuild geometry by id or `is_in`; heavier; public commons expect ~≤10k req/day and not as a mass-app backend ([Overpass Commons](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html); [Overpass wiki](https://wiki.openstreetmap.org/wiki/Overpass_API)) |
| **Photon** (komoot) | **No** — GeoJSON **Point** only | Search/autocomplete UX only; still need Nominatim/Overpass for outlines ([photon.komoot.io](https://photon.komoot.io/)) |
| **Pelias / Geocode Earth** | Depends on deploy; often WoF/OA | Commercial/hosted alternative; not required for v1 ([OSM Geocoding wiki](https://wiki.openstreetmap.org/wiki/Geocoding)) |
| **Natural Earth** | Yes (cartographic admin) | **Country / region fallback**, public domain, no permission needed ([Terms of Use](https://www.naturalearthdata.com/about/terms-of-use/)); not city-complete |
| **Who’s On First** | Yes (locality+), downloads/API | Rich gazetteer; **complex multi-source licenses** — attribution to WOF + underlying sources ([WOF licenses](https://whosonfirst.org/docs/licenses/)) |
| **Mapbox Boundaries** | Yes (tiles / paid GeoJSON flat files) | Enterprise; city/admin tiles need account access; raw editable GeoJSON needs **flat-file license**; free tier is mainly countries ([Boundaries guides](https://docs.mapbox.com/data/boundaries/guides/)). Poor fit for “load → Outline edit” without that license |
| **Self-hosted Nominatim / Geofabrik etc.** | Same API | If usage grows past public policy |

## Licensing for a local app

### OSM data (ODbL)

OSM data is **ODbL** ([openstreetmap.org/copyright](https://www.openstreetmap.org/copyright); [ODbL summary](https://opendatacommons.org/licenses/odbl/summary/)):

- **Attribute** OpenStreetMap / ODbL (safe harbour: visible credit + link to copyright page for interactive maps — [OSMF Attribution Guidelines](https://wiki.osmfoundation.org/wiki/Licence/Attribution_Guidelines)).
- **Share-alike** applies to publicly used **Derivative Databases** (adapted OSM database), not to ordinary map Produced Works.
- Geocoding guideline: individual geocoding results that are names / addresses / lat–lon are **insubstantial**; collections that systematically aggregate substantial Primary Features can become Derivative Databases ([Geocoding Guideline](https://wiki.osmfoundation.org/wiki/Licence/Community_Guidelines/Geocoding_-_Guideline)). Full boundary **polygons** are richer than that name/latlon safe harbour wording—but a **small, user-triggered set** of area features fits the **Substantial** guideline’s “insubstantial” examples (an area outline counts as one Feature; &lt;100 Features one-off is explicitly OK) ([Substantial Guideline](https://wiki.osmfoundation.org/wiki/Licence/Community_Guidelines/Substantial_-_Guideline)). Nominatim policy likewise notes small extractions are likely fair use under ODbL ([Usage Policy](https://operations.osmfoundation.org/policies/nominatim/)).

**Practical for map-compare:** load a few city/country outlines per session, cache them, attribute OSM on the map/About. Do **not** ship a redistributed bulk boundary database scraped from Nominatim. User **Outline edit** of a Loaded boundary in a Share URL is fine; if you ever **publish** a substantial adapted boundary dataset derived from OSM, offer it under ODbL.

### Basemap vs boundaries

Mapbox basemap tiles have their own ToS/attribution; that is separate from OSM boundary licensing. Using Mapbox GL for rendering does not replace OSM attribution for Loaded boundaries sourced from Nominatim/OSM.

### Natural Earth / WOF / Mapbox Boundaries

- Natural Earth: public domain ([terms](https://www.naturalearthdata.com/about/terms-of-use/)).
- WOF: credit WOF + respect per-source licenses ([licenses](https://whosonfirst.org/docs/licenses/)).
- Mapbox Boundaries: product license / sales access ([guides](https://docs.mapbox.com/data/boundaries/guides/)).

## Recommendation summary

1. **Implement Loaded boundary** as: Nominatim search (`polygon_geojson=1` + geometry filter + admin preference) → GeoJSON → editable Shape → Outline edit.
2. **Comply** with public Nominatim policy (1 rps, UA, no autocomplete, cache, switchable endpoint, attribution).
3. **Engineer against** Point hits, MultiPolygon truncation, bbox-as-shape, and huge vertex counts—the failure modes that make comparecitysizes-style tools look “nonsense.”
4. Keep Overpass / Natural Earth as escapes; skip Mapbox Boundaries for v1 editable loads unless licensing is purchased for flat GeoJSON.
