import { describe, expect, it } from 'vitest'
import { deleteVertex, deleteVerticesMatching, insertVertexOnEdge } from './outlineEdit'

const square = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ],
  ],
}

const triangle = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [0, 1],
      [0, 0],
    ],
  ],
}

const twoIslands = {
  type: 'MultiPolygon' as const,
  coordinates: [
    [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
        [0, 0],
      ],
    ],
    [
      [
        [10, 10],
        [11, 10],
        [10, 11],
        [10, 10],
      ],
    ],
  ],
}

describe('outline vertex edit', () => {
  it('deletes a whole Polygon when the last ring cannot shrink further', () => {
    expect(
      deleteVertex(triangle, { polyIndex: null, ringIndex: 0, coordIndex: 0 }),
    ).toBeNull()
  })

  it('deletes a vertex when the ring has more than three', () => {
    const pent = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1.5, 0.5],
          [1, 1],
          [0, 1],
          [0, 0],
        ],
      ],
    }
    const next = deleteVertex(pent, { polyIndex: null, ringIndex: 0, coordIndex: 2 })
    expect(next?.type).toBe('Polygon')
    if (next?.type !== 'Polygon') return
    expect(next.coordinates[0]).toHaveLength(5) // 4 unique + close
    expect(next.coordinates[0]!.some((c) => c[0] === 1.5)).toBe(false)
  })

  it('removes an isolated MultiPolygon part when its triangle is deleted', () => {
    const next = deleteVertex(twoIslands, {
      polyIndex: 1,
      ringIndex: 0,
      coordIndex: 0,
    })
    expect(next?.type).toBe('Polygon')
    if (next?.type !== 'Polygon') return
    expect(next.coordinates[0]![0]).toEqual([0, 0])
  })

  it('inserts a vertex on an edge', () => {
    const next = insertVertexOnEdge(
      square,
      { polyIndex: null, ringIndex: 0, coordIndex: 0 },
      0.5,
      0,
    )
    expect(next.type).toBe('Polygon')
    if (next.type !== 'Polygon') return
    expect(next.coordinates[0]).toHaveLength(6)
    expect(next.coordinates[0]![1]).toEqual([0.5, 0])
  })

  it('deletes all vertices inside a predicate while keeping three', () => {
    const dense = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0],
          [0.2, 0],
          [0.4, 0],
          [0.6, 0],
          [1, 0],
          [1, 1],
          [0, 1],
          [0, 0],
        ],
      ],
    }
    const next = deleteVerticesMatching(dense, (lng, lat) => lat === 0 && lng > 0 && lng < 1)
    expect(next?.type).toBe('Polygon')
    if (next?.type !== 'Polygon') return
    // corners [0,0], [1,0], [1,1], [0,1] remain (+ close)
    expect(next.coordinates[0]).toHaveLength(5)
    expect(next.coordinates[0]!.some((c) => c[0] === 0.2)).toBe(false)
  })

  it('removes an isolated island when the box covers all of its verts', () => {
    const next = deleteVerticesMatching(
      twoIslands,
      (lng) => lng >= 10,
    )
    expect(next?.type).toBe('Polygon')
    if (next?.type !== 'Polygon') return
    expect(next.coordinates).toHaveLength(1)
    expect(next.coordinates[0]![0]).toEqual([0, 0])
  })

  it('returns null when the sole polygon is fully wiped', () => {
    expect(deleteVerticesMatching(square, () => true)).toBeNull()
  })
})
