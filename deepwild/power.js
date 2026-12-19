// A conduit shares a tile with its device's foot. Only adjacent conduit
// tiles conduct. Storage and breaker latches survive splitting a circuit.
const Power=(()=>{
 'use strict';
 const watts={lamp:1,cooler:3,vent:2,scrubber:2,turret:2,pump:2,gaspump:2};
 const storage={mill:20,gasgen:20,turbine:20,battery:100};
 const bundle={wire:12,heavywire:4};
 const cable=k=>k==='wire'||k==='heavywire';
 const device=b=>!!b&&(Object.hasOwn(watts,b.kind)||Object.hasOwn(storage,b.kind));
 const pump=b=>b.kind==='pump'||b.kind==='gaspump';
 const has=(w,x,y)=>w.wires?.[y*w.w+x]||0;
 const rating=k=>k==='heavywire'?2:1;
 const index=(w,b)=>b.y*w.w+b.x;
 const wet=(w,b)=>b.kind!=='pump'&&w.water[index(w,b)]>=5;
 const electrical=b=>b.kind==='lamp'||b.kind==='cooler'||b.electric&&!b.coalMode;
 const demand=b=>b.kind==='cooler'&&Thermal.cryogen(b.target)?6:watts[b.kind]||0;
 const capacity=buildings=>buildings.reduce((n,b)=>n+(storage[b.kind]||0),0);
 const total=buildings=>buildings.reduce((n,b)=>n+(b.charge||0),0);
 const inspect=(w,buildings,x,y)=>w.circuits?.[w.powerNet?.[y*w.w+x]];
 const stats=()=>({load:0,limit:0,stored:0,capacity:0,tripped:false,generated:0,live:false,draw:0,sources:0});
 function valid(w,buildings){
  for(const k in bundle)if(w[k+'Stock']!==undefined&&(!Number.isSafeInteger(w[k+'Stock'])||w[k+'Stock']<0))return false;
  for(const field of ['wires','trips']){
   if(w[field]===undefined)continue;
   if(!w[field]||Array.isArray(w[field])||typeof w[field]!=='object')return false;
   for(const [key,v] of Object.entries(w[field])){
    const i=+key;
    if(String(i)!==key||!Number.isInteger(i)||i<2*w.w||i>=(w.h-1)*w.w||i%w.w<1||i%w.w>=w.w-1||
       ![0,9].includes(w.tiles[i])||(field==='trips'?v!==1||!w.wires?.[i]:v!==1&&v!==2))return false
   }
  }
  return Array.isArray(buildings)&&buildings.every(b=>
   (b.kind!=='cooler'||(!b.coalMode&&b.fuel==null))&&
   (b.charge===undefined||Object.hasOwn(storage,b.kind)&&Number.isFinite(b.charge)&&b.charge>=0&&b.charge<=storage[b.kind])&&
   ['off','electric','coalMode'].every(k=>b[k]===undefined||typeof b[k]==='boolean'))
 }
 // Probe actual pump routes before closing the breaker. An empty inlet,
 // full outlet or unmatched filter doesn't draw current or trip a line.
 function readyPumps(w,buildings){
  const check=new Set();
  if(buildings.some(b=>pump(b)&&electrical(b))){
   const grid={check},ports=buildings.filter(b=>Plumbing.port(b)||Ducts.port(b)).map(b=>({...b}));
   const preview={...w,pipes:{...w.pipes},ducts:{...w.ducts}};
   Plumbing.step(preview,ports,grid);Ducts.step(preview,ports,grid)
  }
  return check
 }
 function networks(w,buildings){
  Thermal.protect(w,buildings);
  const wires=w.wires??={},trips=w.trips??={},ids=w.powerNet={},circuits=w.circuits={},nets=new Map();
  for(const b of buildings)if(demand(b)&&wires[index(w,b)])b.electric=true;
  const ready=readyPumps(w,buildings),heat=Heat.prepare(w,buildings);
  function group(i){
   const m=circuits[i]=stats(),g={m,cells:[],stores:[],loads:[],sources:[]};
   ids[i]=i;nets.set(i,g);return g
  }
  for(const key in wires){
   const id=+key;
   if(ids[id]!==undefined)continue;
   const {cells,m}=group(id);cells.push(id);m.limit=10;
   for(let n=0;n<cells.length;n++){
    const i=cells[n];
    if(wires[i]===1)m.limit=4;
    if(trips[i])m.tripped=true;
    for(const j of [i+1,i-1,i+w.w,i-w.w]){
     if(!wires[j]||ids[j]!==undefined||Math.abs(j%w.w-i%w.w)>1)continue;
     ids[j]=id;cells.push(j)
    }
   }
  }
  for(const b of buildings){
   if(!device(b))continue;
   const i=index(w,b),g=nets.get(ids[i])||group(i),m=g.m;
   if(storage[b.kind])b.charge??=0;
   if(b.overheated||wet(w,b))continue;
   if(storage[b.kind]){
    g.stores.push(b);m.capacity+=storage[b.kind];m.stored+=b.charge;
    if(b.kind!=='battery'&&!b.off){g.sources.push(b);m.sources++}
   }else if(wires[i]&&electrical(b)&&!b.off&&!b.closed&&(!pump(b)||ready.has(i))){
    // The thermostat disconnects the compressor at its setpoint. A waiting
    // unit neither consumes stored charge nor contributes to overload.
    if(b.kind==='cooler'&&!heat.has(b))continue;
    g.loads.push(b);m.load+=demand(b)
   }
  }
  for(const {cells,loads,m} of nets.values()){
   if(m.load>m.limit&&(m.sources||m.stored>0))m.tripped=true;
   if(m.tripped){
    for(const i of cells)trips[i]=1;
    // Changing a switch or setpoint can trip the line while time is paused.
    for(const b of loads)b.active=false
   }
   m.live=!m.tripped&&m.stored>0
  }
  return {nets,heat}
 }
 function init(w,buildings,legacy=0){
  // Migrate the old shared energy balance only once.
  if(!w.wires)for(const b of buildings)if(storage[b.kind]&&b.charge===undefined){
   b.charge=Math.min(storage[b.kind],Math.max(0,legacy));legacy-=b.charge
  }
  networks(w,buildings);
  return total(buildings)
 }
 function reset(w,buildings,x,y){
  if(!has(w,x,y))return false;
  const g=networks(w,buildings).nets.get(w.powerNet[y*w.w+x]);
  if(!g.m.tripped||g.m.load>g.m.limit)return false;
  for(const i of g.cells)delete w.trips[i];
  g.m.tripped=false;g.m.live=g.m.stored>0;
  return true
 }
 function needsWork(w,b){
  const m=w.circuits?.[w.powerNet?.[index(w,b)]];
  return !b.off&&!b.overheated&&!wet(w,b)&&m&&!m.tripped&&m.stored<m.capacity*.55
 }
 // Each simulation step is 1/6 s. The display uses kW and stored kJ.
 function step(w,buildings,millRate){
  const {nets,heat}=networks(w,buildings),paid=new Set();
  for(const b of buildings){
   // A charged battery or an occupied wheel can be idle on a full grid.
   if(b.kind==='battery'||b.kind==='mill')b.exchanging=false;
   if(b.kind==='gasgen'||demand(b)&&electrical(b))b.active=false;
   if(b.kind==='battery'||b.kind==='turbine')b.active=false;
   if(b.kind==='turbine')b.steamState='idle'
  }
  for(const {m,sources,loads,stores} of nets.values()){
   if(m.tripped)continue;
   let available=m.stored;
   for(const b of sources){
    if(available>=m.capacity+m.load/6-1e-8)break;
    if(b.kind==='gasgen'||b.kind==='turbine')Gas.machinery(w,b,{power:0,limit:1});
    if(b.active){
     if(b.kind==='mill')b.exchanging=true;
     const kw=b.kind==='mill'&&millRate?6*millRate(b):6;
     m.generated+=kw;available+=kw/6
    }
   }
   for(const b of loads){
    const cost=demand(b)/6;
    if(available+1e-8<cost)continue;
    available-=cost;paid.add(b);
    if(!pump(b))b.active=true
   }
   for(const b of stores)if(b.kind==='battery')b.active=true
  }
  Heat.run(w,buildings,heat,paid);
  const grid={paid,power:0};
  Plumbing.step(w,buildings,grid);Ducts.step(w,buildings,grid);
  for(const {m,stores,loads} of nets.values()){
   if(m.tripped)continue;
   for(const b of loads)if(paid.has(b)&&b.active)m.draw+=demand(b);
   // No redistribution when a circuit is joined or split. Only its net
   // surplus/deficit changes charge, preferring the dedicated batteries.
   let delta=(m.generated-m.draw)/6;
   m.stored=0;
   stores.sort((a,b)=>(b.kind==='battery')-(a.kind==='battery'));
   for(const b of stores){
    const change=Math.max(-b.charge,Math.min(delta,storage[b.kind]-b.charge));
    b.charge+=change;delta-=change;
    if(b.charge<1e-8)b.charge=0;
    m.stored+=b.charge;
    if(b.kind==='battery'){
     b.exchanging=Math.abs(change)>1e-8;
     b.active=b.charge>0
    }
   }
   m.live=m.stored>0||m.draw>0||m.generated>0
  }
  return total(buildings)
 }
 return {init,step,inspect,reset,valid,needsWork,device,demand,electrical,capacity,cable,has,rating,bundle}
})();
