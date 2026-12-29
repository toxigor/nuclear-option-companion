import { validOutgoing, validPosition, type Point, type Position } from './navigation.ts'
import { validStructure, type Structure } from './damage.ts'

export type Reading = number | null
export type Threat = {id?:number; seeker:string; label:string|null; position:Point|null}
const corners=['FL','FR','RL','RR'] as const
export type Engine = { kind: string; side: 'L' | 'R' | null; state: 'ok' | 'fault' | 'inop' | null; rpm: Reading; fire: boolean | null; afterburner?: Reading; mount?:typeof corners[number]|null }
export type Axis = {kind:'NOZZLE'|'PUSHER'|'REVERSE'|'REPULSOR';value:Reading;max?:Reading;targetDeg?:Reading;reverseAmount?:Reading}
export type Pilot = { rank: number; fundsM: Reading }
export type Station = { locked?: boolean | null; jammer?: boolean; label: string | null; count: Reading; capacity: Reading; selected: boolean }
export type Systems = { charge: Reading; energyKJ: Reading; hasJammer: boolean | null; jamming: boolean | null }
const numeric = ['headingDeg', 'pitchDeg', 'rollDeg', 'speedMps', 'altitudeM',
  'radarM', 'climbMps', 'loadG', 'throttle', 'fuel'] as const
export type Flight = Record<typeof numeric[number], Reading> & {
  v: 7
  eject: boolean
  engines: Engine[] | null
  tankFires: Reading
  nav: Position | null
  state: 'live'
  pilot: Pilot | null
  systems: Systems | null
  countermeasures: Station[] | null
  code: string | null
  name: string | null
  gear: boolean
  gearMotion?: 'extending' | 'retracting' | null
  hasGear?: boolean | null
  hasRadar?: boolean | null
  ignition?: boolean | null
  stall?: boolean | null
  radarEmitting?: boolean | null
  airBrake?: boolean | null
  weaponsLocked?: boolean | null
  startup?: {cycle:number; standby:boolean} | null
  damage?: Structure | null
  wing: {kind:'SWEEP'|'TILT';deg:Reading;min?:Reading;max?:Reading;targetDeg?:Reading}|null
  axis?: Axis|null
  rotor?: {rpm:Reading;low:boolean|null;vrs:boolean|null}|null
  threats: Threat[] | null
  stores: Station[] | null
}
export type Frame = Flight | { v: 7; state: 'waiting'; eject:boolean; pilot: Pilot | null } | { v: 7; state: 'error' }

export const reading = (v: unknown) => v === null || Number.isFinite(v)
const flag = (v: unknown) => v === null || typeof v === 'boolean'
function stations(list: unknown, nullable: boolean) {
  return list === null || (Array.isArray(list) && list.every(s => s && text(s.label)
    && (s.locked === undefined || flag(s.locked))
    && (s.jammer === undefined || typeof s.jammer === 'boolean')
    && (Number.isInteger(s.count) || (nullable && s.count === null))
    && (s.capacity === null || (Number.isInteger(s.capacity) && s.capacity > 0 && s.capacity >= s.count))
    && typeof s.selected === 'boolean'))
}

// Older bridges only have a safety reading for the selected station.
export function stationLocked(s:Station, selectedLock:boolean|null|undefined) {
  return s.locked === undefined ? s.selected && selectedLock === true : s.locked === true
}

function matrix(capacity:Reading, count:Reading) {
  // Bound DOM work on malformed telemetry. Never invent capacity from remaining ammo.
  const cells=capacity && capacity<=2048 ? capacity : 0
  const root=Math.sqrt(cells)
  const columns=Number.isInteger(root)?root:Math.max(1,Math.round(root*.85))
  return {cells, columns, lit:Math.min(cells,Math.max(0,count??0))}
}

function isJammer(s:Station) {
  return s.jammer ?? /^radar ecm$/i.test(s.label?.trim()??'')
}

