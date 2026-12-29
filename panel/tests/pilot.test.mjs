import test from 'node:test'
import assert from 'node:assert/strict'
import { compactFunds } from '../src/funds.ts'
import { demoVariant, preview } from '../src/demo.ts'
import { powerLayout, parseFrame } from '../src/telemetry.ts'

test('funds keep a fixed digit budget and promote on rounding',()=>{
  for(const [value,expected] of [
    [0,'0.0M'],[42.5,'42.5M'],[128.6,'128.6M'],[999.9,'999.9M'],
    [999.95,'1.0B'],[1000,'1.0B'],[1250,'1.25B'],[12513.7,'12.51B'],
    [987650.3,'987.7B'],[1000000,'1.0T'],[-1250,'−1.25B']
  ]){
    const {sign,digits,unit}=compactFunds(value)
    assert.equal(sign+digits+unit,expected)
    assert.ok(digits.length<=5)
  }
  assert.equal(compactFunds(12513.7).full,'$12,513,700,000')
  for(const invalid of [null,undefined,NaN,Infinity])assert.equal(compactFunds(invalid),null)
})

test('shutdown preserves coast-down RPM and engine health through restart',()=>{
  const at=ms=>parseFrame(JSON.stringify(preview(0,demoVariant('shutdown'),ms)))
  const f=at(4000)
  assert.equal(f.ignition,false)
  assert.deepEqual(powerLayout(f).map(e=>e.state),['offline','fault','offline','inop'])
  assert.ok(powerLayout(f)[0].rpm>0)
  assert.equal(f.engines[0].state,'ok')
  assert.equal(powerLayout(at(8000))[0].rpm,0)
  assert.equal(powerLayout(at(10500))[0].state,'ok')
  f.engines[0].fire=true
  assert.equal(powerLayout(f)[0].state,'ok')
  f.engines[0].fire=false
  f.engines[0].state=null
  assert.equal(powerLayout(f)[0].state,null)
})

test('only explicit ignition off dims a healthy engine',()=>{
  const f=preview(1)
  f.engines[0].rpm=0
  for(const ignition of [undefined,null,true,0,'false']){
    const parsed=parseFrame(JSON.stringify({...f,ignition}))
    assert.equal(powerLayout(parsed)[0].state,'ok')
  }
})

test('healthy stopped props do not show low RPM and actual failures remain visible',()=>{
  for(const key of ['cricket','tarantula']){
    const f=preview(0,demoVariant(key))
    f.ignition=false
    const prop=f.engines.find(e=>e.kind==='ConstantSpeedProp')
    prop.rpm=0
    assert.equal(powerLayout(f)[0].state,'offline')
    assert.equal(powerLayout(f)[0].prop.lowProp,false)
    prop.state='fault'
    assert.equal(powerLayout(f)[0].prop.state,'fault')
    if(key==='cricket')assert.equal(powerLayout(f)[0].state,'fault')
  }
})
