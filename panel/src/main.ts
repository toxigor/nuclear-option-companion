/// <reference types="vite/client" />
import { computed, createApp, onUnmounted, ref, shallowRef, watch, watchEffect } from 'vue'
import { type Flight, type Pilot, stationLocked, defenseLevels, powerLayout, axisDisplay, missileAlert, fireAlert, parseFrame, instruments, heading, format } from './telemetry'
import { demoStandby, preview, scenarios, demoVariant } from './demo'
import { damageReport } from './damage'
import { compactFunds } from './funds'
import { StartupSequence, type StartupPhase, startupDuration, bootLog, wake, displayFlight } from './startup'
import bootTemplate from './boot.html?raw'
import { accentColor, palette, readPreference, savePreference, uiScale, signalColor } from './preferences'
import libraryLicenses from '../THIRD_PARTY_NOTICES.txt?raw'
import barlow from '@fontsource/barlow/LICENSE?raw'
import spaceMono from '@fontsource/space-mono/LICENSE?raw'
import template from './panel.html?raw'
import TacticalMap from './chart'
import NetworkSettings from './networkSettings'
import { networkMode } from './network'
import './panel.css'
import './startup.css'
import './damage.css'

// Artwork is illustrative. Unrecognised stations use a generic hardpoint.
function storeSymbol(label:string|null) {
  const s=label??''
  if(/cannon|gun|\d\s*mm/i.test(s))return 'M1 7h23v5H1zM24 8h5l6 2-6 1h-5M4 7v5'
  if(/bomb|\b(GBU|GPO|PAB|BOMB|Mk)[- ]?\d/i.test(s))return 'M1 5l8 3q15-4 23 0l3 2-3 2q-8 4-23 0l-8 3zM11 8v4M26 7v6'
  if(/rocket|pod/i.test(s))return 'M2 6h22l9 4-9 4H2zM6 6v8M21 6v8M9 10h9'
  if(/radar missile|\b(AAM|ARH|SARH|ARAD)\b/i.test(s))return 'M1 5l6 3h6l2-5 7 5h7l6 2-6 2h-7l-7 5-2-5H7l-6 3z'
  if(/missile|\b(IRM|AGM|ASM|IR|AIM|SAM|RGM|MMR)\b/i.test(s))return 'M1 5l8 3h13l3-3v3h5l5 2-5 2h-5v3l-3-3H9l-8 3z'
  return 'M4 5h28M12 5v4h12V5M6 10h24v6H6z'
}

