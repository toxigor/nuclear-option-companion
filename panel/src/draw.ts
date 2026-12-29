import { launchLabels, layoutLabels, objectiveMarkers, type Caption, type LabelSlots } from './labels'
import type { Threat } from './telemetry'
import { visibleContact, type Tracks, contactOrder, projection, rangeText, type Chart, type Point } from './navigation'

const toRad = Math.PI/180
const paths={
  jet:new Path2D('M0 -7 L1 -5 1 -2 6 2 6 3 1 1 1 4 3 6 0 5 -3 6 -1 4 -1 1 -6 3 -6 2 -1 -2 -1 -5Z'),
  helo:new Path2D('M-2 -1Q-2 -6 0 -6T2 -1L0 6Z M-6 -2H6 M-2 5H2'),
  tank:new Path2D('M-4 -4H4V4H-4Z M0 0V-6'),
  apc:new Path2D('M0 -5L5 0 0 5 -5 0Z'),
  truck:new Path2D('M-3 -3H3V3H-3Z'),
  radar:new Path2D('M-5 -2Q0 5 5 -2M0 1V5M-3 5H3M0 0V-5'),
  aa:new Path2D('M0 -5V5M-5 0H5M-3 -3L3 3M-3 3L3 -3'),
  ship:new Path2D('M0 -6L4 0 0 6 -4 0Z'),
  bld:new Path2D('M-2 0A2 2 0 1 0 2 0A2 2 0 1 0 -2 0')
}
const rocket=new Path2D('M0 -9L2 -3 1 4 4 7 0 6 -4 7 -1 4 -2 -3Z')
const own = new Path2D('M0 -14 L10 10 0 5 -10 10 Z')
const field = new Path2D('M-6 -6H6V6H-6ZM-3 3L3 -3')
const brackets = new Path2D('M-7 -13H-13V-7M7 -13H13V-7M13 7V13H7M-13 7V13H-7')
const edge = '#020805'
const amber = '#ffb745'
const friendly = '#55afff'
const hostile = '#ff7666'

