import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  addPlaceTab,
  addShape,
  applyShape,
  createSession,
  deletePlaceTab,
  deleteShape,
  getShapeHome,
  renamePlaceTab,
  setActivePlaceTab,
  setBasemapBackend,
  setPlaceTabCamera,
  setPlacementPose,
  setVisibility,
  updateShapeGeometry,
  findShapeGeometry,
} from './domain/session'
import { cameraForGeometry } from './domain/camera'
import { decodeShareUrl, encodeShareUrl } from './domain/shareUrl'
import { placementGeometry } from './domain/trueSize'
import type { BasemapBackend, PolygonGeometry, Session } from './domain/types'
import { searchCityBoundaries, type NominatimHit } from './nominatim'
import { MapView } from './components/MapView'
import { PlaceTabBar } from './components/PlaceTabBar'
import { Sidebar } from './components/Sidebar'
import './App.css'

type Mode = 'draw' | 'outline' | 'pose' | 'ruler'

function loadInitialSession(): Session {
  const hash = window.location.hash
  if (hash.startsWith('#v1.')) {
    try {
      return decodeShareUrl(hash)
    } catch {
      /* fall through */
    }
  }
  return createSession()
}

export default function App() {
  const [session, setSession] = useState<Session>(loadInitialSession)
  const [mode, setMode] = useState<Mode>('draw')
  const [snapOn, setSnapOn] = useState(false)
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null)
  const [selectedPlacementId, setSelectedPlacementId] = useState<string | null>(null)
  const [applyTargets, setApplyTargets] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const [draftCount, setDraftCount] = useState(0)
  const [closeSignal, setCloseSignal] = useState(0)
  const [cityQuery, setCityQuery] = useState('')
  const [cityHits, setCityHits] = useState<NominatimHit[]>([])
  const [citySearching, setCitySearching] = useState(false)

  const activeTab = session.placeTabs.find((t) => t.id === session.activePlaceTabId)!

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const hash = encodeShareUrl(session)
      if (window.location.hash !== hash) {
        history.replaceState(null, '', hash)
      }
    }, 300)
    return () => window.clearTimeout(handle)
  }, [session])

  const onCameraChange = useCallback((camera: import('./domain/types').Camera) => {
    setSession((s) => ({
      ...s,
      placeTabs: s.placeTabs.map((t) =>
        t.id === s.activePlaceTabId ? { ...t, camera } : t,
      ),
    }))
  }, [])

  const mapFeatures = useMemo(() => {
    const features: GeoJSON.Feature[] = []
    for (const shape of activeTab.shapes) {
      if (activeTab.visibility[shape.id] === false) continue
      features.push({
        type: 'Feature',
        properties: { id: shape.id, kind: 'shape' },
        geometry: shape.geometry,
      })
    }
    for (const placement of activeTab.placements) {
      if (activeTab.visibility[placement.id] === false) continue
      const geom = findShapeGeometry(session, placement.shapeId)
      if (!geom) continue
      features.push({
        type: 'Feature',
        properties: {
          id: placement.id,
          kind: 'placement',
          center: placement.center,
          rotationDeg: placement.rotationDeg,
        },
        geometry: placementGeometry(geom, placement.center, placement.rotationDeg),
      })
    }
    return features
  }, [activeTab, session])

  const onPolygonComplete = useCallback((geometry: PolygonGeometry) => {
    let createdId: string | null = null
    setSession((s) => {
      const next = addShape(s, s.activePlaceTabId, geometry, 'Drawn shape')
      const shapes = next.placeTabs.find((t) => t.id === next.activePlaceTabId)?.shapes
      createdId = shapes?.[shapes.length - 1]?.id ?? null
      return next
    })
    if (createdId) setSelectedShapeId(createdId)
    setApplyTargets([])
    setStatus('Shape selected — check target Place tab(s) under Apply to…')
  }, [])

  const onApply = () => {
    if (!selectedShapeId || applyTargets.length === 0) return
    const home = getShapeHome(session, selectedShapeId)
    if (!home) {
      setStatus('Selected Shape no longer exists')
      setSelectedShapeId(null)
      return
    }
    const targets = applyTargets.filter((id) => id !== home.tab.id)
    if (targets.length === 0) {
      setStatus('Pick a Place tab that is not the Shape’s Home')
      return
    }
    try {
      setSession((s) => applyShape(s, selectedShapeId, targets))
      const names = session.placeTabs
        .filter((t) => targets.includes(t.id))
        .map((t) => t.name)
        .join(', ')
      setStatus(`Placed on ${names}. Switch to that tab to see the Placement.`)
      setApplyTargets([])
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Apply failed')
    }
  }

  const onSearchCity = async () => {
    setCitySearching(true)
    setStatus('')
    try {
      const hits = await searchCityBoundaries(cityQuery.trim())
      setCityHits(hits)
      setStatus(hits.length ? `Found ${hits.length} outline(s)` : 'No polygon results')
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'City search failed')
      setCityHits([])
    } finally {
      setCitySearching(false)
    }
  }

  const onPickCity = (hit: NominatimHit, loadBoundary: boolean) => {
    const shortName = hit.label.split(',')[0]!.trim()
    let createdId: string | null = null
    setSession((s) => {
      let next = renamePlaceTab(s, s.activePlaceTabId, shortName)
      next = setPlaceTabCamera(next, next.activePlaceTabId, cameraForGeometry(hit.geometry))
      if (loadBoundary) {
        next = addShape(next, next.activePlaceTabId, hit.geometry, shortName)
        const shapes = next.placeTabs.find((t) => t.id === next.activePlaceTabId)?.shapes
        createdId = shapes?.[shapes.length - 1]?.id ?? null
      }
      return next
    })
    if (createdId) {
      setSelectedShapeId(createdId)
      setApplyTargets([])
      setStatus(`Loaded ${shortName} — select Apply targets`)
    } else {
      setStatus(`Centered on ${shortName}`)
    }
    setCityHits([])
  }

  const shapeName = (shapeId: string) => {
    for (const tab of session.placeTabs) {
      const shape = tab.shapes.find((s) => s.id === shapeId)
      if (shape) return shape.name
    }
    return shapeId
  }

  const onBasemapChange = (backend: BasemapBackend) => {
    setSession((s) => setBasemapBackend(s, backend))
  }

  const selectedPlacement = selectedPlacementId
    ? activeTab.placements.find((p) => p.id === selectedPlacementId) ?? null
    : null

  const selectedHome = selectedShapeId
    ? getShapeHome(session, selectedShapeId)
    : undefined
  const applyTargetTabs = selectedHome
    ? session.placeTabs.filter((t) => t.id !== selectedHome.tab.id)
    : []

  // All session Shapes so Apply still works after switching Place tabs
  const sessionShapes = session.placeTabs.flatMap((tab) =>
    tab.shapes.map((shape) => ({
      shape,
      homeTabId: tab.id,
      homeTabName: tab.name,
    })),
  )

  return (
    <div className="app">
      <PlaceTabBar
        session={session}
        onSelect={(id) => {
          setSession((s) => setActivePlaceTab(s, id))
          setSelectedPlacementId(null)
        }}
        onAdd={() => setSession((s) => addPlaceTab(s))}
        onRename={(id, name) => setSession((s) => renamePlaceTab(s, id, name))}
        onClose={(id) => {
          try {
            setSession((s) => deletePlaceTab(s, id))
            setStatus('Place tab closed')
          } catch (err) {
            setStatus(err instanceof Error ? err.message : 'Could not close tab')
          }
        }}
      />
      <div className="main">
        <Sidebar
          session={session}
          activeTab={activeTab}
          mode={mode}
          snapOn={snapOn}
          selectedShapeId={selectedShapeId}
          selectedPlacement={selectedPlacement}
          applyTargets={applyTargets}
          applyTargetTabs={applyTargetTabs}
          sessionShapes={sessionShapes}
          selectedHomeTabName={selectedHome?.tab.name ?? null}
          status={status}
          draftCount={draftCount}
          cityQuery={cityQuery}
          cityHits={cityHits}
          citySearching={citySearching}
          onMode={setMode}
          onSnapOn={setSnapOn}
          onSelectShape={(id) => {
            setSelectedShapeId(id)
            setApplyTargets([])
            setSelectedPlacementId(null)
          }}
          onSelectPlacement={setSelectedPlacementId}
          onPlacementRotation={(deg) => {
            if (!selectedPlacement) return
            setSession((s) =>
              setPlacementPose(
                s,
                s.activePlaceTabId,
                selectedPlacement.id,
                selectedPlacement.center,
                deg,
              ),
            )
          }}
          onToggleApplyTarget={(id) =>
            setApplyTargets((ids) =>
              ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
            )
          }
          onApply={onApply}
          onVisibility={(objectId, visible) =>
            setSession((s) => setVisibility(s, activeTab.id, objectId, visible))
          }
          onDeleteShape={(id) => {
            setSession((s) => deleteShape(s, id))
            if (selectedShapeId === id) setSelectedShapeId(null)
          }}
          onBasemapChange={onBasemapChange}
          onCloseShape={() => setCloseSignal((n) => n + 1)}
          onCityQuery={setCityQuery}
          onSearchCity={onSearchCity}
          onPickCity={onPickCity}
          shapeName={shapeName}
        />
        <MapView
          backend={session.basemapBackend}
          placeTabId={activeTab.id}
          camera={activeTab.camera}
          features={mapFeatures}
          mode={mode}
          selectedShapeId={selectedShapeId}
          selectedPlacementId={selectedPlacementId}
          onPolygonComplete={onPolygonComplete}
          onDraftCount={setDraftCount}
          closeSignal={closeSignal}
          onCameraChange={onCameraChange}
          onSelectPlacement={setSelectedPlacementId}
          onPlacementMove={(placementId, center) => {
            const placement = activeTab.placements.find((p) => p.id === placementId)
            if (!placement) return
            setSession((s) =>
              setPlacementPose(
                s,
                s.activePlaceTabId,
                placementId,
                center,
                placement.rotationDeg,
              ),
            )
          }}
          onPlacementRotate={(placementId, rotationDeg) => {
            const placement = activeTab.placements.find((p) => p.id === placementId)
            if (!placement) return
            setSession((s) =>
              setPlacementPose(
                s,
                s.activePlaceTabId,
                placementId,
                placement.center,
                rotationDeg,
              ),
            )
          }}
          onShapeGeometryChange={(shapeId, geometry) => {
            if (!geometry) {
              setSession((s) => deleteShape(s, shapeId))
              if (selectedShapeId === shapeId) setSelectedShapeId(null)
              setStatus('Shape removed (no rings left)')
              return
            }
            setSession((s) => updateShapeGeometry(s, shapeId, geometry))
          }}
          snapOn={snapOn}
          onSnapStatus={(msg) => {
            if (msg) setStatus(msg)
          }}
        />
      </div>
    </div>
  )
}
