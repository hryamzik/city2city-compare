import { describe, expect, it } from 'vitest'
import { area } from '@turf/turf'
import { polygon } from '@turf/helpers'
import { placementGeometry, relocatePolygon } from './trueSize'

describe('True-size geometry', () => {
  const home = polygon([
    [
      [2.3, 48.85],
      [2.35, 48.85],
      [2.35, 48.88],
      [2.3, 48.88],
      [2.3, 48.85],
    ],
  ])

  it('relocates a polygon to a new center while preserving geographic area', () => {
    const moved = relocatePolygon(home.geometry, [0, 51.5])
    const before = area(home)
    const after = area(moved)
    expect(Math.abs(after - before) / before).toBeLessThan(0.02)
    expect(moved.coordinates[0]![0]).not.toEqual(home.geometry.coordinates[0]![0])
  })

  it('relocates MultiPolygon parts from a shared Home centroid', () => {
    const multi: import('./types').PolygonGeometry = {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [2.3, 48.85],
            [2.32, 48.85],
            [2.32, 48.86],
            [2.3, 48.86],
            [2.3, 48.85],
          ],
        ],
        [
          [
            [2.34, 48.87],
            [2.36, 48.87],
            [2.36, 48.88],
            [2.34, 48.88],
            [2.34, 48.87],
          ],
        ],
      ],
    }
    const moved = relocatePolygon(multi, [0, 51.5])
    expect(moved.type).toBe('MultiPolygon')
    if (moved.type !== 'MultiPolygon') return
    const [a, b] = moved.coordinates
    const a0 = a![0]![0]!
    const b0 = b![0]![0]!
    // Both parts should land near the target latitude, not collapse to one point
    expect(Math.abs(a0[1]! - 51.5)).toBeLessThan(0.5)
    expect(Math.abs(b0[1]! - 51.5)).toBeLessThan(0.5)
    expect(Math.hypot(a0[0]! - b0[0]!, a0[1]! - b0[1]!)).toBeGreaterThan(0.01)
  })

  it('applies rotation around the Placement center', () => {
    const center: [number, number] = [-0.12, 51.5]
    const unrotated = placementGeometry(home.geometry, center, 0)
    const rotated = placementGeometry(home.geometry, center, 90)
    expect(rotated.coordinates[0]).not.toEqual(unrotated.coordinates[0])
    const before = area(unrotated)
    const after = area(rotated)
    expect(Math.abs(after - before) / before).toBeLessThan(0.02)
  })
})