export function drawChart(
  ctx:CanvasRenderingContext2D,w:number,h:number,chart:Chart,position:Point,heading:number|null,center:Point,
  rotation:number,scale:number,show:Record<string,boolean>,metric:boolean,accent:string,muted:string,
  image:HTMLImageElement|HTMLCanvasElement|null,tracks:Tracks,iconSize:number,threats:Threat[],bright:boolean,slots:LabelSlots
) {
  const view=projection(center,rotation,scale)
  const xy=view.screen
  const size=14
  const unit=iconSize/12
  const captions:Caption[]=[]
  const occupied:{x:number;y:number;r:number}[]=[]
  const inside=(x:number,y:number)=>Math.abs(x)<w/2+24 && Math.abs(y)<h/2+24
  const line=(x:number,y:number,xx:number,yy:number)=>{
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(xx,yy);ctx.stroke()
  }
  const circle=(x:number,y:number,r:number)=>{
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke()
  }
  function text(s:string,x:number,y:number,color:string) {
    ctx.save();ctx.strokeStyle=edge;ctx.lineWidth=3
    ctx.strokeText(s,x,y);ctx.fillStyle=color;ctx.fillText(s,x,y);ctx.restore()
  }
  ctx.save()
  ctx.translate(w/2,h/2)
  ctx.fillStyle=edge
  ctx.fillRect(-w/2,-h/2,w,h)
  ctx.lineJoin='round'
  ctx.font=size+'px Consolas,"Liberation Mono",monospace'
  const W=chart.width,H=chart.height
  const origin=xy({x:0,z:0})
  ctx.save()
  ctx.translate(origin.x,origin.y)
  ctx.rotate(-view.angle)
  ctx.scale(scale,scale)
  if(image && (!(image instanceof Image) || (image.complete && image.naturalWidth))) {
    ctx.globalAlpha=.8
    ctx.drawImage(image,-W/2,-H/2,W,H)
    ctx.globalAlpha=.78
    ctx.globalCompositeOperation='multiply'
    ctx.fillStyle=muted
    ctx.fillRect(-W/2,-H/2,W,H)
    ctx.globalCompositeOperation='source-over'
    ctx.globalAlpha=1
  }
  ctx.lineWidth=1/scale
  ctx.strokeStyle=muted
  ctx.globalAlpha=.48
  ctx.strokeRect(-W/2,-H/2,W,H)
  const steps=[100,200,500,1000,2000,5000,10000,20000,50000,100000]
  const step=steps.find(s=>s*scale>=Math.min(w,h)*.14) ?? 100000
  ctx.restore()
  const here=xy(position)
  occupied.push({...here,r:14})
  if(show.Rings) {
    ctx.save()
    ctx.strokeStyle=accent;ctx.globalAlpha=.44;ctx.setLineDash([4,5])
    for(let i=1;i<=2;i++)circle(here.x,here.y,i*step*scale)
    ctx.restore()
    captions.push({key:'ring',name:rangeText(step,metric),x:here.x+6,y:here.y+step*scale-5,color:muted,priority:0})
  }
  if(show.Route && chart.route?.length) {
    ctx.save();ctx.strokeStyle='#f1f9ec';ctx.lineWidth=1.4;ctx.setLineDash([8,5])
    ctx.beginPath();ctx.moveTo(here.x,here.y)
    for(const p of chart.route){const {x,y}=xy(p);ctx.lineTo(x,y)}
    ctx.stroke();ctx.setLineDash([])
    chart.route.forEach((p,i)=>{
      const {x,y}=xy(p)
      circle(x,y,5*unit)
      captions.push({key:'wp:'+i,name:'WP '+(i+1),x,y,color:'#f1f9ec',priority:4})
    })
    ctx.restore()
  }
  if(show.Bases) for(const base of chart.bases ?? []) {
    const {x,y}=xy(base)
    const color=base.closed ? '#adb9b2' : base.friendly ? friendly : '#f0e7ca'
    ctx.save();ctx.strokeStyle=color
    for(const [ax,az,bx,bz] of base.strips) {
      const a=xy({x:ax,z:az}),b=xy({x:bx,z:bz})
      const len=Math.hypot(b.x-a.x,b.y-a.y)
      if(show.Guides&&len>0){
        const k=scale*6000/len
        ctx.save();ctx.strokeStyle='#d1ffd884';ctx.lineWidth=1.06;ctx.setLineDash([5,6])
        line(a.x,a.y,a.x+(a.x-b.x)*k,a.y+(a.y-b.y)*k)
        line(b.x,b.y,b.x+(b.x-a.x)*k,b.y+(b.y-a.y)*k)
        ctx.restore()
      }
      ctx.lineWidth=Math.max(1.4,scale*45)
      line(a.x,a.y,b.x,b.y)
    }
    ctx.translate(x,y);ctx.scale(unit,unit);ctx.lineWidth=1.7
    ctx.fillStyle=edge;ctx.fill(field);ctx.stroke(field);ctx.restore()
    const title=(base.label || 'BASE')+(base.closed?' ×':'')
    if(show.Labels && inside(x,y))captions.push({key:'base:'+base.label+':'+Math.round(base.x)+':'+Math.round(base.z),name:title,x,y,color,priority:5})
  }
  const targets:{x:number;y:number}[]=[]
  const units=(chart.contacts??[]).filter(c=>visibleContact(c,show)).sort(contactOrder)
  if(show.Trails)for(const c of units){
    const path=tracks.get(c.id)
    if(!path||path.length<2)continue
    ctx.save()
    ctx.strokeStyle=c.neutral?'#9ca8a1':c.friendly?friendly:hostile
    ctx.lineWidth=1.25
    let a=xy(path[0])
    // The last observation may be ahead of the interpolated symbol.
    for(let i=1;i<path.length;i++){
      const b=xy(i===path.length-1 ? c : path[i])
      ctx.globalAlpha=.65*i/path.length
      line(a.x,a.y,b.x,b.y)
      a=b
    }
    ctx.restore()
  }
  // Own launches have a separate layer. Never substitute the currently selected contact.
  const launchText:Caption[]=[]
  const outgoing=show['Own missiles'] ? chart.outgoing ?? [] : []
  const cyan='#66e6ff'
  ctx.save()
  ctx.strokeStyle=cyan
  ctx.lineWidth=1.3
  ctx.globalAlpha=.8
  ctx.setLineDash([6,4])
  for(const m of outgoing) {
    if(!m.target)continue
    const a=xy(m), b=xy(m.target)
    line(a.x,a.y,b.x,b.y)
  }
  ctx.restore()
  for(const c of units) {
    const {x,y}=xy(c)
    if(!inside(x,y))continue
    const color=c.neutral?'#9ca8a1':c.friendly?(c.kind==='air'?'#66baff':'#519fe6'):hostile
    const name=(c.observed?'':'? ')+(c.label || c.kind.toUpperCase())
    occupied.push({x,y,r:unit*(c.kind==='air'?7:c.symbol==='bld'?2.5:4)})
    ctx.save();ctx.translate(x,y);ctx.scale(unit,unit)
    if(!c.observed)ctx.globalAlpha=.67
    if(c.selected)targets.push({x,y})
    if(c.kind==='air'&&c.heading!=null)ctx.rotate(c.heading*toRad-view.angle)
    const shape=paths[c.symbol]
    ctx.strokeStyle=edge;ctx.lineWidth=3/unit;ctx.stroke(shape)
    ctx.strokeStyle=color;ctx.lineWidth=1.12/unit;ctx.stroke(shape)
    if(c.symbol==='bld'){ctx.fillStyle=color;ctx.fill(shape)}
    ctx.restore()
    if(c.selected||show.Labels){
      const priority=c.selected?6:(c.kind==='air'?3:c.symbol==='aa'||c.symbol==='radar'?2:c.symbol==='bld'?0.5:1)+(c.friendly?0:.3)
      captions.push({key:'unit:'+c.id,name,x,y,color:c.selected?amber:color,priority})
    }
  }
  for(const {x,y} of targets) {
    ctx.save();ctx.translate(x,y);ctx.scale(unit,unit)
    ctx.strokeStyle=amber;ctx.lineWidth=1.5;ctx.stroke(brackets);ctx.restore()
  }
  if(show.Objectives)for(const o of objectiveMarkers(chart.objectives??[],xy,slots)){
    const {x,y}=o
    if(!inside(x,y))continue
    ctx.save();ctx.strokeStyle=amber;ctx.lineWidth=1.3;circle(x,y,11)
    for(const d of [-1,1]){line(x+8*d,y,x+15*d,y);line(x,y+8*d,x,y+15*d)}
    ctx.restore()
    occupied.push({x,y,r:12})
    if(o.caption)captions.push({key:o.key,name:o.label.length>29?o.label.slice(0,28)+'…':o.label,x,y,color:amber,priority:5.5})
  }
  for(const m of outgoing) {
    const {x,y}=xy(m)
    if(!inside(x,y))continue
    occupied.push({x,y,r:9*unit})
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(unit,unit)
    if(m.heading!=null)ctx.rotate(m.heading*toRad-view.angle)
    else if(m.target){
      const t=xy(m.target)
      ctx.rotate(Math.atan2(t.y-y,t.x-x)+Math.PI/2)
    }
    ctx.strokeStyle=edge;ctx.lineWidth=3;ctx.stroke(rocket)
    ctx.fillStyle=cyan;ctx.fill(rocket)
    ctx.restore()
    if(show.Labels)launchText.push({key:'launch:'+m.id,name:m.label||'MSL',x,y,color:cyan,priority:5.8})
  }
  if(launchText.length)captions.push(...launchLabels(launchText,slots))
  const distance=(p:{x:number;y:number})=>(p.x-here.x)**2+(p.y-here.y)**2
  const labels=layoutLabels(captions,occupied,slots,w,h,iconSize,here,name=>ctx.measureText(name).width)
  for(const {name,color,x,y,left,end,baseline,row,right,priority} of labels){
    const tx=Math.round(left),ty=Math.round(baseline)
    if(row){ctx.strokeStyle=color+'88';ctx.lineWidth=1;line(x,y,right?left:end,ty-5)}
    if(priority===5){ctx.fillStyle='#02100de6';ctx.fillRect(tx-2,ty-14,end-left+4,18)}
    text(name,tx,ty,color)
  }
  ctx.save();ctx.translate(here.x,here.y);ctx.scale(Math.max(1,unit),Math.max(1,unit))
  ctx.strokeStyle=edge;ctx.lineWidth=4;ctx.fillStyle='#ffffff'
  if(heading!=null) {
    ctx.rotate(heading*toRad-view.angle)
    ctx.stroke(own);ctx.fill(own)
    ctx.strokeStyle='#ffffff';ctx.lineWidth=1.2;line(0,-18,0,-41)
  } else {circle(0,0,8);ctx.fill()}
  ctx.restore()

  const left=-w/2+16,bottom=h/2-16
  ctx.save();ctx.fillStyle='#020805ce';ctx.fillRect(left-6,bottom-size-13,step*scale+12,size+22)
  ctx.strokeStyle=muted;ctx.lineWidth=1.5
  line(left,bottom,left+step*scale,bottom);line(left,bottom,left,bottom-5);line(left+step*scale,bottom,left+step*scale,bottom-5)
  text(rangeText(step,metric),left,bottom-8,muted);ctx.restore()
  ctx.save();ctx.translate(-w/2+31,-h/2+34);ctx.rotate(-view.angle)
  ctx.fillStyle='#f5fffa';ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.stroke(own);ctx.fill(own)
  ctx.translate(0,-19);ctx.rotate(view.angle);text('N',-4,3,'#ffffff')
  ctx.restore()

  // A warning survives loss of map coordinates, but no stale marker is kept.
  const boxes:{x:number;y:number;w:number}[]=[]
  for(const m of threats) {
    if(!m.position)continue
    const p=xy(m.position)
    const clamp=(v:number,d:number)=>Math.max(-d,Math.min(d,v))
    const x=clamp(p.x,Math.max(0,w/2-18)),y=clamp(p.y,Math.max(0,h/2-67))
    const off=x!==p.x||y!==p.y
    const arrow=['→','↘','↓','↙','←','↖','↑','↗'][Math.round(Math.atan2(p.y-y,p.x-x)*4/Math.PI+8)%8]
    const title=(off?arrow+' ':'')+(m.label||m.seeker||'MISSILE').slice(0,18)+'  '+rangeText(Math.sqrt(distance(p))/scale,metric)
    const bw=Math.min(w-6,Math.ceil(ctx.measureText(title).width)+14)
    const color=bright?'#ffbd45':'#ff8265'
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(here.y-p.y,here.x-p.x)+Math.PI/2)
    ctx.strokeStyle=edge;ctx.lineWidth=3;ctx.stroke(rocket)
    ctx.fillStyle=color;ctx.fill(rocket)
    if(bright){ctx.strokeStyle=color;ctx.lineWidth=1.4;circle(0,0,12)}
    ctx.restore()
    const left=clamp(x+(x+bw+18<w/2?17:-bw-17)+bw/2,Math.max(0,(w-bw)/2-3))-bw/2
    const rows=[-30,8,-55,33,-80,58,-105,83].map(d=>y+d).filter(v=>v>=-h/2+50&&v<h/2-34&&
      !boxes.some(b=>Math.abs(v-b.y)<24&&left<b.x+b.w&&left+bw>b.x))
    const top=rows.find(v=>!labels.some(l=>v<l.baseline+5&&v+22>l.baseline-15&&left<l.end+2&&left+bw>l.left-2)
      &&!occupied.some(p=>Math.abs(p.y-v-11)<12+p.r&&p.x>left-p.r&&p.x<left+bw+p.r))??rows[0]??y-30
    if(Math.abs(top-y)>35){ctx.strokeStyle=color;ctx.lineWidth=1;line(x,y,left>x?left:left+bw,top+11)}
    boxes.push({x:left,y:top,w:bw})
    ctx.fillStyle=bright?color:'#210e08';ctx.fillRect(left,top,bw,22)
    ctx.strokeStyle=color;ctx.lineWidth=1;ctx.strokeRect(left,top,bw,22)
    ctx.fillStyle=bright?'#180c00':color;ctx.fillText(title,left+7,top+16,bw-12)
  }
  ctx.restore()
}
