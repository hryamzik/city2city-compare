export type LonLat = [number, number]

export type PolygonGeometry = {
  type: 'Polygon'
  coordinates: number[][][]
} | {
  type: 'MultiPolygon'
  coordinates: number[][][][]
}

export type BasemapBackend = 'maplibre' | 'leaflet'

export type Camera = {
  center: LonLat
  zoom: number
}

export type Shape = {
  id: string
  name: string
  geometry: PolygonGeometry
}

export type Placement = {
  id: string
  shapeId: string
  center: LonLat
  rotationDeg: number
}

export type PlaceTab = {
  id: string
  name: string
  camera: Camera
  shapes: Shape[]
  placements: Placement[]
  /** object id → visible; missing means visible */
  visibility: Record<string, boolean>
}

export type Session = {
  activePlaceTabId: string
  basemapBackend: BasemapBackend
  placeTabs: PlaceTab[]
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`
}
