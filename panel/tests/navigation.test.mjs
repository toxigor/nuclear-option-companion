import test from 'node:test'
import assert from 'node:assert/strict'
import { recordTracks, visibleContact, contactOrder, symbolSize, projection, parseChart, rangeText, vector } from '../src/navigation.ts'

test('red is visible over blue regardless of array order and selection', () => {
  const red={friendly:false,selected:false,x:1,z:2}
  const blue={...red,friendly:true,selected:true}
  for(const list of [[red,blue],[blue,red]]) {
    const hits=list.sort(contactOrder)
    assert.equal(hits.at(-1),red)
  }
  assert.deepEqual([90000,30000,15000,7500,2000].map(symbolSize),[12,12,14,16,16])
})

test('outgoing missiles allow missing locks and reject invalid coordinates',()=>{
  const m={id:44,label:'IR',x:0,z:-1,heading:120,target:{x:420,z:0}}
  const c={key:'a',name:null,width:1,height:1,offsetX:0,offsetY:0,image:false,objectives:[],route:null,contacts:null,bases:null}
  for(const outgoing of [null,[],[m],[{...m,target:null,heading:null,label:null}]]){
    assert.deepEqual(parseChart({...c,outgoing},'a').outgoing,outgoing)
  }
  for(const bad of [null,{}, {...m,target:{x:1}}, {...m,z:Infinity}, {...m,id:'bad'}, {...m,heading:NaN}]){
    assert.throws(()=>parseChart({...c,outgoing:[bad]},'a'))
  }
})

test('neutral markers require opt-in, even if selected. Enemy stays above both sides',()=>{
  const n={neutral:true,selected:true,friendly:false}
  const e={neutral:false,selected:false,friendly:false}
  const f={...e,friendly:true}
  assert.deepEqual([f,e,n].sort(contactOrder),[n,f,e])
  assert.equal(visibleContact(n,{Neutral:false}),false)
  assert.equal(visibleContact(n,{Neutral:true}),true)
  assert.equal(visibleContact(f,{Friendly:true,Land:true,'Allied ground':false}),false)
})

test('trails do not continue through lost observations, despawn or teleport',()=>{
  const tracks=new Map()
  function sample(t,x,observed=true){recordTracks(tracks,{contacts:[{id:1,kind:'air',x,z:0,observed}]},t)}
  sample(0,1);sample(300,40);assert.equal(tracks.get(1).length,2)
  sample(600,5000);assert.equal(tracks.get(1).length,1)
  sample(900,5000,false);assert.equal(tracks.size,0)
  sample(1200,5000);recordTracks(tracks,{contacts:[]},1500);assert.equal(tracks.size,0)
})

test('centred global coordinates project correctly and round-trip at any heading', () => {
  const center = {x:800,z:-200}
  for(const hdg of [0,45,90,179,270,359.7]) {
    const p = projection(center,hdg,.4)
    const pos = {x:99,z:-8200}
    const s = p.screen(pos)
    const w = p.world(s.x,s.y)
    assert.ok(Math.hypot(w.x-pos.x,w.z-pos.z) < 1e-6)
  }
  assert.equal(projection(center,0,1).screen({x:800,z:-100}).y,-100)
  assert.equal(projection(center,90,1).screen({x:900,z:-200}).y,-100)
})

test('distances, compass and nautical units', () => {
  const from={x:0,z:0}
  assert.deepEqual(vector(from,{x:-1852,z:0}),{bearing:270,distance:1852})
  assert.equal(rangeText(1852,false),'1.0 NM')
  assert.equal(rangeText(1200,true),'1.2 km')
})

test('rejects stale, malformed or nonfinite chart data', () => {
  const c = {key:'one', name:'demo', width:80000,height:40000,offsetX:0,offsetY:0,
    image:false, objectives:[], route:[{x:0,z:0}], contacts:null,bases:[]}
  assert.equal(parseChart(c,c.key),c)
  assert.throws(()=>parseChart(c,'two'))
  for(const change of [{width:0},{contacts:[{}]},{route:[{x:Infinity,z:2}]},{bases:[null]}]) {
    assert.throws(()=>parseChart({...c,...change},c.key))
  }
})
