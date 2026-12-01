import { useEffect, useRef } from 'react'
import {
  Map,
  Marker,
  NavigationControl,
  type MapMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl'
import booleanPointInPolygon from '@turf/boolean-point-in-polygon'
import { point as turfPoint } from '@turf/helpers'
import 'maplibre-gl/dist/maplibre-gl.css'
import { deleteVertex, deleteVerticesMatching, insertVertexOnEdge } from '../domain/outlineEdit'
import { ringsToSnapLines, type SnapLine } from '../domain/snap'
import { fetchSnapLines } from '../snap/overpass'
import type { Camera, PolygonGeometry } from '../domain/types'

type Mode = 'draw' | 'outline' | 'pose' | 'ruler'

type Props = {
  backend: 'maplibre' | 'leaflet'
  placeTabId: string
  camera: Camera
  features: GeoJSON.Feature[]
  mode: Mode
  snapOn: boolean
  selectedShapeId: string | null
  selectedPlacementId: string | null
  onPolygonComplete: (geometry: PolygonGeometry) => void
  onCameraChange: (camera: Camera) => void
  onDraftCount: (count: number) => void
  onSelectPlacement: (placementId: string | null) => void
  onPlacementMove: (placementId: string, center: [number, number]) => void
  onPlacementRotate: (placementId: string, rotationDeg: number) => void
  onShapeGeometryChange: (shapeId: string, geometry: PolygonGeometry | null) => void
  onSnapStatus: (status: string) => void
  closeSignal: number
}

const MIN_SNAP_ZOOM = 12
const SNAP_PX = 14

const OSM_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
}

const ROTATE_HANDLE_PX = 72

function makeVertexEl(kind: 'draft' | 'shape' | 'active'): HTMLDivElement {
  const el = document.createElement('div')
  const size = kind === 'active' ? 14 : 10
  el.style.width = `${size}px`
  el.style.height = `${size}px`
  el.style.borderRadius = '50%'
  el.style.background =
    kind === 'draft' ? '#00e5ff' : kind === 'active' ? '#ffe14a' : '#ffb000'
  el.style.border = '2px solid #001018'
  el.style.boxSizing = 'border-box'
  el.style.pointerEvents = 'none'
  return el
}

function camerasDiffer(a: Camera, b: Camera): boolean {
  return (
    Math.abs(a.center[0] - b.center[0]) > 1e-5 ||
    Math.abs(a.center[1] - b.center[1]) > 1e-5 ||
    Math.abs(a.zoom - b.zoom) > 1e-4
  )
}

function ringsFromGeometry(geometry: GeoJSON.Geometry): number[][][] {
  if (geometry.type === 'Polygon') return geometry.coordinates
  if (geometry.type === 'MultiPolygon') return geometry.coordinates.flat()
  return []
}

function pathFromRing(map: Map, ring: number[][]): string {
  return ring
    .map(([lng, lat], i) => {
      const p = map.project([lng!, lat!])
      return `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`
    })
    .join(' ')
}

function featureContainsLngLat(feature: GeoJSON.Feature, lng: number, lat: number): boolean {
  const g = feature.geometry
  if (!g) return false
  const pt = turfPoint([lng, lat])
  if (g.type === 'Polygon' || g.type === 'MultiPolygon') {
    return booleanPointInPolygon(pt, g as GeoJSON.Polygon | GeoJSON.MultiPolygon)
  }
  return false
}

/** Screen angle: 0° = north, clockwise positive matching map rotation UX */
function screenAngleDeg(cx: number, cy: number, x: number, y: number): number {
  const deg = (Math.atan2(x - cx, cy - y) * 180) / Math.PI
  return ((deg % 360) + 360) % 360
}

function rotateHandleScreen(
  map: Map,
  center: [number, number],
  rotationDeg: number,
): { x: number; y: number; cx: number; cy: number } {
  const c = map.project(center)
  const rad = (rotationDeg * Math.PI) / 180
  return {
    cx: c.x,
    cy: c.y,
    x: c.x + ROTATE_HANDLE_PX * Math.sin(rad),
    y: c.y - ROTATE_HANDLE_PX * Math.cos(rad),
  }
}

type VertexHit = {
  shapeId: string
  geometry: PolygonGeometry
  polyIndex: number | null
  ringIndex: number
  coordIndex: number
}

