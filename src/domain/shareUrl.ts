import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from 'lz-string'
import type { Session } from './types'

const PREFIX = '#v1.'

export function encodeShareUrl(session: Session): string {
  const json = JSON.stringify(session)
  const compressed = compressToEncodedURIComponent(json)
  return `${PREFIX}${compressed}`
}

export function decodeShareUrl(hash: string): Session {
  if (!hash.startsWith(PREFIX)) {
    const version = hash.match(/^#v(\d+)\./)?.[1]
    if (version && version !== '1') {
      throw new Error(`Unsupported Share URL version: ${version}`)
    }
    throw new Error('Unsupported Share URL version')
  }
  const payload = hash.slice(PREFIX.length)
  const json = decompressFromEncodedURIComponent(payload)
  if (!json) throw new Error('Invalid Share URL payload')
  const session = JSON.parse(json) as Session
  // Older links may reference the removed Mapbox backend.
  if (session.basemapBackend !== 'maplibre' && session.basemapBackend !== 'leaflet') {
    session.basemapBackend = 'maplibre'
  }
  return session
}
