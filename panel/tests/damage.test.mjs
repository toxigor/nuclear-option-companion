import test from 'node:test'
import assert from 'node:assert/strict'
import { damageReport, planFor } from '../src/damage.ts'
import { trainingDamage, preview, demoStandby } from '../src/demo.ts'
import { parseFrame } from '../src/telemetry.ts'
import { StartupSequence } from '../src/startup.ts'

test('the sixteen plans cover 501 distinct structural channels',()=>{
  const counts={
    Fighter1:28, SmallFighter1:34, Multirole1:34, UCAV1:13, UFO:9,
    AttackHelo1:27, UtilityHelo1:32, QuadVTOL1:43, Darkreach:35, FastBomber1:35,
    CargoJet1:43, CAS1:33, trainer:36, VTOLTrainer1:28, COIN:33, EW1:38
  }
  for(const [model,count] of Object.entries(counts)){
    const report=damageReport(trainingDamage(model))
    assert.equal(report.total,count,model)
    assert.equal(report.worst,'intact')
    assert.ok(report.regions.every(r=>r.d.startsWith('M')&&!/undefined|NaN/.test(r.d)))
  }
  assert.equal(planFor('unknown'),null)
})

test('area grouping keeps each part listed and prioritizes separation over zero HP',()=>{
  const d=trainingDamage('COIN',{wingtip_L:-1,wing2_L:0,vstab1_R:30,vstab2_R:31,flap_R:99})
  const report=damageReport(d)
  assert.equal(report.hits,5)
  assert.deepEqual(report.rows.map(r=>r.state),['lost','critical','critical','hit','hit'])
  assert.deepEqual(report.rows.map(r=>r.badge),['LOST','CRIT','CRIT','DMG','DMG'])
  assert.ok(report.rows.every(row=>!('hp' in row)))
  assert.ok(report.regions.every(r=>!/(HP|%|· \d)/i.test(r.title)))
  assert.match(report.regions.find(r=>r.parts.includes('vstab2_R')).title,/Critical\n.*Damaged/)
  assert.equal(report.regions.find(r=>r.parts.includes('vstab2_R')).state,'critical')
  assert.equal(report.regions.find(r=>r.parts.includes('wingtip_L')).mirror,true)
  assert.equal(report.regions.find(r=>r.parts.includes('wingtip_R')).state,'intact')
  assert.equal(damageReport(trainingDamage('COIN')).hits,0)
})

test('no inferred damage for missing parts or unrelated aircraft',()=>{
  const d=trainingDamage('Fighter1',{vstab1:null})
  delete d.zones.canard_L
  const report=damageReport(d)
  assert.equal(report.unknown,2)
  assert.equal(report.hits,0)
  assert.equal(report.regions.find(r=>r.parts.includes('vstab2')).state,'unknown')
  const other=damageReport({model:'Other',zones:{engine_R:35}})
  assert.ok(!other.regions)
  assert.equal(other.rows[0].state,'hit')
  assert.equal(damageReport(null),null)
})

test('v7 accepts old snapshots and drops malformed optional structure without losing flight data',()=>{
  const frame=preview(0,16)
  const parse=damage=>parseFrame(JSON.stringify({...frame,damage}))
  assert.deepEqual(parse(frame.damage),frame)
  assert.equal(parse(undefined).damage,undefined)
  for(const damage of [null,{},[],{model:'A',zones:{}},{model:'A',zones:[]},
    ...[-2,101,0.5,'65',false].map(hp=>({model:'A',zones:{wing:hp}}))]){
    const result=parse(damage)
    assert.equal(result.damage,null)
    assert.equal(result.speedMps,frame.speedMps)
  }
})

test('damage interrupts a start, absent data does not, and repairs clear the demo',()=>{
  const s=new StartupSequence()
  assert.equal(s.sample(preview(0,15,0),0),'standby')
  const active=preview(0,15,demoStandby)
  assert.equal(s.sample({...active,damage:trainingDamage('COIN',{nose:null})},10),'starting')
  assert.equal(s.sample({...active,damage:trainingDamage('COIN',{nose:89})},70),'online')
  assert.equal(damageReport(preview(0,19,8000).damage).worst,'lost')
  assert.equal(damageReport(preview(0,19,15000).damage).worst,'intact')
})
