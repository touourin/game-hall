// Temperatures are persisted in hundredths of a degree. Only the working
// buffers are transient: replaying a checkpoint never depends on frame time.
const Thermal=window.Thermal=(()=>{
 'use strict';
 const {floor,min,max,round,abs}=Math;
 const climates=[16,38,-26],landingAir=[21,31,12];
 const cold=-15,hot=52,ice=11,wall=9,steam=6;
 // One drop supplies three turbine strokes of 1 kJ each.
 const latent=3200;
 // Game thresholds use a three-degree deadband to avoid flicker between
 // phases. One liquid eighth carries twelve units of the same gas.
 const cryogens=[
  {key:'lox',gas:0,point:-18300,target:-200},
  {key:'lhydrogen',gas:3,point:-25300,target:-265}
 ];
 const targets=[-10,8,22,30,...cryogens.map(c=>c.target)];
 const cryogen=target=>cryogens.find(c=>c.target===target);
 // In-game conductivity in thousandths. Keep the numerator integral when
 // averaging mixtures. Four faces exchange heat at once, so a gas with
 // unit heat capacity must stay below 250 per face.
 const rates={
  rock:{
   1:52,2:75,3:40,4:300,5:140,6:90,7:110,8:260,9:200,10:45,11:280,insulated:2
  },
  liquid:{
   water:380,sewage:320,brine:350,oil:170,lava:340,lox:220,lhydrogen:190,acid:280,metal:460
  },
  gas:{
   oxygen:120,carbon:85,methane:140,hydrogen:220,chlorine:75,natural:135,steam:145,
   polluted:90,nitrogen:115,sulfide:95,ammonia:105,vacuum:1
  }
 };
 const gasRates=Gas.species.map(key=>rates.gas[key]),gasAmount=Gas.amount;
 function materialRate(category,key){
  const n=rates[category]?.[key];
  return typeof n==='number'?n/1000:null
 }
 function conductivity(w,i){
  const id=w.tiles[i];
  if(id)return (id===wall&&w.insulation?.[i]?rates.rock.insulated:rates.rock[id])/1000;
  // As for capacity, use the liquid phase when it shares a cell with gas.
  if(w.water[i]){
   if(!w.liquid?.[i])return rates.liquid.water/1000;
   let sum=0;
   for(const key of Liquid.keys)sum+=Liquid.amount(w,i,key)*rates.liquid[key];
   return sum/(1000*w.water[i])
  }
  const v=w.gas[i];
  if(!v)return rates.gas.vacuum/1000;
  // Compact and legacy vector cells can contain fewer than all species.
  const count=typeof v==='number'?3:v.length;
  let sum=0,total=0;
  for(let k=0;k<count;k++){
   const n=gasAmount(v,k);
   sum+=n*gasRates[k];total+=n
  }
  return total?sum/(1000*total):rates.gas.vacuum/1000
 }
 const buffers=new WeakMap();
 // Local waste heat in W. Trip and restart are two different temperatures in °C.
 // A thermal circuit already accounts for the compressor's entire power draw.
 const machines={
  torch:{watts:72,stop:null,resume:null},
  fire:{watts:420,stop:null,resume:null},
  bench:{watts:0,joules:600,stop:75,resume:55},
  desk:{watts:36,stop:70,resume:50},
  kitchen:{watts:180,stop:95,resume:75},
  mill:{watts:66,stop:85,resume:65},
  battery:{watts:24,stop:85,resume:65},
  lamp:{watts:48,stop:80,resume:60},
  vent:{watts:108,stop:80,resume:60},
  scrubber:{watts:132,stop:90,resume:70},
  turret:{watts:60,stop:95,resume:75},
  pump:{watts:84,stop:145,resume:120},
  gaspump:{watts:96,stop:145,resume:120},
  gasfilter:{watts:24,stop:145,resume:120},
  gasgen:{watts:270,stop:180,resume:150},
  turbine:{watts:120,stop:360,resume:300},
  cooler:{watts:0,stop:95,resume:75},
  collector:{watts:0,stop:950,resume:850},
  radiator:{watts:0,stop:500,resume:440}
 };
 const machine=key=>Object.hasOwn(machines,key)?machines[key]:null;
 const metered=b=>b.kind==='battery'||b.kind==='mill';
 const running=b=>!b.overheated&&!b.off&&!b.closed&&!!(metered(b)?b.exchanging:b.active);
 function interlock(w,b){
  const spec=machine(b.kind);
  if(spec?.stop==null||!w.temp)return;
  const t=w.temp[b.y*w.w+b.x];
  if(t>=spec.stop*100)b.overheated=true;
  else if(b.overheated&&t<=spec.resume*100)delete b.overheated;
  if(!b.overheated)return;
  b.active=false;
  if(metered(b))b.exchanging=false;
  if(b.heatRate)b.heatRate=0;
  if(b.steamState)b.steamState='idle'
 }
 function protect(w,buildings){
  for(const b of buildings)interlock(w,b)
 }
 // A partially filled cell can be too massive for one tick to raise its
 // temperature by 0.01°C. Keep those joules across ticks and save/reload.
 function release(w,b,joules){
  const i=b.y*w.w+b.x,cap=capacity(w,i),total=joules+(b.heatRemainder||0);
  const rise=floor(total/cap);
  w.temp[i]=min(140000,w.temp[i]+rise);
  b.heatRemainder=total-rise*cap
 }
 function crafted(w,b){
  release(w,b,machines.bench.joules);
  interlock(w,b)
 }
 const maxRemainder=Liquid.capacity*max(...Liquid.keys.map(k=>Liquid.types[k].mass||1));
 function validMachine(b){
  const spec=machine(b.kind);
  return (b.overheated===undefined||spec?.stop!=null&&typeof b.overheated==='boolean')&&
   (b.exchanging===undefined||metered(b)&&typeof b.exchanging==='boolean')&&
   (b.heatRemainder===undefined||!!(spec?.watts||spec?.joules)&&Number.isInteger(b.heatRemainder)&&
    b.heatRemainder>=0&&b.heatRemainder<=maxRemainder)
 }
 const color=t=>t<=-253?'#be94ff':t<=-183?'#5487e9':t<=0?'#67caff':t<=15?'#5ee0ec':t<=27?'#88e4a4':t<=39?'#ffdb70':t<=hot?'#ff994c':'#ff5350';
 function ambient(w,i){
  const x=i%w.w,y=floor(i/w.w);
  const depth=max(0,y-(w.surface?.[x]??24));
  const natural=(climates[w.planet]??16)+depth*.25+1.1*max(0,y-70);
  if(!w.landing)return natural;
  // The lander preconditions the nearby rock and both approaches, without
  // flattening the temperature of the whole planet.
  const distance=max(abs(x-w.landing.x)/20,abs(y-w.landing.y)/9);
  const blend=min(1,max(0,(1.45-distance)*2));
  return natural+((landingAir[w.planet]??22)-natural)*blend
 }
 function at(w,i){
  return w.temp?.[i]!==undefined?w.temp[i]/100:ambient(w,i)
 }
 const label=(w,i)=>at(w,i).toFixed(1)+'℃';
 function unsafe(w,feet){
  if(!w.temp)return false;
  const a=w.temp[feet],b=w.temp[feet-w.w];
  return a>hot*100||b>hot*100||a<cold*100||b<cold*100
 }
 function init(w){
  if(w.temp)return;
  w.heatTick=0;
  w.temp=new Array(w.w*w.h);
  for(let i=0;i<w.temp.length;i++){
   let t=ambient(w,i);
   const initial=w.liquid?.[i]?Liquid.types[Liquid.kind(w,i)].initial:undefined;
   if(initial!==undefined)t=initial;
   else if(w.tiles[i]===ice)t=min(-1,t);
   else if(w.gas?.[i]&&Gas.amount(w.gas[i],steam)>=25)t=126;
   w.temp[i]=round(t*100)
  }
 }
 function valid(w,buildings=[]){
  const n=w.w*w.h;
  if(w.temp!==undefined&&(!Array.isArray(w.temp)||w.temp.length!==n||
   !w.temp.every(t=>Number.isInteger(t)&&t>=-27315&&t<=140000)))return false;
  if(w.heatTick!==undefined&&(!Number.isSafeInteger(w.heatTick)||w.heatTick<0))return false;
  if(w.lineHeat!==undefined){
   if(!w.temp||!w.lineHeat||typeof w.lineHeat!=='object'||Array.isArray(w.lineHeat))return false;
   for(const [key,q] of Object.entries(w.lineHeat)){
    const i=Number(key);
    if(!Number.isInteger(i)||String(i)!==key||i<0||i>=n||!Number.isFinite(q)||abs(q)>(1+maxRemainder)/2)return false
   }
  }
  for(const [map,id] of [[w.insulation,wall],[w.ice,ice]]){
   if(map===undefined)continue;
   if(!map||Array.isArray(map)||typeof map!=='object')return false;
   for(const key of Object.keys(map)){
    const i=Number(key),v=map[key];
    if(!Number.isInteger(i)||i<0||i>=n||String(i)!==key||w.tiles[i]!==id||
       !Number.isInteger(v)||v<1||v>(id===ice?8:1))return false
   }
  }
  return w.tiles.every((v,i)=>Number.isInteger(v)&&v>=0&&v<=ice&&(v!==ice||w.ice?.[i]))&&
    buildings.every(b=>validMachine(b)&&(b.kind!=='cooler'||b.target===undefined||targets.includes(b.target)))
 }
 // A fan follows clear cardinal paths. The surface of a pool can be cooled,
 // but a submerged cell, ice, rock or a wall stops the air stream.
 function zone(w,b){
  const origin=b.y*w.w+b.x;
  if(w.tiles[origin]||w.water[origin]>=5)return [];
  const cells=[origin],W=w.w;
  for(let d=0,head=0,range=cryogen(b.target)?1:4;d<range;d++){
   const end=cells.length;
   for(;head<end;head++){
    const i=cells[head];
    if(w.water[i]>=5)continue;
    for(const j of [i-W,i+W,i-1,i+1]){
     if(j<0||j>=w.tiles.length||abs(i%W-j%W)>1||w.tiles[j]||cells.includes(j))continue;
     cells.push(j)
    }
   }
  }
  return cells
 }
 function demand(w,b){
  const setpoint=(b.target??22)+.4;
  return zone(w,b).some(i=>!Liquid.hot(w,i)&&at(w,i)>setpoint)
 }
 // Keep the pipe network and conduction on the same heat-capacity scale.
 function capacity(w,i){
  const id=w.tiles[i];
  if(id)return id===ice?4:id===wall?8:12;
  if(w.water[i])return 1+Liquid.mass(w,i);
  return w.gas[i]&&Gas.amount(w.gas[i],steam)>=25?3:1
 }
 // Each segment exchanges a fraction of the heat needed to bring the
 // passing parcel and its surroundings to the same temperature.
 const lines={};
 for(const layer of ['pipe','duct']){
  for(const [prefix,rate] of [['',.05],['insulated',.002],['radiant',.5]]){
   lines[prefix+layer]=Object.freeze({layer,rate})
  }
 }
 Object.freeze(lines);
 const lineLayer=key=>Object.hasOwn(lines,key)?lines[key].layer:'';
 const lineRate=key=>lines[key]?.rate;
 const lineKind=(w,layer,i)=>w[layer+'Kind']?.[i]??layer;
 function lineTemp(w,layer,i){
  const parcel=w[layer+'Contents']?.[i];
  if(parcel)return Math.round(parcel.t)/100;
  // Old saves contain only a transient flow reading. Never invent stock.
  const value=w[layer+'Temp']?.[i];
  return w[layer+'s']?.[i]&&value!=null?value/100:null
 }
 function validLines(w,layer){
  const segments=w[layer+'s'];
  for(const key in lines){
   if(lines[key].layer!==layer)continue;
   const stock=w[key+'Stock'];
   if(stock!=null&&(!Number.isSafeInteger(stock)||stock<0))return false
  }
  for(const name of ['Kind','Temp']){
   const map=w[layer+name];
   if(map===undefined)continue;
   if(!map||typeof map!=='object'||Array.isArray(map))return false;
   for(const [i,value] of Object.entries(map)){
    if(!segments||!Object.hasOwn(segments,i))return false;
    if(name==='Kind'){
     if(typeof value!=='string'||lineLayer(value)!==layer)return false
    }else if(!segments[i]||!w.temp||!Number.isInteger(value)||value< -27315||value>140000)return false
   }
  }
  return LineStore.valid(w,layer)
 }
 // The route search records predecessors from the outlet back to the
 // pump. Reverse only the actual pipe segments, skipping filter ports.
 function lineRoute(segments,prev,start,end){
  const cells=[];
  for(let i=prev.get(end);i!==start;i=prev.get(i)){
   if(segments?.[i]!==undefined)cells.push(i)
  }
  return cells.reverse()
 }
 // Spend only the space the receiving radiator has reserved, in joules.
 function extract(w,b,budget){
  const target=(b.target??22)*100,rateLimit=cryogen(b.target)?430:130;
  let taken=0;
  for(const i of zone(w,b)){
   if(w.temp[i]<=target||Liquid.hot(w,i))continue;
   const range=abs(i%w.w-b.x)+abs(floor(i/w.w)-b.y);
   const rate=round(rateLimit/(1+.2*range+.25*w.water[i]));
   const cap=capacity(w,i);
   const drop=min(rate,w.temp[i]-target,floor((budget-taken)/cap));
   w.temp[i]-=drop;taken+=drop*cap;
   if(taken===budget)break
  }
  return taken
 }
 function thaw(w,i){
  const n=w.ice?.[i];
  if(w.tiles[i]!==ice||!n)return false;
  w.tiles[i]=0;delete w.ice[i];
  Liquid.set(w,i,'water',n);
  if(w.temp)w.temp[i]=max(100,w.temp[i]-300);
  return true
 }
 // A mover reports a transfer just before it fills the destination. Use the
 // existing mass there, so a trickle cannot set the temperature of a full tank.
 function mix(w,to,source,old,carried){
  if(!carried)return;
  const a=w.temp[to];
  w.temp[to]=a+round((source-a)*carried/(old+carried))
 }
 function mixLiquid(w,to,source,n,k){
  if(source===w.temp[to])return;
  const old=Liquid.mass(w,to)+Gas.volume(w.gas[to])/100;
  mix(w,to,source,old,n*(Liquid.types[k]?.mass||1))
 }
 function carryLiquid(w,from,to,n,k){
  mixLiquid(w,to,w.temp[from],n,k)
 }
 // Density exchange moves both parcels simultaneously. Neither parcel
 // should pick up the destination temperature before it leaves its cell.
 function exchangeLiquid(w,top,bottom,down,up){
  const a=w.temp[top],b=w.temp[bottom];
  mix(w,top,b,Liquid.mass(w,top)-down+Gas.volume(w.gas[top])/100,up);
  mix(w,bottom,a,Liquid.mass(w,bottom)-up+Gas.volume(w.gas[bottom])/100,down)
 }
 function mixGas(w,to,source,n){
  if(source!==w.temp[to])mix(w,to,source,Gas.volume(w.gas[to])+Liquid.mass(w,to)*100,n)
 }
 function carryGas(w,from,to,n){
  mixGas(w,to,w.temp[from],n)
 }
 function scratch(w){
  let f=buffers.get(w);
  if(!f){
   const n=w.tiles.length;
   f={energy:new Float64Array(n),capacity:new Float32Array(n),rate:new Float32Array(n)};
   buffers.set(w,f)
  }
  return f
 }
 // Simultaneous conduction. Count each shared face once and put equal
 // and opposite heat into its two cells, weighted by their heat capacities.
 function conduct(w){
  const {temp:t,water,gas,w:W}=w,N=t.length;
  const {energy,capacity:mass,rate}=scratch(w);
  energy.fill(0);
  for(let i=0;i<N;i++){
   mass[i]=capacity(w,i);
   rate[i]=conductivity(w,i)
  }
  for(let i=0;i<N;i++){
   if((i+1)%W&&t[i]!==t[i+1]){
    const q=(t[i+1]-t[i])*min(rate[i],rate[i+1]);
    energy[i]+=q;energy[i+1]-=q
   }
   if(i+W<N&&t[i]!==t[i+W]){
    const q=(t[i+W]-t[i])*min(rate[i],rate[i+W]);
    energy[i]+=q;energy[i+W]-=q
   }
  }
  for(let i=0;i<N;i++){
   t[i]+=round(energy[i]/mass[i])
  }
  // Only open sky exchanges heat with the outside air. A roof isolates
  // surface rooms just as it does for oxygen.
  const edge=Gas.skyline(w),outside=(climates[w.planet]??16)*100;
  for(let x=0;x<W;x++)for(let i=x;i<edge[x]*W;i+=W){
   if(!water[i])t[i]+=round((outside-t[i])*.18)
  }
  if(w.landing){
   // The conditioned supply reaches only the air immediately surrounding
   // the lander. A hot corridor still needs insulation and active cooling.
   const origin=w.landing.y*W+w.landing.x;
   for(const i of Gas.intake(w,origin,3,-1)){
    if(water[i]||!gas[i])continue;
    const delta=(landingAir[w.planet]??22)*100-t[i];
    if(delta<0||t[i]<600)t[i]+=max(-360,min(240,round(delta*.12)))
   }
  }
 }
 function heatSources(w,buildings){
  for(const b of buildings){
   const watts=machine(b.kind)?.watts;
   if(watts&&running(b)){
    release(w,b,watts/6);
    // Latch a threshold crossing even when conduction cools this cell on the same tick.
    interlock(w,b)
   }
  }
 }
 // Evaporation and condensation use the same 12:1 scale as steam power.
 // Leave liquid in place if no neighbouring cell can accept the vapour.
 function boil(w,i){
  const k=Liquid.amount(w,i,'water')?'water':Liquid.amount(w,i,'brine')?'brine':
   Liquid.amount(w,i,'sewage')?'sewage':null;
  if(!k||w.temp[i]<(k==='brine'?10300:10000))return;
  const W=w.w;
  for(const j of [i-W,i,i-1,i+1]){
   if(j<0||j>=w.gas.length||abs(i%W-j%W)>1||w.tiles[j]||
      (j!==i&&w.water[j]>=6)||Gas.volume(w.gas[j])>Gas.limit-12)continue;
   if(Liquid.vaporize(w,i,k,j)){
    w.temp[i]-=round(latent/(w.water[i]+1));
    return
   }
  }
 }
 function condense(w,i){
  if(w.temp[i]>=9500||Gas.amount(w.gas[i],steam)<12)return;
  // Condense locally, then let the ordinary liquid solver take the drop
  // down on its next tick. The released heat slows further condensation.
  w.gas[i]=Gas.add(w.gas[i],steam,-12);
  w.water[i]++;
  w.temp[i]+=round(latent/(1+w.water[i]))
 }
 // Release into the same cell or a directly connected gas space. A
 // pressurized outlet keeps the liquid intact until there is room.
 function vent(w,i){
  const W=w.w;
  for(const j of [i-W,i-1,i+1,i,i+W]){
   if(j<0||j>=w.gas.length||abs(i%W-j%W)>1||w.tiles[j])continue;
   if(w.water[j]-(j===i?1:0)>=6||Gas.volume(w.gas[j])>Gas.limit-12)continue;
   return j
  }
 }
 function phaseGas(w,i){
  const {temp,gas,water}=w;
  for(const c of cryogens){
   if(temp[i]>=c.point+300&&Liquid.amount(w,i,c.key)){
    const j=vent(w,i);
    if(j===undefined)return;
    Liquid.change(w,i,c.key,-1);
    if(i!==j)carryGas(w,i,j,12);
    gas[j]=Gas.add(gas[j],c.gas,12);
    temp[i]-=round(240/capacity(w,i));
    return
   }
  }
  if(water[i]>=8)return;
  for(const c of cryogens){
   if(temp[i]>c.point||Gas.amount(gas[i],c.gas)<12)continue;
   gas[i]=Gas.add(gas[i],c.gas,-12);
   Liquid.change(w,i,c.key,1);
   temp[i]+=round(240/capacity(w,i));
   return
  }
 }
 function phases(w,buildings,actors){
  const {temp,tiles,water,gas}=w;
  let changed=false;
  for(let i=0;i<tiles.length;i++){
   if(tiles[i]===ice&&temp[i]>=150){thaw(w,i);changed=true;continue}
   if(tiles[i])continue;
   if(temp[i]<=-18300||Liquid.cryogenic(w,i))phaseGas(w,i);
   const metal=water[i]&&Liquid.amount(w,i,'metal')===water[i];
   if(water[i]&&temp[i]<=(metal?65000:45000)&&(metal||Liquid.amount(w,i,'lava')===water[i])&&
    Liquid.canHarden(w,i,buildings,actors)){
    if(gas[i])Gas.displace(w,i);
    if(!gas[i]){
     Liquid.set(w,i,metal?'metal':'lava',0);tiles[i]=metal?4:6;changed=true;continue
    }
   }
   if(water[i]&&temp[i]<=0&&!w.liquid?.[i]&&Liquid.canHarden(w,i,buildings,actors)){
    if(gas[i])Gas.displace(w,i);
    (w.ice??={})[i]=water[i];water[i]=0;
    tiles[i]=ice;temp[i]=min(0,temp[i]+300);
    changed=true;continue
   }
   if(water[i]&&temp[i]>=10000&&!Liquid.hot(w,i))boil(w,i);
   else if(water[i]<6&&Array.isArray(gas[i]))condense(w,i)
  }
  return changed
 }
 // The simulation calls at 6 Hz. Devices follow each paid power tick,
 // conduction uses half-second steps and phase changes use one-second steps.
 function step(w,buildings=[],actors=[]){
  init(w);w.heatTick++;
  for(const e of w.blasts||[])if(e.life===5)w.temp[e.i]=min(140000,w.temp[e.i]+e.power*170);
  heatSources(w,buildings);
  LineStore.step(w);
  if(w.heatTick%3===0)conduct(w);
  const changed=w.heatTick%6===0&&phases(w,buildings,actors);
  protect(w,buildings);
  return changed
 }
 return {targets,cryogen,cold,hot,at,label,color,unsafe,init,valid,step,demand,capacity,extract,thaw,mixLiquid,carryLiquid,exchangeLiquid,carryGas,mixGas,
  machine,running,protect,crafted,materialRate,conductivity,
  lines,lineLayer,lineRate,lineKind,lineTemp,validLines,lineRoute}
})();

