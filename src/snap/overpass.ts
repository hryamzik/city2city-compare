import type { SnapLine } from '../domain/snap'

export type Bbox = { south: number; west: number; north: number; east: number }

type OverpassGeom = { lat: number; lon: number }
type OverpassElement = {
  type: string
  geometry?: OverpassGeom[]
  members?: { type: string; role: string; geometry?: OverpassGeom[] }[]
}

type OverpassResponse = { elements?: OverpassElement[] }

const cache = new Map<string, { at: number; lines: SnapLine[] }>()
const CACHE_TTL_MS = 1000 * 60 * 30

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter'

export function quantizeBbox(bbox: Bbox, step = 0.01): string {
  const q = (n: number) => (Math.floor(n / step) * step).toFixed(3)
  return `${q(bbox.south)},${q(bbox.west)},${q(bbox.north)},${q(bbox.east)}`
}

export function buildSnapQuery(bbox: Bbox): string {
  const b = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`
  return `
[out:json][timeout:25];
(
  way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$"](${b});
  way["natural"="coastline"](${b});
  way["natural"="water"](${b});
  relation["natural"="water"](${b});
);
out geom(${b});
`.trim()
}

function geomToLine(geom: OverpassGeom[] | undefined): SnapLine | null {
  if (!geom || geom.length < 2) return null
  return geom.map((g) => [g.lon, g.lat] as [number, number])
}

export function parseOverpassSnap(data: OverpassResponse): SnapLine[] {
  const lines: SnapLine[] = []
  for (const el of data.elements ?? []) {
    if (el.type === 'way') {
      const line = geomToLine(el.geometry)
      if (line) lines.push(line)
      continue
    }
    if (el.type === 'relation' && el.members) {
      for (const m of el.members) {
        if (m.role !== 'outer' && m.role !== 'inner' && m.type !== 'way') continue
        const line = geomToLine(m.geometry)
        if (line) lines.push(line)
      }
    }
  }
  return lines
}

export async function fetchSnapLines(
  bbox: Bbox,
  signal?: AbortSignal,
): Promise<SnapLine[]> {
  const key = quantizeBbox(bbox)
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.lines

  const body = `data=${encodeURIComponent(buildSnapQuery(bbox))}`
  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    signal,
  })
  if (!res.ok) throw new Error(`Overpass ${res.status}`)
  const data = (await res.json()) as OverpassResponse
  const lines = parseOverpassSnap(data)
  cache.set(key, { at: Date.now(), lines })
  return lines
}

export function clearSnapCache(): void {
  cache.clear()
}
