export type Point = { x: number; z: number }
export type Position = Point & { key: string; outgoing?: Outgoing[] | null }
export type Field = Point & { label: string | null; friendly: boolean; closed: boolean; strips: number[][] }
export const symbols = ['jet','helo','tank','apc','truck','radar','aa','ship','bld'] as const
export type Contact = Point & {
  kind: 'air' | 'land' | 'sea'; label: string | null; friendly: boolean; selected: boolean
  observed: boolean; heading: number | null; id: number; neutral: boolean; symbol: typeof symbols[number]
}
export type Outgoing = Point & {id:number; label:string|null; heading:number|null; target:Point|null}
export type Chart = {
  sequence?: number
  outgoing?: Outgoing[] | null
  key: string; name: string | null; width: number; height: number; offsetX: number; offsetY: number
  objectives: (Point & {label:string})[] | null
  image: boolean; route: Point[] | null; bases: Field[] | null; contacts: Contact[] | null
}

const point = (p: any) => Number.isFinite(p?.x) && Number.isFinite(p?.z)
const label = (p: any) => p === null || typeof p === 'string'
const list = (a: unknown, ok: (item: any) => boolean) => a === null || (Array.isArray(a) && a.every(ok))

export function validOutgoing(value:unknown):value is Outgoing[]|null {
  return list(value,m => point(m) && Number.isInteger(m.id) && label(m.label)
    && (m.heading === null || Number.isFinite(m.heading)) && (m.target === null || point(m.target)))
}

export function validPosition(p: any): p is Position {
  return point(p) && typeof p.key === 'string' && /^[a-f0-9]{32}$/.test(p.key)
}

export function parseChart(c: any, key: string): Chart {
  if (c?.key !== key || (c.sequence !== undefined && !Number.isInteger(c.sequence)) || !label(c.name) || ![c.width,c.height,c.offsetX,c.offsetY].every(Number.isFinite)
    || c.width <= 0 || c.height <= 0 || typeof c.image !== 'boolean' || !list(c.route,point)
    || (c.outgoing !== undefined && !validOutgoing(c.outgoing))
    || !list(c.objectives,o => point(o) && typeof o.label==='string')
    || !list(c.bases,b => point(b) && label(b.label) && typeof b.friendly === 'boolean' && typeof b.closed === 'boolean'
      && Array.isArray(b.strips) && b.strips.every((s: number[]) => Array.isArray(s) && s.length === 4 && s.every(Number.isFinite)))
    || !list(c.contacts,u => point(u) && label(u.label) && ['air','land','sea'].includes(u.kind)
      && [u.neutral,u.friendly,u.observed,u.selected].every(v => typeof v === 'boolean')
      && (u.heading === null || Number.isFinite(u.heading)) && Number.isInteger(u.id)
      && symbols.includes(u.symbol) && !(u.neutral && u.friendly))) {
    throw Error('Invalid chart')
  }
  return c
}

// Paint lower layers first. Selection highlights are a separate pass.
export function contactOrder(a:Contact,b:Contact) {
  return Number(!!b.neutral) - Number(!!a.neutral) || Number(b.friendly) - Number(a.friendly) || Number(a.selected) - Number(b.selected)
}

export function symbolSize(span:number) {
  return 12 + Math.max(0, Math.min(4, 2 * Math.log2(30000 / span)))
}

export function visibleContact(c:Contact,show:Record<string,boolean>) {
  if(c.neutral && !show.Neutral)return false
  if(c.selected)return true
  if(c.friendly && !show.Friendly)return false
  if(c.kind==='air')return show.Air
  if(c.kind==='sea')return show.Sea
  return show.Land && (!c.friendly || show['Allied ground']) && (c.symbol!=='bld'||show.Buildings)
}

// Histories are local to a single chart and contain only observed samples.
export type Tracks=Map<number,(Point & {t:number})[]>
export function recordTracks(tracks:Tracks,chart:Chart,t:number){
  const current=new Set<number>()
  for(const u of chart.contacts??[]){
    if(u.kind!=='air'||!u.observed)continue
    current.add(u.id)
    const trail=tracks.get(u.id)??[]
    const last=trail.at(-1)
    if(last && (t-last.t>2500 || Math.hypot(u.x-last.x,u.z-last.z)>2500))trail.length=0
    while(trail.length && t-trail[0].t>12000)trail.shift()
    if(!trail.length || !last || t-last.t>=250)trail.push({x:u.x,z:u.z,t})
    tracks.set(u.id,trail)
  }
  for(const id of tracks.keys())if(!current.has(id))tracks.delete(id)
}

// A global +Z step points up when north is up. Track-up rotates the world by -heading.
export function projection(center: Point, headingDeg: number, pixelsPerM: number) {
  const angle = headingDeg * Math.PI / 180
  const cos = Math.cos(angle), sin = Math.sin(angle)
  return {
    angle,
    screen(p: Point) {
      const x = p.x - center.x, z = p.z - center.z
      return { x:(x*cos - z*sin)*pixelsPerM, y:-(x*sin + z*cos)*pixelsPerM }
    },
    world(x: number, y: number) {
      return { x:center.x + (x*cos - y*sin)/pixelsPerM, z:center.z - (x*sin + y*cos)/pixelsPerM }
    }
  }
}

export function vector(from: Point, to: Point) {
  const dx = to.x-from.x, dz = to.z-from.z
  return { bearing:(360 + Math.atan2(dx,dz)*180/Math.PI) % 360, distance:Math.hypot(dx,dz) }
}

export function rangeText(metres: number, metric: boolean) {
  const n = metres / (metric ? 1000 : 1852)
  return n.toFixed(n < 10 ? 1 : 0) + (metric ? ' km' : ' NM')
}
