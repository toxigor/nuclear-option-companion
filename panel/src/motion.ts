import type { Chart, Contact, Point, Position } from './navigation.ts'
import type { Threat } from './telemetry.ts'

export type MapSample = { time:number; own:Position; heading:number|null; threats:Threat[] }

function mix(a:Point,b:Point,t:number):Point {
  return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}
}

function angle(a:number|null,b:number|null,t:number) {
  if(a==null || b==null)return b
  const turn=((b-a)%360+540)%360-180
  return ((a+turn*t)%360+360)%360
}

// Blend recent observations only. The newest frame owns membership, locks and labels.
export function mapMotion(from:MapSample|null,to:MapSample,now:number,showOwn:boolean) {
  const current={...to,moving:false}
  if(!from || from.own.key!==to.own.key)return current
  const dt=to.time-from.time
  if(dt<=0 || dt>150)return current
  const t=Math.max(0,(now-to.time)/Math.min(80,dt))
  if(t>=1)return current
  let moving=false
  function travel(a:Point|undefined|null,b:Point){
    if(!a || (a.x===b.x && a.z===b.z))return null
    // Never sweep a marker across the map on a correction or demo restart.
    if(Math.hypot(b.x-a.x,b.z-a.z)>1000)return null
    moving=true
    return mix(a,b,t)
  }
  if(Math.hypot(to.own.x-from.own.x,to.own.z-from.own.z)>1000)return current
  const ownPosition=travel(from.own,to.own)
  const heading=angle(from.heading,to.heading,t)
  if(heading!==to.heading && from.heading!==to.heading)moving=true
  let outgoing=to.own.outgoing
  if(showOwn && outgoing?.length && from.own.outgoing?.length){
    const previous=new Map(from.own.outgoing.map(m=>[m.id,m]))
    outgoing=outgoing.map(m=>{
      const a=previous.get(m.id)
      if(!a)return m
      const p=travel(a,m)
      const target=m.target && (travel(a.target,m.target)??m.target)
      return p || target!==m.target ? {...m,...p,target,heading:angle(a.heading,m.heading,t)} : m
    })
  }
  const threats=to.threats.map(m=>{
    if(m.id==null || !m.position)return m
    const p=travel(from.threats.find(a=>a.id===m.id)?.position,m.position)
    return p?{...m,position:p}:m
  })
  if(!moving)return current
  const own={...to.own,...ownPosition,outgoing}
  return {own,heading,threats,moving}
}

// Overlay has a slower clock than flight data. Prepare pairs once per observation.
export function contactMotion(from:Chart|null,to:Chart,time:number,elapsed:number) {
  if(!from?.contacts || !to.contacts || from.key!==to.key || elapsed<=0 || elapsed>750)return null
  const prior=new Map(from.contacts.map(c=>[c.id,c]))
  const pairs:{i:number;a:Contact;b:Contact}[]=[]
  to.contacts.forEach((b,i)=>{
    const a=prior.get(b.id)
    if(!a?.observed || !b.observed || a.kind!==b.kind || a.symbol!==b.symbol)return
    if(a.x===b.x && a.z===b.z && a.heading===b.heading)return
    if(Math.hypot(a.x-b.x,a.z-b.z)>1000)return
    pairs.push({i,a,b})
  })
  if(!pairs.length)return null
  const contacts=to.contacts
  return (now:number)=>{
    const t=Math.max(0,(now-time)/Math.min(420,elapsed))
    if(t>=1)return null
    const result=contacts.slice()
    for(const {i,a,b} of pairs)result[i]={...b,...mix(a,b,t),heading:angle(a.heading,b.heading,t)}
    return result
  }
}
