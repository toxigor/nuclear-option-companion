import { drawing, type Region } from './airframes.ts'

export type Structure = { model:string; zones:Record<string,number|null> }
export function validStructure(value:Structure) {
  return typeof value?.model==='string' && value.model.length>0 && value.model.length<=96 &&
    value.zones && typeof value.zones==='object' && !Array.isArray(value.zones) &&
    Object.keys(value.zones).length>0 && Object.keys(value.zones).length<=256 &&
    Object.entries(value.zones).every(([name,hp])=>name.length>0 && name.length<=96 &&
      (hp===null || (Number.isInteger(hp) && hp>=-1 && hp<=100)))
}

const names:Record<string,string>={
  vstab:'Fin',hstab:'Stab',wingroot:'Wing root',gearbay:'Gear bay',weaponbay:'Bay',
  prophub:'Prop hub',hub:'Hub',liftfan:'Lift fan',tailboom:'Boom',enginemount:'Eng mount',
  rotorhub:'Rotor hub',canopyframe:'Canopy',cockpitfloor:'Cockpit floor',tailrotor:'Tail rotor',
  fueltank:'Fuel tank',fuselage:'Fuse',gearbox:'Gearbox',wingtip:'Tip'
}
const sides:Record<string,string>={L:'L',R:'R',F:'Fwd',FL:'FL',FR:'FR',RL:'RL',RR:'RR',FF:'Fwd 2',RRL:'Aft L',RRR:'Aft R'}
function partLabel(name:string,model:string){
  if(name===model)return model==='Fighter1'||model==='COIN'?'Engine core':model==='UtilityHelo1'?'Transmission':'Centre body'
  const [base,side]=name.split('_')
  const [,kind,index]=/^([a-z]+)(\d.*)?$/i.exec(base.trim())??['',base,'']
  const label=names[kind.toLowerCase()]??kind
  const rear = kind==='fuselage' || kind==='gearbox' || kind==='floor' ||
    (kind==='tail' && model==='AttackHelo1')
  const suffix=side==='R' && rear?'Aft':sides[side]??side
  return [suffix,label,index].filter(Boolean).join(' ')
}
function severity(hp:number|null):keyof typeof condition {
  if(hp===null)return 'unknown'
  if(hp===-1)return 'lost'
  if(hp<=30)return 'critical'
  return hp<100?'hit':'intact'
}
const condition={intact:'Nominal',hit:'Damaged',critical:'Critical',lost:'Lost',unknown:'Unknown'}
const badge={intact:'OK',hit:'DMG',critical:'CRIT',lost:'LOST',unknown:'N/A'}
const plans = new Map<string,Region[]>()
export function planFor(model:string) {
  if(!plans.has(model)){
    const regions=drawing(model)
    if(!regions)return null
    plans.set(model,regions)
  }
  return plans.get(model)!
}
export function damageReport(d:Structure|null|undefined) {
  if(!d)return null
  const plan=planFor(d.model)
  const zones=new Map<string,number|null>(Object.entries(d.zones))
  // Known aircraft may already be missing a part on first connection.
  for(const region of plan??[])for(const key of region.parts)if(!zones.has(key))zones.set(key,null)
  const rows=Array.from(zones)
    .filter(([,hp])=>hp!==100)
    .sort(([a,x],[b,y])=>(x??101)-(y??101)||a.localeCompare(b))
    .map(([key,hp])=>{
      const state=severity(hp)
      return {key,label:partLabel(key,d.model),state,badge:badge[state],status:condition[state]}
    })
  const unknown=rows.filter(row=>row.state==='unknown').length
  const hits=rows.length-unknown
  const regions=plan?.map(r=>{
    const hp=Math.min(...r.parts.map(key=>zones.get(key)??101))
    const state=severity(hp>=100 && r.parts.some(key=>zones.get(key)==null)?null:hp)
    const title=r.parts.map(k=>{
      const v=zones.get(k)
      return partLabel(k,d.model)+' · '+condition[severity(v??null)]
    }).join('\n')
    return {...r,state,title}
  })
  const worst=rows[0]?.state??'intact'
  return {regions,rows,hits,unknown,total:zones.size,worst,
    status:worst==='unknown'?'Partial':worst==='lost'?'Part lost':condition[worst]}
}
