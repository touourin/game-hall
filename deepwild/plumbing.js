// Pipes occupy their own layer. A key is a cell index, its value is the
// direction to the next cell during the last successful transfer, or zero.
// pipeFlow and pipeTemp describe the last passing parcel, not stored liquid.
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
 const states={paused:'手动停泵',unlinked:'待接出水口',full:'出口已满',empty:'附近无液体',power:'需要煤或电',
  nomatch:'未找到指定液体',unmatched:'无匹配出水口',waiting:'等待输送'};
 function status(o){
  if(o.overheated)return '过热停机';
  if(o.state==='power'&&o.electric&&!o.coalMode)return '等待供电';
  if(o.state==='flow')return '输送中 · '+names[o.liquid||'water'];
  return states[o.state]||(o.kind==='outlet'?'等待水泵':'待接出水口')
 }
 // A dedicated outlet reserves its liquid even while full. Other liquids
 // can still travel down automatic branches of the same pipe.
 function selectTransfer(w,b,start,ends,outputs){
  const branches=new Map();
  for(const i of ends){
   const key=mode(outputs.get(i));
   if(!branches.has(key))branches.set(key,[]);
   if(w.water[i]<8)branches.get(key).push(i)
  }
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
    const list=branches.get(key)??branches.get('auto');
    if(!list){if(state!=='full')state='unmatched';continue}
    if(!list.length){state='full';continue}
    const turn='turn'+key,index=(b[turn]??b.sent??0)%list.length;
    return {source,key,target:list[index],turn,next:(index+1)%list.length}
   }
  }
  return {state}
 }
 // The power preview runs this same search without transferring liquid or
 // advancing the pump. Debit energy only when the selected transfer succeeds.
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
  if(!pumps.length&&!w.pipes&&!w.pipeFlow)return;
  w.pipeFlow={};
  if(w.temp)w.pipeTemp={};
  for(const key in pipes)pipes[key]=0;
  for(const b of pumps){
   const start=b.y*W+b.x;
   if(b.overheated){b.state='paused';continue}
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
   if(ends.every(i=>w.water[i]>=8)){b.state='full';continue}
   const {source,key,target,turn,next,state}=selectTransfer(w,b,start,ends,outputs);
   if(state){b.state=state;continue}
   if(grid.check){grid.check.add(start);continue}
   const wired=grid.paid&&b.electric&&!b.coalMode;
   if(wired&&!grid.paid.has(b)){b.state='power';continue}
   const duration=wired?0:1/6,coal=Math.min(duration,Math.max(0,b.fuel||0)),power=duration-coal;
   if(grid.power+1e-9<power){b.state='power';continue}
   const route=w.temp&&Thermal.lineRoute(pipes,prev,start,target);
   if(!Liquid.transfer(w,source,target,1,key,route)){b.state='empty';continue}
   grid.power=Math.max(0,grid.power-power);b.fuel=Math.max(0,(b.fuel||0)-coal);
   if(b.fuel<1e-8)b.fuel=0;
   const out=outputs.get(target);
   b[turn]=next;
   b.liquid=out.liquid=key;
   b.sent=(b.sent||0)+1;out.sent=(out.sent||0)+1;
   b.active=out.active=true;b.state=out.state='flow';
   for(let j=target;prev.get(j)!==start;j=prev.get(j)){
    const i=prev.get(j);pipes[i]=j-i;w.pipeFlow[i]=key
   }
  }
 }
 return {bundle,port,has,path,step,valid,status,names,mode,allowed}
})();
