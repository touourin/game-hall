// Pipes occupy their own layer. A key is a cell index, its value is the
// direction to the next cell during the last successful transfer, or zero.
// pipeContents owns the stored drops. Resetting the arrows never drains a pipe.
const Plumbing=(()=>{
 'use strict';
 const bundle=8,names={auto:'自动'};
 for(const key of Liquid.keys)names[key]=Liquid.types[key].name;
 const mode=o=>o.mode||'auto';
 const allowed=value=>typeof value==='string'&&Object.hasOwn(names,value);
 const port=o=>o?.kind==='pump'||o?.kind==='outlet';
 const has=(w,x,y)=>w.pipes?.[y*w.w+x]!==undefined;
 const counter=n=>n===undefined||Number.isSafeInteger(n)&&n>=0;
 function validPort(w,o){
  const {x,y}=o;
  if(!Number.isInteger(x)||x<=0||x>=w.w-1||!Number.isInteger(y)||y<2||y>=w.h-1)return false;
  if(w.tiles[y*w.w+x]||has(w,x,y))return false;
  if(o.kind==='pump'&&(!Number.isFinite(o.fuel)||o.fuel<0))return false;
  if(o.mode!==undefined&&!allowed(o.mode))return false;
  if(o.liquid!==undefined&&!Liquid.keys.includes(o.liquid))return false;
  if(o.closed!==undefined&&typeof o.closed!=='boolean')return false;
  return counter(o.sent)&&Liquid.keys.every(k=>counter(o['turn'+k]))
 }
 function valid(w,buildings=[]){
  if(!Thermal.validLines(w,'pipe'))return false;
  if(!Array.isArray(buildings)||buildings.some(o=>port(o)&&!validPort(w,o)))return false;
  if(w.pipeFlow!==undefined){
   if(!w.pipeFlow||typeof w.pipeFlow!=='object'||Array.isArray(w.pipeFlow))return false;
   for(const [key,value] of Object.entries(w.pipeFlow)){
    if(!w.pipes?.[key]||!Object.hasOwn(w.pipes,key)||!Liquid.keys.includes(value))return false
   }
  }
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
 const states={blocked:'管内堵塞 · 按 Q 查温度',paused:'手动停泵',unlinked:'待接出水口',full:'出口已满',empty:'附近无液体',power:'需要煤或电',
  nomatch:'未找到指定液体',unmatched:'无匹配出水口',waiting:'等待输送',draining:'输送管内余液'};
 function status(o){
  if(o.overheated)return '过热停机';
  if(o.state==='power'&&o.electric&&!o.coalMode)return '等待供电';
  if(o.state==='flow')return '输送中 · '+names[o.liquid||'water'];
  return states[o.state]||(o.kind==='outlet'?'等待水泵':'待接出水口')
 }
 // A dedicated outlet reserves its liquid even while full. Other liquids
 // can still travel down automatic branches of the same pipe.
 function routes(w,start,outputs,moved){
  const W=w.w,prev=new Map([[start,-1]]),q=[start],ends=[],plugs=[];
  // Exhaust all clear routes first. A dedicated outlet behind a plug
  // still reserves its liquid even when another branch can accept it.
  const reserved=new Set();
  for(let h=0;h<q.length;h++){
   const i=q[h];
   for(const j of [i+1,i-1,i+W,i-W]){
    if(prev.has(j)||w.tiles[j]!==0||Math.abs(i%W-j%W)>1)continue;
    if(outputs.has(j))ends.push(j);
    else if(w.pipes?.[j]!==undefined){
     if(w.pipeContents?.[j]?.phase||moved.has(j))plugs.push(j);
     else q.push(j)
    }else continue;
    prev.set(j,i)
   }
  }
  for(let h=0;h<plugs.length;h++){
   const i=plugs[h];
   for(const j of [i+1,i-1,i+W,i-W]){
    if(prev.has(j))continue;
    if(outputs.has(j))reserved.add(mode(outputs.get(j)));
    else if(w.pipes?.[j]!==undefined)plugs.push(j);
    else continue;
    prev.set(j,i)
   }
  }
  return {prev,ends,reserved}
 }
 function outlets(w,ends,outputs,reserved){
  const branches=new Map();
  for(const i of ends){
   const key=mode(outputs.get(i));
   if(!branches.has(key))branches.set(key,[]);
   if(w.water[i]<Liquid.capacity)branches.get(key).push(i)
  }
  // A missing branch has no matching outlet. An empty branch is full.
  // Reserve blocked branches as null so they never fall back to auto.
  for(const key of reserved)if(!branches.has(key))branches.set(key,null);
  return key=>branches.get(branches.has(key)?key:'auto')
 }
 function selectTransfer(w,b,start,branches,outputs){
  // Rotate through a mixed intake after each successful stroke. Pumps
  // drawing from a single substance can skip all other keys.
  const requested=mode(b),keys=requested==='auto'?Liquid.keys:[requested];
  const offset=(keys.indexOf(b.liquid)+1)%keys.length;
  let state='empty';
  for(const source of sources(w,start)){
   if(outputs.has(source))continue;
   if(state==='empty')state='nomatch';
   for(let k=0;k<keys.length;k++){
    const key=keys[(k+offset)%keys.length];
    if(!Liquid.amount(w,source,key))continue;
    const list=branches(key);
    if(list===null){state='blocked';continue}
    if(list===undefined){if(state==='nomatch')state='unmatched';continue}
    if(!list.length){state='full';continue}
    const turn='turn'+key,index=(b[turn]??b.sent??0)%list.length;
    return {source,key,target:list[index],turn,next:(index+1)%list.length}
   }
  }
  return {state}
 }
 // Walk back from open outlets. Downstream moves reserve space first,
 // so a shared segment can move once, and only along a compatible branch.
 // This plan is also used by the circuit preview and has no side effects.
 function plan(w,b,start,outputs,{ends,prev,reserved}){
  const branches=outlets(w,ends,outputs,reserved);
  const intake=selectTransfer(w,b,start,branches,outputs);
  const drops=w.pipeContents||{},moves=[],leaving=new Set();
  const offset=(b.sent||0)%ends.length;
  for(let n=0;n<ends.length;n++){
   const end=ends[(n+offset)%ends.length];
   if(w.water[end]>=Liquid.capacity)continue;
   let next=end,after;
   for(let i=prev.get(end);i!==start;i=prev.get(i)){
    if(leaving.has(i))break;
    const p=drops[i];
    if(p){
     if(!branches(p.key)?.includes(end))break;
     moves.push({i,next,after,p});
     leaving.add(i)
    }
    after=next;next=i
   }
  }
  if(!intake.state){
   const route=Thermal.lineRoute(w.pipes,prev,start,intake.target);
   const entry=route[0];
   if(entry===undefined||!drops[entry]||leaving.has(entry))return {moves,intake,route};
   intake.state='blocked'
  }
  return moves.length?{moves}:{state:intake.state}
 }
 function delivered(out,key){
  out.active=true;out.state='flow';out.liquid=key;
  out.sent=(out.sent||0)+1
 }
 function advance(w,b,outputs,moved,order){
  const drops=w.temp?(w.pipeContents??={}):null;
  const {moves,intake,route}=order;
  for(const {i,next,after,p} of moves){
   delete drops[i];
   if(outputs.has(next)){
    Thermal.mixLiquid(w,next,p.t,1,p.key);
    Liquid.change(w,next,p.key,1);
    delivered(outputs.get(next),p.key)
   }else{
    drops[next]=p;moved.add(next);
    // Mark arrivals too. The leading drop of a partly filled line is
    // moving even if no liquid left this segment during the stroke.
    w.pipes[next]=after-next;w.pipeFlow[next]=p.key
   }
   w.pipes[i]=next-i;w.pipeFlow[i]=p.key
  }
  if(!intake)return;
  const {source,key,target,turn,next}=intake;
  b[turn]=next;b.liquid=key;b.sent=(b.sent||0)+1;
  // A directly adjacent outlet has no segment to store a drop. Older
  // non-thermal worlds also have no parcel temperatures.
  if(!route.length||!w.temp){
   Liquid.transfer(w,source,target,1,key);
   delivered(outputs.get(target),key)
  }else{
   const entry=route[0];
   drops[entry]={key,t:w.temp[source]};
   Liquid.change(w,source,key,-1);moved.add(entry)
  }
  for(let n=0;n<route.length;n++){
   const i=route[n];
   w.pipes[i]=(route[n+1]??target)-i;w.pipeFlow[i]=key;
   if(w.temp)break
  }
 }
 // The power preview runs this same search without transferring liquid or
 // advancing the pump. Debit energy only when the selected transfer succeeds.
 function step(w,buildings,grid){
  const W=w.w,pipes=w.pipes||{},pumps=[],outputs=new Map();
  for(const original of buildings){
   if(!port(original))continue;
   const b=grid.check?{...original}:original;
   b.active=false;
   if(b.kind==='pump')pumps.push(b);
   else {
    outputs.set(b.y*W+b.x,b);
    b.state=w.water[b.y*W+b.x]>=Liquid.capacity?'full':'waiting'
   }
  }
  if(!pumps.length&&!w.pipes&&!w.pipeFlow)return;
  if(!grid.check){
   w.pipeFlow={};
   delete w.pipeTemp;
   for(const key in pipes)pipes[key]=0
  }
  const moved=new Set();
  for(const b of pumps){
   const start=b.y*W+b.x;
   if(b.overheated){b.state='paused';continue}
   if(b.closed){b.state='paused';continue}
   if(!outputs.size){b.state='unlinked';continue}
   const net=routes(w,start,outputs,moved);
   if(!net.ends.length){b.state=net.reserved.size?'blocked':'unlinked';continue}
   if(net.ends.every(i=>w.water[i]>=Liquid.capacity)){b.state='full';continue}
   const order=plan(w,b,start,outputs,net);
   if(order.state){b.state=order.state;continue}
   if(grid.check){grid.check.add(start);continue}
   const wired=grid.paid&&b.electric&&!b.coalMode;
   if(wired&&!grid.paid.has(b)){b.state='power';continue}
   const duration=wired?0:1/6,coal=Math.min(duration,Math.max(0,b.fuel||0)),power=duration-coal;
   if(grid.power+1e-9<power){b.state='power';continue}
   advance(w,b,outputs,moved,order);
   grid.power=Math.max(0,grid.power-power);b.fuel=Math.max(0,(b.fuel||0)-coal);
   if(b.fuel<1e-8)b.fuel=0;
   b.active=true;b.state=order.intake?'flow':'draining'
  }
 }
 return {bundle,port,has,path,step,valid,status,names,mode,allowed}
})();
