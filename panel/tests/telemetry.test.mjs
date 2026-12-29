import test from 'node:test'
import assert from 'node:assert/strict'
import { stationLocked, defenseLevels, missileAlert, engineRows, fireAlert, parseFrame, heading, instruments, format } from '../src/telemetry.ts'
import { preview } from '../src/demo.ts'

test('validates the version, state, nullable readings and payload', () => {
  const f = { ...preview(5), radarM: null, stores: null }
  assert.deepEqual(parseFrame(JSON.stringify(f)), f)
  assert.deepEqual(parseFrame('{"v":7,"state":"waiting","eject":false,"pilot":null}'), { v:7, state: 'waiting', eject:false, pilot:null })
  assert.deepEqual(parseFrame('{"v":7,"state":"error"}'), { v:7, state: 'error' })
  for (const bad of [{v:6},{eject:1},{eject:undefined}, {wing:{kind:"unknown",deg:0}}, {threats:[{seeker:"IR",label:null,position:{}}]}, {threats:[null]}, {threats:"IR"}, {engines:[{}]}, {tankFires:-1}, {nav:{key:"../",x:1,z:1}}, {pilot:{}}, {systems:{charge:1}}, {countermeasures:[{}]}, {state:'demo'}, {fuel:'NaN'}, {stores:[{}]}, {gear:0}]) {
    assert.throws(() => parseFrame(JSON.stringify({...f, ...bad})))
  }
  assert.throws(() => parseFrame('{'))
})

test('ejection is explicit in live and waiting frames, independent of engine status',()=>{
  const live=preview(3,7)
  assert.equal(parseFrame(JSON.stringify(live)).eject,true)
  assert.equal(parseFrame(JSON.stringify({v:7,state:'waiting',pilot:null,eject:true})).eject,true)
  assert.throws(()=>parseFrame('{"v":7,"state":"waiting","pilot":null}'))
  for(const i of [0,1,2,3,4,5,6,8])assert.equal(preview(3,i).eject,false)
  assert.equal(engineRows(parseFrame(JSON.stringify(preview(3,8)))).length,4)
})

test('distinguishes empty, depleted and unavailable defensive stations', () => {
  const f = preview(5)
  for (const countermeasures of [null, [], [{...f.countermeasures[0], count:0}]]) {
    const data = {...f, countermeasures, systems:null, pilot:null}
    assert.deepEqual(parseFrame(JSON.stringify(data)),data)
  }
  const waiting = {v:7,state:'waiting',eject:false,pilot:{rank:0,fundsM:0}}
  assert.deepEqual(parseFrame(JSON.stringify(waiting)),waiting)
})

test('v7 accepts older frames, keeps an idle radar distinct from no radar and validates status fields',()=>{
  const f=preview(5)
  for(const radarEmitting of [true,false,null,undefined]){
    const data=parseFrame(JSON.stringify({...f,radarEmitting,hasGear:undefined}))
    assert.equal(data.radarEmitting,radarEmitting)
  }
  for(const bad of [{radarEmitting:1},{hasGear:'yes'},{countermeasures:[{...f.countermeasures[0],jammer:0}]}]){
    assert.throws(()=>parseFrame(JSON.stringify({...f,...bad})))
  }
})

test('gear stays unlocked throughout both transitions and supports legacy frames',()=>{
  const frame=f=>parseFrame(JSON.stringify(f))
  const cycle=[0,3,6,9,12].map(t=>frame(preview(t,11)))
  assert.deepEqual(cycle.map(f=>[f.gear,f.gearMotion]),[
    [false,null],[false,'extending'],[true,null],[false,'retracting'],[false,null]
  ])
  const legacy={...cycle[0],hasGear:false,gearMotion:undefined}
  assert.equal(frame(legacy).gear,false)
  assert.throws(()=>frame({...legacy,gearMotion:'unknown'}))
  assert.throws(()=>frame({...cycle[1],gear:true}))
})

