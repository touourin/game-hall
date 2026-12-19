// Pipes occupy their own layer. A key is a cell index, its value is the
// direction to the next cell during the last successful transfer, or zero.
const Plumbing=(()=>{
 'use strict';
 const bundle=8;
 const port=o=>o?.kind==='pump'||o?.kind==='outlet';
 const has=(w,x,y)=>w.pipes?.[y*w.w+x]!==undefined;
 function valid(w){
  if(w.pipeStock!=null&&(!Number.isSafeInteger(w.pipeStock)||w.pipeStock<0))return false;
  if(w.pipes===undefined)return true;
  if(!w.pipes||typeof w.pipes!=='object'||Array.isArray(w.pipes))return false;
  return Object.entries(w.pipes).every(([key,dir])=>{
   const i=Number(key),x=i%w.w;
   return String(i)===key&&Number.isInteger(i)&&i>=w.w*2&&i<w.w*(w.h-1)&&x>0&&x<w.w-1&&
     w.tiles[i]===0&&[0,1,-1,w.w,-w.w].includes(dir)
  })
 }
 // The overlay and both game modes use the same deterministic path. Try
 // both elbows before looking for a short detour around existing rock.
 function path(w,seen,a,b,duct=false){
  const W=w.w, start=a.y*W+a.x,end=b.y*W+b.x;
  const inside=p=>p.x>=1&&p.x<W-1&&p.y>=2&&p.y<w.h-1;
  const open=i=>seen[i]&&(!w.tiles[i]||duct&&w.tiles[i]===9)&&i%W>0&&i%W<W-1&&i>=2*W&&i<W*(w.h-1);
  if(!inside(a)||!inside(b)||!open(start)||!open(end))return [];
  for(const across of [true,false]){
   const cells=[start];let i=start;
   for(const horiz of [across,!across]){
    const d=horiz?b.x-a.x:b.y-a.y,step=Math.sign(d)*(horiz?1:W);
    for(let n=0;n<Math.abs(d);n++){i+=step;cells.push(i)}
   }
   if(cells.every(open))return cells
  }
  const q=[start],from=new Map([[start,-1]]);
  const limit=Math.abs(b.x-a.x)+Math.abs(b.y-a.y)+8;
  for(let k=0;k<q.length;k++){
   const i=q[k];
   if(i===end){
    let r=[];
    for(let j=end;j!==-1;j=from.get(j))r.push(j);
    return r.length<=limit+1?r.reverse():[]
   }
   for(let j of [i+1,i-1,i-W,i+W]){
    if(from.has(j)||!open(j))continue;
    if(Math.abs(j%W-a.x)+Math.abs(Math.floor(j/W)-a.y)>limit)continue;
    from.set(j,i);q.push(j)
   }
  }
  return []
 }
 function sources(w,start){
  const W=w.w,q=[start],wet=[];
  for(let k=0,n=1,r=0;r<=5;r++,n=q.length)for(;k<n;k++){
   const i=q[k];
   if(w.water[i])wet.push(i);
   if(r===5)continue;
   for(let j of [i+W,i-1,i+1,i-W]){
    if(w.tiles[j]!==0||q.includes(j)||Math.abs(i%W-j%W)>1)continue;
    q.push(j)
   }
  }
  return wet
 }
 const states={paused:'手动停泵',unlinked:'待接出水口',full:'出口已满',empty:'附近无水',power:'需要煤或电',flow:'正在输水',waiting:'等待水泵'};
 function status(o){
  if(o.state==='power'&&o.electric&&!o.coalMode)return '等待供电';
  return states[o.state]||(o.kind==='outlet'?'等待水泵':'待接出水口')
 }
 // Only a complete route can move water. Reserve the receiving volume
 // before taking any water or energy. No intermediate tank is needed.
 function step(w,buildings,grid){
  const W=w.w,pipes=w.pipes||{},pumps=[],outputs=new Map();
  for(const b of buildings){
   if(!port(b))continue;
   b.active=false;
   if(b.kind==='pump')pumps.push(b);
   else {
    outputs.set(b.y*W+b.x,b);
    b.state=w.water[b.y*W+b.x]>=8?'full':'waiting'
   }
  }
  for(const key in pipes)pipes[key]=0;
  for(const b of pumps){
   const start=b.y*W+b.x;
   if(b.closed){b.state='paused';continue}
   if(!outputs.size){b.state='unlinked';continue}
   const q=[start],prev=new Map([[start,-1]]),ends=[];
   for(let k=0;k<q.length;k++){
    const i=q[k];
    for(const j of [i+1,i-1,i+W,i-W]){
     if(prev.has(j)||w.tiles[j]!==0||Math.abs(i%W-j%W)>1)continue;
     if(outputs.has(j))ends.push(j);
     else if(pipes[j]!==undefined)q.push(j);
     else continue;
     prev.set(j,i)
    }
   }
   if(!ends.length){b.state='unlinked';continue}
   const free=ends.filter(i=>w.water[i]<8);
   if(!free.length){b.state='full';continue}
   const source=sources(w,start).find(i=>!outputs.has(i));
   if(source===undefined){b.state='empty';continue}
   if(grid.check){grid.check.add(start);continue}
   const wired=grid.paid&&b.electric&&!b.coalMode;
   if(wired&&!grid.paid.has(b)){b.state='power';continue}
   const duration=wired?0:1/6,coal=Math.min(duration,Math.max(0,b.fuel||0)),power=duration-coal;
   if(grid.power+1e-9<power){b.state='power';continue}
   grid.power=Math.max(0,grid.power-power);b.fuel=Math.max(0,(b.fuel||0)-coal);
   if(b.fuel<1e-8)b.fuel=0;
   const target=free[(b.sent||0)%free.length],out=outputs.get(target);
   w.water[source]--;w.water[target]++;
   b.sent=(b.sent||0)+1;out.sent=(out.sent||0)+1;
   b.active=out.active=true;b.state=out.state='flow';
   for(let j=target;prev.get(j)!==start;j=prev.get(j))pipes[prev.get(j)]=j-prev.get(j)
  }
 }
 return {bundle,port,has,path,step,valid,status}
})();
