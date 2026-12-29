import test from 'node:test'
import assert from 'node:assert/strict'
import { contactMotion, mapMotion } from '../src/motion.ts'
import { preview } from '../src/demo.ts'
import { parseFrame } from '../src/telemetry.ts'

const launch=(id,x)=>({id,x,z:5,heading:0,label:'IRM',target:null})
const threat=(id,x)=>({id,seeker:'IR',label:'IRM',position:{x,z:9}})
const frame=(time,outgoing,threats=[])=>({time,own:{key:'a',x:time,z:0,outgoing},heading:0,threats})

test('blend positions by ID using the same clock for the camera, without reviving a lost lock',()=>{
  const a=frame(0,[{...launch(1,20),target:{x:44,z:22},heading:358},launch(2,500)])
  const b=frame(50,[launch(3,200),{...launch(1,70),heading:2}])
  a.heading=359;b.heading=1
  const view=mapMotion(a,b,75,true)
  assert.deepEqual(view.own.outgoing,[launch(3,200),launch(1,45)])
  assert.equal(view.own.x,25)
  assert.equal(view.heading,0)
  assert.equal(view.moving,true)
  assert.equal(b.own.outgoing[1].x,70)
  assert.equal(mapMotion(a,b,75,false).moving,true)
  assert.equal(mapMotion(a,b,101,true).own,b.own)
})

test('incoming warnings interpolate only continuously known positions with an ID',()=>{
  const a=frame(0,[],[threat(1,600),threat(2,100),threat(undefined,80)])
  const b=frame(50,[],[threat(2,60),{...threat(1,5),position:null},threat(undefined,30)])
  const view=mapMotion(a,b,75,false)
  assert.deepEqual(view.threats,[threat(2,80),b.threats[1],b.threats[2]])
  assert.equal(view.moving,true)
  assert.deepEqual(mapMotion(b,frame(100,[]),120,true).threats,[])
})

test('no cross-chart interpolation, ghost launches, extrapolation or replay after gaps',()=>{
  const a=frame(0,[launch(9,55)])
  const b=frame(50,[launch(9,100)])
  const c=frame(50,[launch(9,100)])
  c.own.key='b'
  for(const next of [c,frame(50,[]),frame(50,null),frame(50,undefined),frame(50,[launch(9,3500)]),
    frame(50,[launch(9,55)]),frame(400,b.own.outgoing)]){
    next.own.x=a.own.x
    const view=mapMotion(a,next,next.time+12,true)
    assert.equal(view.moving,false)
    assert.equal(view.own,next.own)
  }
  assert.equal(mapMotion(a,b,300,true).own,b.own)
})

test('camera and own heading interpolate without launches',()=>{
  const a=frame(0,[]),b=frame(50,[])
  assert.equal(mapMotion(a,b,75,false).own.x,25)
  b.own.x=0
  a.heading=1;b.heading=359
  assert.equal(mapMotion(a,b,75,false).heading,0)
  b.own.x=5000
  assert.equal(mapMotion(a,b,75,false).moving,false)
})

test('contacts follow observed IDs only and never acquire stale membership',()=>{
  const plane={id:1,kind:'air',symbol:'jet',x:0,z:20,heading:359,observed:true}
  const a={key:'a',contacts:[plane,{...plane,id:2}]}
  const next={...plane,x:120,heading:1,selected:true}
  const b={key:'a',contacts:[{...plane,id:3},next]}
  const blend=contactMotion(a,b,300,300)
  assert.deepEqual(blend(450),[b.contacts[0],{...next,x:60,heading:0}])
  assert.equal(blend(601),null)
  assert.equal(contactMotion(a,b,1000,1000),null)
  assert.equal(contactMotion(a,{...b,key:'b'},300,300),null)
  for(const change of [{observed:false},{x:5000},{kind:'land'},{id:4}])
    assert.equal(contactMotion(a,{...b,contacts:[{...next,...change}]},300,300),null)
})

test('v7 optional missile data is validated independently of instruments and warnings',()=>{
  const f=preview(0,6)
  const parse=outgoing=>parseFrame(JSON.stringify({...f,nav:{...f.nav,outgoing}}))
  for(const outgoing of [undefined,null,[],[launch(1,123)]])
    assert.deepEqual(parse(outgoing).nav.outgoing,outgoing)
  f.threats[0].id='bad'
  const bad=parse([{...launch(1,123),target:{}}])
  assert.equal(bad.nav.outgoing,null)
  assert.equal(bad.threats[0].id,undefined)
  assert.equal(bad.threats[0].seeker,f.threats[0].seeker)
  assert.equal(bad.speedMps,f.speedMps)
})