function findNearestVertex(
  map: Map,
  features: GeoJSON.Feature[],
  screen: { x: number; y: number },
  maxPx: number,
  shapeFilter?: string | null,
): VertexHit | null {
  let bestHit: VertexHit | null = null
  let bestDist = maxPx
  for (const feature of features) {
    if (feature.properties?.['kind'] !== 'shape') continue
    const shapeId = String(feature.properties?.['id'] ?? '')
    if (shapeFilter && shapeId !== shapeFilter) continue
    const g = feature.geometry
    if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) continue

    const visitRing = (
      ring: number[][],
      polyIndex: number | null,
      ringIndex: number,
    ) => {
      const n = ring.length > 1 ? ring.length - 1 : ring.length
      for (let coordIndex = 0; coordIndex < n; coordIndex++) {
        const c = ring[coordIndex]!
        const p = map.project([c[0]!, c[1]!])
        const dist = Math.hypot(p.x - screen.x, p.y - screen.y)
        if (dist > bestDist) continue
        bestDist = dist
        bestHit = {
          shapeId,
          geometry: g as PolygonGeometry,
          polyIndex,
          ringIndex,
          coordIndex,
        }
      }
    }

    if (g.type === 'Polygon') {
      g.coordinates.forEach((ring, ringIndex) => visitRing(ring, null, ringIndex))
    } else {
      g.coordinates.forEach((poly, polyIndex) =>
        poly.forEach((ring, ringIndex) => visitRing(ring, polyIndex, ringIndex)),
      )
    }
  }
  return bestHit
}

type EdgeHit = VertexHit // coordIndex = edge start vertex

function findNearestEdge(
  map: Map,
  features: GeoJSON.Feature[],
  screen: { x: number; y: number },
  maxPx: number,
  shapeFilter?: string | null,
): EdgeHit | null {
  let best: EdgeHit | null = null
  let bestDist = maxPx

  const visitRing = (
    shapeId: string,
    geometry: PolygonGeometry,
    ring: number[][],
    polyIndex: number | null,
    ringIndex: number,
  ) => {
    const n = ring.length > 1 ? ring.length - 1 : ring.length
    for (let i = 0; i < n; i++) {
      const a = ring[i]!
      const b = ring[(i + 1) % n]!
      const pa = map.project([a[0]!, a[1]!])
      const pb = map.project([b[0]!, b[1]!])
      const dist = distToSegment(screen, pa, pb)
      if (dist > bestDist) continue
      bestDist = dist
      best = {
        shapeId,
        geometry,
        polyIndex,
        ringIndex,
        coordIndex: i,
      }
    }
  }

  for (const feature of features) {
    if (feature.properties?.['kind'] !== 'shape') continue
    const shapeId = String(feature.properties?.['id'] ?? '')
    if (shapeFilter && shapeId !== shapeFilter) continue
    const g = feature.geometry
    if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) continue
    if (g.type === 'Polygon') {
      g.coordinates.forEach((ring, ringIndex) =>
        visitRing(shapeId, g, ring, null, ringIndex),
      )
    } else {
      g.coordinates.forEach((poly, polyIndex) =>
        poly.forEach((ring, ringIndex) =>
          visitRing(shapeId, g, ring, polyIndex, ringIndex),
        ),
      )
    }
  }
  return best
}

function distToSegment(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const closest = closestOnSegment(p, a, b)
  return Math.hypot(p.x - closest.x, p.y - closest.y)
}

function closestOnSegment(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): { x: number; y: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len2 = dx * dx + dy * dy
  if (len2 === 0) return { x: a.x, y: a.y }
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2
  t = Math.max(0, Math.min(1, t))
  return { x: a.x + t * dx, y: a.y + t * dy }
}

function snapLngLatToLinesScreen(
  map: Map,
  lng: number,
  lat: number,
  lines: SnapLine[],
  maxPx: number,
): [number, number] | null {
  const p = map.project([lng, lat])
  let bestD = maxPx
  let best: { x: number; y: number } | null = null
  for (const line of lines) {
    for (let i = 0; i < line.length - 1; i++) {
      const a = map.project(line[i]!)
      const b = map.project(line[i + 1]!)
      const c = closestOnSegment(p, a, b)
      const d = Math.hypot(p.x - c.x, p.y - c.y)
      if (d < bestD) {
        bestD = d
        best = c
      }
    }
  }
  if (!best) return null
  const ll = map.unproject([best.x, best.y])
  return [ll.lng, ll.lat]
}

