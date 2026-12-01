import { describe, expect, it } from 'vitest'
import {
  addPlaceTab,
  addShape,
  applyShape,
  createSession,
  deletePlaceTab,
  deleteShape,
  setVisibility,
} from './session'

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

describe('Session', () => {
  it('starts with one Place tab and MapLibre when no preference', () => {
    const session = createSession()
    expect(session.placeTabs).toHaveLength(1)
    expect(session.activePlaceTabId).toBe(session.placeTabs[0]!.id)
    expect(session.basemapBackend).toBe('maplibre')
  })

  it('adds a Place tab with placeholder name and selects it', () => {
    let session = createSession()
    session = addPlaceTab(session)
    expect(session.placeTabs).toHaveLength(2)
    expect(session.placeTabs[1]!.name).toBe('Place 2')
    expect(session.activePlaceTabId).toBe(session.placeTabs[1]!.id)
  })

  it('keeps Shape Home fixed and creates independent Placements on apply', () => {
    let session = createSession()
    session = addPlaceTab(session)
    const homeId = session.placeTabs[0]!.id
    const targetId = session.placeTabs[1]!.id
    session = addShape(session, homeId, square, 'Paris')
    const shapeId = session.placeTabs[0]!.shapes[0]!.id

    session = applyShape(session, shapeId, [targetId])
    expect(session.placeTabs[0]!.shapes).toHaveLength(1)
    expect(session.placeTabs[0]!.placements).toHaveLength(0)
    expect(session.placeTabs[1]!.placements).toHaveLength(1)
    expect(session.placeTabs[1]!.placements[0]!.shapeId).toBe(shapeId)
    expect(session.placeTabs[1]!.placements[0]!.rotationDeg).toBe(0)
    expect(session.placeTabs[1]!.placements[0]!.center).toEqual(
      session.placeTabs[1]!.camera.center,
    )
    expect(session.placeTabs[1]!.camera.zoom).toBeGreaterThan(2)
  })

  it('does not reset pose when re-applying to the same target', () => {
    let session = createSession()
    session = addPlaceTab(session)
    const homeId = session.placeTabs[0]!.id
    const targetId = session.placeTabs[1]!.id
    session = addShape(session, homeId, square)
    const shapeId = session.placeTabs[0]!.shapes[0]!.id
    session = applyShape(session, shapeId, [targetId])
    const placementId = session.placeTabs[1]!.placements[0]!.id
    session = {
      ...session,
      placeTabs: session.placeTabs.map((tab) =>
        tab.id !== targetId
          ? tab
          : {
              ...tab,
              placements: tab.placements.map((p) =>
                p.id === placementId
                  ? { ...p, center: [0, 0] as [number, number], rotationDeg: 45 }
                  : p,
              ),
            },
      ),
    }
    session = applyShape(session, shapeId, [targetId])
    expect(session.placeTabs[1]!.placements).toHaveLength(1)
    expect(session.placeTabs[1]!.placements[0]!.rotationDeg).toBe(45)
    expect(session.placeTabs[1]!.placements[0]!.center).toEqual([0, 0])
  })

  it('rejects Placement on the Shape Home Place tab', () => {
    let session = createSession()
    const homeId = session.placeTabs[0]!.id
    session = addShape(session, homeId, square)
    const shapeId = session.placeTabs[0]!.shapes[0]!.id
    expect(() => applyShape(session, shapeId, [homeId])).toThrow(/Home/i)
  })

  it('cascades Shape delete to all Placements', () => {
    let session = createSession()
    session = addPlaceTab(session)
    const homeId = session.placeTabs[0]!.id
    const targetId = session.placeTabs[1]!.id
    session = addShape(session, homeId, square)
    const shapeId = session.placeTabs[0]!.shapes[0]!.id
    session = applyShape(session, shapeId, [targetId])
    session = deleteShape(session, shapeId)
    expect(session.placeTabs[0]!.shapes).toHaveLength(0)
    expect(session.placeTabs[1]!.placements).toHaveLength(0)
  })

  it('deleting a Place tab removes its Homes and targeting Placements and cascades remote Placements', () => {
    let session = createSession()
    session = addPlaceTab(session)
    session = addPlaceTab(session)
    const a = session.placeTabs[0]!.id
    const b = session.placeTabs[1]!.id
    const c = session.placeTabs[2]!.id
    session = addShape(session, a, square, 'A')
    const shapeA = session.placeTabs[0]!.shapes[0]!.id
    session = applyShape(session, shapeA, [b, c])
    session = deletePlaceTab(session, a)
    expect(session.placeTabs.map((t) => t.id)).toEqual([b, c])
    expect(session.placeTabs.find((t) => t.id === b)!.placements).toHaveLength(0)
    expect(session.placeTabs.find((t) => t.id === c)!.placements).toHaveLength(0)
  })

  it('stores visibility on the Place tab view state', () => {
    let session = createSession()
    const tabId = session.placeTabs[0]!.id
    session = addShape(session, tabId, square)
    const shapeId = session.placeTabs[0]!.shapes[0]!.id
    expect(session.placeTabs[0]!.visibility[shapeId]).toBeUndefined()
    session = setVisibility(session, tabId, shapeId, false)
    expect(session.placeTabs[0]!.visibility[shapeId]).toBe(false)
  })
})
