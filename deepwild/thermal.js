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
 const buffers=new WeakMap();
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
    buildings.every(b=>b.kind!=='cooler'||b.target===undefined||targets.includes(b.target))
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
 function carryGas(w,from,to,n){
  if(w.temp[from]===w.temp[to])return;
  mix(w,to,w.temp[from],Gas.volume(w.gas[to])+Liquid.mass(w,to)*100,n)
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
  const {temp:t,tiles,water,gas,insulation,w:W}=w,N=t.length;
  const {energy,capacity:mass,rate}=scratch(w);
  energy.fill(0);
  for(let i=0;i<N;i++){
   const id=tiles[i];
   mass[i]=capacity(w,i);
   if(id){
    if(id===wall&&insulation?.[i])rate[i]=.002;
    else if(id===4||id===8)rate[i]=.18;
    else rate[i]=id===ice?.28:id===wall?.2:.075
   }else if(water[i]){
    rate[i]=.38
   }else{
    rate[i]=gas[i]?.12:.001
   }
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
   if(!b.active)continue;
   const i=b.y*w.w+b.x;
   const heat=b.kind==='fire'?210:b.kind==='torch'?36:b.kind==='gasgen'?135:0;
   if(heat)w.temp[i]=min(140000,w.temp[i]+heat)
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
  if(w.heatTick%3)return false;
  heatSources(w,buildings);
  conduct(w);
  return w.heatTick%6===0&&phases(w,buildings,actors)
 }
 return {targets,cryogen,cold,hot,at,label,color,unsafe,init,valid,step,demand,capacity,extract,thaw,mixLiquid,carryLiquid,exchangeLiquid,carryGas}
})();