function collectFeatureSnapLines(
  features: GeoJSON.Feature[],
  excludeShapeId?: string | null,
): SnapLine[] {
  const lines: SnapLine[] = []
  for (const feature of features) {
    const kind = feature.properties?.['kind']
    if (kind !== 'shape' && kind !== 'placement') continue
    if (kind === 'shape' && excludeShapeId && String(feature.properties?.['id']) === excludeShapeId)
      continue
    const g = feature.geometry
    if (!g) continue
    lines.push(...ringsToSnapLines(ringsFromGeometry(g)))
  }
  return lines
}

function moveVertex(
  geometry: PolygonGeometry,
  hit: VertexHit,
  lng: number,
  lat: number,
): PolygonGeometry {
  if (geometry.type === 'Polygon') {
    const coordinates = geometry.coordinates.map((ring, ri) => {
      if (ri !== hit.ringIndex) return ring.map((c) => [...c])
      const next = ring.map((c) => [...c])
      next[hit.coordIndex] = [lng, lat]
      if (hit.coordIndex === 0 && next.length > 1) next[next.length - 1] = [lng, lat]
      return next
    })
    return { type: 'Polygon', coordinates }
  }
  const coordinates = geometry.coordinates.map((poly, pi) => {
    if (pi !== hit.polyIndex) return poly.map((ring) => ring.map((c) => [...c]))
    return poly.map((ring, ri) => {
      if (ri !== hit.ringIndex) return ring.map((c) => [...c])
      const next = ring.map((c) => [...c])
      next[hit.coordIndex] = [lng, lat]
      if (hit.coordIndex === 0 && next.length > 1) next[next.length - 1] = [lng, lat]
      return next
    })
  })
  return { type: 'MultiPolygon', coordinates }
}

