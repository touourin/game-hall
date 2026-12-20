// Gas quantities use the atmosphere's integer units. Each real duct stores
// one parcel. Pumps meter intake, filters meter crossings, outlets meter delivery.
const Ducts=(()=>{
 'use strict';
 const {species}=Gas,bundle=8,outletLimit=100,capacity=12;
 const names={auto:'默认',rest:'余气'},colors=[];
 for(const key of species){
  const type=Gas.types[key==='oxygen'?'air':key];
  names[key]=key==='oxygen'?'氧气':type.name;
  colors.push(type.color)
 }
 const kinds=['gaspump','gasfilter','gasout'];
 const port=o=>kinds.includes(o?.kind);
 const has=(w,x,y)=>w.ducts?.[y*w.w+x]!==undefined;
 const mode=o=>o.mode||(o.kind==='gasfilter'?'oxygen':'auto');
 const allowed=(k,v)=>k==='gasfilter'?species.includes(v):k==='gasout'&&Object.hasOwn(names,v);
 const states={paused:'手动停泵',empty:'附近无气体',flow:'输气中',full:'出口满压',unlinked:'管路未接通',
  power:'需要煤或电',waiting:'等待供气',flooded:'设备受淹',nofilter:'需串联过滤器',nomatch:'没有匹配气体',
  blocked:'气管堵塞',draining:'输送管内余气',busy:'共用气管占用中'};
 function status(o){
  if(o.overheated)return '过热停机';
  if(o.state==='power'&&o.electric&&!o.coalMode)return '等待供电';
  return o.outdoors&&o.active?'露天排放':states[o.state]||(o.closed?'手动停泵':'等待供气')
 }
 const counter=n=>n===undefined||Number.isSafeInteger(n)&&n>=0;
 function valid(w,buildings=[]){
  if(!Thermal.validLines(w,'duct'))return false;
  if(w.ducts!==undefined){
   if(!w.ducts||typeof w.ducts!=='object'||Array.isArray(w.ducts))return false;
   for(const [key,dir] of Object.entries(w.ducts)){
    const i=Number(key),x=i%w.w;
    if(String(i)!==key||!Number.isInteger(i)||i<2*w.w||i>=w.w*(w.h-1)||x<1||x>=w.w-1||
      ![0,9].includes(w.tiles[i])||![0,1,-1,w.w,-w.w].includes(dir))return false
   }
  }
  return buildings.every(o=>!port(o)||(
    Number.isInteger(o.x)&&o.x>0&&o.x<w.w-1&&Number.isInteger(o.y)&&o.y>=2&&o.y<w.h-1&&
    !w.tiles[o.y*w.w+o.x]&&!has(w,o.x,o.y)&&(o.kind!=='gaspump'||Number.isFinite(o.fuel)&&o.fuel>=0)&&
    species.every(k=>counter(o['turn'+k])&&counter(o['released'+k]))&&
    (o.mode===undefined||typeof o.mode==='string'&&allowed(o.kind,o.mode))&&(o.closed===undefined||typeof o.closed==='boolean')&&
    counter(o.sent)))
 }
 function color(v){
  let single;
  for(let k=0;k<species.length;k++)if(Gas.amount(v,k)){
   if(single)return '#d4c4ff';
   single=colors[k]
  }
  return single||'#9bb3c2'
 }
 function open(w,i){return !w.tiles[i]&&w.water[i]<5}
 // Each filter is a junction. A branch installed before the filter carries
 // the raw mixture. An outlet is always a terminal, never a transit cell.
 function network(w,start,ports,used){
  const W=w.w,prev=new Map([[start,-1]]),q=[{i:start,filter:null}],ends=[];
  // Search clear paths first. Keep blocked and flooded outlets in the
  // filter map so reserved gases cannot escape via a residual outlet.
  const plugs=[];
  let flooded=false;
  for(let h=0;h<q.length||plugs.length;h++){
   if(h===q.length){for(const node of plugs)q.push(node);plugs.length=0}
   const {i,filter,blocked}=q[h];
   for(const j of [i+1,i-1,i+W,i-W]){
    if(prev.has(j)||j<0||j>=w.gas.length||Math.abs(j%W-i%W)>1)continue;
    const o=ports.get(j);
    if(o){
     if(o.kind==='gaspump'||o.overheated)continue;
     prev.set(j,i);
     const wet=!open(w,j);
     if(wet)flooded=true;
     if(o.kind==='gasfilter'){
      if(!wet)q.push({i:j,filter:o,blocked})
     }else ends.push({i:j,out:o,filter,blocked:wet?'flooded':blocked})
    }else if(w.ducts?.[j]!==undefined&&(!w.tiles[j]||w.tiles[j]===9)){
     prev.set(j,i);
     const stop=w.ductContents?.[j]?.phase?'blocked':used.has(j)?'busy':null;
     if(!blocked&&stop)plugs.push({i:j,filter,blocked:stop});
     else q.push({i:j,filter,blocked})
    }
   }
  }
  return {prev,ends,flooded}
 }
 function intake(w,start,ports){
  const W=w.w,cells=[start];
  for(let layer=0,h=0;layer<3;layer++){
   const n=cells.length;
   for(;h<n;h++){
    let i=cells[h];
    for(let j of [i+W,i-1,i+1,i-W]){
     if(j>=0&&j<w.gas.length&&Math.abs(j%W-i%W)<=1&&open(w,j)&&!cells.includes(j))cells.push(j)
    }
   }
  }
  return cells.filter(i=>Gas.volume(w.gas[i])>0&&ports.get(i)?.kind!=='gasout')
 }
 function record(o,v){
  o.state='flow';o.active=true;
  o.sent=(o.sent||0)+Gas.volume(v);
  o.flow=Gas.combine(o.flow,v)
 }
 // Store a bit mask of accepted species per outlet. Residual branches
 // exclude all dedicated gases, even when those branches are at capacity.
 function assignOutlets(ends){
  const targets=new Map(),all=(1<<species.length)-1;
  for(const end of ends){
   const {out,filter}=end,m=mode(out);
   if(!filter&&m!=='auto'){
    if(!out.active&&!end.blocked)out.state='nofilter';
    continue
   }
   const key=filter&&m==='auto'?mode(filter):m;
   if(key==='rest')continue;
   end.mask=key==='auto'?all:1<<species.indexOf(key);
   if(filter)targets.set(filter,(targets.get(filter)||0)|end.mask)
  }
  for(const end of ends)if(end.filter&&mode(end.out)==='rest'){
   const reserved=(targets.get(end.filter)||0)|(1<<species.indexOf(mode(end.filter)));
   end.mask=all&~reserved
  }
 }
 // Process the search tree in reverse, freeing space before upstream
 // parcels arrive. A filter has no storage, so a stroke can cross it.
 function stages(w,start,prev,ends){
  const table=new Map();
  function connect(i,to,end){
   if(!table.has(i))table.set(i,species.map(()=>[]));
   const choices=table.get(i),leg={to,end};
   for(let k=0;k<choices.length;k++)if(end.mask&(1<<k))choices[k].push(leg)
  }
  for(const end of ends){
   if(!end.mask||end.blocked)continue;
   let to=end.i;
   // Worlds without a temperature field have no thermal storage.
   if(w.temp){
    const route=Thermal.lineRoute(w.ducts,prev,start,to);
    for(let h=route.length-1;h>=0;h--){
     const i=route[h];
     if(w.ductContents?.[i])connect(i,to,end);
     to=i
    }
   }
   connect(start,to,end)
  }
  return table
 }
 function room(w,{to,end}){
  const free=end.out.outdoors?capacity:outletLimit-Gas.volume(w.gas[end.i]);
  return to===end.i?free:Math.min(free,capacity-Gas.volume(w.ductContents?.[to]?.gas||0))
 }
 // Sample mixtures proportionally and rotate among equivalent exits.
 // Reserve capacity before committing so two components cannot overfill
 // the same segment or room during one stroke.
 function sample(w,b,choices,v,budget,available){
  const weight=available.slice(),balance=Array(species.length).fill(0);
  const sum=available.reduce((a,n)=>a+n,0),arrivals=new Map();
  let left=sum;
  while(budget&&left){
   let k=-1;
   for(let m=0;m<species.length;m++)if(available[m]){
    balance[m]+=weight[m];
    if(k<0||balance[m]>balance[k])k=m
   }
   balance[k]-=sum;
   const list=choices[k],cursor='turn'+species[k],offset=(b[cursor]||0)%list.length;
   let picked=false;
   for(let h=0;h<list.length;h++){
    const index=(offset+h)%list.length,leg=list[index],to=leg.to;
    const filling=arrivals.get(to)||0;
    if(Gas.volume(filling)>=room(w,leg))continue;
    arrivals.set(to,Gas.add(filling,k,1));
    if(list.length>1&&list.some(c=>c.to!==to))b[cursor]=(index+1)%list.length;
    v=Gas.add(v,k,-1);available[k]--;budget--;left--;picked=true;break
   }
   if(!picked){left-=available[k];available[k]=0}
  }
  return {arrivals,rest:v}
 }
 function deliver(w,net,from,to,v,t){
  const {ports,prev,used}=net,n=Gas.volume(v),out=ports.get(to);
  if(!out){
   const contents=w.ductContents??={},old=contents[to]?.gas||0,size=Gas.volume(old);
   const temp=size?(contents[to].t*size+t*n)/(size+n):t;
   contents[to]={gas:Gas.combine(old,v),t:temp};
   used.add(to);
   // At an elbow prefer the direction of a parcel that just left.
   w.ducts[to]||=to-prev.get(to);
   w.ductFlow[to]=contents[to].gas
  }else{
   if(out.outdoors){
    for(let k=0;k<species.length;k++){
     const count=Gas.amount(v,k),key='released'+species[k];
     if(count)out[key]=(out[key]||0)+count
    }
   }else{
    if(w.temp)Thermal.mixGas(w,to,t,n);
    w.gas[to]=Gas.combine(w.gas[to],v)
   }
   record(out,v)
  }
  // Meter only devices the parcel actually crosses during this step.
  for(let j=to;j!==from;j=prev.get(j)){
   const i=prev.get(j),o=ports.get(i);
   if(o)record(o,v);
   else{
    used.add(i);
    w.ducts[i]=j-i;
    w.ductFlow[i]=Gas.combine(w.ductFlow[i]||0,v)
   }
  }
 }
 function pump(w,b,ports,grid,used){
  if(b.closed){b.state='paused';return}
  const start=b.y*w.w+b.x;
  const {prev,ends,flooded}=network(w,start,ports,used);
  if(!ends.length){b.state=flooded?'flooded':'unlinked';return}
  assignOutlets(ends);
  const table=stages(w,start,prev,ends),blocked=ends.find(e=>e.blocked&&e.mask)?.blocked;
  if(!table.size){b.state=blocked||(flooded?'flooded':'nofilter');return}
  const wired=grid?.paid&&b.electric&&!b.coalMode,duration=wired||grid?.check?0:1/6;
  const coal=Math.min(duration,Math.max(0,b.fuel||0)),power=duration-coal;
  const powered=wired?grid.paid.has(b):(grid?.power||0)+1e-9>=power;
  const net={ports,prev,used};
  let full=false,hasGas=false,moved=false;
  for(const i of Array.from(prev.keys()).reverse()){
   const choices=table.get(i);
   if(!choices)continue;
   const source=i===start,packet=source?null:w.ductContents[i];
   let remaining=capacity;
   for(const cell of source?intake(w,start,ports):[i]){
    if(!remaining)break;
    hasGas=true;
    const v=source?w.gas[cell]:packet.gas;
    const available=choices.map((list,k)=>{
     const n=Gas.amount(v,k);
     if(!n||!list.length)return 0;
     if(list.some(leg=>room(w,leg)>0))return n;
     full=true;return 0
    });
    if(!available.some(Boolean))continue;
    if(grid?.check){grid.check.add(start);return}
    if(!powered){b.state='power';return}
    const {arrivals,rest}=sample(w,b,choices,v,remaining,available);
    if(source)w.gas[cell]=rest;
    else if(Gas.volume(rest))packet.gas=rest;
    else delete w.ductContents[i];
    for(const [to,gas] of arrivals){
     deliver(w,net,i,to,gas,source?w.temp?.[cell]:packet.t);
     remaining-=Gas.volume(gas);moved=true
    }
   }
  }
  if(!moved){b.state=full?'full':blocked||(hasGas?'nomatch':'empty');return}
  if(!b.active){b.active=true;b.state='draining'}
  b.fuel=Math.max(0,(b.fuel||0)-coal);if(b.fuel<1e-8)b.fuel=0;
  if(power>0)grid.power=Math.max(0,grid.power-power)
 }
 function step(w,buildings,grid){
  const ports=new Map(),pumps=[];
  for(const original of buildings)if(port(original)){
   const b=grid?.check?{...original}:original;
   const i=b.y*w.w+b.x;
   ports.set(i,b);b.active=false;b.flow=0;
   if(b.kind==='gasout'){
    b.outdoors=b.y<w.surface?.[b.x];
    if(b.outdoors)for(let j=i-w.w;j>=0;j-=w.w)if(!open(w,j)){b.outdoors=false;break}
   }
   if(b.overheated)b.state='paused';
   else if(!open(w,i))b.state='flooded';
   else if(b.kind==='gaspump')pumps.push(b);
   else b.state=b.kind==='gasout'&&!b.outdoors&&Gas.volume(w.gas[i])>=outletLimit?'full':'waiting'
  }
  if(!ports.size&&!w.ducts)return;
  if(!grid?.check){
   for(const key in w.ducts)w.ducts[key]=0;
   w.ductFlow={};
   delete w.ductTemp
  }
  const used=new Set();
  for(const b of pumps)pump(w,b,ports,grid,used)
 }
 return {step,port,kinds,has,valid,mode,allowed,status,color,colors,species,names,bundle}
})();
