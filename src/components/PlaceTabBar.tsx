import type { PlaceTab, Session } from '../domain/types'

type Props = {
  session: Session
  onSelect: (id: string) => void
  onAdd: () => void
  onRename: (id: string, name: string) => void
  onClose: (id: string) => void
}

export function PlaceTabBar({ session, onSelect, onAdd, onRename, onClose }: Props) {
  return (
    <header className="tab-bar">
      <strong className="brand">city2city compare</strong>
      {session.placeTabs.map((tab: PlaceTab) => (
        <div
          key={tab.id}
          className={tab.id === session.activePlaceTabId ? 'tab-chip active' : 'tab-chip'}
        >
          <button
            type="button"
            className="tab-label"
            onClick={() => onSelect(tab.id)}
            onDoubleClick={() => {
              const name = window.prompt('Rename Place tab', tab.name)
              if (name) onRename(tab.id, name)
            }}
          >
            {tab.name}
          </button>
          {session.placeTabs.length > 1 && (
            <button
              type="button"
              className="tab-close"
              aria-label={`Close ${tab.name}`}
              onClick={(e) => {
                e.stopPropagation()
                onClose(tab.id)
              }}
            >
              ×
            </button>
          )}
        </div>
      ))}
      <button type="button" className="tab-chip add" onClick={onAdd} aria-label="Add Place tab">
        +
      </button>
    </header>
  )
}
