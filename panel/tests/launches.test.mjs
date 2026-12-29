import test from 'node:test'
import assert from 'node:assert/strict'
import { launchLabels } from '../src/labels.ts'
import { trainingFrame } from '../src/training.ts'

test('a close salvo shares one label, independent of input order, leaving individual targets intact',()=>{
  const salvo=trainingFrame(1,true).outgoing
  const labels=salvo.map(m=>({key:String(m.id),name:m.label,x:m.x/40,y:m.z/40}))
  const slots=new Map([['108',{row:0,right:true}]])
  const result=launchLabels(labels,slots)
  assert.equal(result.length,1)
  assert.equal(result[0].key,'108')
  assert.equal(result[0].name,'AGM-48 ×12')
  assert.deepEqual(launchLabels([...labels].reverse(),slots),result)
  assert.equal(salvo.filter(m=>m.target).length,12)
  assert.equal(launchLabels([...labels,{...labels[0],key:'a',name:'MMR-S3'},{...labels[0],key:'b',x:800}],slots).length,3)
  assert.deepEqual(launchLabels([],slots),[])
})
