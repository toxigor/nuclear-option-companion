import type { Flight, Frame } from './telemetry.ts'

// Ejection can arrive in the first waiting frame, after the aircraft is gone.
export function displayFlight(previous:Flight|null, frame:Frame):Flight|null {
  if(frame.state==='error')return null
  const current=frame.state==='live'?frame:null
  return frame.eject ? previous ?? current : current
}

export type StartupPhase = 'standby' | 'starting' | 'online'
// Display cues only. The bridge supplies the start signal, not a hardware test log.
export const startupDuration = 4400
export const wake = {
  airframe: 680, attitude: 1660, stores: 2040, structure: 2560, defense: 3120, chart: 3880
}
export const bootLog = [
  [0, 'Display bus'],
  [140, 'System clock'],
  [340, 'Engine channels'],
  [490, 'Fuel / throttle'],
  [wake.airframe, '01  Aircraft'],
  [930, 'Flight reference'],
  [1070, 'Pitch / bank'],
  [1410, 'Air data'],
  [wake.attitude, '02  Attitude'],
  [1780, 'Station index'],
  [1920, 'Store counters'],
  [wake.stores, '04  Armament'],
  [2410, 'Alert channels'],
  [wake.structure, '06  Airframe'],
  [2800, 'Countermeasures'],
  [wake.defense, '05  Defense'],
  [3320, 'Map projection'],
  [3510, 'Track symbols'],
  [3630, 'Navigation layer'],
  [wake.chart, '03  Tactical map']
] as const

// Only a real waiting frame, a new aircraft or observed cold cockpit arms the sequence.
// Opening a socket while already flying is not a new aircraft.
export class StartupSequence {
  private cycle?: number
  private boarded = false
  private waiting = false
  private phase: StartupPhase = 'online'
  private until = 0

  logCount(now: number) {
    const elapsed = now + startupDuration - this.until
    return this.phase === 'starting' ? bootLog.filter(([ms])=>ms<=elapsed).length : 0
  }

  reset() {
    this.cycle = undefined
    this.boarded = this.waiting = false
    this.phase = 'online'
  }

  skip(): StartupPhase {
    return this.phase = 'online'
  }

  sample(frame: Frame, now: number, reduced = false): StartupPhase {
    if (frame.state !== 'live') {
      this.reset()
      this.waiting = frame.state === 'waiting'
      return this.phase
    }
    const cycle = frame.startup?.cycle
    const changed = cycle != null && this.cycle != null && cycle !== this.cycle
    if (cycle != null) this.cycle = cycle
    if (!this.boarded || changed) {
      this.boarded = true
      this.phase = this.waiting || changed || frame.startup?.standby ? 'standby' : 'online'
      this.waiting = false
    }
    if (this.phase === 'online') return this.phase
    if (reduced || frame.eject || frame.stall || frame.threats?.length || frame.tankFires ||
        (frame.damage && Object.values(frame.damage.zones).some(hp=>hp!=null && hp<100)) ||
        frame.engines?.some(e=>e.fire || e.state==='inop' || e.state==='fault')) return this.skip()
    if (this.phase === 'standby' && !frame.startup?.standby) {
      this.phase = 'starting'
      this.until = now + startupDuration
    }
    if (this.phase === 'starting' && now >= this.until) return this.skip()
    return this.phase
  }
}
