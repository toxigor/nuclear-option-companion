import type { Flight, Engine } from './telemetry'
import {planFor, type Structure} from './damage.ts'

export const demoStandby = 1600

export const scenarios = ['Normal', 'Fault', 'Fire', 'INOP', 'No data', 'Cricket', 'Missile', 'Eject', 'Four engines', 'Single engine', 'Salvo', 'Gear cycle', 'Airbrake', 'Afterburner', 'Weapons lock', 'Startup','Airframe','Rotor damage','Bomber damage','Damage cycle']
export function trainingDamage(model:string, hits:Structure['zones']={}):Structure {
  const zones:Structure['zones']={}
  for(const region of planFor(model)??[])for(const key of region.parts)zones[key]=100
  return {model,zones:{...zones,...hits}}
}
function structure(test:number, ms:number) {
  switch(test){
    case 4:return null
    case 5:return trainingDamage('COIN')
    case 8:return trainingDamage('FastBomber1')
    case 9:return trainingDamage('Fighter1')
    case 16:return trainingDamage('Fighter1',{wing2_L:19,wingtip_L:-1,canard_R:62})
    case 17:return trainingDamage('AttackHelo1',{tailrotor:-1,engine_R:27,wing_L:75})
    case 18:return trainingDamage('FastBomber1',{engines_R:24,wing2_R:56,flap_R:41,tail:68})
    case 19:{
      const t=ms%15000
      const hits:Structure['zones']={}
      if(t>=2000)hits.wing2_L=t<5000?73:21
      if(t>=7000)hits.wingtip_L=-1
      if(t>=9000)hits.vstab1_R=48
      if(t>=11000)hits.aileron_L=null
      return trainingDamage('COIN',hits)
    }
    case 2:return trainingDamage('Multirole1',{engine_R:21,wing1_R:53})
    default:return trainingDamage('Multirole1')
  }
}
// Named links stay stable when scenarios are appended to the selector.
const variants = [
  ['chicane','SAH-46','Chicane','AttackHelo1'],
  ['ibis','UH-90','Ibis','UtilityHelo1'],
  ['tarantula','VL-49','Tarantula','QuadVTOL1'],
  ['cricket','CI-22','Cricket','COIN'],
  ['vortex','FS-20','Vortex','SmallFighter1'],
  ['vagrant','VT-7','Vagrant','VTOLTrainer1'],
  ['medusa','EW-25','Medusa','EW1'],
  ['mercator','C-75','Mercator','CargoJet1'],
  ['repulsor','UFO','Repulsor','UFO']
] as const
const lockCycle=scenarios.push('Lock cycle')-1
const stallCycle=scenarios.push('Stall')-1
const ecmCycle=scenarios.push('ECM')-1
const airfields=scenarios.push('Capture airbase')-1
const shutdown=scenarios.push('Shutdown')-1
const firstVariant=scenarios.length
scenarios.push(...variants.map(([,,name])=>name==='Cricket'?'Cricket lock':name))
export function demoVariant(key:string|null){
  if(key==='lock')return lockCycle
  if(key==='stall')return stallCycle
  if(key==='ecm')return ecmCycle
  if(key==='objectives')return airfields
  if(key==='shutdown')return shutdown
  if(key==='salvo')return scenarios.indexOf('Salvo')
  const i=variants.findIndex(([name])=>name===key)
  return i<0?null:firstVariant+i
}

// At each end of travel the command steps first, followed by a rate-limited actuator.
function servo(seconds:number,travel=3.5){
  const phase=seconds%12, target=phase<1||phase>=7?1:0
  const progress=Math.min(1,Math.max(0,(phase%6-1)/travel))
  return {target,position:phase<6?1-progress:progress}
}

