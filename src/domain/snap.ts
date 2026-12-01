import distance from '@turf/distance'
import nearestPointOnLine from '@turf/nearest-point-on-line'
import { lineString, point } from '@turf/helpers'

export type SnapLine = [number, number][]

/** Snap lng/lat to the nearest point on any polyline within maxMeters. */
export function snapPoint(
  lng: number,
  lat: number,
  lines: SnapLine[],
  maxMeters: number,
): [number, number] | null {
  const pt = point([lng, lat])
  let best: [number, number] | null = null
  let bestD = maxMeters

  for (const coords of lines) {
    if (coords.length < 2) continue
    const line = lineString(coords)
    const snapped = nearestPointOnLine(line, pt, { units: 'meters' })
    const d =
      typeof snapped.properties.dist === 'number'
        ? snapped.properties.dist
        : distance(pt, snapped, { units: 'meters' })
    if (d < bestD) {
      bestD = d
      best = [snapped.geometry.coordinates[0]!, snapped.geometry.coordinates[1]!]
    }
  }
  return best
}

/** Extract closed-ring edges as open polylines for snap targets. */
export function ringsToSnapLines(rings: number[][][]): SnapLine[] {
  const lines: SnapLine[] = []
  for (const ring of rings) {
    if (ring.length < 2) continue
    const open = ring.length > 1 && sameCoord(ring[0]!, ring[ring.length - 1]!)
      ? ring.slice(0, -1)
      : ring
    if (open.length >= 2) lines.push(open.map((c) => [c[0]!, c[1]!]))
  }
  return lines
}

function sameCoord(a: number[], b: number[]): boolean {
  return a[0] === b[0] && a[1] === b[1]
}
