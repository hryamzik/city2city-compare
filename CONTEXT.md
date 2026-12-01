# map-compare

A local map-comparison app: place geographic shapes across map views to compare size and fit, with rotation on placement and snap-to roads/coasts.

## Language

**Session**:
The full working state of the app: ordered Place tabs, which Place tab is active, Basemap backend choice, and all nested Home Shapes, Placements, cameras, and per-tab visibility. A Share URL restores a Session.
_Avoid_: Project, document, workspace (when meaning this root)

**Shape**:
A closed polygon the user draws or loads — the thing being compared across places. Each Shape has exactly one Home Place tab. On Home, the user may Outline-edit (vertices/edges/rings) only — no whole-Shape drag and no rotation. Deleting a Shape removes it and cascades to all of its Placements.
_Avoid_: Polygon (except as geometry jargon), region, area (when meaning the object); Home pose/rotation; whole-Shape drag on Home

**Outline edit**:
Vertex-level editing of a Shape on its Home Place tab (move/add/delete vertices, delete rings/holes, optional simplify) so a Loaded boundary can be cleaned before Placement. Does not include dragging the Shape as a rigid body or rotating it.
_Avoid_: Full GIS edit, topology tools (out of scope for v1); Home translate/rotate

**Home place**:
The Place tab where a Shape was drawn or loaded; each Shape has exactly one Home place, fixed at creation. Orientation there is fixed as drawn. Applying elsewhere creates Placements only — a Shape never changes Home.
_Avoid_: Source city, origin map, re-home

**Placement**:
An instance of a Shape laid onto a *different* Place tab (not its Home) for comparison. Stores a pose — center (lat/lon) + rotation (degrees) — and derives display geometry from the live Home Shape outline via True-size relocate/rotate. On the target tab the user may drag and rotate the Placement (rigid pose only); Outline edit is not done on the Placement. On create, center defaults to the target Place tab’s map center and rotation to 0°; re-applying to a tab that already has that Placement does not reset pose. Applying one Shape to several targets creates one independent Placement per target. At most one Placement per (Shape, target Place tab). The Home Place tab shows the Shape itself, never a Placement of that Shape. Whether a Placement is shown is a view setting of its target Place tab, not a field on the Placement alone.
_Avoid_: Apply, overlay, copy (when meaning this act); Placement-on-Home; mirrored shared pose across tabs; duplicate Placements of the same Shape on one tab; frozen coordinate copy of the Home outline; Outline edit on a Placement

**Share URL**:
A link whose fragment encodes enough Session state to restore the comparison (Place tabs, Shapes, Placements, views, Basemap backend).
_Avoid_: Save, export (when meaning URL restore); query-string session payload

**Snap**:
While placing or editing, pull Shape edges (or the outline) onto nearby road centerlines or coast geometry from map data — an alignment aid, not a routing mode.
_Avoid_: Stick, magnet, constrain (when meaning this aid)

**Loaded boundary**:
A Shape created from an external named place outline (e.g. OSM); it is editable so nonsense parts can be removed or adjusted before Placement.
_Avoid_: Import (when meaning this), region search result

**Place tab**:
A named working context for one place (typically a city): a display name, its own map camera (center/zoom), Home Shapes drawn or loaded there, Placements brought in from other Place tabs, and view-state visibility for those hosted objects. Not required to bind a stable external geocode id — the tab is the name + camera + contents. Any Place tab can be a source of Shapes and/or a target for Placements — including several targets at once. The UI shows one Place tab’s map at a time; "+" adds another. Deleting a Place tab removes its Home Shapes (cascading their Placements elsewhere) and any Placements that targeted it.
_Avoid_: Map view (map2maps sense), pane, layer (when meaning the tab itself); session-wide visibility flag on the Shape/Placement itself; Place tab = Nominatim/OSM entity

**True-size Placement**:
A Placement that preserves the Shape’s real-world area (and geographic outline) when moved to another Place tab, rather than copying Mercator screen coordinates.
_Avoid_: Mercator paste, screen-space copy

**Basemap backend**:
The map rendering stack behind the single visible map; the Session chooses MapLibre or Leaflet. It is a render/input adapter only — Session state, GeoJSON, True-size math, Area readout, Snap, and Ruler stay backend-agnostic; each backend owns tiles/style, camera, overlay drawing, and pointer hit-testing. Both backends expose the same product tools (Outline edit, Placement pose, Snap, Ruler, Area readout). Default: MapLibre (Leaflet remains an explicit choice). Both use a public OSM basemap with attribution. Switching backend remounts the map view without rewriting Session contents. (Mapbox GL support was removed; old Share URLs naming it fall back to MapLibre.)
_Avoid_: Map engine (when meaning this choice); silent Leaflet fallback; backend-specific Session/geometry models; view-only Leaflet tier

**Area readout**:
Displayed true geographic area of a Shape or Placement (km² / mi²).
_Avoid_: Pixel area, screen size

**Ruler**:
A measure tool for length/width distances on the map (user-drawn measure line or segment).
_Avoid_: Scale bar only (when meaning interactive measure)
