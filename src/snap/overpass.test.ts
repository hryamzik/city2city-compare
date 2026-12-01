import { describe, expect, it } from 'vitest'
import { buildSnapQuery, parseOverpassSnap, quantizeBbox } from './overpass'

describe('overpass snap helpers', () => {
  it('quantizes bbox keys stably', () => {
    expect(quantizeBbox({ south: 51.501, west: -0.12, north: 51.51, east: -0.1 })).toBe(
      quantizeBbox({ south: 51.505, west: -0.119, north: 51.512, east: -0.099 }),
    )
  })

  it('builds a roads+coast+water query', () => {
    const q = buildSnapQuery({ south: 1, west: 2, north: 3, east: 4 })
    expect(q).toContain('highway')
    expect(q).toContain('coastline')
    expect(q).toContain('natural"="water')
    expect(q).toContain('1,2,3,4')
  })

  it('parses way geometry into snap lines', () => {
    const lines = parseOverpassSnap({
      elements: [
        {
          type: 'way',
          geometry: [
            { lat: 0, lon: 0 },
            { lat: 0, lon: 1 },
          ],
        },
        {
          type: 'relation',
          members: [
            {
              type: 'way',
              role: 'outer',
              geometry: [
                { lat: 1, lon: 1 },
                { lat: 2, lon: 2 },
                { lat: 1, lon: 1 },
              ],
            },
          ],
        },
      ],
    })
    expect(lines).toHaveLength(2)
    expect(lines[0]![0]).toEqual([0, 0])
    expect(lines[1]).toHaveLength(3)
  })
})
