export type Connection = { port: number; lan: boolean; address: string }
export type NetworkSettings = Connection & { addresses: string[] }

export function networkMode(origin: Pick<Location, 'protocol'|'hostname'>, demo: boolean, offline: boolean, preview: boolean) {
  if (offline) return preview ? 'preview' : null
  if (demo || origin.protocol !== 'http:') return null
  return origin.hostname === '127.0.0.1' || origin.hostname === 'localhost' ? 'local' : null
}

// Keep in sync with the plugin and https://fetch.spec.whatwg.org/#port-blocking.
const blocked = new Set([1719,1720,1723,2049,3659,4045,4190,5060,5061,6000,6566,6665,6666,6667,6668,6669,6679,6697,10080])
export function portError(raw: string) {
  if (!/^[1-9][0-9]{3,4}$/.test(raw) || +raw < 1024 || +raw > 65535) return 'Use a port from 1024 to 65535.'
  if (blocked.has(+raw)) return 'Browsers block this port. Choose another.'
  return ''
}

function privateAddress(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const parts = value.split('.')
  if (parts.length !== 4 || parts.some(p=>!/^(0|[1-9]\d{0,2})$/.test(p) || +p > 255)) return false
  const [a,b] = parts.map(Number)
  return a === 10 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168
}

export function parseNetwork(value: unknown): NetworkSettings | null {
  if (!value || typeof value !== 'object') return null
  const {port, lan, address, addresses} = value as Partial<NetworkSettings>
  if (typeof port !== 'number' || portError(String(port)) || typeof lan !== 'boolean' ||
      typeof address !== 'string' || (lan ? !privateAddress(address) : address !== '') ||
      !Array.isArray(addresses) || !addresses.every(privateAddress)) return null
  // The bound address may have disappeared since the server started. Keep local access editable.
  return {port, lan, address, addresses: [...new Set(addresses)]}
}

export function connection(port: string, lan: boolean, address: string, available: string[]): Connection | null {
  if (portError(port) || lan && (!privateAddress(address) || !available.includes(address))) return null
  return {port: +port, lan, address: lan ? address : ''}
}

export const networkErrors = {
  port: 'That port is unavailable. Choose another.',
  address: 'Address unavailable. Refresh the list and select an address on your home network.',
  busy: 'Port in use. Choose another.',
  save: 'Could not save settings. Check the BepInEx log.',
  invalid: 'Settings rejected. Refresh and try again.',
  forbidden: 'Open the panel on the gaming PC using 127.0.0.1.',
  offline: 'Cannot confirm server settings. Check the BepInEx log for the active port.'
}

export async function requestNetwork(settings?: Connection): Promise<NetworkSettings> {
  const controller = new AbortController()
  const timeout = setTimeout(()=>controller.abort(), 8000)
  try {
    const response = await fetch('/settings/network', {
      method: settings ? 'POST' : 'GET',
      headers: settings
        ? {'X-Companion':'1', 'Content-Type':'application/json'}
        : {'X-Companion':'1'},
      body: settings ? JSON.stringify(settings) : undefined,
      mode: 'same-origin', redirect: 'error', cache: 'no-store', signal: controller.signal
    })
    const data = await response.json()
    if (!response.ok && typeof data?.error === 'string' && Object.hasOwn(networkErrors,data.error))
      throw new Error(data.error)
    const result = response.ok && parseNetwork(data)
    if (!result || settings && (result.port !== settings.port || result.lan !== settings.lan ||
        result.address !== settings.address)) throw new Error('offline')
    return result
  } finally {
    clearTimeout(timeout)
  }
}

export function previewNetwork() {
  let mock: NetworkSettings = {port:8788, lan:false, address:'', addresses:['192.168.1.42','10.0.0.24']}
  return async (settings?: Connection) => {
    if (settings?.port === 8787) throw new Error('busy')
    if (settings) mock = {...mock, ...settings}
    return mock
  }
}
