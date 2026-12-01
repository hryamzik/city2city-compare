import bearing from '@turf/bearing'
import centroid from '@turf/centroid'
import destination from '@turf/destination'
import distance from '@turf/distance'
import { multiPolygon as turfMultiPolygon, polygon as turfPolygon } from '@turf/helpers'
import type { Feature, MultiPolygon, Polygon } from 'geojson'
import type { PolygonGeometry } from './types'

function mapRing(
  ring: number[][],
  fromCenter: [number, number],
  toCenter: [number, number],
  rotationDeg: number,
): number[][] {
  return ring.map(([lon, lat]) => {
    const brng = bearing(fromCenter, [lon!, lat!])
    const km = distance(fromCenter, [lon!, lat!], { units: 'kilometers' })
    const dest = destination(toCenter, km, brng + rotationDeg, {
      units: 'kilometers',
    })
    return dest.geometry.coordinates as [number, number]
  })
}

function homeCentroid(geometry: PolygonGeometry): [number, number] {
  const feature: Feature<Polygon | MultiPolygon> =
    geometry.type === 'Polygon'
      ? turfPolygon(geometry.coordinates)
      : turfMultiPolygon(geometry.coordinates)
  return centroid(feature).geometry.coordinates as [number, number]
}

export function placementGeometry(
  geometry: PolygonGeometry,
  center: [number, number],
  rotationDeg: number,
): PolygonGeometry {
  const from = homeCentroid(geometry)
  if (geometry.type === 'Polygon') {
    return {
      type: 'Polygon',
      coordinates: geometry.coordinates.map((ring) =>
        mapRing(ring, from, center, rotationDeg),
      ),
    }
  }
  return {
    type: 'MultiPolygon',
    coordinates: geometry.coordinates.map((poly) =>
      poly.map((ring) => mapRing(ring, from, center, rotationDeg)),
    ),
  }
}

export function relocatePolygon(
  geometry: PolygonGeometry,
  toCenter: [number, number],
): PolygonGeometry {
  return placementGeometry(geometry, toCenter, 0)
}
