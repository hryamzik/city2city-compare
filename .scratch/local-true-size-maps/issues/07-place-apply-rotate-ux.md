# Place, rotate, and multi-target apply UX

Type: grilling  
Status: resolved  
Blocked by: 01

## Question

What is the user-visible flow for drawing/loading on multiple Place tabs, applying Shapes onto one or many target tabs, rotating only on Placement, and toggling visibility — including control placement and mental model — before any high-fidelity UI build?

## Answer

**Chrome:** Place tabs on top; left sidebar for tools + shape/placement list + visibility; map is the canvas.

**Apply:** Select Shape → checklist of other Place tabs → Apply; creates independent Placements; stay on current tab with a short confirmation.

**Rotate:** On selected Placement — rotation handle + numeric degrees; never on Home Shapes.

**Visibility:** Per active Place tab — checkboxes for that tab’s Home Shapes and targeting Placements.

**New tab (“+”):** Instant placeholder name + default camera; inline rename; optional search-to-center enrichment.

**Modes:** One primary mode at a time (Draw / Outline edit / Placement pose / Ruler); Snap is a toggle usable while Draw, Outline edit, or Placement pose is active.

Glossary: [`CONTEXT.md`](../../../CONTEXT.md).
