export type Caption = { key:string; name:string; color:string; priority:number; x:number; y:number }
type Slot = { right:boolean; row:number }
export type LabelSlots = Map<string,Slot>
type Placed = Caption & Slot & { left:number; end:number; baseline:number }
type Obstacle = { x:number; y:number; r:number }

// One mission objective can report several airfields under exactly the same title.
// World coordinates survive pan, rotation and changes to the server's list order.
export function objectiveMarkers(points:{label:string;x:number;z:number}[],
  project:(p:{x:number;z:number})=>{x:number;y:number}, slots:LabelSlots) {
  const markers=points.map(p=>({
    ...project(p),label:p.label,key:'objective:'+p.label+':'+p.x+':'+p.z
  }))
  markers.sort((a,b)=>Number(slots.has(b.key))-Number(slots.has(a.key)) || a.key.localeCompare(b.key))
  const anchors:typeof markers=[]
  return markers.map(m=>{
    // Keep all positions, but share text while the same objective's rings overlap.
    const radius=slots.has(m.key)?18:23
    const caption=!anchors.some(a=>a.label===m.label && Math.hypot(m.x-a.x,m.y-a.y)<radius)
    if(caption)anchors.push(m)
    return {...m,caption}
  })
}

// Collapse text only. Every launch retains its own marker and target line.
export function launchLabels(launches:Caption[],slots:LabelSlots) {
  const groups:{anchor:Caption;count:number}[]=[]
  const sorted=launches.slice().sort((a,b)=>Number(slots.has(b.key))-Number(slots.has(a.key)) || a.key.localeCompare(b.key))
  for(const launch of sorted) {
    const group=groups.find(({anchor})=>anchor.name===launch.name &&
      Math.hypot(anchor.x-launch.x,anchor.y-launch.y)<(slots.has(launch.key)?48:56))
    if(group)group.count++
    else groups.push({anchor:launch,count:1})
  }
  return groups.map(({anchor,count})=>count===1?anchor:{...anchor,name:anchor.name+' ×'+count})
}

const rows = [0,-1,1,-2,2,-3,3,-4,4]

// Remember offsets, never screen positions. Reserve surviving slots within each
// priority before assigning new ones, so one displaced label cannot evict a row.
export function layoutLabels(captions:Caption[], icons:Obstacle[], slots:LabelSlots,
  w:number, h:number, iconSize:number, own:{x:number;y:number}, measure:(name:string)=>number) {
  const placed:Placed[]=[]
  const distance=(p:Caption)=>(p.x-own.x)**2+(p.y-own.y)**2
  const byKey=(a:Caption,b:Caption)=>a.key<b.key?-1:a.key>b.key?1:0
  captions.sort((a,b)=>b.priority-a.priority ||
    (slots.has(a.key)&&slots.has(b.key) ? byKey(a,b) :
      Number(slots.has(b.key))-Number(slots.has(a.key)) || distance(a)-distance(b) || byKey(a,b)))

  function place(c:Caption, previous?:Slot) {
    const {x,y,priority,name,color}=c
    // Small hysteresis for repeated symbols, label margins and icon clearance.
    // Keep fractional coordinates until painting to avoid pan-dependent collisions.
    if(priority<3 && placed.some(p=>p.name===name && p.color===color &&
      Math.hypot(p.x-x,p.y-y)<(previous?72:78)))return false
    const width=measure(name)
    const gap=priority>=5?16:Math.ceil(iconSize*.65)+2
    const pad=previous?0:2
    function fits(right:boolean,row:number) {
      const left=x+(right?gap:-gap-width), end=left+width, baseline=y+row*18+5
      if(left < -w/2+3+pad || end>w/2-3-pad || baseline < -h/2+14+pad || baseline>h/2-5-pad)return false
      if(placed.some(p=>Math.abs(p.baseline-baseline)<16+pad && left<p.end+4+pad && end>p.left-4-pad))return false
      if(priority<6 && icons.some(p=>Math.abs(p.y-baseline+5)<7+p.r+pad &&
        left<p.x+p.r+pad && end>p.x-p.r-pad))return false
      placed.push({...c,right,row,left,end,baseline})
      return true
    }
    if(previous)return fits(previous.right,previous.row)
    for(const row of rows){
      if(priority<3 && Math.abs(row)>1)break
      if(fits(true,row)||fits(false,row))return true
    }
    return false
  }

  for(let i=0;i<captions.length && placed.length<110;){
    const priority=captions[i].priority
    const pending:Caption[]=[]
    do {
      const c=captions[i++]
      const old=slots.get(c.key)
      if(!old || !place(c,old))pending.push(c)
    } while(i<captions.length && captions[i].priority===priority && placed.length<110)
    for(const c of pending){
      if(placed.length>=110)break
      place(c)
    }
  }
  slots.clear()
  for(const {key,row,right} of placed)slots.set(key,{row,right})
  return placed
}