function aircraftPreview(t:number,index:number,seconds:number):Flight {
  const [key,code,name,model]=variants[index]
  const cricket=key==='cricket'
  const f=preview(t,cricket?5:0,seconds*1000)
  f.code=code
  f.name=name
  f.damage=trainingDamage(model)
  f.wing=null
  const wave=Math.cos(seconds*Math.PI/6)
  const command=(wave+1)/2
  const drive=servo(seconds)
  const turbine=(side:'L'|'R',rpm:number):Engine=>({kind:'TurbineEngine',side,rpm,state:'ok',fire:false})
  if(['chicane','ibis','tarantula','mercator','repulsor'].includes(key)){
    f.hasRadar=false
    f.radarEmitting=null
  }
  if(key==='chicane'||key==='ibis'){
    const ibis=key==='ibis'
    const rpm=(ibis?253:263)-15*wave
    f.rotor={rpm,low:rpm<(ibis?250:260),vrs:Math.sin(seconds*Math.PI/6)>.38}
    f.engines=[turbine('L',.91-.04*wave),turbine('R',.93-.05*wave)]
    if(ibis) f.axis={kind:'PUSHER',value:.5+Math.sign(wave)*Math.max(0,Math.abs(wave)-.25)/1.5}
    f.speedMps=30+18*wave
    f.climbMps=f.rotor.vrs?-10:2*wave
    f.airBrake=null
  }else if(key==='tarantula'){
    f.wing={kind:'TILT',deg:110*drive.position-20,targetDeg:110*drive.target-20,min:-20,max:90}
    f.engines=[]
    for(const mount of ['FL','FR','RL','RR'] as const){
      const side=mount.endsWith('L')?'L':'R'
      f.engines.push({...turbine(side,.91+.03*wave),mount})
      const rpm=mount==='FR'?.88-.09*wave:mount==='RL'?.94+.075*wave:.97+.02*wave
      f.engines.push({kind:'ConstantSpeedProp',mount,side,rpm,state:'ok',fire:null})
    }
  }else if(cricket){
    f.engines![0].rpm=.91-.07*wave
    f.engines![1].rpm=.86-.085*wave
  }else if(key==='mercator'){
    const reverse=servo(seconds,1.8)
    f.axis={kind:'REVERSE',value:reverse.target,reverseAmount:1-reverse.position}
    f.engines=[.72,.74,.73,.71].map((rpm,i)=>({kind:'Turbofan',rpm,state:'ok',side:i<2?'L':'R',fire:false}))
    f.speedMps=36+8*wave
    f.gear=true
    f.radarM=3
    f.climbMps=0
  }else if(key==='repulsor'){
    f.axis={kind:'REPULSOR',value:command}
    f.engines=f.engines!.slice(0,1)
    f.engines[0].side=null
  }else{
    const limit=key==='medusa'?120:key==='vagrant'?110:90
    f.axis={kind:'NOZZLE',value:limit*drive.position,targetDeg:limit*drive.target,max:limit}
    if(key!=='medusa') f.engines=[{kind:key==='vagrant'?'Turbofan':'Turbojet',side:null,state:'ok',rpm:.91,fire:false}]
  }
  return f
}

