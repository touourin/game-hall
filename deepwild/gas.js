// Planet atmosphere. Three 7-bit partial amounts fit in one JSON-safe integer.
// A full tile holds 100 units. y increases downward. Water and solid walls
// isolate any trapped gas until they are removed. A wooden door is permeable.
(() => {
 'use strict';
 const {min,max,floor,round}=Math;
 const C=128,H=16384;
 const pack=(o2,co2,ch4)=>o2+co2*C+ch4*H;
 const volume=v=>(v&127)+(v>>7&127)+(v>>14);
 const valid=v=>Number.isInteger(v)&&v>=0&&v<=100*H&&volume(v)<=100;
 function read(w,i){
  const v=w.gas[i];
  return {o2:v&127,co2:v>>7&127,ch4:v>>14}
 }
 const open=(w,i)=>!w.tiles[i]&&w.water[i]<6;
 function breathable(w,i){
  const v=w.gas[i];
  return open(w,i)&&(v&127)>=28&&(v>>7&127)<38&&(v>>14)<45
 }
 const types={
  air:{name:'有氧',color:'#75f6d8',map:'#39b59d',density:2},
  carbon:{name:'二氧化碳',color:'#ffacbf',map:'#ba5a78',density:3},
  methane:{name:'甲烷',color:'#ffdc82',map:'#dfa43f',density:1},
  thin:{name:'低氧',color:'#cfbaff',map:'#80719f'}
 };
 // Relative density classes are game units. A larger contrast gives a
 // stronger preference for settling. Keep each swap below half a tile.
 const gravity=(heavy,light)=>1+4*(heavy.density-light.density);
 const coBias=gravity(types.carbon,types.air),cmBias=gravity(types.carbon,types.methane),omBias=gravity(types.air,types.methane);
 function kind(w,i){
  const v=w.gas[i],c=v>>7&127,h=v>>14;
  if(breathable(w,i))return 'air';
  return c>=h&&c>=12?'carbon':h>=12?'methane':'thin'
 }
 function describe(w,i){
  const {o2,co2,ch4}=read(w,i),total=o2+co2+ch4;
  if(!total)return '真空 · 无法呼吸';
  const status=breathable(w,i)?'可呼吸':'缺氧';
  return status+' · 氧 '+o2+'　CO₂ '+co2+'　甲烷 '+ch4
 }
 // Old planetary saves only have the original air map. Seed once from that
 // map, then never overwrite a live mixture while recalculating routes.
 function init(w,air){
  if(w.gas)return;
  const a=w.gas=Array(w.w*w.h).fill(0);
  for(let i=0;i<a.length;i++){
   if(!open(w,i))continue;
   let x=i%w.w,y=floor(i/w.w);
   if(air[i])a[i]=100;
   else if(x>=115&&x<=120&&y>=27&&y<=30)a[i]=pack(0,0,94);
   else if(x>=94&&x<=100&&y>=33&&y<=41)a[i]=pack(0,91,0);
   // The lower pocket has two layers. A shaft releases methane through
   // the roof first, while the carbon dioxide sinks into the pit.
   else if(x>=120&&x<=126&&y>=43&&y<=45)a[i]=y===43?pack(0,0,95):pack(0,95,0);
   else if(y>=w.surface[x]){
    let band=(floor(x/18)+floor(y/9)+w.planet)%4;
    a[i]=band===0?pack(0,0,73):band===1?pack(16,0,0):pack(0,78,0)
   }
  }
  w.gasTick=0
 }
 // Move a proportional sample into a lower pressure tile. Cumulative
 // rounding ensures the transferred portions always sum to the request.
 function sample(v,n,total){
  const o=round((v&127)*n/total);
  const oc=round(((v&127)+(v>>7&127))*n/total);
  return pack(o,oc-o,n-oc)
 }
 // Exchange equal volumes in both directions even at equal pressure.
 // Each pair is ordered heavy/light: CO2 > O2 > CH4. Vertical exchange
 // favors the denser species below; horizontal exchange is unbiased.
 function exchange(a,b,top){
  if(!a||!b)return 0;
  const ao=a&127,ac=a>>7&127,am=a>>14,bo=b&127,bc=b>>7&127,bm=b>>14;
  const rate=top?2000:640;
  const co=round((ac*bo*(top?coBias:1)-ao*bc)/rate),
        cm=round((ac*bm*(top?cmBias:1)-am*bc)/rate),
        om=round((ao*bm*(top?omBias:1)-am*bo)/rate);
  return (C-1)*co+(C-H)*cm+(1-H)*om
 }
 function pair(g,i,j,top){
  let a=g[i],b=g[j];
  if(a===b&&(!top||!a||a<=100||a%H===0||(a&127)===0&&a<H))return;
  const va=volume(a),vb=volume(b),diff=va-vb;
  let move=0;
  if(diff>1)move=sample(a,diff>>1,va);
  if(diff< -1)move=-sample(b,(-diff)>>1,vb);
  a-=move;b+=move;
  const split=exchange(a,b,top);
  g[i]=a-split;g[j]=b+split
 }
 function oxygen(w,i,amount){
  if(!open(w,i))return;
  const v=w.gas[i],space=100-volume(v);
  w.gas[i]=v+min(space,amount)
 }
 function exhale(w,i,n){
  if(!open(w,i))return;
  const used=min(n,w.gas[i]&127);
  w.gas[i]+=used*(C-1)
 }
 // A machine cannot draw through a wall or flooded cell, including at corners.
 function intake(w,i,radius,dir){
  const q=[i],W=w.w,order=[dir*W,-1,1,-dir*W];
  for(let layer=0,start=0;layer<radius;layer++){
   const end=q.length;
   for(;start<end;start++)for(let d of order){
    const j=q[start]+d;
    if(j<0||j>=w.gas.length||d===1&&!(j%W)||d===-1&&!(q[start]%W)||!open(w,j)||q.includes(j))continue;
    q.push(j)
   }
  }
  return q
 }
 function machinery(w,b,grid){
  const i=b.y*w.w+b.x,g=w.gas;
  if(!open(w,i)){
   if(b.kind==='gasgen')b.active=false;
   return
  }
  if(b.kind==='gasgen'){
   b.active=false;
   if(!grid||grid.power>=grid.limit)return;
   const cells=intake(w,i,4,-1),fuel=cells.find(j=>g[j]>>14),air=cells.find(j=>(g[j]&127)>=2);
   if(fuel===undefined||air===undefined)return;
   g[fuel]-=H;g[air]-=2;
   g[volume(g[i])<100?i:air]+=C;
   grid.power=min(grid.limit,grid.power+1);b.active=true;
  }else if(b.active&&b.kind==='vent'){
   oxygen(w,i,24)
  }else if(b.active&&(b.kind==='scrubber'||b.kind==='farm')){
   if(b.kind==='farm'&&w.gasTick%6)return;
   let remaining=b.kind==='farm'?1:6;
   for(const j of intake(w,i,b.kind==='farm'?2:3,1)){
    const take=min(remaining,g[j]>>7&127);
    g[j]-=take*(b.kind==='farm'?C-1:C);
    if(!(remaining-=take))break
   }
  }else if(b.active&&b.kind==='fire'&&w.gasTick%6===0)exhale(w,i,2)
 }
 function step(w,buildings=[],actors=[],grid=null){
  const g=w.gas,W=w.w,N=g.length;
  w.gasTick=((w.gasTick||0)+1)%12;
  // The surface is an open reservoir. Start below the first possible
  // excavation to avoid simulating thousands of identical sky tiles.
  const back=w.gasTick&1;
  for(let n=0;n<N;n++){
   const i=back?N-1-n:n;
   if(w.tiles[i]||w.water[i]>=6)continue;
   const x=i%W;
   if(i<w.surface[x]*W){
    g[i]=100;
    if(i<(w.surface[x]-1)*W)continue
   }
   if(x+1<W&&open(w,i+1))pair(g,i,i+1,false);
   if(i+W<N&&open(w,i+W))pair(g,i,i+W,true)
  }
  if(w.landing)oxygen(w,w.landing.y*W+w.landing.x,[17,10,14][w.planet]||14);
  for(const spring of w.springs||[])oxygen(w,spring.y*W+spring.x,12);
  if(!(w.gasTick%6))for(const a of actors)exhale(w,floor(a.y)*W+floor(a.x),1);
  for(const b of buildings)if(!grid?.network||b.kind!=='gasgen')machinery(w,b,grid)
 }
 window.Gas={machinery,init,step,read,pack,valid,volume,breathable,types,kind,describe,exhale};
})();
