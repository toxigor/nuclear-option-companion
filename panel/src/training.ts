import type { Chart, Contact } from './navigation'

const contacts: Contact[] = [
  ['CI-22', -5100, 3400, 'air', 273, true],
  ['T/A-30', 11500, -4200, 'air', 321, true],
  ['SAH-46', 14700, 9500, 'air', 201, false],
  ['FS-12', -11300, 8800, 'air', 133, false],
  ['SAM', -14500, -6100, 'land', null, false],
  ['SAM', -16200, -7450, 'land', null, false],
  ['Convoy', 17500, -6600, 'land', null, true],
  ['Patrol', 5300, -10000, 'sea', 53, false]
].map(([label,x,z,kind,heading,friendly],i) => ({
  x,z,kind,label:['CI-22 Cricket','T/A-30 Compass','SAH-46 Chicane','FS-12 Revoker'][i]??label,
  heading,friendly,observed:i !== 5,selected:i===3,id:i,neutral:false,
  symbol:kind==='air'?(i===2?'helo':'jet'):kind==='sea'?'ship':i===6?'truck':'aa'
} as Contact))

// Mixed group by the runway, including an exactly overlapping pair.
for (let i=0; i<36; i++) {
  contacts.push({x:8200+(i%6)*220,z:5200+Math.floor(i/6)*190,kind:'land',id:i+8,neutral:false,symbol:i%3?'apc':'tank',
    observed:true,heading:null,selected:false,label:'Vehicle',friendly:i%7!==0})
}
contacts.push({...contacts[8],id:44,friendly:true,label:'Support'})

export const training: Chart = {
  key:'00000000000000000000000000000000', name:'Training area', width:80000, height:80000,
  offsetX:80000, offsetY:80000, image:true,
  route:[{x:-7800,z:-2600},{x:-4800,z:9700},{x:7500,z:10400}],
  objectives:[{x:5600,z:8200,label:'01  RADAR'},{x:-7000,z:-6500,label:'02  CONVOY'}],
  outgoing:[{id:100,label:'IRM-S2',x:-4800,z:3600,heading:309,target:{x:contacts[3].x,z:contacts[3].z}}],
  contacts,
  bases:[
    { label:'West Ridge',x:-18100,z:5400,friendly:false,closed:false,strips:[[-19000,4500,-17200,6300]] },
    { label:'Bay Field',x:9600,z:4600,friendly:true,closed:false,strips:[[8200,4700,11000,4500],[9200,3600,10200,5600]] },
    { label:'South Point',x:-17400,z:-16100,friendly:true,closed:false,strips:[[-18100,-15200,-16700,-17000]] }
  ]
}

export function trainingFrame(t:number,salvo=false):Chart {
  const moving=contacts.map(c=>{
    if(c.kind!=='air')return c
    const a=t/20+c.id*1.6
    return {...c,x:c.x+2400*Math.sin(a),z:c.z+2400*Math.cos(a),heading:90+a*180/Math.PI}
  })
  const {x,z}=moving[3]
  const progress=.23+.64*(t%16)/16
  const missile={id:100,label:'IRM-S2',x:x*progress,z:z*progress,
    heading:Math.atan2(x,z)*180/Math.PI,target:{x,z}}
  const outgoing=salvo ? Array.from({length:12},(_,i)=>({
    ...missile,id:100+i,label:'AGM-48',x:missile.x+i*78,z:missile.z-i*42,
    target:{x:x+i%3*225,z:z+i%2*170}
  })) : [missile]
  return {...training,contacts:moving,outgoing}
}

// A fictional height field for offline previews, never used as a live fallback.
export function trainingTerrain() {
  const canvas = document.createElement('canvas')
  const n = 1024
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(n,n)
  let seed = 292
  const random = () => ((seed = Math.imul(1664525,seed)+1013904223 >>> 0) / 4294967296)
  const field = new Float32Array(n*n)
  for(let step=128;step>=2;step/=2) {
    const stride = n/step+1
    const heights = Float32Array.from({length:stride*stride},() => random()-.5)
    const lerp = (a:number,b:number,t:number) => a+(b-a)*t*t*(3-2*t)
    for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
      const i = Math.floor(y/step)*stride+Math.floor(x/step), u=x%step/step
      field[y*n+x] += Math.pow(step/128,.78)*lerp(lerp(heights[i],heights[i+1],u),lerp(heights[i+stride],heights[i+stride+1],u),y%step/step)
    }
  }
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const i=y*n+x
    const channel = Math.abs(x-553-36*Math.sin(y/66))
    field[i] += .28 - Math.max(0,1-channel/81)*Math.max(0,(y-370)/200)
  }
  for(let i=0;i<n*n;i++) {
    const h=field[i], slope=((field[i-1] ?? h)+(field[i-n] ?? h)-2*h)
    const shade = h < 0 ? 10 : Math.abs(h)<.013 ? 148 :
      Math.min(185,Math.max(34,60+80*h+680*slope+(h%.094<.009 ? 23 : 0)))
    pixels.data.set([shade,shade,shade,255],i*4)
  }
  ctx.putImageData(pixels,0,0)
  ctx.strokeStyle = '#d8d8d8'
  ctx.lineWidth = 1.6
  ctx.stroke(new Path2D('M120 360L244 416 281 443 267 512 294 588 290 718 221 809M281 443L311 476 369 469 427 414 502 386 589 421 635 453 697 473 733 510 782 540 915 611M635 453L678 403 730 372 755 302 849 242M294 588L377 545 408 568 435 610 417 662 359 718 290 718'))
  ctx.fillStyle='#b5b5b5'
  for(const [cx,cy] of [[267,512],[368,469],[696,473],[290,718],[427,414],[734,511]]) {
    for(let i=0;i<90;i++)ctx.fillRect(cx+Math.floor((random()+random()-1)*16)*2,cy+Math.floor((random()+random()-1)*15)*2,1+random()*2,1+random()*2)
  }
  return canvas
}