export function preview(t: number, test = 0, elapsedMs = 0): Flight {
  if(test===shutdown){
    const f=preview(t,8,elapsedMs)
    const ms=elapsedMs%16000
    const running=ms<3000 || ms>=10500
    const spool=running ? (ms<3000 ? 1 : Math.min(1,(ms-10500)/3500)) : Math.max(0,1-(ms-3000)/3500)
    f.ignition=running
    for(const engine of f.engines??[])if(engine.rpm!=null)engine.rpm*=spool*.55
    f.pilot={rank:ms<5000?3:4,fundsM:[999.9,1250,12513.7,987650.3][Math.floor(ms/4000)]}
    f.gear=true
    f.speedMps=f.throttle=f.climbMps=f.pitchDeg=f.rollDeg=0
    f.radarM=3
    f.altitudeM=75
    return f
  }
  if(test===stallCycle || test===ecmCycle || test===airfields){
    const f=preview(t)
    if(test===stallCycle){
      f.stall=elapsedMs%8000<5000
      f.speedMps=f.stall?47:95
      f.climbMps=f.stall?-12.4:3
      f.pitchDeg=f.stall?9:2
    }else if(test===ecmCycle){
      const phase=elapsedMs%9000
      for(const cm of f.countermeasures??[])cm.selected=!!cm.jammer===(phase<6000)
      f.systems!.jamming=phase>=3000 && phase<6000
    }else f.code='BASES'
    return f
  }
  if(test===lockCycle){
    const f=preview(t,8,elapsedMs)
    f.weaponsLocked=elapsedMs%7000>=1200 && elapsedMs%7000<4600
    for(const s of f.stores??[]) s.locked=f.weaponsLocked
    return f
  }
  if(test>=firstVariant && test<scenarios.length)return aircraftPreview(t,test-firstVariant,elapsedMs/1000)
  const cricket = test === 5 || test===19
  const bomber = test===8 || test===18
  const sweep=servo(elapsedMs/1000)
  const helo = test===17
  const revoker = test===16
  const cycle = test === 11 ? t % 12 : 0
  const safety=test===4 ? null : test===15 || test===14 || cycle>=3
  const turret=cricket && elapsedMs%8000<4000 // Alternate free turret and blocked store in demo.
  const brake = test === 12
  const boost = test === 13 || test === 9 || test === 3
  const boot = test === 15
  const spool = Math.min(1,Math.max(0,(elapsedMs-demoStandby)/4200))
  return {
    nav: { key:'00000000000000000000000000000000', x: 1600*Math.cos(t/12), z: 1100*Math.sin(t/9) },
    tankFires: test===4 ? null : test===2 ? 1 : 0,
    damage:structure(test,elapsedMs),
    wing: bomber ? {kind:'SWEEP',deg:18+45*sweep.position,targetDeg:18+45*sweep.target,min:12,max:70} : null,
    rotor: helo ? {rpm:248,low:true,vrs:false} : null,
    threats: test===4 ? null : (test===2 ? ['IR','SARH','IR'] : test===6 ? ['Laser','Optical','ARH'] : []).map((seeker,i)=>({
      id:200+i,seeker,label:seeker==='IR'?'IRM-S2':null,
      position:{x:(1-(t%30)/32)*(9800-i*7800),z:(1-(t%30)/32)*(3200-i*6000)}
    })),
    startup: boot ? {cycle:1,standby:elapsedMs<demoStandby} : null,
    ignition: test===4 ? null : !boot || elapsedMs>=demoStandby,
    engines: test===4 ? null : boot ? [
      {kind:'Turbojet',side:'L',state:'ok',rpm:.42*spool,fire:false,afterburner:0},
      {kind:'Turbojet',side:'R',state:'ok',rpm:.41*spool,fire:false,afterburner:0}
    ] : helo ? [
      {kind:'TurbineEngine',side:'L',state:'ok',rpm:.93,fire:false},
      {kind:'TurbineEngine',side:'R',state:'fault',rpm:.61,fire:false}
    ] : test===9||revoker ? [
      {kind:'Turbojet',side:null,state:'ok',rpm:1,fire:false,afterburner:1}
    ] : bomber ? [87,88,82,0].map((rpm,i)=>({
      kind:'Turbofan',side:i<2?'L':'R',state:i===3?'inop':i===2?'fault':'ok',rpm:rpm/100,fire:false
    })) : cricket ? [
      { kind:'ConstantSpeedProp', side:null, state:'ok', rpm:.96, fire:null },
      { kind:'TurbineEngine', side:null, state:'ok', rpm:.82, fire:null }
    ] : [
      { kind:'Turbojet', side:'L', state:'ok', rpm:boost ? 1 : brake ? .36 : .89, fire:false, afterburner:boost?1:0 },
      { kind:'Turbojet', side:'R', state:test===3?'inop':test===1||test===2?'fault':'ok', rpm:test===3 ? 0 : boost ? 1 : brake ? .36 : test===0 ? .87 : .61, fire:test===2, afterburner:test===13?1:0 }
    ],
    v: 7, eject:test===7, state: 'live',
    code: cricket?'CI-22':revoker?'FS-12':helo?'SAH-46':bomber?'AB-4':test===10?'SALVO':'SIM',
    name: cricket?'Cricket':revoker?'Revoker':helo?'Chicane':bomber?'Alkyon':'Training flight',
    headingDeg: boot ? 258 : 258 + 20 * Math.sin(t / 10), pitchDeg: boot ? 0 : 4 * Math.sin(t / 5),
    rollDeg: boot ? 0 : 16 * Math.cos(t / 10), loadG: boot ? 1 : 1.1 + .15 * Math.sin(t / 5),
    speedMps: boot ? 0 : 147 + 12 * Math.sin(t / 8), altitudeM: boot ? 224 : 1420 + 50 * Math.sin(t / 6),
    radarM: boot ? 1 : 1196 + 45 * Math.sin(t / 6), climbMps: boot ? 0 : 50 / 6 * Math.cos(t / 6),
    throttle: boost ? 1 : brake || boot ? 0 : .78 + .05 * Math.sin(t / 4), fuel: .64, gear: boot || cricket || brake || test===2 || test===14 || (cycle>=6 && cycle<9),
    weaponsLocked: cricket ? !turret : safety,
    gearMotion: cycle>=9 ? 'retracting' : cycle>=3 && cycle<6 ? 'extending' : null,
    stall:test===4?null:false, hasGear:true, hasRadar:test===4?null:!(cricket||helo),
    radarEmitting:cricket||helo||test===4 ? null : brake || test===2 || (test!==1 && t%16<8),
    airBrake:cricket||test===4 ? null : brake,
    pilot: { rank: 3, fundsM: 42.5 },
    systems: cricket ? { charge: 1, energyKJ: 200, hasJammer: false, jamming: null } : { charge: .82, energyKJ: 164, hasJammer: true, jamming: test===2 || t % 20 > 16 },
    countermeasures: cricket ? [{ label:'IR flares', count:48, capacity:48, selected:true }] : [
      { label: 'IR flares', count: test===3 ? 0 : test===1 ? 12 : 72, capacity: 96, selected: true },
      { label: 'Radar ECM', jammer:true, count:null, capacity:null, selected:false }
    ],
    stores: [
      { label: cricket?'20 mm turret':'30 mm cannon', count: 480, capacity: 600, selected: turret },
      { label: 'IR missile', count: 3, capacity: 4, selected: !turret },
      { label: 'Radar missile', count: 2, capacity: 4, selected: false },
      { label: 'Practice bomb', count: 0, capacity: 6, selected: false },
      { label: 'Rocket pod', count: 18, capacity: 36, selected: false }
    ].map((s,i)=>({...s,locked:cricket ? i!==0 : safety}))
  }
}
