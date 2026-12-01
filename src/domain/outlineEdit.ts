import type { PolygonGeometry } from './types'

export type VertexPath = {
  polyIndex: number | null
  ringIndex: number
  coordIndex: number
}

function ringLen(ring: number[][]): number {
  return ring.length > 1 ? ring.length - 1 : ring.length
}

function closeRing(open: number[][]): number[][] {
  return [...open.map((c) => [...c]), [...open[0]!]]
}

function copyRing(ring: number[][]): number[][] {
  return ring.map((c) => [...c])
}

/** Drop a ring; for MultiPolygon exterior (ring 0), drop the whole part. */
export function removeRing(
  geometry: PolygonGeometry,
  path: Pick<VertexPath, 'polyIndex' | 'ringIndex'>,
): PolygonGeometry | null {
  if (geometry.type === 'Polygon') {
    if (path.ringIndex === 0) return null
    const coordinates = geometry.coordinates
      .filter((_, i) => i !== path.ringIndex)
      .map(copyRing)
    if (coordinates.length === 0) return null
    return { type: 'Polygon', coordinates }
  }

  const polyIndex = path.polyIndex ?? -1
  if (polyIndex < 0 || polyIndex >= geometry.coordinates.length) return null

  if (path.ringIndex === 0) {
    const coordinates = geometry.coordinates
      .filter((_, i) => i !== polyIndex)
      .map((p) => p.map(copyRing))
    return normalizeMulti(coordinates)
  }

  const coordinates = geometry.coordinates.map((poly, pi) => {
    if (pi !== polyIndex) return poly.map(copyRing)
    return poly.filter((_, ri) => ri !== path.ringIndex).map(copyRing)
  })
  return normalizeMulti(coordinates)
}

function normalizeMulti(coordinates: number[][][][]): PolygonGeometry | null {
  const cleaned = coordinates.filter((poly) => poly.length > 0 && ringLen(poly[0]!) >= 3)
  if (cleaned.length === 0) return null
  if (cleaned.length === 1) return { type: 'Polygon', coordinates: cleaned[0]! }
  return { type: 'MultiPolygon', coordinates: cleaned }
}

export function deleteVertex(
  geometry: PolygonGeometry,
  path: VertexPath,
): PolygonGeometry | null {
  if (geometry.type === 'Polygon') {
    const ring = geometry.coordinates[path.ringIndex]
    if (!ring) return null
    const n = ringLen(ring)
    if (n <= 3) return removeRing(geometry, path)
    const nextRing = ring.slice(0, -1).filter((_, i) => i !== path.coordIndex)
    nextRing.push([...nextRing[0]!])
    const coordinates = geometry.coordinates.map((r, i) =>
      i === path.ringIndex ? nextRing : copyRing(r),
    )
    return { type: 'Polygon', coordinates }
  }

  const poly = geometry.coordinates[path.polyIndex ?? -1]
  if (!poly) return null
  const ring = poly[path.ringIndex]
  if (!ring) return null
  const n = ringLen(ring)
  if (n <= 3) return removeRing(geometry, path)
  const nextRing = ring.slice(0, -1).filter((_, i) => i !== path.coordIndex)
  nextRing.push([...nextRing[0]!])
  const coordinates = geometry.coordinates.map((p, pi) =>
    pi !== path.polyIndex
      ? p.map(copyRing)
      : p.map((r, ri) => (ri === path.ringIndex ? nextRing : copyRing(r))),
  )
  return normalizeMulti(coordinates) ?? { type: 'MultiPolygon', coordinates }
}

/**
 * Drop vertices matching `shouldDelete`.
 * Rings that cannot keep ≥3 verts are removed entirely (isolated MultiPolygon
 * parts / holes). Returns null if nothing valid remains.
 */
export function deleteVerticesMatching(
  geometry: PolygonGeometry,
  shouldDelete: (lng: number, lat: number, path: VertexPath) => boolean,
): PolygonGeometry | null {
  if (geometry.type === 'Polygon') {
    const rings: number[][][] = []
    for (let ringIndex = 0; ringIndex < geometry.coordinates.length; ringIndex++) {
      const ring = geometry.coordinates[ringIndex]!
      const next = filterRing(ring, (coordIndex, lng, lat) =>
        shouldDelete(lng, lat, { polyIndex: null, ringIndex, coordIndex }),
      )
      if (next === 'keep') rings.push(copyRing(ring))
      else if (next === 'remove') {
        if (ringIndex === 0) return null
        // skip hole
      } else rings.push(next)
    }
    if (rings.length === 0 || ringLen(rings[0]!) < 3) return null
    return { type: 'Polygon', coordinates: rings }
  }

  const parts: number[][][][] = []
  for (let polyIndex = 0; polyIndex < geometry.coordinates.length; polyIndex++) {
    const poly = geometry.coordinates[polyIndex]!
    const rings: number[][][] = []
    let dropPart = false
    for (let ringIndex = 0; ringIndex < poly.length; ringIndex++) {
      const ring = poly[ringIndex]!
      const next = filterRing(ring, (coordIndex, lng, lat) =>
        shouldDelete(lng, lat, { polyIndex, ringIndex, coordIndex }),
      )
      if (next === 'remove') {
        if (ringIndex === 0) {
          dropPart = true
          break
        }
        continue
      }
      rings.push(next === 'keep' ? copyRing(ring) : next)
    }
    if (!dropPart && rings.length > 0 && ringLen(rings[0]!) >= 3) parts.push(rings)
  }
  return normalizeMulti(parts)
}

type FilterResult = number[][] | 'keep' | 'remove'

function filterRing(
  ring: number[][],
  drop: (coordIndex: number, lng: number, lat: number) => boolean,
): FilterResult {
  const open = ring.length > 1 ? ring.slice(0, -1) : ring.slice()
  const kept: number[][] = []
  let dropped = 0
  for (let i = 0; i < open.length; i++) {
    const c = open[i]!
    if (drop(i, c[0]!, c[1]!)) dropped++
    else kept.push([...c])
  }
  if (dropped === 0) return 'keep'
  if (kept.length >= 3) return closeRing(kept)
  return 'remove'
}

export function insertVertexOnEdge(
  geometry: PolygonGeometry,
  path: VertexPath,
  lng: number,
  lat: number,
): PolygonGeometry {
  /** Insert after coordIndex on that ring */
  if (geometry.type === 'Polygon') {
    const coordinates = geometry.coordinates.map((ring, ri) => {
      if (ri !== path.ringIndex) return copyRing(ring)
      const open = ring.slice(0, -1).map((c) => [...c])
      open.splice(path.coordIndex + 1, 0, [lng, lat])
      open.push([...open[0]!])
      return open
    })
    return { type: 'Polygon', coordinates }
  }

  const coordinates = geometry.coordinates.map((poly, pi) => {
    if (pi !== path.polyIndex) return poly.map(copyRing)
    return poly.map((ring, ri) => {
      if (ri !== path.ringIndex) return copyRing(ring)
      const open = ring.slice(0, -1).map((c) => [...c])
      open.splice(path.coordIndex + 1, 0, [lng, lat])
      open.push([...open[0]!])
      return open
    })
  })
  return { type: 'MultiPolygon', coordinates }
}
