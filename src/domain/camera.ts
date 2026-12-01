import type { Camera, LonLat, PolygonGeometry } from './types'

export function geometryBoundingBox(
  geometry: PolygonGeometry,
): { west: number; south: number; east: number; north: number } {
  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity

  const visit = (coords: number[][]) => {
    for (const c of coords) {
      const lon = c[0]!
      const lat = c[1]!
      west = Math.min(west, lon)
      east = Math.max(east, lon)
      south = Math.min(south, lat)
      north = Math.max(north, lat)
    }
  }

  if (geometry.type === 'Polygon') {
    for (const ring of geometry.coordinates) visit(ring)
  } else {
    for (const poly of geometry.coordinates) {
      for (const ring of poly) visit(ring)
    }
  }

  return { west, south, east, north }
}

export function cameraForBoundingBox(
  west: number,
  south: number,
  east: number,
  north: number,
): Camera {
  const center: LonLat = [(west + east) / 2, (south + north) / 2]
  const span = Math.max(east - west, north - south, 0.001)
  let zoom = 2
  if (span < 0.02) zoom = 13
  else if (span < 0.05) zoom = 12
  else if (span < 0.1) zoom = 11
  else if (span < 0.25) zoom = 10
  else if (span < 0.5) zoom = 9
  else if (span < 1) zoom = 8
  else if (span < 2) zoom = 7
  else if (span < 5) zoom = 6
  else if (span < 10) zoom = 5
  else if (span < 20) zoom = 4
  else zoom = 3
  return { center, zoom }
}

export function cameraForGeometry(geometry: PolygonGeometry): Camera {
  const b = geometryBoundingBox(geometry)
  return cameraForBoundingBox(b.west, b.south, b.east, b.north)
}

/** Keep center, pick zoom as if geometry were centered there (by span only). */
export function cameraAtCenterForGeometry(
  center: LonLat,
  geometry: PolygonGeometry,
): Camera {
  const b = geometryBoundingBox(geometry)
  const fitted = cameraForBoundingBox(b.west, b.south, b.east, b.north)
  return { center: [...center] as LonLat, zoom: fitted.zoom }
}
