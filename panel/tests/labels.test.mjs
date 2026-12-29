import test from 'node:test'
import assert from 'node:assert/strict'
import { layoutLabels, objectiveMarkers } from '../src/labels.ts'

test('Capture airbase retains three independent offsets during FOLLOW and reordering',()=>{
  const slots=new Map()
  const points=[[-190,-90],[180,110],[-5,-40]].map(([x,z])=>({x,z,label:'01  Capture airbase'}))
  let offsets
  for(let i=0;i<160;i++){
    const project=p=>({x:p.x+i*.02,y:p.z})
    const markers=objectiveMarkers(points.reverse(),project,slots)
    const captions=markers.filter(m=>m.caption).map(m=>({...m,name:m.label,color:'amber',priority:5.5}))
    layoutLabels(captions,markers.map(m=>({...m,r:12})),slots,580,400,12,{x:0,y:0},()=>138)
    assert.equal(slots.size,3)
    offsets??=new Map(slots)
    assert.deepEqual(slots,offsets)
  }
})

test('coincident objectives share text only within a mission and separate on zoom',()=>{
  const a={x:2,z:0,label:'01  Capture airbase'}
  const points=[a,{...a},{...a,x:10},{...a,label:'02  Capture airbase'}]
  const slots=new Map()
  for(const [zoom,n] of [[1,2],[5,3],[2.5,3],[1,2],[2.5,2]]){
    const markers=objectiveMarkers(points,p=>({x:-p.z*zoom,y:p.x*zoom}),slots)
    const visible=markers.filter(m=>m.caption)
    assert.equal(visible.length,n)
    assert.equal(new Set(visible.map(m=>m.key)).size,n)
    slots.clear()
    for(const m of visible)slots.set(m.key,{row:0,right:true})
  }
})

const caption=(key,x,y,priority=1,name=key)=>({key,x,y,priority,name,color:'blue'})
const draw=(slots,labels,icons=[],own={x:0,y:0})=>
  layoutLabels(labels,icons,slots,700,500,12,own,name=>name.length*8)

test('subpixel FOLLOW pan does not flip the airbase or its neighbours',()=>{
  const slots=new Map()
  let first
  for(let i=0;i<180;i++){
    const x=i*.083,y=i*.053
    const labels=[caption('Agrapol Airbase',x,y,5),caption('IFV',x-20,y+25),caption('BNKR',x-16,y+30)]
    const placed=draw(slots,i%2?labels.reverse():labels,[{x:x+45,y:y+10.9,r:4}])
    const positions=placed.map(p=>[p.key,p.row,p.right]).sort()
    first??=positions
    assert.equal(positions.length,3)
    assert.deepEqual(positions,first)
    assert.ok(Math.abs(placed[0].left-(x-136))<1e-8)
  }
})

test('retain a usable slot, move once for a real obstruction, forget lost contacts',()=>{
  const slots=new Map()
  const frames=y=>draw(slots,[caption('SAM IR',0,0)],[{x:30,y,r:4}])[0].right
  assert.deepEqual([16,12,11.1,10,13,20].map(frames),[true,true,true,false,false,false])
  draw(slots,[])
  assert.equal(slots.size,0)
  assert.equal(frames(20),true)
})

test('distance ties and reordered contacts do not swap the representative of a group',()=>{
  const slots=new Map()
  const a=caption('a',0,0,1,'IFV'), b=caption('b',40,0,1,'IFV')
  assert.equal(draw(slots,[a,b])[0].key,'a')
  assert.deepEqual(draw(slots,[b,a],[],{x:40,y:0}).map(p=>p.key),['a'])
  assert.equal(draw(slots,[b])[0].key,'b')
})

test('a displaced label cannot take a surviving peer slot, selection can preempt both',()=>{
  const slots=new Map()
  const a=caption('A',0,0),b=caption('B',-30,0)
  draw(slots,[a,b])
  const icon={x:14,y:0,r:4}
  const after=draw(slots,[a,b],[icon])
  assert.equal(after.length,2)
  assert.equal(slots.get('B').right,true)
  assert.equal(slots.get('B').row,0)
  assert.notEqual(slots.get('A').row,0)
  const selected=caption('TGT',-36,0,6)
  const [first,...rest]=draw(slots,[a,b,selected],[icon])
  assert.equal(first.key,'TGT')
  assert.equal(first.row,0)
  assert.equal(first.right,true)
  for(const p of rest)assert.ok(Math.abs(p.baseline-first.baseline)>=16 || p.left>=first.end || p.end<=first.left)
})

test('a label follows its symbol and changes side at the viewport boundary',()=>{
  const slots=new Map()
  for(const [x,right] of [[0,true],[90,true],[335,false],[90,false]]){
    const [p]=draw(slots,[caption('FS-12 Revoker',x,0,3)])
    assert.equal(p.right,right)
    assert.equal(p.right?p.left-x:x-p.end,10)
    assert.ok(p.left>=-350 && p.end<=350)
  }
  assert.equal(slots.get('FS-12 Revoker').right,false)
})
