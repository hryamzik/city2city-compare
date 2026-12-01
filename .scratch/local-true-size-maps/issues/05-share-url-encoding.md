# Share URL encoding and size limits

Type: research  
Status: resolved  
Blocked by:

## Question

What practical limits and encoding/compression approaches work for a full-session Share URL (Place tabs, Shape geometries, Placements with rotation/visibility, basemap choice) in modern browsers — query vs hash, compression (e.g. LZ-string), and when geometry must be simplified to fit?

## Answer

Prefer a **hash** payload (`#v1.…`), not query: fragments stay client-side (MDN / RFC 3986) and avoid server/proxy **414** / ~8 KiB request-line pressure (RFC 9110/9112). Browsers allow ~**1–2 MiB** total URLs (Firefox standard-url 1 MiB; Chromium/WebKit IPC ~2 MiB); aim for a soft **~32 KiB** compressed link. Compact + quantize JSON, then `lz-string` `compressToEncodedURIComponent` or deflate/zlib + base64url; **simplify Loaded boundaries** when over budget (raw OSM vertex counts crush links even after LZ).

Full write-up: [docs/research/share-url-encoding.md](../../../docs/research/share-url-encoding.md)
