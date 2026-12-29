export const palette = {
  Green: '#00ff00', Mint: '#53ffc2', Cyan: '#45e5ff',
  Amber: '#ffbc46', Pink: '#ff80bd', White: '#f0f6ff'
}

export function uiScale(value: string | null) {
  const n = Number(value)
  return n % 5 === 0 && n >= 75 && n <= 115 ? n : 85
}

export function readPreference(key: string) {
  try { return localStorage.getItem('companion.' + key) } catch { return null }
}

export function savePreference(key: string, value: string) {
  try { localStorage.setItem('companion.' + key, value) } catch {
    // A browser may disable storage. The current tab still works.
  }
}

export function accentColor(value: string | null) {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : palette.Green
}

// Keep dark custom colours legible on the instruments' charcoal background.
export function signalColor(hex: string) {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  const [r, g, b] = rgb.map(v => ((v / 255 + .055) / 1.055) ** 2.4)
  if (.2126 * r + .7152 * g + .0722 * b >= .38) return hex
  return 'color-mix(in srgb, ' + hex + ' 40%, white)'
}