export function MapView({
  backend,
  placeTabId,
  camera,
  features,
  mode,
  snapOn,
  selectedShapeId,
  selectedPlacementId,
  onPolygonComplete,
  onCameraChange,
  onDraftCount,
  onSelectPlacement,
  onPlacementMove,
  onPlacementRotate,
  onShapeGeometryChange,
  onSnapStatus,
  closeSignal,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<Map | null>(null)
  const draftRef = useRef<[number, number][]>([])
  const draftMarkersRef = useRef<Marker[]>([])
  const shapeMarkersRef = useRef<Marker[]>([])
  const draftLineRef = useRef<SVGPolylineElement | null>(null)
  const shapesGroupRef = useRef<SVGGElement | null>(null)
  const rotateGroupRef = useRef<SVGGElement | null>(null)
  const snapGroupRef = useRef<SVGGElement | null>(null)
  const boxRectRef = useRef<SVGRectElement | null>(null)
  const featuresRef = useRef(features)
  const modeRef = useRef(mode)
  const snapOnRef = useRef(snapOn)
  const osmSnapLinesRef = useRef<SnapLine[]>([])
  const selectedShapeIdRef = useRef(selectedShapeId)
  const selectedPlacementIdRef = useRef(selectedPlacementId)
  const onPolygonCompleteRef = useRef(onPolygonComplete)
  const onCameraChangeRef = useRef(onCameraChange)
  const onDraftCountRef = useRef(onDraftCount)
  const onSelectPlacementRef = useRef(onSelectPlacement)
  const onPlacementMoveRef = useRef(onPlacementMove)
  const onPlacementRotateRef = useRef(onPlacementRotate)
  const onShapeGeometryChangeRef = useRef(onShapeGeometryChange)
  const onSnapStatusRef = useRef(onSnapStatus)
  const suppressMoveEndRef = useRef(false)
  const lastPostedCameraRef = useRef<Camera>(camera)
  const finishShapeRef = useRef<() => boolean>(() => false)
  const clearDraftRef = useRef<() => void>(() => undefined)
  const redrawOverlayRef = useRef<() => void>(() => undefined)

  type DragState =
    | {
        kind: 'placement'
        id: string
        startLngLat: [number, number]
        originCenter: [number, number]
      }
    | { kind: 'rotate'; id: string }
    | { kind: 'vertex'; hit: VertexHit }
    | { kind: 'box'; start: { x: number; y: number }; current: { x: number; y: number } }
  const dragRef = useRef<DragState | null>(null)

  featuresRef.current = features
  modeRef.current = mode
  snapOnRef.current = snapOn
  selectedShapeIdRef.current = selectedShapeId
  selectedPlacementIdRef.current = selectedPlacementId
  onPolygonCompleteRef.current = onPolygonComplete
  onCameraChangeRef.current = onCameraChange
  onDraftCountRef.current = onDraftCount
  onSelectPlacementRef.current = onSelectPlacement
  onPlacementMoveRef.current = onPlacementMove
  onPlacementRotateRef.current = onPlacementRotate
  onShapeGeometryChangeRef.current = onShapeGeometryChange
  onSnapStatusRef.current = onSnapStatus

  const applySnap = (map: Map, lng: number, lat: number, excludeShapeId?: string | null) => {
    if (!snapOnRef.current) return [lng, lat] as [number, number]
    const lines = [
      ...osmSnapLinesRef.current,
      ...collectFeatureSnapLines(featuresRef.current, excludeShapeId),
    ]
    return snapLngLatToLinesScreen(map, lng, lat, lines, SNAP_PX) ?? ([lng, lat] as [number, number])
  }

  useEffect(() => {
    if (!containerRef.current) return
    const style = OSM_STYLE

    const map = new Map({
      container: containerRef.current,
      style,
      center: camera.center,
      zoom: camera.zoom,
      doubleClickZoom: false,
    })
    map.addControl(new NavigationControl(), 'top-right')
    mapRef.current = map
    lastPostedCameraRef.current = {
      center: [...camera.center] as [number, number],
      zoom: camera.zoom,
    }

    function redrawOverlay() {
      const draftLine = draftLineRef.current
      const shapesGroup = shapesGroupRef.current
      const rotateGroup = rotateGroupRef.current
      const draftPts = draftRef.current

      onDraftCountRef.current(draftPts.length)

      for (const marker of draftMarkersRef.current) marker.remove()
      draftMarkersRef.current = draftPts.map(([lng, lat]) =>
        new Marker({ element: makeVertexEl('draft') }).setLngLat([lng, lat]).addTo(map),
      )

      if (draftLine) {
        if (draftPts.length < 2) draftLine.setAttribute('points', '')
        else {
          draftLine.setAttribute(
            'points',
            draftPts
              .map(([lng, lat]) => {
                const p = map.project([lng, lat])
                return `${p.x},${p.y}`
              })
              .join(' '),
          )
        }
      }

      for (const marker of shapeMarkersRef.current) marker.remove()
      shapeMarkersRef.current = []

      if (shapesGroup) {
        shapesGroup.replaceChildren()
        for (const feature of featuresRef.current) {
          if (!feature.geometry) continue
          const kind = String(feature.properties?.['kind'] ?? 'shape')
          const id = String(feature.properties?.['id'] ?? '')
          const selectedShape = id === selectedShapeIdRef.current
          const selectedPlacement = id === selectedPlacementIdRef.current
          const fill =
            kind === 'placement'
              ? selectedPlacement
                ? 'rgba(40, 160, 255, 0.5)'
                : 'rgba(40, 120, 220, 0.4)'
              : selectedShape
                ? 'rgba(255, 180, 40, 0.5)'
                : 'rgba(196, 92, 38, 0.45)'
          const stroke =
            kind === 'placement'
              ? selectedPlacement
                ? '#9fd0ff'
                : '#4da3ff'
              : selectedShape
                ? '#ffe14a'
                : '#ffb000'
          for (const ring of ringsFromGeometry(feature.geometry)) {
            if (ring.length < 3) continue
            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
            path.setAttribute('d', `${pathFromRing(map, ring)} Z`)
            path.setAttribute('fill', fill)
            path.setAttribute('stroke', stroke)
            path.setAttribute(
              'stroke-width',
              selectedShape || selectedPlacement ? '3' : '2.5',
            )
            shapesGroup.appendChild(path)

            if (kind === 'shape' && selectedShape && modeRef.current === 'outline') {
              for (const coord of ring.slice(0, -1)) {
                const [lng, lat] = coord
                if (lng === undefined || lat === undefined) continue
                shapeMarkersRef.current.push(
                  new Marker({
                    element: makeVertexEl('active'),
                  })
                    .setLngLat([lng, lat])
                    .addTo(map),
                )
              }
            }
          }
        }
      }

      if (rotateGroup) {
        rotateGroup.replaceChildren()
        if (modeRef.current === 'pose' && selectedPlacementIdRef.current) {
          const feature = featuresRef.current.find(
            (f) =>
              f.properties?.['kind'] === 'placement' &&
              String(f.properties?.['id']) === selectedPlacementIdRef.current,
          )
          const center = feature?.properties?.['center'] as [number, number] | undefined
          const rotationDeg = Number(feature?.properties?.['rotationDeg'] ?? 0)
          if (center) {
            const h = rotateHandleScreen(map, center, rotationDeg)
            const line = document.createElementNS('http://www.w3.org/2000/svg', 'line')
            line.setAttribute('x1', String(h.cx))
            line.setAttribute('y1', String(h.cy))
            line.setAttribute('x2', String(h.x))
            line.setAttribute('y2', String(h.y))
            line.setAttribute('stroke', '#9fd0ff')
            line.setAttribute('stroke-width', '2')
            rotateGroup.appendChild(line)
            const pivot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
            pivot.setAttribute('cx', String(h.cx))
            pivot.setAttribute('cy', String(h.cy))
            pivot.setAttribute('r', '4')
            pivot.setAttribute('fill', '#9fd0ff')
            rotateGroup.appendChild(pivot)
            const handle = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
            handle.setAttribute('cx', String(h.x))
            handle.setAttribute('cy', String(h.y))
            handle.setAttribute('r', '8')
            handle.setAttribute('fill', '#ffe14a')
            handle.setAttribute('stroke', '#001018')
            handle.setAttribute('stroke-width', '2')
            handle.setAttribute('data-rotate-handle', '1')
            rotateGroup.appendChild(handle)
          }
        }
      }

      const snapGroup = snapGroupRef.current
      if (snapGroup) {
        snapGroup.replaceChildren()
        if (snapOnRef.current) {
          const lines = [
            ...osmSnapLinesRef.current,
            ...collectFeatureSnapLines(featuresRef.current),
          ]
          for (const line of lines) {
            if (line.length < 2) continue
            const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline')
            poly.setAttribute(
              'points',
              line
                .map(([lng, lat]) => {
                  const p = map.project([lng, lat])
                  return `${p.x},${p.y}`
                })
                .join(' '),
            )
            poly.setAttribute('fill', 'none')
            poly.setAttribute('stroke', 'rgba(0, 229, 255, 0.45)')
            poly.setAttribute('stroke-width', '1.5')
            snapGroup.appendChild(poly)
          }
        }
      }

      const canvas = map.getCanvas()
      if (modeRef.current === 'draw') canvas.style.cursor = 'crosshair'
      else canvas.style.cursor = 'default'
    }

    redrawOverlayRef.current = redrawOverlay

    function finishShape() {
      const pts = draftRef.current
      if (pts.length < 3) return false
      const ring = [...pts, pts[0]!]
      draftRef.current = []
      redrawOverlay()
      onPolygonCompleteRef.current({ type: 'Polygon', coordinates: [ring] })
      return true
    }

    function clearDraft() {
      draftRef.current = []
      redrawOverlay()
    }

    finishShapeRef.current = finishShape
    clearDraftRef.current = clearDraft

    map.on('load', () => redrawOverlay())
    map.on('move', () => redrawOverlay())
    map.on('resize', () => redrawOverlay())

    let downScreen: { x: number; y: number } | null = null

    const hitRotateHandle = (screen: { x: number; y: number }): boolean => {
      if (modeRef.current !== 'pose' || !selectedPlacementIdRef.current) return false
      const feature = featuresRef.current.find(
        (f) =>
          f.properties?.['kind'] === 'placement' &&
          String(f.properties?.['id']) === selectedPlacementIdRef.current,
      )
      const center = feature?.properties?.['center'] as [number, number] | undefined
      const rotationDeg = Number(feature?.properties?.['rotationDeg'] ?? 0)
      if (!center) return false
      const h = rotateHandleScreen(map, center, rotationDeg)
      return Math.hypot(screen.x - h.x, screen.y - h.y) <= 12
    }

    const onMouseDown = (e: MapMouseEvent) => {
      if (e.originalEvent.button !== 0) return
      const m = modeRef.current

      if (m === 'pose') {
        if (hitRotateHandle(e.point) && selectedPlacementIdRef.current) {
          dragRef.current = { kind: 'rotate', id: selectedPlacementIdRef.current }
          map.dragPan.disable()
          map.getCanvas().style.cursor = 'grabbing'
          e.preventDefault()
          return
        }

        const feats = [...featuresRef.current].reverse()
        for (const feature of feats) {
          if (feature.properties?.['kind'] !== 'placement') continue
          if (!featureContainsLngLat(feature, e.lngLat.lng, e.lngLat.lat)) continue
          const id = String(feature.properties?.['id'] ?? '')
          const centerProp = feature.properties?.['center'] as [number, number] | undefined
          const originCenter = centerProp ?? ([e.lngLat.lng, e.lngLat.lat] as [number, number])
          onSelectPlacementRef.current(id)
          dragRef.current = {
            kind: 'placement',
            id,
            startLngLat: [e.lngLat.lng, e.lngLat.lat],
            originCenter,
          }
          map.dragPan.disable()
          map.getCanvas().style.cursor = 'grabbing'
          e.preventDefault()
          return
        }
        onSelectPlacementRef.current(null)
        return
      }

      if (m === 'outline') {
        // Shift+drag = box-delete vertices
        if (e.originalEvent.shiftKey && selectedShapeIdRef.current) {
          dragRef.current = {
            kind: 'box',
            start: { x: e.point.x, y: e.point.y },
            current: { x: e.point.x, y: e.point.y },
          }
          map.dragPan.disable()
          e.preventDefault()
          return
        }

        const hit = findNearestVertex(
          map,
          featuresRef.current,
          e.point,
          14,
          selectedShapeIdRef.current,
        )
        if (hit) {
          dragRef.current = { kind: 'vertex', hit }
          map.dragPan.disable()
          map.getCanvas().style.cursor = 'grabbing'
          e.preventDefault()
          return
        }

        // Click edge to insert vertex
        if (selectedShapeIdRef.current) {
          const edge = findNearestEdge(
            map,
            featuresRef.current,
            e.point,
            10,
            selectedShapeIdRef.current,
          )
          if (edge) {
            const [lng, lat] = applySnap(
              map,
              e.lngLat.lng,
              e.lngLat.lat,
              edge.shapeId,
            )
            const next = insertVertexOnEdge(
              edge.geometry,
              {
                polyIndex: edge.polyIndex,
                ringIndex: edge.ringIndex,
                coordIndex: edge.coordIndex,
              },
              lng,
              lat,
            )
            onShapeGeometryChangeRef.current(edge.shapeId, next)
            e.preventDefault()
            return
          }
        }
        return
      }

      if (m === 'draw') {
        downScreen = { x: e.point.x, y: e.point.y }
      }
    }

    const updateBoxRect = (drag: Extract<DragState, { kind: 'box' }>) => {
      const rect = boxRectRef.current
      if (!rect) return
      const x = Math.min(drag.start.x, drag.current.x)
      const y = Math.min(drag.start.y, drag.current.y)
      const w = Math.abs(drag.current.x - drag.start.x)
      const h = Math.abs(drag.current.y - drag.start.y)
      rect.setAttribute('x', String(x))
      rect.setAttribute('y', String(y))
      rect.setAttribute('width', String(w))
      rect.setAttribute('height', String(h))
      rect.setAttribute('visibility', w > 2 || h > 2 ? 'visible' : 'hidden')
    }

    const onMouseMove = (e: MapMouseEvent) => {
      const drag = dragRef.current
      if (!drag) return
      if (drag.kind === 'placement') {
        const dlng = e.lngLat.lng - drag.startLngLat[0]
        const dlat = e.lngLat.lat - drag.startLngLat[1]
        const center = applySnap(map, drag.originCenter[0] + dlng, drag.originCenter[1] + dlat)
        onPlacementMoveRef.current(drag.id, center)
      } else if (drag.kind === 'rotate') {
        const feature = featuresRef.current.find(
          (f) =>
            f.properties?.['kind'] === 'placement' && String(f.properties?.['id']) === drag.id,
        )
        const center = feature?.properties?.['center'] as [number, number] | undefined
        if (!center) return
        const c = map.project(center)
        const deg = screenAngleDeg(c.x, c.y, e.point.x, e.point.y)
        onPlacementRotateRef.current(drag.id, Math.round(deg * 10) / 10)
      } else if (drag.kind === 'box') {
        drag.current = { x: e.point.x, y: e.point.y }
        updateBoxRect(drag)
      } else {
        const [lng, lat] = applySnap(
          map,
          e.lngLat.lng,
          e.lngLat.lat,
          drag.hit.shapeId,
        )
        const next = moveVertex(drag.hit.geometry, drag.hit, lng, lat)
        drag.hit = { ...drag.hit, geometry: next }
        onShapeGeometryChangeRef.current(drag.hit.shapeId, next)
      }
    }

    const onMouseUp = (e: MapMouseEvent) => {
      const drag = dragRef.current
      if (drag?.kind === 'box') {
        dragRef.current = null
        map.dragPan.enable()
        const rect = boxRectRef.current
        if (rect) rect.setAttribute('visibility', 'hidden')

        const shapeId = selectedShapeIdRef.current
        const feature = featuresRef.current.find(
          (f) =>
            f.properties?.['kind'] === 'shape' && String(f.properties?.['id']) === shapeId,
        )
        const g = feature?.geometry
        if (
          shapeId &&
          g &&
          (g.type === 'Polygon' || g.type === 'MultiPolygon') &&
          Math.hypot(drag.current.x - drag.start.x, drag.current.y - drag.start.y) >= 6
        ) {
          const minX = Math.min(drag.start.x, drag.current.x)
          const maxX = Math.max(drag.start.x, drag.current.x)
          const minY = Math.min(drag.start.y, drag.current.y)
          const maxY = Math.max(drag.start.y, drag.current.y)
          const next = deleteVerticesMatching(g, (lng, lat) => {
            const p = map.project([lng, lat])
            return p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY
          })
          onShapeGeometryChangeRef.current(shapeId, next)
        }
        return
      }

      if (drag) {
        dragRef.current = null
        map.dragPan.enable()
        map.getCanvas().style.cursor =
          modeRef.current === 'draw' ? 'crosshair' : 'default'
        return
      }

      if (modeRef.current !== 'draw' || !downScreen) return
      if (e.originalEvent.button !== 0) return
      const dx = e.point.x - downScreen.x
      const dy = e.point.y - downScreen.y
      downScreen = null
      if (Math.hypot(dx, dy) >= 5) return
      if (e.originalEvent.detail > 1) return
      const [lng, lat] = applySnap(map, e.lngLat.lng, e.lngLat.lat)
      draftRef.current = [...draftRef.current, [lng, lat]]
      redrawOverlay()
    }

    const onContextMenu = (e: MapMouseEvent) => {
      if (modeRef.current !== 'outline') return
      e.preventDefault()
      const hit = findNearestVertex(
        map,
        featuresRef.current,
        e.point,
        14,
        selectedShapeIdRef.current,
      )
      if (!hit) return
      const next = deleteVertex(hit.geometry, {
        polyIndex: hit.polyIndex,
        ringIndex: hit.ringIndex,
        coordIndex: hit.coordIndex,
      })
      onShapeGeometryChangeRef.current(hit.shapeId, next)
    }

    const onDblClick = (e: MapMouseEvent) => {
      if (modeRef.current !== 'draw') return
      e.preventDefault()
      finishShape()
    }

    map.on('mousedown', onMouseDown)
    map.on('mousemove', onMouseMove)
    map.on('mouseup', onMouseUp)
    map.on('dblclick', onDblClick)
    map.on('contextmenu', onContextMenu)

    const onMoveEnd = () => {
      if (suppressMoveEndRef.current) return
      const c = map.getCenter()
      const next: Camera = {
        center: [c.lng, c.lat],
        zoom: map.getZoom(),
      }
      lastPostedCameraRef.current = next
      onCameraChangeRef.current(next)
    }
    map.on('moveend', onMoveEnd)

    return () => {
      for (const marker of draftMarkersRef.current) marker.remove()
      for (const marker of shapeMarkersRef.current) marker.remove()
      draftMarkersRef.current = []
      shapeMarkersRef.current = []
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!camerasDiffer(camera, lastPostedCameraRef.current)) return
    lastPostedCameraRef.current = {
      center: [...camera.center] as [number, number],
      zoom: camera.zoom,
    }
    suppressMoveEndRef.current = true
    map.jumpTo({ center: camera.center, zoom: camera.zoom })
    map.once('idle', () => {
      suppressMoveEndRef.current = false
      redrawOverlayRef.current()
    })
  }, [placeTabId, camera])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.getCanvas().style.cursor = mode === 'draw' ? 'crosshair' : 'default'
    if (mode !== 'draw') clearDraftRef.current()
    else redrawOverlayRef.current()
  }, [mode])

  useEffect(() => {
    if (closeSignal === 0) return
    finishShapeRef.current()
  }, [closeSignal])

  useEffect(() => {
    featuresRef.current = features
    selectedPlacementIdRef.current = selectedPlacementId
    redrawOverlayRef.current()
  }, [features, selectedShapeId, selectedPlacementId])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    let timer: ReturnType<typeof setTimeout> | null = null
    let abort: AbortController | null = null

    const loadSnap = () => {
      if (!snapOn) {
        osmSnapLinesRef.current = []
        redrawOverlayRef.current()
        onSnapStatusRef.current('')
        return
      }
      const zoom = map.getZoom()
      if (zoom < MIN_SNAP_ZOOM) {
        osmSnapLinesRef.current = []
        redrawOverlayRef.current()
        onSnapStatusRef.current(`Snap: zoom in to z${MIN_SNAP_ZOOM}+ for OSM roads/coasts`)
        return
      }
      const b = map.getBounds()
      const bbox = {
        south: b.getSouth(),
        west: b.getWest(),
        north: b.getNorth(),
        east: b.getEast(),
      }
      onSnapStatusRef.current('Snap: loading OSM roads/coasts…')
      abort?.abort()
      abort = new AbortController()
      const ctrl = abort
      void fetchSnapLines(bbox, ctrl.signal)
        .then((lines) => {
          if (ctrl.signal.aborted) return
          osmSnapLinesRef.current = lines
          redrawOverlayRef.current()
          onSnapStatusRef.current(
            lines.length
              ? `Snap: ${lines.length} OSM edge(s) in view (+ other shapes)`
              : 'Snap: no OSM roads/coasts here (still snaps to other shapes)',
          )
        })
        .catch((err: unknown) => {
          if (ctrl.signal.aborted) return
          const msg = err instanceof Error ? err.message : 'Snap fetch failed'
          onSnapStatusRef.current(`Snap unavailable (${msg}) — shape edges still work`)
          redrawOverlayRef.current()
        })
    }

    const onMoveEnd = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(loadSnap, 400)
    }

    loadSnap()
    map.on('moveend', onMoveEnd)
    return () => {
      if (timer) clearTimeout(timer)
      abort?.abort()
      map.off('moveend', onMoveEnd)
    }
  }, [snapOn, placeTabId, backend])

  return (
    <div className="map-wrap">
      <div ref={containerRef} className="map" />
      <svg className="draft-svg" aria-hidden="true">
        <g ref={snapGroupRef} />
        <g ref={shapesGroupRef} />
        <g ref={rotateGroupRef} />
        <polyline
          ref={draftLineRef}
          fill="none"
          stroke="#00e5ff"
          strokeWidth="3"
          strokeDasharray="6 4"
        />
        <rect
          ref={boxRectRef}
          visibility="hidden"
          fill="rgba(255, 80, 80, 0.15)"
          stroke="#ff6b6b"
          strokeWidth="2"
          strokeDasharray="6 4"
        />
      </svg>
      {backend === 'leaflet' && (
        <div className="map-banner">Leaflet adapter pending — showing MapLibre/OSM</div>
      )}
      {mode === 'draw' && (
        <div className="map-hint">
          Click vertices · Close Shape to keep
          {snapOn ? ' · Snap pulls clicks onto cyan edges' : ''}
        </div>
      )}
      {mode === 'pose' && (
        <div className="map-hint">
          Drag Placement · yellow handle rotates
          {snapOn ? ' · Snap sticks center to cyan edges' : ''}
        </div>
      )}
      {mode === 'outline' && (
        <div className="map-hint">
          Select Home Shape · drag verts · click edge to add · right-click delete · Shift+drag
          box to wipe dots / remove islands
          {snapOn ? ' · Snap on' : ''}
        </div>
      )}
    </div>
  )
}
