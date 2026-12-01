import { describe, expect, it } from 'vitest'
import { addPlaceTab, addShape, applyShape, createSession } from './session'
import { decodeShareUrl, encodeShareUrl } from './shareUrl'

const square = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [2.3, 48.8],
      [2.4, 48.8],
      [2.4, 48.9],
      [2.3, 48.9],
      [2.3, 48.8],
    ],
  ],
}

describe('Share URL codec', () => {
  it('round-trips a Session through a hash fragment', () => {
    let session = createSession()
    session = addPlaceTab(session)
    const homeId = session.placeTabs[0]!.id
    const targetId = session.placeTabs[1]!.id
    session = addShape(session, homeId, square, 'Paris')
    const shapeId = session.placeTabs[0]!.shapes[0]!.id
    session = applyShape(session, shapeId, [targetId])

    const hash = encodeShareUrl(session)
    expect(hash.startsWith('#v1.')).toBe(true)
    expect(hash.length).toBeLessThan(32 * 1024)

    const restored = decodeShareUrl(hash)
    expect(restored.placeTabs).toHaveLength(2)
    expect(restored.placeTabs[0]!.shapes[0]!.name).toBe('Paris')
    expect(restored.placeTabs[1]!.placements[0]!.shapeId).toBe(shapeId)
    expect(restored.basemapBackend).toBe(session.basemapBackend)
    expect(restored.activePlaceTabId).toBe(session.activePlaceTabId)
  })

  it('rejects unsupported versions', () => {
    expect(() => decodeShareUrl('#v999.abc')).toThrow(/version/i)
  })
})