createApp({
  template, components: { TacticalMap, NetworkSettings, BootDisplay: {template:bootTemplate, props:['code','lines','ready','lost','idle']} },
  setup() {
    const offline = document.querySelector('#app')?.hasAttribute('data-preview') === true
    const query = new URLSearchParams(location.search)
    const demo = ref(offline || query.has('demo'))
    const displayOpen = ref(false)
    const networkPreview = document.querySelector('#app')?.hasAttribute('data-network-preview') === true
    const network = computed(()=>import.meta.env.DEV ? null : networkMode(location, demo.value, offline, networkPreview))
    const metric = ref(readPreference('units') !== 'aviation')
    const accent = ref(accentColor(readPreference('accent')))
    watchEffect(() => document.documentElement.style.setProperty('--signal', signalColor(accent.value)))
    function setAccent(value: string) {
      accent.value = accentColor(value)
      savePreference('accent', accent.value)
    }
    const scale = ref(uiScale(readPreference('scale')))
    watchEffect(() => document.documentElement.style.setProperty('--scale', String(scale.value / 100)))
    function setScale(value: string) {
      scale.value = uiScale(value)
      savePreference('scale', String(scale.value))
    }
    const scenario = ref(0)
    const pilot = shallowRef<Pilot | null>(null)
    const funds = computed(()=>pilot.value?.fundsM)
    const promoted = ref(false)
    watch(()=>pilot.value?.rank, (rank, previous, cleanup)=>{
      promoted.value = rank != null && previous != null && rank > previous
      if (promoted.value) {
        const timeout = window.setTimeout(()=>{ promoted.value=false },2250)
        cleanup(()=>window.clearTimeout(timeout))
      }
    }, {flush:'sync'})
    const aircraft = shallowRef<Flight | null>(null)
    const report=computed(()=>damageReport(aircraft.value?.damage))
    const focusPart=ref('')
    watch(()=>[aircraft.value?.damage?.model,aircraft.value?.startup?.cycle].join(':'),()=>{focusPart.value=''})
    const status = ref('connecting')
    const eject = ref(false)
    const sequence = new StartupSequence()
    const phase = ref<StartupPhase>('online')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const bootCount = ref(0)
    const wakeTimes = Object.fromEntries(Object.entries(wake).map(([screen,ms])=>['--wake-'+screen, ms+'ms']))
    function skipStartup() {
      phase.value = sequence.skip()
    }
    let simulatedStart = 0
    function setScenario(value: number) {
      pilot.value = null
      sequence.reset()
      phase.value = 'online'
      scenario.value = value
      simulatedStart = performance.now()
    }
    const full = ref(false)
    const updateFull = () => { full.value = !!document.fullscreenElement }
    document.addEventListener('fullscreenchange', updateFull)
    onUnmounted(() => document.removeEventListener('fullscreenchange', updateFull))
    const stations = ref<HTMLElement>()
    const selectedStation=computed(()=>aircraft.value?.stores?.findIndex(item=>item.selected)??-1)
    function centerStation(){
      const list = stations.value
      if (!list || selectedStation.value<0) return
      const row = list.children[selectedStation.value] as HTMLElement | undefined
      if (row) list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2
    }
    const stationObserver=new ResizeObserver(centerStation)
    watch(stations,list=>{
      stationObserver.disconnect()
      if(list)stationObserver.observe(list)
    },{flush:'post'})
    onUnmounted(()=>stationObserver.disconnect())
    watch([selectedStation, () => aircraft.value?.stores?.length,scale],
      centerStation,{flush:'post'})
    let socket: WebSocket | undefined
    let last = 0
    let timer: number
    let reconnect: number
    const reset = (message: string) => {
      sequence.reset()
      phase.value = 'online'
      aircraft.value = null; pilot.value = null; eject.value = false; status.value = message
    }
    function connect() {
      reset('connecting')
      const ws = new WebSocket('ws://' + location.host + '/stream')
      socket = ws
      ws.onopen = () => {
        if (socket !== ws) return
        last = performance.now()
        reset('waiting')
      }
      ws.onmessage = event => {
        if (socket !== ws) return
        last = performance.now()
        try {
          const frame = parseFrame(event.data)
          phase.value = sequence.sample(frame, last, reduced.matches)
          bootCount.value = sequence.logCount(last)
          aircraft.value = displayFlight(aircraft.value,frame)
          pilot.value = frame.state === 'error' ? null : frame.pilot
          eject.value = frame.state !== 'error' && frame.eject
          status.value = frame.state
        } catch { reset('invalid data') }
      }
      ws.onclose = () => {
        if (socket !== ws) return
        reset('offline')
        reconnect = window.setTimeout(connect, 1800)
      }
    }
    function stop() {
      reset('offline')
      window.clearInterval(timer)
      window.clearTimeout(reconnect)
      const previous = socket
      socket = undefined
      previous?.close()
    }
    function start() {
      if (demo.value) {
        status.value = 'demo'
        const tick = () => {
          const now = performance.now()
          const elapsed = now - simulatedStart
          if (scenario.value===7 && elapsed>=4500 && elapsed<5800) {
            eject.value=false
            aircraft.value=null
            return
          }
          if ((scenario.value === 7 && elapsed >= 5800) ||
              (scenario.value === 15 && elapsed >= demoStandby + startupDuration + 1000)) setScenario(0)
          const frame = preview(now / 1000, scenario.value, elapsed)
          aircraft.value = displayFlight(aircraft.value,frame)
          phase.value = sequence.sample(frame, now, reduced.matches)
          bootCount.value = sequence.logCount(now)
          pilot.value = frame.pilot
          eject.value = frame.eject
        }
        tick()
        timer = window.setInterval(tick, 50)
      } else {
        connect()
        timer = window.setInterval(() => {
          if (socket?.readyState === WebSocket.OPEN && performance.now() - last > 2500) reset('no signal')
        }, 500)
      }
    }
    if (demo.value && (query.get('demo') === 'startup' || document.querySelector('#app')?.hasAttribute('data-startup'))) setScenario(15)
    if (demo.value && query.get('demo')==='damage') setScenario(16)
    const variant=demoVariant(query.get('demo'))
    if (demo.value && variant!=null) setScenario(variant)
    start()
    onUnmounted(stop)
    const message = computed(() => {
      switch (status.value) {
        case 'demo': case 'live': return 'Chart unavailable'
        case 'waiting': return 'Enter an aircraft'
        case 'error': case 'invalid data': return 'Check the BepInEx log'
        case 'no signal': return 'Telemetry paused'
        default: return 'Connecting to the game'
      }
    })
    const values=computed(()=>instruments(aircraft.value,metric.value))
    const power=computed(()=>powerLayout(aircraft.value))
    return {
      scale, setScale, displayOpen, network,
      promoted, amount:computed(()=>compactFunds(funds.value)),
      report, focusPart,
      engines:power,
      axis:computed(()=>axisDisplay(aircraft.value)),
      missile: computed(() => missileAlert(aircraft.value)),
      fire: computed(() => fireAlert(aircraft.value)),
      scenario, scenarios, setScenario, a: aircraft, pilot, demo, offline, metric, status, message, format,
      storeSymbol, stationLocked, eject, stations, full, phase, skipStartup,
      idle:computed(()=>!eject.value && (status.value==='waiting' || (demo.value && !aircraft.value))),
      wakeTimes, bootLines: computed(()=>bootLog.slice(Math.max(0,bootCount.value-6),bootCount.value)),
      bootReady: computed(()=>bootCount.value === bootLog.length),
      weaponsLocked: computed(() => !eject.value && aircraft.value?.weaponsLocked === true),
      fullscreen() {
        if (document.fullscreenElement) void document.exitFullscreen()
        else void document.documentElement.requestFullscreen()
      },
      marks: computed(() => {
        const pitch = aircraft.value?.pitchDeg ?? 0
        return Array.from({length:37},(_,i)=>i*5-90).filter(p=>p && Math.abs(p-pitch)<11)
      }),
      signed: (n:number|null|undefined) => n == null ? '—' : (n>0?'+':'') + format(n,1,1) + '°',
      accent, setAccent, palette, libraryLicenses, barlow, spaceMono,
      modelName: computed(() => {
        const {name, code} = aircraft.value ?? {}
        if(!code||!name)return name
        if(name.startsWith(code+' '))return name.slice(code.length+1)
        return name.endsWith(' '+code)?name.slice(0,-code.length-1):name
      }),
      course: computed(()=>heading(aircraft.value?.headingDeg)),
      speed: computed(()=>values.value[0][1]),
      alt: computed(()=>values.value[1][1]),
      radar: computed(()=>values.value[2][1]),
      load: computed(()=>values.value[4][1]),
      climb: computed(()=>{
        const value=values.value[3][1]
        return (+value>0?'+':'')+value
      }),
      defense: computed(()=>defenseLevels(aircraft.value)),
      bars: computed(() => [
        {label:'Fuel', value:aircraft.value?.fuel},
        {label:aircraft.value?.rotor?'COLL':'THR', value:aircraft.value?.throttle}
      ]),
      fraction: (value: number | null | undefined) => Math.max(0, Math.min(1, value ?? 0)),
      units() {
        metric.value = !metric.value
        savePreference('units', metric.value ? 'metric' : 'aviation')
      },
      toggle() {
        stop()
        scenario.value = 0
        demo.value = !demo.value
        history.replaceState(null, '', demo.value ? '?demo' : '/')
        start()
      }
    }
  }
}).mount('#app')
