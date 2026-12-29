const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0
})
const units = ['M','B','T','Q']

// Preserve tenths of millions, then fit four significant digits into the same space.
export function compactFunds(millions: number | null | undefined) {
  if (millions == null || !Number.isFinite(millions)) return null
  let n = Math.abs(millions)
  let i = 0
  while (n >= 999.95 && i < units.length-1) {
    n /= 1000
    i++
  }
  const precision = i === 0 || n >= 100 ? 1 : n >= 10 ? 2 : 3
  const digits = Number(n.toFixed(precision)).toString()
  return {
    sign: millions < 0 ? '−' : '',
    digits: digits.includes('.') ? digits : digits + '.0',
    unit: units[i],
    full: dollars.format(millions*1e6)
  }
}