export function defenseLevels(f:Flight|null) {
  const stations=f?.countermeasures??[]
  const levels=stations.filter(s=>!isJammer(s)).map(s=>({
    label:s.label?.replace(/^IR flares?$/i,'Flares') || 'CM',
    ...matrix(s.capacity,s.count),
    selected:s.selected,
    fraction:s.count!=null && s.capacity ? s.count/s.capacity : null,
    amount:String(s.count??'—'), suffix:s.capacity ? '/'+s.capacity : '',
    detail:''
  }))
  const sys=f?.systems
  if(sys?.hasJammer) levels.push({
    ...matrix(100,sys.charge==null ? null : Math.round(100*sys.charge)),
    label:'Capacitor',selected:stations.some(s=>s.selected && isJammer(s)),fraction:sys.charge,
    amount:sys.energyKJ==null ? format(sys.charge,100) : format(sys.energyKJ),
    suffix:sys.energyKJ!=null ? ' kJ' : sys.charge!=null ? '%' : '',
    detail:sys.energyKJ!=null && sys.charge!=null ? format(sys.charge,100)+'%' : ''
  })
  return levels
}

export function missileAlert(f: Flight | null) {
  const counts = new Map<string,number>()
  for (const raw of f?.threats ?? []) {
    const type = raw.seeker.trim().toUpperCase()
    const key = ['LASER','OPTICAL','IR','SARH','ARH','ARAD','INS','INS / OPT'].includes(type) ? type : 'UNKNOWN'
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return Array.from(counts, ([key,n]) => key + (n > 1 ? ' ×' + n : '')).join(' · ')
}

// Keep raw IEngine channels available for alerts even when their dials are combined.
export function engineRows(f: Flight | null) {
  let motors = 0, props = 0
  return (f?.engines ?? []).map(e => ({
    ...e,
    // Separate the common ignition switch from the health of each engine.
    state: f?.ignition===false && e.kind!=='ConstantSpeedProp' && e.state==='ok' && !e.fire
      ? 'offline' as const : e.state,
    // Smoothed nozzle thrust decays gradually even after the burner cuts out.
    afterburnerOn: e.state !== 'inop' && (e.afterburner ?? 0) >= .01,
    lowProp: f?.ignition!==false && e.kind==='ConstantSpeedProp' && e.rpm!=null && e.rpm<Math.fround(.9),
    label: e.kind === 'ConstantSpeedProp' ? 'PROP ' + (e.mount ?? (++props + (e.side ?? ''))) :
      'ENG ' + (e.mount ?? (++motors + (e.side ?? '')))
  }))
}

export function powerLayout(f:Flight|null) {
  const rows=engineRows(f)
  if(f?.code==='CI-22'||f?.damage?.model==='COIN'){
    const turbine=rows.find(e=>e.kind==='TurbineEngine')
    const prop=rows.find(e=>e.kind==='ConstantSpeedProp')
    if(turbine && prop && rows.length===2){
      const state=prop.state==='inop' || turbine.state==='inop' ? 'inop'
        : prop.state==='fault' ? 'fault' : turbine.state
      return [{...turbine,state,prop}]
    }
  }
  const quad=f?.wing?.kind==='TILT'||f?.damage?.model==='QuadVTOL1'||rows.some(r=>r.mount)
  if(quad){
    const order=(e:typeof rows[number])=>e.mount?corners.indexOf(e.mount):4
    rows.sort((a,b)=>order(a)-order(b))
    const props=rows.filter(e=>e.kind==='ConstantSpeedProp')
    const engines=rows.filter(e=>e.kind!=='ConstantSpeedProp')
    return engines.map(e=>({...e,prop:props.find(p=>p.mount && p.mount===e.mount)}))
  }
  const left=rows.filter(e=>e.side==='L'),right=rows.filter(e=>e.side==='R')
  const engines=rows.length===4 && left.length===2 && right.length===2
    ? [left[0],right[0],left[1],right[1]] : rows
  return engines.map(e=>({...e,prop:undefined}))
}

export function axisDisplay(f:Flight|null) {
  const kind=f?.wing?.kind??f?.axis?.kind
  if(!kind)return null
  const value=f?.wing?f.wing.deg:f?.axis?.value
  const centre=kind==='PUSHER'||kind==='REVERSE'
  const clamp=(x:number)=>Math.max(0,Math.min(1,x))
  let position:Reading=value??null, target:Reading=null, hint=''
  let readout=value==null?'—':format(value,100)+'%'
  if(kind==='PUSHER'){
    if(value==null)return {kind,centre,position,target,readout,hint}
    const direction=value<.47?'REV':value>.53?'FWD':'N'
    const power=Math.max(0,Math.abs(value-.5)-.03)/.47
    readout=direction==='N'?'NEUTRAL':direction+' '+format(power,100)+'%'
  }else if(kind==='REVERSE'){
    if(value!=null)readout=value<=.5?'REV':'FWD'
    const amount=f?.axis?.reverseAmount
    if(amount!=null && value!=null){
      // Reverse is commanded on the left. Full actuator extension is 100% REV.
      target=value<=.5?0:1
      position=1-amount
      hint='Command '+readout+' · Mean reverse deployment '+format(amount,100)+'%'
    }
  }else if(kind!=='REPULSOR'){
    const min=f?.wing?.min??0
    const max=kind==='NOZZLE'?(f?.axis?.max??120):(f?.wing?.max??90)
    const requested=f?.wing?f.wing.targetDeg:f?.axis?.targetDeg
    position=value==null?null:clamp(max>min?(value-min)/(max-min):value/90)
    if(requested!=null && max>min && requested>=min && requested<=max){
      target=(requested-min)/(max-min)
      hint='Target '+format(requested)+'° · Actual '+readoutAngle(value)
    }
    readout=readoutAngle(value)
  }
  return {kind,centre,position,target,readout,hint}
}

function readoutAngle(value:Reading|undefined){return value==null?'—':format(value)+'°'}

export function fireAlert(f: Flight | null) {
  const sources: string[] = []
  if(f?.tankFires) sources.push('TANK ×' + f.tankFires)
  for (const e of engineRows(f)) if (e.fire) sources.push(e.label)
  return sources.join(' / ')
}

function text(value: unknown) { return value === null || typeof value === 'string' }

export function parseFrame(raw: string): Frame {
  const f = JSON.parse(raw)
  if (f?.v !== 7) throw Error('Unsupported protocol')
  if (f.state === 'error') return { v: 7, state: 'error' }
  if (typeof f.eject !== 'boolean') throw Error('Invalid ejection indication')
  if (f.pilot !== null && (!Number.isInteger(f.pilot?.rank) || !reading(f.pilot.fundsM))) throw Error('Invalid pilot')
  if (f.state === 'waiting') return { v: 7, state: 'waiting', eject: f.eject, pilot: f.pilot }
  const sys = f.systems
  // An incompatible optional diagnostic channel must never hide the flight instruments.
  if(f.damage!=null && !validStructure(f.damage)) f.damage=null
  if(f.nav?.outgoing!==undefined && !validOutgoing(f.nav.outgoing)) f.nav.outgoing=null
  if(Array.isArray(f.threats)) for(const threat of f.threats)
    if(threat?.id!==undefined && !Number.isInteger(threat.id)) delete threat.id
  const {axis,rotor}=f
  if(!flag(f.stall))delete f.stall
  if(!flag(f.hasRadar))delete f.hasRadar
  if(!flag(f.ignition))delete f.ignition
  for(const range of [axis,f.wing]){
    if(range && typeof range==='object'){
      if(!reading(range.min))delete range.min
      if(!reading(range.max))delete range.max
      if(!reading(range.targetDeg))delete range.targetDeg
    }
  }
  if(axis!=null && (!['NOZZLE','PUSHER','REVERSE','REPULSOR'].includes(axis.kind) || !reading(axis.value)
    || (axis.kind!=='NOZZLE' && (axis.value<0 || axis.value>1)))) f.axis=null
  if(axis?.kind==='REVERSE' && (!reading(axis.reverseAmount)||axis.reverseAmount<0||axis.reverseAmount>1))
    delete axis.reverseAmount
  if(rotor!=null && (!reading(rotor.rpm)||!flag(rotor.low)||!flag(rotor.vrs))) f.rotor=null
  if(Array.isArray(f.engines)) for(const engine of f.engines)
    if(engine?.mount!=null && !corners.includes(engine.mount)) engine.mount=null
  if (f.state !== 'live' || !(f.nav === null || validPosition(f.nav)) || !text(f.name) || !text(f.code) || typeof f.gear !== 'boolean'
    || (f.radarEmitting !== undefined && !flag(f.radarEmitting))
    || (f.airBrake !== undefined && !flag(f.airBrake))
    || (f.weaponsLocked !== undefined && !flag(f.weaponsLocked))
    || (f.startup != null && (!Number.isSafeInteger(f.startup.cycle) || f.startup.cycle < 1 || typeof f.startup.standby !== 'boolean'))
    || (f.hasGear !== undefined && !flag(f.hasGear))
    || (f.gearMotion != null && (f.gear || !['extending','retracting'].includes(f.gearMotion)))
    || !(f.threats === null || (Array.isArray(f.threats) && f.threats.every((t:Threat) => t && typeof t.seeker === 'string' && text(t.label)
      && (t.position===null || (Number.isFinite(t.position?.x)&&Number.isFinite(t.position?.z))))))
    || !(f.wing===null || (f.wing && ['SWEEP','TILT'].includes(f.wing.kind) && reading(f.wing.deg)))
    || !(f.tankFires === null || (Number.isInteger(f.tankFires) && f.tankFires >= 0))
    || !(f.engines === null || (Array.isArray(f.engines) && f.engines.every((e:Engine) => e
      && [null,'ok','fault','inop'].includes(e.state) && [null,'L','R'].includes(e.side)
      && (e.afterburner == null || (Number.isFinite(e.afterburner) && e.afterburner >= 0 && e.afterburner <= 1))
      && typeof e.kind === 'string' && reading(e.rpm) && flag(e.fire))))
    || !numeric.every(key => reading(f[key]))
    || !stations(f.stores, false) || !stations(f.countermeasures, true)
    || !(sys === null || (sys && reading(sys.charge) && reading(sys.energyKJ) && flag(sys.hasJammer) && flag(sys.jamming)))) {
    throw Error('Invalid telemetry frame')
  }
  return f
}

export function format(value: Reading | undefined, factor = 1, decimals = 0) {
  if (value == null || !Number.isFinite(value)) return '—'
  return (value * factor).toFixed(decimals)
}

export function heading(value: Reading | undefined) {
  if (value == null) return '—'
  return String((Math.round(value) % 360 + 360) % 360).padStart(3, '0')
}

export function instruments(f: Flight | null, metric: boolean) {
  const distance = metric ? 1 : 1 / .3048
  return [
    ['Speed', format(f?.speedMps, metric ? 3.6 : 3.6 / 1.852), metric ? 'km/h' : 'kt'],
    ['Altitude', format(f?.altitudeM, distance), metric ? 'm' : 'ft'],
    ['Radar alt', format(f?.radarM, distance), metric ? 'm' : 'ft'],
    ['Vertical', format(f?.climbMps, metric ? 1 : 60 / .3048, metric ? 1 : 0), metric ? 'm/s' : 'ft/min'],
    ['Load', format(f?.loadG, 1, 1), 'G']
  ]
}
