import type { PolygonGeometry } from './domain/types'

export type NominatimHit = {
  placeId: string
  label: string
  osmType: string
  osmId: number
  geometry: PolygonGeometry
  center: [number, number]
}

type NominatimRaw = {
  place_id: number
  display_name: string
  osm_type: string
  osm_id: number
  lat: string
  lon: string
  geojson?: {
    type: string
    coordinates: number[][][] | number[][][][]
  }
}

export async function searchCityBoundaries(query: string): Promise<NominatimHit[]> {
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('q', query)
  url.searchParams.set('format', 'jsonv2')
  url.searchParams.set('polygon_geojson', '1')
  url.searchParams.set('addressdetails', '1')
  url.searchParams.set('limit', '5')
  url.searchParams.set('polygon_threshold', '0.001')

  const res = await fetch(url.toString(), {
    headers: {
      Accept: 'application/json',
      // Nominatim requires an identifying Referer/User-Agent; browsers set Referer.
    },
  })
  if (!res.ok) throw new Error(`Nominatim error ${res.status}`)
  const rows = (await res.json()) as NominatimRaw[]

  return rows.flatMap((row) => {
    const g = row.geojson
    if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) return []
    return [
      {
        placeId: String(row.place_id),
        label: row.display_name,
        osmType: row.osm_type,
        osmId: row.osm_id,
        geometry: g as PolygonGeometry,
        center: [Number(row.lon), Number(row.lat)] as [number, number],
      },
    ]
  })
}
