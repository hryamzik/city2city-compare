import type { BasemapBackend, Placement, PlaceTab, Session, Shape } from '../domain/types'
import type { NominatimHit } from '../nominatim'

type Mode = 'draw' | 'outline' | 'pose' | 'ruler'

type SessionShape = {
  shape: Shape
  homeTabId: string
  homeTabName: string
}

type Props = {
  session: Session
  activeTab: PlaceTab
  mode: Mode
  snapOn: boolean
  selectedShapeId: string | null
  selectedPlacement: Placement | null
  applyTargets: string[]
  applyTargetTabs: PlaceTab[]
  sessionShapes: SessionShape[]
  selectedHomeTabName: string | null
  status: string
  draftCount: number
  cityQuery: string
  cityHits: NominatimHit[]
  citySearching: boolean
  onMode: (mode: Mode) => void
  onSnapOn: (on: boolean) => void
  onSelectShape: (id: string | null) => void
  onSelectPlacement: (id: string | null) => void
  onPlacementRotation: (deg: number) => void
  onToggleApplyTarget: (id: string) => void
  onApply: () => void
  onVisibility: (objectId: string, visible: boolean) => void
  onDeleteShape: (id: string) => void
  onBasemapChange: (backend: BasemapBackend) => void
  onCloseShape: () => void
  onCityQuery: (q: string) => void
  onSearchCity: () => void
  onPickCity: (hit: NominatimHit, loadBoundary: boolean) => void
  shapeName: (shapeId: string) => string
}

