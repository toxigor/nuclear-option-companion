import test from 'node:test'
import assert from 'node:assert/strict'
import {StartupSequence, startupDuration, bootLog, wake, displayFlight} from '../src/startup.ts'
import {parseFrame} from '../src/telemetry.ts'
import {demoStandby,preview} from '../src/demo.ts'

const live=preview(0,15,demoStandby)
const cold=preview(0,15,0)
const wait={v:7,state:'waiting',pilot:null,eject:false}

test('ejection holds the last readings across live and waiting until reset or replacement',()=>{
  const removed={...wait,eject:true}
  const alert={...live,eject:true,code:'OTHER'}
  assert.equal(displayFlight(live,removed),live)
  assert.equal(displayFlight(live,alert),live)
  assert.equal(displayFlight(null,alert),alert)
  assert.equal(displayFlight(null,removed),null)
  assert.equal(displayFlight(live,wait),null)
  assert.equal(displayFlight(live,{v:7,state:'error'}),null)
  assert.equal(displayFlight(live,cold),cold)
})

test('display log follows the staggered wakes and ends before the chart opens',()=>{
  const s=new StartupSequence()
  s.sample(cold,0)
  assert.equal(s.logCount(30000),0)
  const start=30001
  s.sample(live,start)
  assert.equal(s.logCount(start),1)
  for(const ms of Object.values(wake)){
    const count=s.logCount(start+ms)
    assert.equal(count,s.logCount(start+ms-1)+1)
    assert.equal(bootLog[count-1][0],ms)
  }
  assert.equal(s.logCount(start+wake.chart),bootLog.length)
  assert.equal(s.sample(live,start+wake.chart),'starting')
  assert.equal(s.sample(live,start+startupDuration),'online')
  assert.equal(s.logCount(start+startupDuration),0)
})

test('waits for the local startup, not a fixed delay or gear position',()=>{
  const s=new StartupSequence()
  s.sample(wait,0)
  assert.equal(s.sample(cold,10),'standby')
  assert.equal(s.sample(cold,60010),'standby')
  assert.equal(s.sample(live,60050),'starting')
  assert.equal(s.sample(live,60050+startupDuration),'online')
  assert.equal(s.sample(cold,80000),'online')
  assert.equal(s.sample({...cold,startup:{cycle:2,standby:true}},90000),'standby')
})

test('already flying and reconnects skip startup, new aircraft without a boot handler start immediately',()=>{
  const s=new StartupSequence()
  assert.equal(s.sample(live,0),'online')
  assert.equal(s.sample({...live,startup:{cycle:2,standby:false}},100),'starting')
  s.reset()
  assert.equal(s.sample(live,200),'online')
  s.sample(wait,400)
  assert.equal(s.sample({...live,startup:undefined},500),'starting')
  assert.equal(s.sample(wait,510),'online')
  assert.equal(s.sample(cold,550),'standby')
  assert.equal(s.skip(),'online')
  assert.equal(s.sample(live,600),'online')
})

test('critical signals interrupt standby and startup without replay',()=>{
  for(const alert of [{stall:true},{eject:true},{tankFires:1},{threats:[{}]},{engines:[{fire:true}]},{engines:[{state:'inop'}]}]){
    const s=new StartupSequence()
    s.sample(cold,0)
    assert.equal(s.sample(live,10),'starting')
    assert.equal(s.sample({...live,...alert},15),'online')
    assert.equal(s.sample(live,20),'online')
    s.reset()
    assert.equal(s.sample({...cold,...alert},30),'online')
  }
  assert.equal(new StartupSequence().sample(cold,0,true),'online')
})

test('v7 startup metadata is optional and validated',()=>{
  for(const startup of [null,undefined,cold.startup,live.startup]){
    assert.deepEqual(parseFrame(JSON.stringify({...live,startup})).startup,startup)
  }
  for(const startup of [false,{}, {cycle:0,standby:true},{cycle:1,standby:0}]){
    assert.throws(()=>parseFrame(JSON.stringify({...live,startup})))
  }
})