test('weapon safety is optional and independent of gear, ammo and target threats',()=>{
  const live=preview(0)
  for(const weaponsLocked of [undefined,null,true,false]){
    const frame=parseFrame(JSON.stringify({...live,weaponsLocked}))
    assert.equal(frame.weaponsLocked,weaponsLocked)
  }
  for(const bad of [1,'false',{}])assert.throws(()=>parseFrame(JSON.stringify({...live,weaponsLocked:bad})))
  assert.equal(preview(0,14).weaponsLocked,true)
  assert.equal(preview(0,6).weaponsLocked,false)
  assert.deepEqual([0,3,6,9,12].map(t=>preview(t,11).weaponsLocked),[false,true,true,true,false])
})

test('air brake is optional and independent of gear and throttle',()=>{
  const frame=f=>parseFrame(JSON.stringify(f))
  for(const airBrake of [true,false,null,undefined]){
    const f=frame({...preview(0),airBrake,gear:false,throttle:0})
    assert.equal(f.airBrake,airBrake)
  }
  assert.equal(frame(preview(0,12)).airBrake,true)
  assert.equal(frame(preview(0,5)).airBrake,null)
  assert.throws(()=>frame({...preview(0),airBrake:1}))
})

test('afterburner lamps use per-engine ratios and reject stale INOP thrust',()=>{
  const f=preview(0,13)
  const read=engines=>engineRows(parseFrame(JSON.stringify({...f,engines}))).map(e=>e.afterburnerOn)
  assert.deepEqual(read(f.engines),[true,true])
  assert.deepEqual(read(preview(0,3).engines),[true,false])
  assert.deepEqual(read(preview(0,5).engines),[false,false])
  const jet=f.engines[0]
  assert.deepEqual(read([undefined,null,0,.009,.01,.77].map(afterburner=>({...jet,afterburner}))),[false,false,false,false,true,true])
  assert.deepEqual(read([{...jet,state:'inop'}]),[false])
  for (const afterburner of [-.1,1.2,true,'1']) assert.throws(()=>read([{...jet,afterburner}]))
})

test('ECM selection marks the capacitor independently of transmitter activity',()=>{
  const f=preview(0)
  for(const active of [true,false]){
    f.systems.jamming=active
    for(const jammer of [true,undefined]){
      f.countermeasures[1].jammer=jammer
      for(const selected of [true,false]){
        f.countermeasures[0].selected=!selected
        f.countermeasures[1].selected=selected
        assert.deepEqual(defenseLevels(f).map(level=>level.selected),[!selected,selected])
      }
    }
  }
  f.countermeasures=null
  assert.equal(defenseLevels(f)[0].selected,false)
})

test('stall and radar presence are snapshot flags, not sticky defaults',()=>{
  for(const v of [true,false,null,undefined,'false',1]){
    const frame=parseFrame(JSON.stringify({...preview(1),hasRadar:v,stall:v}))
    const expected=typeof v==='boolean'||v===null?v:undefined
    assert.equal(frame.stall,expected)
    assert.equal(frame.hasRadar,expected)
  }
  assert.equal(preview(0,5).hasRadar,false)
  assert.equal(preview(0,4).hasRadar,null)
})

test('defense keeps empty magazines, separates the jammer and hides unfitted capacity',()=>{
  const f=preview(1,3)
  const levels=defenseLevels(f)
  assert.deepEqual(levels.map(l=>l.label),['Flares','Capacitor'])
  assert.deepEqual(levels.map(l=>l.fraction),[0,.82])
  assert.deepEqual(levels.map(l=>[l.cells,l.lit]),[[96,0],[100,82]])
  f.countermeasures[0]={label:'IR Flares',capacity:144,count:107,selected:true}
  f.systems.charge=.584
  assert.deepEqual(defenseLevels(f).map(l=>[l.cells,l.lit]),[[144,107],[100,58]])
  assert.equal(defenseLevels(preview(1,5))[0].cells,48)
  assert.deepEqual(defenseLevels(preview(1,5)).map(l=>l.label),['Flares'])
  assert.deepEqual(defenseLevels({...f,countermeasures:[{label:'Radar ECM',selected:true,count:null,capacity:null}],systems:null}),[])
  assert.equal(defenseLevels({...f,countermeasures:[{label:'Decoy',selected:true,count:null,capacity:null}]})[0].fraction,null)
  assert.deepEqual(defenseLevels(null),[])
})