export function Sidebar(props: Props) {
  const {
    session,
    activeTab,
    mode,
    snapOn,
    selectedShapeId,
    selectedPlacement,
    applyTargets,
    applyTargetTabs,
    sessionShapes,
    selectedHomeTabName,
    status,
    draftCount,
    cityQuery,
    cityHits,
    citySearching,
  } = props

  return (
    <aside className="sidebar">
      <section>
        <h2>City / Loaded boundary</h2>
        <div className="token-form">
          <input
            type="search"
            placeholder="e.g. Paris, London"
            value={cityQuery}
            onChange={(e) => props.onCityQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') props.onSearchCity()
            }}
          />
          <button
            type="button"
            disabled={citySearching || !cityQuery.trim()}
            onClick={props.onSearchCity}
          >
            {citySearching ? 'Searching…' : 'Search'}
          </button>
        </div>
        {cityHits.length > 0 && (
          <ul className="city-hits">
            {cityHits.map((hit) => (
              <li key={hit.placeId}>
                <span className="city-label">{hit.label}</span>
                <button type="button" onClick={() => props.onPickCity(hit, false)}>
                  Go to
                </button>
                <button type="button" onClick={() => props.onPickCity(hit, true)}>
                  Load Shape
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="muted tiny">Data © OpenStreetMap Nominatim</p>
      </section>

      <section>
        <h2>Tools</h2>
        {(['draw', 'outline', 'pose', 'ruler'] as const).map((m) => (
          <label key={m} className="row">
            <input
              type="radio"
              name="mode"
              checked={mode === m}
              onChange={() => props.onMode(m)}
            />
            {m === 'draw'
              ? 'Draw'
              : m === 'outline'
                ? 'Outline edit — drag / edge add / right-click delete / Shift+box wipe'
                : m === 'pose'
                  ? 'Placement pose — drag + rotate handle'
                  : 'Ruler'}
          </label>
        ))}
        <label className="row">
          <input
            type="checkbox"
            checked={snapOn}
            onChange={(e) => props.onSnapOn(e.target.checked)}
          />
          Snap assist
          <span className="muted tiny" style={{ marginLeft: '0.35rem' }}>
            (OSM roads/coasts + shapes)
          </span>
        </label>
        {mode === 'pose' && selectedPlacement && (
          <label className="row">
            Rotation °
            <input
              type="number"
              step="0.1"
              value={selectedPlacement.rotationDeg}
              onChange={(e) => props.onPlacementRotation(Number(e.target.value) || 0)}
              style={{ width: '5rem' }}
            />
          </label>
        )}
        {mode === 'draw' && (
          <button type="button" disabled={draftCount < 3} onClick={props.onCloseShape}>
            Close Shape ({draftCount} vertices)
          </button>
        )}
      </section>

      <section>
        <h2>Basemap</h2>
        <select
          value={session.basemapBackend}
          onChange={(e) => props.onBasemapChange(e.target.value as BasemapBackend)}
        >
          <option value="maplibre">MapLibre</option>
          <option value="leaflet">Leaflet</option>
        </select>
      </section>

      <section>
        <h2>Session Shapes</h2>
        {sessionShapes.length === 0 && <p className="muted">Draw or Load a Shape first</p>}
        {sessionShapes.map(({ shape, homeTabName }) => (
          <div key={shape.id} className="list-item">
            <button
              type="button"
              className={selectedShapeId === shape.id ? 'link selected' : 'link'}
              onClick={() => props.onSelectShape(shape.id)}
            >
              {shape.name}
              <span className="muted tiny"> · Home: {homeTabName}</span>
            </button>
            <button type="button" className="danger" onClick={() => props.onDeleteShape(shape.id)}>
              Delete
            </button>
          </div>
        ))}
      </section>

      <section>
        <h2>On this tab</h2>
        {activeTab.shapes.length === 0 && activeTab.placements.length === 0 && (
          <p className="muted">Nothing hosted here yet</p>
        )}
        {activeTab.shapes.map((shape) => (
          <label key={shape.id} className="row">
            <input
              type="checkbox"
              checked={activeTab.visibility[shape.id] !== false}
              onChange={(e) => props.onVisibility(shape.id, e.target.checked)}
            />
            Home: {shape.name}
          </label>
        ))}
        {activeTab.placements.map((p) => (
          <label key={p.id} className="row">
            <input
              type="checkbox"
              checked={activeTab.visibility[p.id] !== false}
              onChange={(e) => props.onVisibility(p.id, e.target.checked)}
            />
            <button
              type="button"
              className={
                selectedPlacement?.id === p.id ? 'link selected' : 'link'
              }
              onClick={() => {
                props.onMode('pose')
                props.onSelectPlacement(p.id)
              }}
            >
              Placement: {props.shapeName(p.shapeId)} @ {p.rotationDeg}°
            </button>
          </label>
        ))}
      </section>

      <section>
        <h2>Apply to…</h2>
        {!selectedShapeId && (
          <p className="muted">↑ Click a Session Shape name first so it highlights</p>
        )}
        {selectedShapeId && (
          <p className="status">
            Applying <strong>{props.shapeName(selectedShapeId)}</strong>
            {selectedHomeTabName ? ` (Home: ${selectedHomeTabName})` : ''}
          </p>
        )}
        {selectedShapeId && applyTargetTabs.length === 0 && (
          <p className="muted">Add another Place tab (+) to use as a target</p>
        )}
        {selectedShapeId &&
          applyTargetTabs.map((tab) => (
            <label key={tab.id} className="row">
              <input
                type="checkbox"
                checked={applyTargets.includes(tab.id)}
                onChange={() => props.onToggleApplyTarget(tab.id)}
              />
              {tab.name}
              {tab.id === activeTab.id ? ' (current)' : ''}
            </label>
          ))}
        <button
          type="button"
          disabled={!selectedShapeId || applyTargets.length === 0}
          onClick={props.onApply}
        >
          Apply
        </button>
        <p className="muted tiny">
          Targets are Place tabs other than the Shape’s Home. Center the target tab on a city
          before applying.
        </p>
      </section>

      {status && <p className="status">{status}</p>}
      <p className="muted tiny">
        Map data © OpenStreetMap contributors. Double-click a tab to rename.
      </p>
    </aside>
  )
}
