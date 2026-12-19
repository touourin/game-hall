// Heat pipes share the electrical clock (6 Hz), but never carry gas or water.
// Temperatures are in hundredths of a degree. A unit of thermal capacity
// needs 1 J per hundredth, so a 3 kW compressor adds 500 J per tick.
const Heat=window.Heat=(()=>{
 'use strict';
 const {min,floor,round,abs}=Math;
 const bundle=8,collectorLimit=6000,compressorLimit=2400;
 const index=(w,b)=>b.y*w.w+b.x;
 const hasPipe=(w,x,y)=>w.heatPipes?.[y*w.w+x]===1;
 const isHeatTool=k=>['heatpipe','unheatpipe','collector','radiator'].includes(k);
 const source=b=>b.kind==='collector'||b.kind==='cooler';
 const device=b=>!!b&&(source(b)||b.kind==='radiator');
 const states={pipe:'底座未铺热管',missing:'未接通散热器',blocked:'排热受阻',cold:'邻格热源不足',
  waiting:'等待热源',idle:'已达设定温度',ready:'热管已接通',flow:'输热中'};
 function status(w,b){
  if(b.overheated)return '过热停机';
  if(!hasPipe(w,b.x,b.y))return states.pipe;
  return states[b.heatState]||'等待检测'
 }
 function invalidate(w){delete w.heatFlow}
 function valid(w,buildings=[]){
  if(w.heatStock!==undefined&&(!Number.isSafeInteger(w.heatStock)||w.heatStock<0))return false;
  const W=w.w;
  for(const map of [w.heatPipes,w.heatFlow]){
   if(map===undefined)continue;
   if(!map||typeof map!=='object'||Array.isArray(map))return false;
   for(const [key,v] of Object.entries(map)){
    const i=Number(key);
    if(!Number.isInteger(i)||String(i)!==key||i<2*W||i>=(w.h-1)*W||i%W<1||i%W>=W-1||
     ![0,9].includes(w.tiles[i])||w.heatPipes?.[i]!==1)return false;
    if(map===w.heatFlow&&(![1,-1,W,-W].includes(v)||w.heatPipes[i+v]!==1))return false
   }
  }
  return buildings.every(b=>
   (b.heatRate===undefined||device(b)&&Number.isFinite(b.heatRate)&&b.heatRate>=0&&b.heatRate<1e6)&&
   (b.heatCarry===undefined||b.kind==='radiator'&&Number.isInteger(b.heatCarry)&&b.heatCarry>=0&&b.heatCarry<=Liquid.maxSinkMass)&&
   (b.heatState===undefined||device(b)&&Object.hasOwn(states,b.heatState))&&
   (b.steamState===undefined||b.kind==='turbine'&&['running','cold','empty','idle','blocked'].includes(b.steamState)))
 }
 function around(w,i){
  const W=w.w;
  return [i-W,i-1,i+1,i+W].filter(j=>j>=0&&j<w.tiles.length&&abs(i%W-j%W)<=1)
 }
 // Record the shortest path to each sink. Branches, loops and multiple
 // consumers cannot multiply a packet. The next sink can take over if full.
 function trace(w,start,sinks){
  const queue=[start],prev=new Map([[start,null]]),outputs=[];
  for(let n=0;n<queue.length;n++){
   const i=queue[n];
   if(sinks.has(i))outputs.push(sinks.get(i));
   for(const j of around(w,i)){
    if(!w.heatPipes[j]||prev.has(j))continue;
    prev.set(j,i);queue.push(j)
   }
  }
  return {prev,outputs}
 }
 function hottest(w,b){
  let hot=-1;
  for(const i of around(w,index(w,b))){
   if(!Liquid.hot(w,i)&&(!w.tiles[i]||[9,11].includes(w.tiles[i])))continue;
   if(w.temp[i]>=12000&&(hot<0||w.temp[i]>w.temp[hot]))hot=i
  }
  return hot
 }
 // A submerged coil heats its own pool. A dry coil beside a pool favours
 // the water, otherwise it warms only directly exposed air. No wall bypass.
 function receivers(w,sink,ceiling){
  const i=index(w,sink),cells=[i,...around(w,i)].filter(j=>!w.tiles[j]&&!Liquid.hot(w,j));
  const water=cells.filter(j=>w.water[j]);
  const surface=water.length?water:cells.filter(j=>w.gas[j]);
  return surface.filter(j=>w.temp[j]<ceiling).map(j=>({
   i:j,cap:Thermal.capacity(w,j),room:ceiling-w.temp[j]
  }))
 }
 function outlet(w,b,route){
  const cooling=b.kind==='cooler',hot=cooling?-1:hottest(w,b);
  if(!cooling&&hot<0){b.heatState='cold';return}
  if(cooling&&!Thermal.demand(w,b)){b.heatState='idle';return}
  const work=cooling?round(Power.demand(b)*1000/6):0;
  // A passive collector cannot heat the receiving side above the donor.
  const donor=cooling?0:Thermal.capacity(w,hot);
  for(const sink of route.outputs){
   const ceiling=cooling?25000:min(42000,w.temp[hot]-1);
   let cells=receivers(w,sink,ceiling);
   if(!cells.length)continue;
   if(donor){
    // Even if several cells share a coil, none may heat past the donor's
    // final temperature. Find the smallest drop that bounds the transfer.
    let low=0,high=floor(collectorLimit/donor);
    while(low<high){
     const drop=(low+high)>>1,limit=w.temp[hot]-drop;
     const space=cells.reduce((n,c)=>n+c.cap*Math.max(0,min(c.room,limit-w.temp[c.i])),0);
     if(space>drop*donor)low=drop+1;else high=drop
    }
    for(const c of cells)c.room=min(c.room,w.temp[hot]-low-w.temp[c.i]);
    cells=cells.filter(c=>c.room>0)
   }
   const room=cells.reduce((n,c)=>n+c.room*c.cap,0)-(sink.heatCarry||0);
   if(room>=work+(donor||9))return {sink,cells,room,work,hot}
  }
  b.heatState='blocked'
 }
 function prepare(w,buildings){
  const routes=new Map(),sinks=new Map();
  if(!buildings.some(device))return routes;
  for(const b of buildings)if(b.kind==='radiator'&&!b.overheated){
   if(hasPipe(w,b.x,b.y)){
    sinks.set(index(w,b),b);b.heatState='waiting'
   }else b.heatState='pipe'
  }
  for(const b of buildings)if(source(b)&&!b.overheated){
   if(!hasPipe(w,b.x,b.y)){b.heatState='pipe';continue}
   const route=trace(w,index(w,b),sinks);
   if(!route.outputs.length){b.heatState='missing';continue}
   for(const sink of route.outputs)sink.heatState='ready';
   if(!outlet(w,b,route))continue;
   b.heatState='ready';routes.set(b,route)
  }
  return routes
 }
 function extract(w,b,hot,room){
  if(hot<0)return Thermal.extract(w,b,min(room,compressorLimit));
  const cap=Thermal.capacity(w,hot);
  const drop=min(w.temp[hot]-11999,floor(min(room,collectorLimit)/cap));
  w.temp[hot]-=drop;
  return drop*cap
 }
 // Fractional degrees that cannot yet be represented in the recipient
 // stay in the radiator. Splitting and reloading a line preserves this heat.
 function release(w,sink,cells,joules){
  let left=joules+(sink.heatCarry||0);
  cells.sort((a,b)=>a.room-b.room);
  let total=cells.reduce((n,c)=>n+c.cap,0);
  for(const c of cells){
   const rise=min(c.room,floor(left/total));
   w.temp[c.i]+=rise;
   left-=rise*c.cap;total-=c.cap
  }
  sink.heatCarry=left
 }
 function run(w,buildings,routes,paid){
  if(w.heatFlow)invalidate(w);
  for(const b of buildings)if(device(b)){b.active=false;b.heatRate=0}
  for(const [b,route] of routes){
   if(b.kind==='cooler'&&!paid.has(b))continue;
   // Recheck after earlier units shared the same room or discharge coil.
   const out=outlet(w,b,route);
   if(!out)continue;
   const {sink,cells,room,work,hot}=out;
   const removed=extract(w,b,hot,room-work);
   if(!removed)continue;
   const joules=removed+work;
   release(w,sink,cells,joules);
   b.active=sink.active=true;
   b.heatState=sink.heatState='flow';
   b.heatRate=joules*6/1000;sink.heatRate+=b.heatRate;
   const flow=w.heatFlow??={};
   for(let i=index(w,sink);route.prev.get(i)!==null;){
    const j=route.prev.get(i);flow[j]=i-j;i=j
   }
  }
 }
 return {bundle,device,hasPipe,isHeatTool,status,invalidate,valid,prepare,run}
})();
