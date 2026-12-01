import { describe, expect, it } from 'vitest'
import { ringsToSnapLines, snapPoint } from './snap'

describe('snapPoint', () => {
  it('snaps onto a nearby road segment', () => {
    const road: [number, number][] = [
      [0, 0],
      [0.01, 0],
    ]
    const snapped = snapPoint(0.005, 0.0002, [road], 50)
    expect(snapped).not.toBeNull()
    expect(snapped![1]).toBeCloseTo(0, 5)
    expect(snapped![0]).toBeCloseTo(0.005, 4)
  })

  it('returns null when farther than tolerance', () => {
    const road: [number, number][] = [
      [0, 0],
      [0.01, 0],
    ]
    expect(snapPoint(0.005, 0.01, [road], 20)).toBeNull()
  })
})

describe('ringsToSnapLines', () => {
  it('drops the closing duplicate', () => {
    const lines = ringsToSnapLines([
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
      ],
    ])
    expect(lines).toHaveLength(1)
    expect(lines[0]).toHaveLength(3)
  })
})
