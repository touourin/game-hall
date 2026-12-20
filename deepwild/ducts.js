// Separate, sealed ventilation network. Transfers and counters use the same
// partial gas amounts as the atmosphere. No component stores hidden gas.
const Ducts=(()=>{
 'use strict';
 const {species}=Gas,bundle=8,outletLimit=100;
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
  power:'需要煤或电',waiting:'等待供气',flooded:'设备受淹',nofilter:'需串联过滤器',nomatch:'没有匹配气体'};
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
 function network(w,start,ports){
  const W=w.w,prev=new Map([[start,-1]]),q=[{i:start,filter:null}],ends=[];
  let blocked=false;
  for(let h=0;h<q.length;h++){
   const {i,filter}=q[h];
   for(const j of [i+1,i-1,i+W,i-W]){
    if(prev.has(j)||j<0||j>=w.gas.length||Math.abs(j%W-i%W)>1)continue;
    const o=ports.get(j);
    if(o){
     if(o.kind==='gaspump'||o.overheated)continue;
     if(!open(w,j)){blocked=true;continue}
     prev.set(j,i);
     if(o.kind==='gasfilter')q.push({i:j,filter:o});
     else ends.push({i:j,out:o,filter})
    }else if(w.ducts?.[j]!==undefined&&(!w.tiles[j]||w.tiles[j]===9)){
     prev.set(j,i);q.push({i:j,filter})
    }
   }
  }
  return {prev,ends,blocked}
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
 function pump(w,b,ports,grid){
  if(b.closed){b.state='paused';return}
  const start=b.y*w.w+b.x;
  const {prev,ends,blocked}=network(w,start,ports);
  if(!ends.length){b.state=blocked?'flooded':'unlinked';return}
  // A dedicated outlet cannot silently start receiving a raw mixture
  // after a filter is removed. Reserve its species even when it is full.
  const branches=species.map(()=>[]),targets=new Map();
  let linked=false;
  for(const end of ends){
   const {out,filter}=end,m=mode(out);
   if(!filter&&m!=='auto'){
    if(!out.active)out.state='nofilter';
    continue
   }
   linked=true;
   const key=filter&&m==='auto'?mode(filter):m;
   if(key==='rest')continue;
   const k=species.indexOf(key);
   if(k<0)for(const list of branches)list.push(end);
   else{
    targets.set(filter,(targets.get(filter)||0)|(1<<k));
    branches[k].push(end)
   }
  }
  for(const end of ends)if(end.filter&&mode(end.out)==='rest'){
   const reserved=(targets.get(end.filter)||0)|(1<<species.indexOf(mode(end.filter)));
   for(let k=0;k<species.length;k++)if(!(reserved&(1<<k)))branches[k].push(end)
  }
  if(!linked){b.state='nofilter';return}
  const cells=intake(w,start,ports);
  if(!cells.length){b.state='empty';return}
  const wired=grid?.paid&&b.electric&&!b.coalMode,duration=wired||grid?.check?0:1/6;
  const coal=Math.min(duration,Math.max(0,b.fuel||0)),power=duration-coal;
  if((grid?.power||0)+1e-9<power){b.state='power';return}
  const g=w.gas;
  // Atmospheric pressure may exceed 100. A pump cannot further compress a room.
  const arrivals=new Map();
  const canReceive=i=>ports.get(i).outdoors||Gas.volume(g[i])+Gas.volume(arrivals.get(i)||0)<outletLimit;
  let remaining=12,full=false;
  const sent=new Map();
  for(const i of cells){
   if(!remaining)break;
   // During one step, each component can be sent only up to its available
   // destination capacity. Recompute free space when components share a port.
   const available=branches.map((list,k)=>{
    const n=Gas.amount(g[i],k);
    if(!list.length||!n)return 0;
    if(!list.some(e=>canReceive(e.i))){full=true;return 0}
    return n
   });
   let total=available.reduce((sum,n)=>sum+n,0);
   if(!total)continue;
   if(grid?.check){grid.check.add(start);return}
   if(wired&&!grid.paid.has(b)){b.state='power';return}
   const weight=available.slice(),balance=Array(species.length).fill(0);
   const sum=total;
   while(remaining&&total){
    // Proportional sampling without replacement. Reduces the chance that
    // the last component of a mixture is consistently skipped by rounding.
    let k=-1;
    for(let m=0;m<species.length;m++)if(available[m]){
     balance[m]+=weight[m];
     if(k<0||balance[m]>balance[k])k=m
    }
    balance[k]-=sum;
    const list=branches[k];
    const cursor='turn'+species[k],offset=(b[cursor]||0)%list.length;
    let dest;
    for(let h=0;h<list.length;h++){
     const j=list[(offset+h)%list.length].i;
     if(canReceive(j)){dest=j;b[cursor]=(offset+h+1)%list.length;break}
    }
    if(dest===undefined){full=true;total-=available[k];available[k]=0;continue}
    g[i]=Gas.add(g[i],k,-1);
    arrivals.set(dest,Gas.add(arrivals.get(dest)||0,k,1));
    available[k]--;total--;remaining--;
   }
   // Only units from the same intake cell going to the same outlet share
   // a temperature and a route. Reserve space while sampling, then deliver.
   for(const [dest,v] of arrivals){
    const out=ports.get(dest);
    if(w.temp){
     const route=Thermal.lineRoute(w.ducts,prev,start,dest);
     Thermal.carryGas(w,i,dest,Gas.volume(v),route,out.outdoors)
    }
    if(out.outdoors){
     for(let k=0;k<species.length;k++){
      const n=Gas.amount(v,k),key='released'+species[k];
      if(n)out[key]=(out[key]||0)+n
     }
    }else g[dest]=Gas.combine(g[dest],v);
    sent.set(dest,Gas.combine(sent.get(dest)||0,v))
   }
   arrivals.clear()
  }
  if(!sent.size){b.state=full?'full':'nomatch';return}
  b.fuel=Math.max(0,(b.fuel||0)-coal);if(b.fuel<1e-8)b.fuel=0;
  if(power>0)grid.power=Math.max(0,grid.power-power);
  for(const [end,v] of sent){
   record(b,v);record(ports.get(end),v);
   for(let j=end;prev.get(j)!==start;j=prev.get(j)){
    const i=prev.get(j),o=ports.get(i);
    if(o)record(o,v);
    else{w.ducts[i]=j-i;w.ductFlow[i]=Gas.combine(w.ductFlow[i]||0,v)}
   }
  }
 }
 function step(w,buildings,grid){
  const ports=new Map(),pumps=[];
  for(const b of buildings)if(port(b)){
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
  for(const key in w.ducts)w.ducts[key]=0;
  w.ductFlow={};
  if(w.temp)w.ductTemp={};
  for(const b of pumps)pump(w,b,ports,grid)
 }
 return {step,port,kinds,has,valid,mode,allowed,status,color,colors,species,names,bundle}
})();
