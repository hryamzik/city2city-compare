# Share URL encoding and size limits

Research for full-session Share URL restoration (Place tabs, Shape geometries, Placements with rotation/visibility, basemap choice). Primary sources cited inline.

## Verdict

For a client-only Vite SPA, put the session payload in the **URL fragment (hash)**, not the query string. Compress a compact JSON snapshot with **URI-safe compression** (`lz-string`’s `compressToEncodedURIComponent`, or deflate/zlib + base64url). Keep a **soft budget around 8–32 KiB** for paste/share UX; browsers allow far more (Firefox ~1 MiB standard URL, Chromium/WebKit IPC ~2 MiB). **Simplify Shape geometries** when the compressed hash exceeds that soft budget—especially Loaded boundaries—rather than relying on compression alone.

Note: `CONTEXT.md` currently defines Share URL as “query encodes…”. Prefer hash for large sessions; update the glossary if that becomes the product decision.

## Query vs hash

| Concern | Query (`?…`) | Fragment (`#…`) |
| --- | --- | --- |
| Sent to server / proxies / CDN / tunnel | Yes (request target) | No — stripped before dereference |
| Server / proxy length pressure | Yes (414, header limits) | No for static file GET |
| Browser total-URL limits | Apply | Apply (fragment counts toward total URL length) |
| Good for full-session geometry | Poor beyond ~8 KiB | Preferred |

**Fragment is client-side.** MDN: the fragment “is not sent to the server when the URI is requested; it is processed by the client… after the resource is retrieved.” ([MDN: URI fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment))

