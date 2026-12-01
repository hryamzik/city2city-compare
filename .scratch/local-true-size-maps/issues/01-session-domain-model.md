# Session domain model for Shape, Placement, and Place tab

Type: grilling  
Status: resolved  
Blocked by:

## Question

What is the precise session domain model — identities, ownership, and invariants — for Place tabs, Home Shapes, True-size Placements (including rotation and visibility), and how “apply to one or many target tabs” is represented so later UX and Share URL encoding share one language?

## Answer

**Session** is the root (ordered Place tabs, active tab, Basemap backend); Share URL ↔ Session.

**Place tab** = display name + camera + Home Shapes + targeting Placements + per-tab visibility view state. No required external geocode id. Delete cascades: Home Shapes (and their Placements elsewhere) plus Placements that targeted the tab.

**Shape** has exactly one fixed Home Place tab. On Home: Outline edit only (vertices/edges/rings) — no whole-Shape drag, no rotation. Delete cascades all Placements.

**Placement** exists only on a non-Home tab; identity key `(Shape, target Place tab)`; pose = center + rotation derived from live Home geometry (True-size); create at target map center / 0°; drag+rotate on target; no Outline edit on Placement. Multi-target apply is an ephemeral UI command that creates independent Placements — no persisted Apply/link set.

Glossary: [`CONTEXT.md`](../../../CONTEXT.md).