test('Cricket turret is independent of individual weapon lock flags and old frames',()=>{
  for(const ms of [0,4100]){
    const f=parseFrame(JSON.stringify(preview(0,5,ms)))
    assert.equal(f.weaponsLocked,ms>4000)
    assert.deepEqual(f.stores.map(s=>stationLocked(s,f.weaponsLocked)),[false,true,true,true,true])
    const selected=f.stores.find(s=>s.selected)
    assert.equal(selected.locked,f.weaponsLocked)
    selected.locked='false'
    assert.throws(()=>parseFrame(JSON.stringify(f)))
  }
  assert.equal(stationLocked({selected:false},true),false)
  assert.equal(stationLocked({selected:true},true),true)
  assert.equal(stationLocked({selected:true,locked:null},true),false)
})

test('distinguishes a missing value from zero', () => {
  assert.equal(format(0), '0')
  assert.equal(format(null), '—')
  assert.equal(heading(null), '—')
  assert.equal(heading(359.9), '000')
  assert.equal(heading(4.9), '005')
  assert.ok(instruments(null, false).every(([,value]) => value === '—'))
})

test('fire and damage follow the current aircraft and preserve individual engine states', () => {
  const frame = scenario => parseFrame(JSON.stringify(preview(2,scenario)))
  assert.equal(frame(1).engines[1].state,'fault')
  assert.equal(frame(1).engines[0].state,'ok')
  assert.equal(fireAlert(frame(2)),'TANK ×1 / ENG 2R')
  assert.equal(frame(3).engines[1].state,'inop')
  assert.equal(frame(3).engines[1].rpm,0)
  assert.equal(frame(4).engines,null)
  assert.equal(frame(4).tankFires,null)
  assert.equal(fireAlert(frame(4)),'')
  assert.equal(fireAlert(frame(0)),'')
  assert.equal(fireAlert(null),'')
})

test('missile warnings are grouped per snapshot, independent of fire', () => {
  const f = preview(0,2)
  assert.equal(missileAlert(f),'IR ×2 · SARH')
  assert.ok(fireAlert(f))
  assert.equal(missileAlert({...f,threats:['', 'New', 'INS / Opt', 'ir'].map(seeker=>({seeker,label:null,position:null}))}),'UNKNOWN ×2 · INS / OPT · IR')
  for (const clear of [null,preview(0),preview(0,4)]) assert.equal(missileAlert(clear),'')
})

test('engine and prop labels preserve separate states and match fire sources', () => {
  const f = preview(0,5)
  f.engines[0].state='fault'
  f.engines[1].fire=true
  assert.deepEqual(engineRows(f).map(e=>[e.label,e.state]),[['PROP 1','fault'],['ENG 1','ok']])
  assert.equal(fireAlert(f),'ENG 1')
  f.engines[0].kind='TurbineEngine'
  assert.equal(fireAlert(f),'ENG 2')
})

test('converts SI to the selected display units once', () => {
  const f = { ...preview(0), altitudeM:304.8, speedMps:51.44444, radarM:0, climbMps:-5.08 }
  assert.deepEqual(instruments(f,false).map(r=>r[1]), ['100','1000','0','-1000','1.1'])
  assert.deepEqual(instruments(f,true).map(r=>r[1]), ['185','305','0','-5.1','1.1'])
})