**RFC 3986:** the fragment is separated from the rest of the URI prior to dereference; identifying information in the fragment is not used in scheme-specific processing of the primary resource. ([RFC 3986 §3.5](https://www.rfc-editor.org/rfc/rfc3986#section-3.5))

**HTTP length expectations (query-relevant).** RFC 9110 recommends that senders and recipients support URIs of **at least 8000 octets** in protocol elements; there is no fixed maximum. ([RFC 9110 §2.3](https://www.rfc-editor.org/rfc/rfc9110.html#section-2.3)) RFC 9112: servers that refuse a too-long request-target respond **414 URI Too Long**; ad hoc request-line limits exist; **8000 octets** is the recommended minimum for request-line length. ([RFC 9112 §3](https://www.rfc-editor.org/rfc/rfc9112.html#name-request-line))

**Implication:** a Cloudflare quick tunnel or any static host that receives `GET /?huge=…` can fail at proxies or origin long before browser limits. A hash payload loads as `GET /` (or `/index.html`) and restores state in JS from `location.hash`.

## Browser / engine hard limits (modern)

These are **total URL** caps (scheme + host + path + query + fragment), not fragment-only.

| Engine | Practical hard limit | Source |
| --- | --- | --- |
| **Chromium** | **2 097 152** characters (`kMaxURLChars`); longer URLs over Mojo become empty/invalid | [Chromium URL display guidelines](https://chromium.googlesource.com/chromium/src/+/HEAD/docs/security/url_display_guidelines/url_display_guidelines.md) (“Chrome limits URLs to a maximum length of 2MB…”); [url.mojom `kMaxURLChars`](https://chromium.googlesource.com/chromium/src/+/HEAD/url/mojom/url.mojom) |
| **Chromium omnibox display** | **32 KiB** display chars on most platforms (`kMaxURLDisplayChars`) | Same Chromium guidelines |
| **Firefox** | `network.standard-url.max-length` default **1 048 576**; absolute `network.url.max-length` default **512 MiB** | [StaticPrefList.yaml](https://raw.githubusercontent.com/mozilla/gecko-dev/master/modules/libpref/init/StaticPrefList.yaml) (`network.standard-url.max-length`, `network.url.max-length`); enforced in `nsStandardURL` ([Searchfox](https://searchfox.org/firefox-main/source/netwerk/base/nsStandardURL.cpp)) |
| **WebKit / Safari** | Strings up to ~`INT32_MAX`; Cocoa IPC decoding aligning toward **2 MiB** `maxURLLength` (match Chromium) | [WTF `StringImpl::MaxLength`](https://github.com/WebKit/WebKit/blob/main/Source/WTF/wtf/text/StringImpl.h); [WebKit PR #70224](https://github.com/WebKit/WebKit/pull/70224) |
| **Legacy IE** | Often cited **2083** / path **2048** (WinINET-era); not a target for this app | [Microsoft Support KB](https://support.microsoft.com/en-gb/topic/maximum-url-length-is-2-083-characters-in-internet-explorer-174e7c8a-6666-f4e0-6fd6-908b53c12246); [IEInternals: URL Length Limits](https://learn.microsoft.com/en-us/archive/blogs/ieinternals/url-length-limits) |

There is **no** separate RFC max for fragments; they ride the total URI length of the implementation ([RFC 3986 §3.5](https://www.rfc-editor.org/rfc/rfc3986#section-3.5)).

## Soft / product budgets

Hard engine caps are megabytes; product limits should be lower:

1. **~8 KiB** — aligns with RFC 9110/9112’s recommended **8000-octet** interoperability floor if anything ever puts state in a query or is proxied as a full request-target.
2. **~32 KiB** — Chromium omnibox **display** cap; longer URLs still navigate but are awkward to inspect/copy from the address bar.
3. **~100–200 KiB** — still usually fine as hash for modern Chrome/Firefox/Safari desktop, but painful for chat apps, QR codes, and some messengers that truncate links.
4. **Above ~1 MiB** — approach Firefox’s standard-URL pref and Chromium’s 2 MiB IPC cliff; do not design Share URLs here.

**Recommended Share URL soft target:** keep compressed fragment **under ~32 KiB** when possible; warn and auto-simplify (or offer “copy full session to clipboard / download”) above that; refuse or force heavy simplify before ~512 KiB–1 MiB.

## Encoding pipeline

Suggested wire format:

```text
https://example.com/#v1.<payload>
```

1. **Serialize** a versioned session object (Place tabs, Shape rings, Placements: target tab, transform/rotation, visibility, basemap backend id, camera).
2. **Compact** before compress: short keys; quantize lon/lat (e.g. 5–6 decimal places ≈ 1–0.1 m); store polygons as flat number arrays, not verbose GeoJSON FeatureCollections; dedupe Shape geometry once and reference from Placements.
3. **Compress** to a URI-safe ASCII string.
4. **Write** `location.hash` (or `history.replaceState` with hash) on change; parse on load.

### Option A — lz-string (simple, purpose-built)

Official API for URLs: `compressToEncodedURIComponent` / `decompressFromEncodedURIComponent` (since 1.3.5). Docs: URI-safe Base64-ish encoding so you need not percent-encode again; output is ~**2.7× larger than raw `compress`** because of 6-bit encoding, but still often much smaller than raw JSON. ([lz-string home](https://pieroxy.net/blog/pages/lz-string/index.html); [lz-string guide](https://pieroxy.net/blog/pages/lz-string/guide.html); [npm `lz-string`](https://www.npmjs.com/package/lz-string))

Fit: small–medium sessions, minimal code. LZW-family ratios trail deflate on large GeoJSON.

### Option B — DEFLATE / zlib + base64url (better ratios)

- **Browser native:** [`CompressionStream`](https://developer.mozilla.org/en-US/docs/Web/API/CompressionStream) (`"deflate"`, `"deflate-raw"`, `"gzip"`) — Baseline widely available since May 2023 (MDN).
- **Library:** [fflate](https://github.com/101arrowz/fflate) (`zlibSync` / `deflateSync` / `gzipSync`) — DEFLATE family; README notes native Compression Streams as an alternative without a dependency.

Encode compressed bytes with **base64url** (or standard base64 then make URI-safe). No built-in URI helper like lz-string; one small encode step.

Fit: city-scale Loaded boundaries where ratio matters.

### Option C — uncompressed / only base64

Only for tiny sessions (few rectangles). GeoJSON text balloons quickly; skip for full-session Share URL.

## Payload size intuition (when to simplify)

Rough **uncompressed** JSON cost for a ring (6 decimal places): on the order of **~20–25 characters per vertex** as `[lng,lat],`. Examples:

| Vertices (one ring) | Rough JSON coords | After URI-safe compress (order-of-magnitude) |
| --- | --- | --- |
| 50 (hand-drawn) | ~1–2 KiB | hundreds of bytes – few KiB |
| 500 | ~10–15 KiB | ~2–6 KiB |
| 5 000 (coarse city) | ~100–125 KiB | ~15–40 KiB |
| 50 000 (raw OSM boundary) | ~1–1.5 MiB | often still **100 KiB+** |

Multiple Place tabs × multiple Shapes × Placement metadata multiply this. Compression helps repetitive digit runs but **does not replace** vertex reduction for OSM outlines.

**When geometry must be simplified for Share URL:**

- Compressed hash would exceed soft budget (~32 KiB) or product hard cap.
- Any single Shape (especially Loaded boundary) exceeds a vertex budget (practical starting point: **~500–2000 vertices per Shape** after simplify, tuned by measuring real sessions).
- Prefer **simplify for share / export**, keep higher-fidelity copy in memory or optional `localStorage` (map still lists that as unspecified).

Algorithms: Douglas–Peucker / Visvalingam (e.g. via Mapbox/Turf `simplify`) are implementation choices; the research constraint is **vertex count and coordinate precision**, not a specific library.

## What to put in the Share URL

Minimum for “full session”:

- Schema **version**
- Place tabs: id, name, center/zoom (or bounds)
- Shapes: id, home Place tab, ring(s) (quantized), visibility
- Placements: shape id, target Place tab(s), position, **rotation**, visibility
- Basemap backend choice (and style id if needed)
- Optional: active Place tab, ruler state (low cost)

Omit: Mapbox token, transient UI, Snap candidates, tile caches.

## Recommendations for this app

1. **Use hash**, not query, for Share URL state (update `CONTEXT.md` if adopted).
2. **Version prefix** in the fragment (`v1.…`) so codecs can evolve.
3. **Default compressor:** `lz-string` for speed-to-ship, or **deflate-raw/zlib + base64url** if measured sessions exceed soft budget with lz-string.
4. **Quantize + compact JSON** before compress; never ship full FeatureCollection verbosity.
5. **Auto-simplify** Loaded boundaries on share when over budget; surface a clear “geometry simplified for link” note.
6. **Do not** depend on IE’s 2083 limit; desktop Chrome / Firefox / Safari are the targets.
7. Treat **~32 KiB compressed** as the UX budget; **~1 MiB** as the absolute safety rail before browser prefs/IPC.

## Sources (primary)

- [Chromium: Guidelines for URL Display — URL Length](https://chromium.googlesource.com/chromium/src/+/HEAD/docs/security/url_display_guidelines/url_display_guidelines.md)
- [Chromium `url.mojom` `kMaxURLChars = 2097152`](https://chromium.googlesource.com/chromium/src/+/HEAD/url/mojom/url.mojom)
- [Firefox `network.standard-url.max-length` / `network.url.max-length` defaults](https://raw.githubusercontent.com/mozilla/gecko-dev/master/modules/libpref/init/StaticPrefList.yaml)
- [WebKit StringImpl MaxLength](https://github.com/WebKit/WebKit/blob/main/Source/WTF/wtf/text/StringImpl.h); [WebKit PR #70224 (2 MiB IPC)](https://github.com/WebKit/WebKit/pull/70224)
- [RFC 3986 §3.5 Fragment](https://www.rfc-editor.org/rfc/rfc3986#section-3.5)
- [RFC 9110 §2.3 Length Requirements](https://www.rfc-editor.org/rfc/rfc9110.html#section-2.3)
- [RFC 9112 Request Line / 414](https://www.rfc-editor.org/rfc/rfc9112.html#name-request-line)
- [MDN: URI fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment)
- [MDN: CompressionStream](https://developer.mozilla.org/en-US/docs/Web/API/CompressionStream)
- [lz-string docs](https://pieroxy.net/blog/pages/lz-string/index.html), [guide](https://pieroxy.net/blog/pages/lz-string/guide.html)
- [fflate README](https://github.com/101arrowz/fflate/blob/master/README.md)
- [Microsoft IE URL length (legacy)](https://support.microsoft.com/en-gb/topic/maximum-url-length-is-2-083-characters-in-internet-explorer-174e7c8a-6666-f4e0-6fd6-908b53c12246); [IEInternals](https://learn.microsoft.com/en-us/archive/blogs/ieinternals/url-length-limits)
