import {
  newId,
  type PlaceTab,
  type PolygonGeometry,
  type Session,
  type Shape,
} from './types'
import { cameraAtCenterForGeometry } from './camera'

const DEFAULT_CAMERA = { center: [0, 20] as [number, number], zoom: 2 }

function createPlaceTab(name: string): PlaceTab {
  return {
    id: newId('tab'),
    name,
    camera: { ...DEFAULT_CAMERA, center: [...DEFAULT_CAMERA.center] },
    shapes: [],
    placements: [],
    visibility: {},
  }
}

export function createSession(): Session {
  const tab = createPlaceTab('Place 1')
  return {
    activePlaceTabId: tab.id,
    basemapBackend: 'maplibre',
    placeTabs: [tab],
  }
}

export function addPlaceTab(session: Session): Session {
  const tab = createPlaceTab(`Place ${session.placeTabs.length + 1}`)
  return {
    ...session,
    placeTabs: [...session.placeTabs, tab],
    activePlaceTabId: tab.id,
  }
}

function findShapeHome(
  session: Session,
  shapeId: string,
): { tab: PlaceTab; shape: Shape } | undefined {
  for (const tab of session.placeTabs) {
    const shape = tab.shapes.find((s) => s.id === shapeId)
    if (shape) return { tab, shape }
  }
  return undefined
}

export function getShapeHome(
  session: Session,
  shapeId: string,
): { tab: PlaceTab; shape: Shape } | undefined {
  return findShapeHome(session, shapeId)
}

export function addShape(
  session: Session,
  homeTabId: string,
  geometry: PolygonGeometry,
  name = 'Shape',
): Session {
  return {
    ...session,
    placeTabs: session.placeTabs.map((tab) => {
      if (tab.id !== homeTabId) return tab
      const shape: Shape = { id: newId('shape'), name, geometry }
      return { ...tab, shapes: [...tab.shapes, shape] }
    }),
  }
}

export function applyShape(
  session: Session,
  shapeId: string,
  targetTabIds: string[],
): Session {
  const home = findShapeHome(session, shapeId)
  if (!home) throw new Error(`Shape not found: ${shapeId}`)

  for (const targetId of targetTabIds) {
    if (targetId === home.tab.id) {
      throw new Error('Cannot create a Placement on the Shape Home Place tab')
    }
  }

  return {
    ...session,
    placeTabs: session.placeTabs.map((tab) => {
      if (!targetTabIds.includes(tab.id)) return tab
      const existing = tab.placements.find((p) => p.shapeId === shapeId)
      if (existing) return tab
      const center = [...tab.camera.center] as [number, number]
      return {
        ...tab,
        camera: cameraAtCenterForGeometry(center, home.shape.geometry),
        placements: [
          ...tab.placements,
          {
            id: newId('placement'),
            shapeId,
            center,
            rotationDeg: 0,
          },
        ],
      }
    }),
  }
}

export function deleteShape(session: Session, shapeId: string): Session {
  return {
    ...session,
    placeTabs: session.placeTabs.map((tab) => ({
      ...tab,
      shapes: tab.shapes.filter((s) => s.id !== shapeId),
      placements: tab.placements.filter((p) => p.shapeId !== shapeId),
      visibility: Object.fromEntries(
        Object.entries(tab.visibility).filter(([id]) => id !== shapeId),
      ),
    })),
  }
}

export function deletePlaceTab(session: Session, tabId: string): Session {
  if (session.placeTabs.length <= 1) {
    throw new Error('Cannot delete the last Place tab')
  }

  const homeShapeIds = new Set(
    session.placeTabs.find((t) => t.id === tabId)?.shapes.map((s) => s.id) ?? [],
  )

  const placeTabs = session.placeTabs
    .filter((tab) => tab.id !== tabId)
    .map((tab) => ({
      ...tab,
      placements: tab.placements.filter((p) => !homeShapeIds.has(p.shapeId)),
      visibility: Object.fromEntries(
        Object.entries(tab.visibility).filter(([id]) => !homeShapeIds.has(id)),
      ),
    }))

  const activePlaceTabId =
    session.activePlaceTabId === tabId
      ? placeTabs[0]!.id
      : session.activePlaceTabId

  return { ...session, placeTabs, activePlaceTabId }
}

export function setVisibility(
  session: Session,
  tabId: string,
  objectId: string,
  visible: boolean,
): Session {
  return {
    ...session,
    placeTabs: session.placeTabs.map((tab) =>
      tab.id !== tabId
        ? tab
        : {
            ...tab,
            visibility: { ...tab.visibility, [objectId]: visible },
          },
    ),
  }
}

export function setActivePlaceTab(session: Session, tabId: string): Session {
  if (!session.placeTabs.some((t) => t.id === tabId)) {
    throw new Error(`Place tab not found: ${tabId}`)
  }
  return { ...session, activePlaceTabId: tabId }
}

export function renamePlaceTab(
  session: Session,
  tabId: string,
  name: string,
): Session {
  return {
    ...session,
    placeTabs: session.placeTabs.map((tab) =>
      tab.id === tabId ? { ...tab, name } : tab,
    ),
  }
}

export function setBasemapBackend(
  session: Session,
  basemapBackend: Session['basemapBackend'],
): Session {
  return { ...session, basemapBackend }
}

export function setPlacementPose(
  session: Session,
  tabId: string,
  placementId: string,
  center: [number, number],
  rotationDeg: number,
): Session {
  return {
    ...session,
    placeTabs: session.placeTabs.map((tab) =>
      tab.id !== tabId
        ? tab
        : {
            ...tab,
            placements: tab.placements.map((p) =>
              p.id === placementId ? { ...p, center, rotationDeg } : p,
            ),
          },
    ),
  }
}

export function updateShapeGeometry(
  session: Session,
  shapeId: string,
  geometry: PolygonGeometry,
): Session {
  return {
    ...session,
    placeTabs: session.placeTabs.map((tab) => ({
      ...tab,
      shapes: tab.shapes.map((s) => (s.id === shapeId ? { ...s, geometry } : s)),
    })),
  }
}

export function setPlaceTabCamera(
  session: Session,
  tabId: string,
  camera: Session['placeTabs'][number]['camera'],
): Session {
  return {
    ...session,
    placeTabs: session.placeTabs.map((tab) =>
      tab.id === tabId ? { ...tab, camera } : tab,
    ),
  }
}

export function findShapeGeometry(
  session: Session,
  shapeId: string,
): PolygonGeometry | undefined {
  return findShapeHome(session, shapeId)?.shape.geometry
}

