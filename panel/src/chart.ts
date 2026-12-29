import { computed, defineComponent, onMounted, onUnmounted, reactive, ref, shallowRef, watch, type PropType } from 'vue'
import { recordTracks, type Tracks, symbolSize, parseChart, projection, rangeText, vector, type Chart, type Point } from './navigation'
import { heading, type Flight } from './telemetry'
import { trainingFrame, trainingTerrain } from './training'
import { readPreference, savePreference } from './preferences'
import type { LabelSlots } from './labels'
import { drawChart } from './draw'
import { contactMotion, mapMotion, type MapSample } from './motion'
import template from './chart.html?raw'

export default defineComponent({
  template,
  props: {
    flight: Object as PropType<Flight | null>, demo: Boolean, metric: Boolean,
    accent: String, message: String
  },
  setup(props) {
    const canvas = ref<HTMLCanvasElement>()
    const chart = shallowRef<Chart | null>(null)
    const nav = computed(() => props.flight?.nav)
    const mode=ref<'follow'|'free'|'fit'>('follow')
    const following=computed(()=>mode.value==='follow')
    const track = ref(readPreference('track') === 'true')
    const zoomStep = 1.4
    const manualSpan = ref(Math.max(1200, Math.min(400000, Number(readPreference('span')) || 30000 * zoomStep)))
    const span=computed(()=>mode.value==='fit' && chart.value
      ? Math.max(chart.value.width,chart.value.height)*(track.value?1.48:1.04)
      : manualSpan.value)
    const pinned = ref<Point>({x:0,z:0})
    const rotation = computed(() => track.value ? (props.flight?.headingDeg ?? 0) : 0)
    const layers = reactive({ Air:true, Land:true, Sea:true, Friendly:true, Bases:true, Route:true, Rings:false, Labels:true, Neutral:false, Buildings:true, 'Allied ground':true,
      'Own missiles':true, Trails:true, Guides:true, Objectives:true })
    type Layer = keyof typeof layers
    for(const key of Object.keys(layers) as Layer[]){
      const saved=readPreference('show'+key)
      if(saved!==null)layers[key]=saved==='true'
    }
    function preset(name:string){
      const values={Air:true,Land:name!=='Air',Sea:name!=='Air',Friendly:true,Neutral:false,
        Buildings:name==='Full','Allied ground':name==='Full'}
      for(const key of Object.keys(values) as (keyof typeof values)[]){
        if(layers[key]!==values[key])toggleLayer(key)
      }
    }
    function toggleLayer(key: Layer) {
      layers[key] = !layers[key]
      savePreference('show'+key, String(layers[key]))
    }
    function toggleTrack() {
      track.value = !track.value
      savePreference('track',String(track.value))
    }
    const status = ref('')
    const target = computed(() => chart.value?.contacts?.find(c=>c.selected))
    const summary = computed(() => {
      const here=nav.value, t=target.value ?? (layers.Route && chart.value?.route?.[0])
      if(!here || !t) return ''
      const v=vector(here,t)
      return (target.value?.label || (target.value ? 'TGT' : 'WP 1')) + ' · ' + heading(v.bearing) + '° · ' + rangeText(v.distance,props.metric)
    })

    let backdrop: HTMLImageElement | HTMLCanvasElement | null = null
    const tracks:Tracks=new Map()
    const labelSlots:LabelSlots=new Map()
    const bright=ref(true)
    let lastOverlay=0, blend:ReturnType<typeof contactMotion>=null
    function acceptOverlay(data:Chart,time:number){
      if(data.sequence!=null && chart.value?.sequence===data.sequence)return
      blend=contactMotion(chart.value,data,time,time-lastOverlay)
      lastOverlay=time
      recordTracks(tracks,data,time)
      chart.value=data
    }
    let previous:MapSample|null=null, latest:MapSample|null=null, nextPaint=0
    let width=0, height=0, frame=0, timer=0, run=0
    let observer: ResizeObserver | undefined
    let request: AbortController | undefined
    const center = () => following.value && nav.value ? nav.value : pinned.value
    const scale = () => Math.max(1,Math.min(width,height))/span.value
    const iconSize = () => symbolSize(span.value)
    function invalidate() {
      if(!frame && canvas.value) frame = requestAnimationFrame(render)
    }
    function render() {
      frame=0
      const now=performance.now()
      // Limit redraws of the whole canvas on high-refresh displays. Never queue a backlog.
      if(now+1<nextPaint){invalidate();return}
      nextPaint=Math.max(now-6,nextPaint)+1000/60
      bright.value=now%500<250
      const el=canvas.value, data=chart.value
      if(!el || width<1 || height<1) return
      const dpr = Math.min(2.5,window.devicePixelRatio || 1)
      const w=Math.round(width*dpr), h=Math.round(height*dpr)
      if(el.width!==w || el.height!==h) { el.width=w; el.height=h }
      const ctx=el.getContext('2d')!
      ctx.setTransform(dpr,0,0,dpr,0,0)
      ctx.clearRect(0,0,width,height)
      if(!data || !latest || latest.own.key!==data.key) return
      const {own,heading,threats,moving}=mapMotion(previous,latest,now,layers['Own missiles'])
      // Older bridges only send outgoing in the HTTP overlay. Null and [] explicitly clear it.
      const contacts=blend?.(now)
      const display={...data,contacts:contacts??data.contacts,
        outgoing:own.outgoing===undefined ? data.outgoing : own.outgoing}
      const accent=getComputedStyle(el).color
      const muted=getComputedStyle(el.parentElement!).color
      drawChart(ctx,width,height,display,own,heading,following.value?own:pinned.value,
        track.value?(heading??0):0,scale(),layers,props.metric,accent,muted,backdrop,tracks,iconSize(),threats,bright.value,labelSlots)
      if(moving || contacts)invalidate()
    }
    function reset() {
      ++run
      clearTimeout(timer)
      request?.abort()
      chart.value=null
      previous=latest=null
      backdrop=null
      tracks.clear()
      labelSlots.clear()
      blend=null
      status.value=''
      drag=null
      invalidate()
    }
    async function poll(key:string, generation:number) {
      const root='/chart/'+key+'/'
      const controller=new AbortController()
      request=controller
      const timeout=window.setTimeout(()=>controller.abort(),2500)
      try {
        const response=await fetch(root+'overlay.json',{signal:controller.signal,cache:'no-store'})
        if(!response.ok) throw Error('Chart unavailable')
        const data=parseChart(await response.json(),key)
        if(generation!==run) return
        acceptOverlay(data,performance.now())
        status.value=backdrop instanceof Image && backdrop.naturalWidth ? '' : 'Base map pending'
        if(data.image && !backdrop) {
          const img=new Image()
          backdrop=img
          img.onload=()=>{ if(run===generation){status.value='';invalidate()} }
          img.onerror=()=>{ if(run===generation){backdrop=null; status.value='Base map unavailable'} }
          img.src=root+'map.png'
        }
      } catch {
        if(generation!==run) return
        chart.value=null
        tracks.clear()
        labelSlots.clear()
        status.value='Chart unavailable'
      } finally {
        clearTimeout(timeout)
        if(generation===run) {
          invalidate()
          timer=window.setTimeout(()=>poll(key,generation),chart.value?300:1200)
        }
      }
    }
    let drag: { x:number; y:number; start:Point; id:number; moved:boolean } | null = null
    watch([()=>nav.value?.key,()=>props.demo],([key,demo])=>{
      reset()
      if(!key) return
      const saved=readPreference('mapMode')
      mode.value=saved==='free'||saved==='fit'?saved:'follow'
      pinned.value={x:0,z:0}
      if(mode.value==='free' && nav.value){
        // The bridge assigns a new key to each aircraft and map.
        const [id,x,z]=(readPreference('mapCenter')??'').split(',')
        pinned.value=id===key && x && z && Number.isFinite(+x) && Number.isFinite(+z)
          ? {x:+x,z:+z} : {x:nav.value.x,z:nav.value.z}
      }
      if(demo) {
        backdrop=trainingTerrain()
        invalidate()
      } else {
        status.value='Loading chart'
        void poll(key,run)
      }
    },{immediate:true})
    watch([()=>props.flight,()=>props.demo],([flight,demo])=>{
      const time=performance.now()
      let own=flight?.nav
      if(demo && own){
        const data=trainingFrame(time/1000,flight?.code==='SALVO')
        if(flight?.code==='BASES')data.objectives=[
          {x:-15800,z:6500},{x:2000,z:200},{x:2000,z:200},{x:16200,z:-7500}
        ].map(p=>({...p,label:'01  Capture airbase'}))
        acceptOverlay(data,time)
        own={...own,outgoing:data.outgoing}
      }
      previous=latest
      latest=own?{time,own,heading:flight?.headingDeg??null,threats:flight?.threats??[]}:null
      invalidate()
    },{immediate:true,flush:'post'})
    watch([()=>props.metric,()=>props.accent,track,following,pinned,span,layers],invalidate,{flush:'post'})
    onMounted(()=>{
      observer=new ResizeObserver(entries=>{
        const rect=entries[0].contentRect
        width=rect.width; height=rect.height
        invalidate()
      })
      observer.observe(canvas.value!)
    })
    onUnmounted(()=>{observer?.disconnect(); reset(); cancelAnimationFrame(frame)})

    function persistView(){
      savePreference('mapMode',mode.value)
      if(mode.value==='free' && nav.value)
        savePreference('mapCenter',[nav.value.key,pinned.value.x,pinned.value.z].join(','))
      if(mode.value!=='fit')savePreference('span',String(Math.round(manualSpan.value)))
    }
    function zoom(by:number) {
      const max=chart.value ? Math.max(chart.value.width,chart.value.height)*1.6 : 200000
      manualSpan.value=Math.max(1200, Math.min(max,span.value*by))
      if(mode.value==='fit')mode.value='free'
      persistView()
    }
    function overview() {
      if(!chart.value) return
      mode.value='fit'
      pinned.value={x:0,z:0}
      persistView()
    }
    function follow(){
      mode.value='follow'
      persistView()
    }
    function start(e:PointerEvent) {
      if(!chart.value || e.button!==0 || !e.isPrimary) return
      canvas.value?.setPointerCapture(e.pointerId)
      drag={x:e.clientX,y:e.clientY,start:center(),id:e.pointerId,moved:false}
    }
    function move(e:PointerEvent) {
      if(!drag || drag.id!==e.pointerId) return
      const dx=e.clientX-drag.x, dy=e.clientY-drag.y
      if(Math.hypot(dx,dy)<4 && !drag.moved) return
      drag.moved=true
      if(mode.value==='fit')manualSpan.value=span.value
      mode.value='free'
      pinned.value=projection(drag.start,rotation.value,scale()).world(-dx,-dy)
    }
    function end(e:PointerEvent) {
      if(!drag || drag.id!==e.pointerId) return
      if(drag.moved)persistView()
      drag=null
    }
    return {bright,preset,canvas,chart,mode,follow,following,track,toggleTrack,zoom,zoomStep,overview,layers,toggleLayer,summary,
      status,start,move,end,cancel:end}
  }
})
