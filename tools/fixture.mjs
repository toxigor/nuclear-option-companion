// Only for the isolated HTTP probe. Use synthetic data, without game files.
import { writeFileSync } from 'node:fs'
import { preview, trainingDamage, demoVariant } from '../panel/src/demo.ts'
import { training } from '../panel/src/training.ts'
writeFileSync('.local/shutdown.frame',JSON.stringify(preview(3,demoVariant('shutdown'),6000)))
for(const key of ['ibis','chicane','tarantula','cricket','mercator','vortex','vagrant','medusa','repulsor','lock','stall','ecm']){
  writeFileSync('.local/'+key+'.frame',JSON.stringify(preview(3,demoVariant(key),1500)))
}
for(const eject of [false,true]){
  const id=eject?'eject':'waiting'
  writeFileSync('.local/'+id+'.frame',JSON.stringify({v:7,state:'waiting',pilot:null,eject}))
}
for (const id of ['a','b']) {
  const flight=preview(3,id==='a'?2:5)
  const key=id.repeat(32)
  const overlay={...training,key,name:'Probe '+id,outgoing:id==='a'?training.outgoing:[]}
  writeFileSync('.local/'+id+'.json',JSON.stringify(overlay))
  const damage=id==='a'?trainingDamage('Multirole1',{wingtip_L:-1,engine_R:22}):flight.damage
  const frame={...flight,damage,weaponsLocked:id==='a',stores:flight.stores.map(s=>({...s,locked:id==='a'||s.locked})),nav:{...flight.nav,key,outgoing:overlay.outgoing},startup:{cycle:id==='a'?1:2,standby:false}}
  writeFileSync('.local/'+id+'.frame',JSON.stringify(frame))
  if(id==='b')writeFileSync('.local/cold.frame',JSON.stringify({...frame,startup:{cycle:2,standby:true}}))
}
