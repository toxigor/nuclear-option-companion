import test from 'node:test'
import assert from 'node:assert/strict'
import { demoVariant, preview, scenarios } from '../src/demo.ts'
import { parseFrame, axisDisplay, powerLayout } from '../src/telemetry.ts'
import { StartupSequence } from '../src/startup.ts'

const parse=f=>parseFrame(JSON.stringify(f))
const demo=(key,ms=0)=>parse(preview(ms/1000,demoVariant(key),ms))

test('rotor warnings are independent and do not skip cold start',()=>{
  for(const key of ['ibis','chicane']){
    const limit=key==='ibis'?250:260
    const a=demo(key),b=demo(key,3000),c=demo(key,6000)
    assert.equal(a.rotor.low,true)
    assert.ok(a.rotor.rpm<limit)
    assert.equal(a.rotor.vrs,false)
    assert.equal(b.rotor.vrs,true)
    assert.equal(b.rotor.low,false)
    assert.ok(c.rotor.rpm>limit)
    assert.equal(c.rotor.vrs,false)
    const boot=new StartupSequence()
    assert.equal(boot.sample({...a,startup:{cycle:1,standby:true}},0),'standby')
    assert.equal(boot.sample({...a,startup:{cycle:1,standby:false}},5),'starting')
  }
  assert.equal(axisDisplay(demo('chicane')),null)
  assert.equal(demo('tarantula').rotor,null)
})

test('quad layout uses named corners even with interleaved engineStates',()=>{
  const a=demo('tarantula')
  a.engines.reverse()
  const engines=powerLayout(a),props=engines.map(e=>e.prop)
  for(const rows of [engines,props])assert.deepEqual(rows.map(e=>e.mount),['FL','FR','RL','RR'])
  assert.deepEqual(props.filter(p=>p.lowProp).map(p=>p.label),['PROP FR'])
  assert.ok(engines.every(e=>!e.lowProp))
  assert.equal(powerLayout(demo('tarantula',6000))[2].prop.lowProp,true)
  a.engines=a.engines.filter(e=>e.mount!=='FR' || e.kind!=='ConstantSpeedProp')
  assert.equal(powerLayout(a)[1].prop,undefined)
  assert.equal(powerLayout(a)[2].prop.mount,'RL')
  assert.equal(axisDisplay(a).position,1)
  assert.equal(axisDisplay(demo('tarantula',6000)).position,0)
})

test('Cricket combines prop damage with turbine RPM without a second dial',()=>{
  const a=demo('cricket')
  for(const rpm of [null,0,.8999,Math.fround(.9),.9,1]){
    a.engines[0].rpm=rpm
    const engines=powerLayout(parse(a))
    assert.equal(engines.length,1)
    assert.equal(engines[0].lowProp,false)
    assert.equal(engines[0].state,'ok')
    assert.equal(engines[0].rpm,a.engines[1].rpm)
    assert.equal(engines[0].prop.rpm,rpm)
    assert.equal(engines[0].prop.lowProp,rpm!=null && rpm<Math.fround(.9))
  }
  a.engines[0].state='fault'
  a.engines.reverse()
  assert.equal(powerLayout(a)[0].state,'fault')
  assert.equal(powerLayout(a)[0].prop.state,'fault')
  a.engines[0].state='inop'
  assert.equal(powerLayout(a)[0].state,'inop')
})

test('axis readings use native ranges, pusher dead band and reverse command boundary',()=>{
  const read=(kind,value)=>axisDisplay(parse({...demo('ibis'),axis:{kind,value}})).readout
  assert.deepEqual([0,.47,.5,.53,1].map(n=>read('PUSHER',n)),['REV 100%','NEUTRAL','NEUTRAL','NEUTRAL','FWD 100%'])
  assert.equal(read('REVERSE',.5),'REV')
  assert.equal(read('REVERSE',.5001),'FWD')
  assert.equal(read('REPULSOR',.82),'82%')
  for(const [name,max] of [['vortex',90],['vagrant',110],['medusa',120]]){
    const axis=axisDisplay(demo(name))
    assert.equal(axis.readout,max+'°')
    assert.equal(axis.position,1)
  }
  assert.equal(axisDisplay(preview(1,8)).kind,'SWEEP')
  assert.equal(axisDisplay(null),null)
})

test('command steps before actual travel and both pointers share native angle limits',()=>{
  for(const key of ['tarantula','vortex','medusa','vagrant']){
    const start=axisDisplay(demo(key,1000)),moving=axisDisplay(demo(key,2750))
    assert.equal(start.position,1)
    assert.equal(start.target,0)
    assert.equal(moving.target,0)
    assert.equal(moving.position,.5)
    assert.equal(axisDisplay(demo(key,7000)).target,1)
  }
  const f=demo('lock',2750)
  assert.equal(f.weaponsLocked,true)
  assert.equal(demo('lock',4700).weaponsLocked,false)
  assert.equal(axisDisplay(f).target,6/58)
  assert.equal(axisDisplay(f).position,28.5/58)
  f.wing.deg=null
  assert.equal(axisDisplay(f).position,null)
  assert.equal(axisDisplay(f).readout,'—')
  assert.equal(axisDisplay(f).target,6/58)
})

test('reverse uses binary commands and independent travel, legacy commands stay readable',()=>{
  const f=demo('mercator',1900)
  assert.equal(axisDisplay(f).readout,'REV')
  assert.equal(axisDisplay(f).target,0)
  assert.equal(axisDisplay(f).position,.5)
  assert.equal(axisDisplay(demo('mercator',7000)).target,1)
  assert.equal(axisDisplay(demo('mercator',7000)).position,0)
  for(const reverseAmount of [undefined,null,-1,1.1,'0']){
    const axis=axisDisplay(parse({...f,axis:{kind:'REVERSE',value:.51,reverseAmount}}))
    assert.equal(axis.target,null)
    assert.equal(axis.position,.51)
  }
  for(const key of ['ibis','repulsor'])assert.equal(axisDisplay(demo(key)).target,null)
})

test('missing or invalid targets do not replace actual angles',()=>{
  for(const targetDeg of [null,undefined,'1',true,-40,121]){
    const f=demo('medusa')
    f.axis.targetDeg=targetDeg
    const a=axisDisplay(parse(f))
    assert.equal(a.target,null)
    assert.equal(a.readout,'120°')
  }
})

test('optional channels fail locally and every demo scenario parses',()=>{
  const a=demo('ibis')
  for(const axis of [{kind:'NOZZLE',value:'15'},{kind:'PUSHER',value:1.5},{kind:'other',value:0}]){
    const b=parse({...a,axis,rotor:{rpm:230,low:1,vrs:false}})
    assert.equal(b.rotor,null)
    assert.equal(b.axis,null)
    assert.equal(b.speedMps,a.speedMps)
  }
  assert.equal(parse({...a,axis:undefined,rotor:undefined}).axis,undefined)
  scenarios.forEach((_,i)=>assert.equal(parse(preview(0,i)).state,'live'))
})
