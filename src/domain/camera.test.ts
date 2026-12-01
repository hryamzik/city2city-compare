import { describe, expect, it } from 'vitest'
import { cameraForGeometry, cameraAtCenterForGeometry } from './camera'

const square = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [2.3, 48.85],
      [2.4, 48.85],
      [2.4, 48.9],
      [2.3, 48.9],
      [2.3, 48.85],
    ],
  ],
}

describe('camera helpers', () => {
  it('fits a camera to geometry bounds', () => {
    const cam = cameraForGeometry(square)
    expect(cam.center[0]).toBeCloseTo(2.35, 5)
    expect(cam.center[1]).toBeCloseTo(48.875, 5)
    expect(cam.zoom).toBeGreaterThan(8)
  })

  it('keeps a provided center while sizing zoom from geometry', () => {
    const cam = cameraAtCenterForGeometry([-0.12, 51.5], square)
    expect(cam.center).toEqual([-0.12, 51.5])
    expect(cam.zoom).toBeGreaterThan(8)
  })
})