// Fluid inventory belongs to the segment, never to a pump or an overlay.
// Liquid parcels contain one drop. Duct contents retain the exact species
// vector (in gas-equivalent units), including fractions of a condensed drop.
const LineStore=window.LineStore=(()=>{
 'use strict';
 const rules={
  water:{freeze:0,melt:1.5,boil:100,vapour:'steam'},
  brine:{boil:103,vapour:'steam'},sewage:{boil:100,vapour:'steam'},
  lava:{freeze:450,melt:453},metal:{freeze:650,melt:653},
  lox:{boil:-180,vapour:'oxygen'},lhydrogen:{boil:-250,vapour:'hydrogen'},
  steam:{condense:95,boil:100,liquid:'water'},
  oxygen:{condense:-183,boil:-180,liquid:'lox'},
  hydrogen:{condense:-253,boil:-250,liquid:'lhydrogen'}
 };
 const condensable=['steam','oxygen','hydrogen'];
 const gasId=key=>Gas.species.indexOf(key);
 const isMap=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const validTemp=t=>Number.isInteger(t)&&t>=-27315&&t<=140000;
 const units=p=>Gas.volume(p.gas);
 const names={ice:'冰堵',solid:'凝固堵塞',water:'冷凝堵塞',lox:'液氧堵塞',lhydrogen:'液氢堵塞'};
 function read(w,layer,i){
  const p=w[layer+'Contents']?.[i];
  if(!p)return null;
  const liquid=layer==='pipe',phase=p.phase;
  const state=phase?names[phase]:w[layer+'s'][i]?'流动':'滞留';
  const hint=phase?(liquid?'加热到 '+rules[p.key].melt+'℃ 融通':
   '加热到 '+rules[phase==='ice'?'water':phase].boil+'℃ 复通'):'';
  return {name:liquid?Liquid.types[p.key].name:Gas.label(p.gas),amount:liquid?1:units(p),
   capacity:liquid?1:12,temp:p.t/100,state,blocked:!!phase,hint}
 }
 function validParcel(p,layer){
  if(!isMap(p)||!Number.isFinite(p.t)||p.t< -27315||p.t>140000)return false;
  if(layer==='pipe'){
   if(p.gas!==undefined||!Liquid.keys.includes(p.key))return false;
   if(p.phase===undefined)return true;
   return p.key==='water'?p.phase==='ice':(p.key==='metal'||p.key==='lava')&&p.phase==='solid'
  }
  if(p.key!==undefined||!Gas.valid(p.gas)||!units(p)||units(p)>12)return false;
  return p.phase===undefined||condensable.some(k=>Gas.amount(p.gas,gasId(k))&&
   (rules[k].liquid===p.phase||k==='steam'&&p.phase==='ice'))
 }
 function valid(w,layer){
  const segments=w[layer+'s'],contents=w[layer+'Contents'],bursts=w[layer+'Bursts'];
  if(contents!==undefined){
   if(!isMap(contents))return false;
   for(const [i,p] of Object.entries(contents)){
    if(!w.temp||!segments||!Object.hasOwn(segments,i)||!validParcel(p,layer))return false
   }
  }
  if(bursts!==undefined){
   if(!isMap(bursts)||layer!=='pipe')return false;
   for(const [key,b] of Object.entries(bursts)){
    const i=Number(key);
    if(!Number.isInteger(i)||String(i)!==key||i<w.w*2||i>=w.w*(w.h-1)||i%w.w<1||
       i%w.w>=w.w-1||segments?.[i]!==undefined||!isMap(b)||!validTemp(b.t))return false;
    if(!Liquid.keys.includes(b.key)||!rules[b.key]?.vapour)return false;
    if(b.gas!==undefined&&(!Gas.valid(b.gas)||units(b)!==12||
       Gas.amount(b.gas,gasId(rules[b.key].vapour))!==12))return false
   }
  }
  return true
 }
 // Parcels carry fractional temperatures. World cells have integer
 // temperatures, so keep the leftover heat here even after a parcel moves.
 // A trace of steam can then cool in a pool too massive to warm by 0.01°C.
 function exchange(w,layer,i,p){
  const load=layer==='pipe'?Liquid.types[p.key].mass||1:units(p)/100;
  const cap=Thermal.capacity(w,i),delta=p.t-w.temp[i];
  const rate=Thermal.lineRate(Thermal.lineKind(w,layer,i));
  const heat=delta*load*cap/(cap+load)*rate;
  p.t-=heat/load;
  const balance=heat+(w.lineHeat?.[i]||0);
  if(!balance&&!w.lineHeat?.[i])return;
  const rise=Math.round(balance/cap);
  w.temp[i]=Math.max(-27315,Math.min(140000,w.temp[i]+rise));
  const left=balance-rise*cap;
  if(left)(w.lineHeat??={})[i]=left;
  else delete w.lineHeat?.[i]
 }
 function deposit(w,i,p,commit){
  const W=w.w,gas=p.gas!==undefined;
  for(const j of [i,i-W,i-1,i+1,i+W]){
   if(j<0||j>=w.tiles.length||Math.abs(j%W-i%W)>1||w.tiles[j])continue;
   if(gas){
    if(w.water[j]>=6||Gas.volume(w.gas[j])+units(p)>Gas.limit)continue;
    if(commit){
     Thermal.mixGas(w,j,p.t,units(p));
     w.gas[j]=Gas.combine(w.gas[j],p.gas)
    }
   }else{
    if(w.water[j]>=Liquid.capacity)continue;
    if(commit){
     Thermal.mixLiquid(w,j,p.t,1,p.key);
     Liquid.change(w,j,p.key,1)
    }
   }
   return true
  }
  return false
 }
 function drain(w,layer,i,commit=false){
  const p=w[layer+'Contents']?.[i];
  if(!p)return true;
  // A full drop can be released in liquid form. The map represents
  // smaller amounts in gas units, so never round a trace up to a drop.
  let spill=p;
  if(layer==='duct'&&p.phase&&units(p)===12){
   const key=p.phase==='ice'?'water':p.phase;
   if(Gas.amount(p.gas,gasId(rules[key].vapour))===12)spill={key,t:p.t}
  }
  if(!deposit(w,i,spill,commit))return false;
  if(commit)delete w[layer+'Contents'][i];
  return true
 }
 function clear(w,layer,i){
  for(const suffix of ['s','Kind','Flow','Temp','Contents'])delete w[layer+suffix]?.[i]
 }
 function burst(w,i,p,rule){
  clear(w,'pipe',i);
  const b={key:p.key,t:Math.round(p.t),gas:Gas.add(0,gasId(rule.vapour),12)};
  (w.pipeBursts??={})[i]=b
 }
 function liquidPhase(w,i,p){
  const rule=rules[p.key];
  if(!rule)return;
  if(p.t>=rule.boil*100){burst(w,i,p,rule);return}
  if(p.t<=rule.freeze*100)p.phase=p.key==='water'?'ice':'solid';
  else if(p.phase&&p.t>=rule.melt*100)delete p.phase
 }
 function gasPhase(p){
  // A plug stops the whole mixture, but never destroys the other species.
  for(const k of condensable){
   if(!Gas.amount(p.gas,gasId(k)))continue;
   const rule=rules[k],held=p.phase===rule.liquid||k==='steam'&&p.phase==='ice';
   const cold=k==='steam'?p.t<rule.condense*100:p.t<=rule.condense*100;
   if(!cold&&!(held&&p.t<rule.boil*100))continue;
   const ice=k==='steam'&&(p.t<=0||p.phase==='ice'&&p.t<rules.water.melt*100);
   p.phase=ice?'ice':rule.liquid;
   return
  }
  delete p.phase
 }
 function step(w){
  for(const layer of ['pipe','duct']){
   const contents=w[layer+'Contents'];
   for(const key in contents){
    const i=Number(key),p=contents[i];
    // Catch a hot intake even when the first segment sits in a cold room.
    if(layer==='pipe'&&p.t>=rules[p.key]?.boil*100){burst(w,i,p,rules[p.key]);continue}
    exchange(w,layer,i,p);
    if(layer==='pipe')liquidPhase(w,i,p);
    else gasPhase(p);
    if(p.phase){
     w[layer+'s'][i]=0;
     delete w[layer+'Flow']?.[i]
    }
   }
  }
  // A sealed or pressurised room can delay the spill, never erase it.
  for(const key in w.pipeBursts){
   const b=w.pipeBursts[key];
   if(b.gas&&deposit(w,Number(key),b,true))delete b.gas
  }
 }
 return {rules,step,read,valid,drain,clear}
})();
