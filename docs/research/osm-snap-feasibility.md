# Live OSM querying for viewport-local Snap

**Question:** How feasible is live OpenStreetMap querying (Overpass or equivalent) for road centerlines and coast/water-edge geometry to power viewport-local Snap — rate limits, query shapes, geometry quality, caching expectations, and failure modes for a local web app?

**Verdict:** Feasible for a **local / low-traffic** Vite app if Snap fetches are **viewport-bounded**, **debounced**, **cached**, and **resilient to 429/504**. Public Overpass is explicitly **not** intended as a production backend for general-purpose apps; stay inside soft daily quotas and treat outages as normal. Prefer highway centerlines via `highway=*` ways with `out geom`; treat sea edges (`natural=coastline`) and inland water (`natural=water` areas/multipolygons) as **separate** pipelines.

---

## 1. What Overpass is for

Overpass is a read-only query API for selected OSM elements (by location, tags, proximity, etc.), optimized for “a few elements within a glimpse or up to roughly 10 million elements in some minutes.” ([OSM Wiki — Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API))

It is **not** a substitute for planet extracts when scraping large regions. Official limitations note that large downloads are better served by planet mirrors. ([OSM Wiki — Overpass API § Limitations](https://wiki.openstreetmap.org/wiki/Overpass_API#Limitations))

---

## 2. Rate limits and fair-use (public FOSSGIS instance)

### Soft daily guideline

For `https://overpass-api.de/api/interpreter` (FOSSGIS):

> You can safely assume that you don't disturb other users when you do less than **10,000 queries per day** and download less than **1 GB data per day**. Be sure … your app or website adds **User-Agent or Referer** headers that uniquely identify your app.

([OSM Wiki — Overpass API § Public instances](https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances); same numbers in [Overpass User’s Manual — Commons](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html))

### Hard / automatic load shedding

From the official Commons manual ([Commons — Quotas](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html)):

| Mechanism | Behavior |
| --- | --- |
| Concurrent slots | Per IP (or user key); status line `Rate limit:` reports slot count (commonly **2** on the public instance). Each request holds a slot for **execution + cooldown**; cooldown grows with server load and run time. |
| Queue | Requests wait up to **15 s** for a slot; otherwise refused. |
| HTTP **429** | Rate-limit denial. |
| HTTP **504** | Server declines based on declared `[timeout:…]` / `[maxsize:…]` vs remaining capacity (or overload). Defaults: **180 s** timeout, **512 MiB** maxsize. |
| Priority | Small/moderate users preferred over heavy users under load. |

Status endpoint: `GET https://overpass-api.de/api/status` (reports slots and running queries). Kill runaway queries: `/api/kill_my_queries` ([command_line docs](https://dev.overpass-api.de/command_line.html)).

### Explicit anti-patterns for apps

The Commons manual lists as **problematic**:

1. Tens of thousands of identical requests/day from one address  
2. Fetching elements one-by-one millions of times  
3. Stitching bboxes to scrape the world  
4. **“Setting up an app for more than just OSM mappers and relying on the public instances as backend”**

([Commons — Magnitudes](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html))

For this product’s standing preference (“online tiles/OSM OK” for a **local** tool), Overpass is acceptable if Snap traffic stays sparse. Shipping a public Cloudflare URL that pan-zooms continuously against Overpass without caching would violate the spirit of (4).

### Other public instances

Wiki lists alternate global endpoints (e.g. Private.coffee, VK Maps) with looser stated limits, plus regional and paid instances. Policies differ; notify operators for large-scale use. ([Public instances table](https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances))

---

## 3. Browser / local-web-app integration

### CORS

Overpass supports browser clients: if `Origin` is sent, responses include `Access-Control-Allow-Origin: *`. OPTIONS implements CORS (`Access-Control-Allow-Methods: GET, POST, OPTIONS`). ([command_line — HTTP methods](https://dev.overpass-api.de/command_line.html))

So the Vite app can `fetch` Overpass **directly** (no same-origin proxy required for CORS). A local proxy remains useful for: custom `User-Agent`, retry/backoff, and hiding endpoint choice.

### Identifying the app

Browsers generally **cannot** set a custom `User-Agent` from page JS. The wiki accepts **Referer** as the alternative identifier. Prefer POST body `data=<query>` so long QL is not URL-length limited; wiki quick-start uses that pattern. ([Overpass API quick start](https://wiki.openstreetmap.org/wiki/Overpass_API#Quick_Start_(60_seconds):_for_Developers/Programmers))

Missing identification can yield **HTTP 406** from some operators (observed during this research when calling without a descriptive User-Agent from a non-browser client).

### Attribution (legal)

OSM data is **ODbL**. Public use requires credit to OpenStreetMap and clarity that data is under ODbL (typically “© OpenStreetMap contributors” linking to https://www.openstreetmap.org/copyright). ([openstreetmap.org/copyright](https://www.openstreetmap.org/copyright); [OSMF Attribution Guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines))

Snap uses OSM geometries even when the basemap is Mapbox — attribute OSM data use separately from tile provider credits when Snap is active.

---

## 4. Recommended query shapes for Snap

### Bounding box

Order is always **south, west, north, east** (decimal degrees). ([Bounding Boxes](https://dev.overpass-api.de/overpass-doc/en/full_data/bbox.html); [Overpass API — map query](https://wiki.openstreetmap.org/wiki/Overpass_API#The_map_query))

### Road centerlines

OSM maps each carriageway as a linear way tagged `highway=*`. With lane markings, the way “should follow the **centre of the main lanes**.” Dual carriageways are separate ways. ([OSM Wiki — Highways § Carriageways](https://wiki.openstreetmap.org/wiki/Highways#Carriageways))

Viewport-local pattern:

```
[out:json][timeout:25];
way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$"]({{bbox}});
out geom;
```

Notes:

- Use **`out geom`** so each way includes a `geometry` array of `{lat,lon}` without a separate node recurse. ([Formats / geom](https://dev.overpass-api.de/overpass-doc/en/targets/formats.html); [QL `out`](https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_QL))
- Optionally crop with `out geom({{bbox}})` so long ways only return segments intersecting the viewport (plus one vertex outside for continuity). ([Bounding Boxes — Crop Output](https://dev.overpass-api.de/overpass-doc/en/full_data/bbox.html))
- Narrow the highway regex for Snap UX (e.g. omit `service`/`footway` unless needed) — denser classes explode payload in cities.
- Do **not** use unfiltered `nwr({{bbox}}); out;` for Snap.

### Sea / ocean edge

`natural=coastline` marks **mean high-water springs (MHWS)** on **ways** (not nodes/relations). Land on the left, water on the right; ways must chain end-to-end. **Not** for lakes/rivers (exception: Caspian Sea). ([Tag:natural=coastline](https://wiki.openstreetmap.org/wiki/Tag:natural%3Dcoastline))

```
[out:json][timeout:25];
way["natural"="coastline"]({{bbox}});
out geom;
```

Coastline ways can be long; prefer `out geom({{bbox}})` cropping.

### Inland water edge

Lakes/ponds: closed ways or **multipolygon** relations with `natural=water` (optionally `water=lake`, etc.). ([Tag:natural=water](https://wiki.openstreetmap.org/wiki/Tag:natural%3Dwater))

For Snap-to-shore:

- Prefer outer ring geometry of water areas intersecting the bbox.
- Relations can explode geometry if you `out geom` without an output bbox — official docs warn of “geometry across half of England” for a tiny relation query. Always crop: `out geom({{bbox}})`. ([Bounding Boxes](https://dev.overpass-api.de/overpass-doc/en/full_data/bbox.html))

River **banks** are often `natural=water` + `water=river` areas, not coastline. Linear `waterway=*` is the flow centerline, usually wrong for “coast snap.” ([Waterways](https://wiki.openstreetmap.org/wiki/Waterways))

### Practical Snap fetch strategy

1. On pan/zoom settle (debounce ~300–500 ms), query **roads** and **water/coast** as **two** small requests (or one union if under timeout).  
2. Cap bbox size / max zoom-out (refuse Snap fetch below e.g. z12–13).  
3. Serialize requests (respect ~2 slots) + exponential backoff on 429/504.  
4. Cache by quantized bbox key (see §6).

---

## 5. Geometry quality expectations

| Feature | What you get | Caveats for Snap |
| --- | --- | --- |
| Roads | Carriageway **centerlines**, not curb/outline | Dual carriageways = two lines; bridges/tunnels split ways; coverage varies by city |
| Coastline | MHWS line segments | Historical PGS imports leave “sawtooth” coasts; imagery offsets can be hundreds of meters; unbroken topology is required for land polygons but Snap only needs local polylines ([coastline tagging](https://wiki.openstreetmap.org/wiki/Tag:natural%3Dcoastline); [Coastline — using data](https://wiki.openstreetmap.org/wiki/Coastline)) |
| Inland water | Area rings / multipolygons | Incomplete lakes; islands as `inner`; processing complexity higher than roads |
| Freshness | Overpass lag “a couple of minutes”; each response has `osm3s.timestamp_osm_base` | ([Limitations — Database lag](https://wiki.openstreetmap.org/wiki/Overpass_API#Limitations)) |
| Processed land polygons | osmdata.openstreetmap.de shapefiles (daily, validated) | Better for basemap land fill than live Snap; not required for segment snap |

**Accuracy is “mapper quality,” not survey grade.** Good enough to align a Shape silhouette to a recognizable road or shore; not for cadastral precision.

---

## 6. Caching expectations

Overpass does not provide a CDN cache contract for interpreter results. Clients must cache.

Recommended for a local web app:

| Layer | Approach |
| --- | --- |
| In-memory | LRU of quantized tiles (e.g. ~0.01° or web-mercator tile ids at Snap zoom) → GeoJSON LineStrings |
| Session | `sessionStorage` / IndexedDB for Place-tab viewports already visited |
| TTL | Hours–days fine for Snap UX; OSM edits rarely matter mid-session |
| Deduping | AbortController cancel in-flight query when viewport moves again |
| Prefetch | Optional pad bbox ~10–20% to reduce refetch while panning |

Soft **1 GB/day** budget: a dense ~1.5 km London road query returned **~1.2 MB JSON / ~1400 ways** in this research (see §8). Uncached slippy-map behavior would burn the daily budget quickly.

---

## 7. Failure modes (design for them)

| Failure | Cause | App behavior |
| --- | --- | --- |
| **429** | Slot/cooldown exhaustion | Back off, read `/api/status`, retry; don’t parallelize |
| **504** | Timeout/maxsize vs load; overload | Shrink bbox, raise timeout carefully, retry later, fall back to last cache |
| **400** | QL syntax | Treat as bug; show “Snap unavailable” |
| **406** | Missing/blocked client identity | Set Referer / proxy User-Agent |
| Empty coast inland | No `natural=coastline` in bbox | Fall back to `natural=water` rings or disable coast Snap |
| Huge payload | Zoomed-out city + all highways | Enforce min zoom / highway filter |
| Multipolygon blow-up | `out geom` without crop | Always `out geom(bbox)` for relations |
| Public instance outage | Shared community infra | Snap optional; Shape Placement still works |
| Cloudflare demo traffic | Many users → one egress IP | Shared rate-limit bucket; prefer client cache + discourage live Overpass on public tunnels |

---

## 8. Spot checks (2026-08-04, `overpass-api.de`)

Empirical (not a guarantee of future performance):

| Query | Result |
| --- | --- |
| London roads bbox `(51.500,-0.130,51.515,-0.100)`, major+residential highways, `out geom` | HTTP 200, **~1.22 MB**, **1421** ways, **~6100** vertices, ~22 s (loaded period) |
| SF coastline `(37.780,-122.420,37.800,-122.390)` | HTTP 200, **~23 KB**, 2 ways |
| Similar SF / Manhattan road queries | HTTP **504** under concurrent load |

Illustrates: viewport road Snap is data-heavy but usable; **504 under load is a first-class failure mode**.

---

## 9. Alternatives / complements

| Approach | Fit for Snap |
| --- | --- |
| **Public Overpass** (this ticket) | Best match for ad-hoc, tag-accurate, viewport queries in a local app |
| **Own Overpass instance** | When usage exceeds guidelines ([Commons](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html)) |
| **Vector tiles** (Mapbox / OpenMapTiles `transportation` + `water`) | Often already loaded for basemap; geometries are **generalized by zoom**, schema ≠ raw OSM tags; good performance fallback ([OpenMapTiles schema](https://openmaptiles.org/schema/); [OSM Wiki — Vector tiles](https://wiki.openstreetmap.org/wiki/Vector_tiles)) |
| **osmdata land/water polygons** | Stable coasts for rendering; heavier offline/asset story ([Coastline rendering notes](https://wiki.openstreetmap.org/wiki/Coastline)) |
| **Main OSM API** | Editing-oriented; wrong tool for bbox feature dumps |

Hybrid that fits this destination: **Overpass for Snap when zoomed in and online**; optional later fallback to vector-tile road layers if Overpass fails.

---

## 10. Feasibility conclusion for this product

| Criterion | Assessment |
| --- | --- |
| Rate limits | OK for local single-user if ≤ few queries per pan settle + cache; soft 10k/1 GB/day; hard ~2 slots |
| Query shapes | Clear: bbox + `highway` regex / `natural=coastline` / `natural=water` + `out geom` (+ crop) |
| Geometry quality | Centerlines + MHWS/water rings; adequate for visual Snap; not survey-grade |
| Caching | Required; otherwise bandwidth and 429/504 risk |
| Failure modes | Expect 429/504/empty; Snap must degrade gracefully |
| Overall | **Yes for local web app with disciplined viewport Snap**; **no** as naïve always-on public Overpass backend for a widely shared tunnel without cache and zoom caps |

---

## Sources (primary)

1. [Overpass API — OSM Wiki](https://wiki.openstreetmap.org/wiki/Overpass_API)  
2. [Overpass User’s Manual — Commons (rate limits / quotas)](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html)  
3. [Overpass — HTTP / CORS / status codes](https://dev.overpass-api.de/command_line.html)  
4. [Overpass — Bounding boxes & `out geom` cropping](https://dev.overpass-api.de/overpass-doc/en/full_data/bbox.html)  
5. [Overpass QL — `out` / geom](https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_QL)  
6. [Highways / carriageway centerlines](https://wiki.openstreetmap.org/wiki/Highways)  
7. [Tag:natural=coastline](https://wiki.openstreetmap.org/wiki/Tag:natural%3Dcoastline)  
8. [Coastline (using / processing notes)](https://wiki.openstreetmap.org/wiki/Coastline)  
9. [Tag:natural=water](https://wiki.openstreetmap.org/wiki/Tag:natural%3Dwater)  
10. [OpenStreetMap copyright / ODbL](https://www.openstreetmap.org/copyright)  
11. [OSMF Licence / Attribution Guidelines](https://osmfoundation.org/wiki/Licence/Attribution_Guidelines)  
12. [OpenMapTiles schema](https://openmaptiles.org/schema/) (complement, not Overpass)  
