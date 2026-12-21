// All amounts are integer simulation units. 100 is ambient pressure.
// Keep the existing compact O2/CO2/CH4 cells (including vacuum = 0).
// Exotic mixtures and compressed cells use a vector in the same save array.
// Treat vectors as values. A pipe, an atmosphere tile and a snapshot can share one.
(() => {
 'use strict';
 const {min,max,floor,round}=Math;
 // Gas indices are persistent. Append species without reordering old saves.
 const species=['oxygen','carbon','methane','hydrogen','chlorine','natural','steam','polluted','nitrogen','sulfide','ammonia'];
 const keys=['o2','co2','ch4','h2','cl2','ng','steam','polluted','n2','h2s','nh3'];
 const legacyCount=8,nitrogen=8,sulfide=9,ammonia=10;
 const types={
  air:{name:'有氧',color:'#75f6d8',map:'#39b59d',density:2},
  carbon:{name:'二氧化碳',color:'#ffacbf',map:'#ba5a78',density:3},
  methane:{name:'甲烷',color:'#ffdc82',map:'#dfa43f',density:1},
  hydrogen:{name:'氢气',color:'#ffc3f1',map:'#da80cc',density:.4},
  chlorine:{name:'氯气',color:'#d2ff74',map:'#99be37',density:4},
  natural:{name:'天然气',color:'#ffa178',map:'#eb734d',density:1.3},
  steam:{name:'蒸汽',color:'#e9f5ff',map:'#c7dbe5',density:1.5},
  polluted:{name:'污染氧',color:'#d6c871',map:'#b1a14a',density:2.1},
  nitrogen:{name:'氮气',color:'#adbfff',map:'#7988d8',density:1.8},
  sulfide:{name:'硫化氢',color:'#ffd552',map:'#b67723',density:2.45},
  ammonia:{name:'氨气',color:'#ff9fe3',map:'#cc659e',density:1.1},
  thin:{name:'低氧',color:'#cfbaff',map:'#80719f'},
  vacuum:{name:'真空',color:'#9ba9c9',map:'#25304b'}
 };
 const gases=['air',...species.slice(1)],count=species.length;
 const labels=['氧','CO₂','甲烷','氢','氯','天然气','蒸汽','污染氧','氮','硫化氢','氨'];
 const C=128,H=16384,ambient=100,limit=240;
 const compact=(o,c,m)=>o+c*C+m*H;
 function pack(o=0,c=0,m=0,h=0,cl=0,ng=0,steam=0,polluted=0,n2=0,h2s=0,nh3=0){
  return h||cl||ng||steam||polluted||n2||h2s||nh3||o+c+m>ambient?
   [o,c,m,h,cl,ng,steam,polluted,n2,h2s,nh3]:compact(o,c,m)
 }
 function amount(v,k){
  return typeof v==='number'?(k<3?v>>(7*k)&127:0):(v[k]??0)
 }
 function volume(v){
  if(typeof v==='number')return (v&127)+(v>>7&127)+(v>>14);
  let n=0;
  for(let k=0;k<v.length;k++)n+=v[k];
  return n
 }
 function valid(v){
  if(typeof v==='number')return Number.isInteger(v)&&v>=0&&v<=100*H&&volume(v)<=ambient;
  return Array.isArray(v)&&(v.length===legacyCount||v.length===count)&&
   v.every(n=>Number.isInteger(n)&&n>=0)&&volume(v)<=limit
 }
 function vector(v){
  if(typeof v==='number')return [v&127,v>>7&127,v>>14,0,0,0,0,0,0,0,0];
  // Expand old mixtures only on write, never mutate a saved cell in place.
  const a=v.slice();
  while(a.length<count)a.push(0);
  return a
 }
 function encode(a){
  for(let k=3;k<count;k++)if(a[k])return a;
  return a[0]+a[1]+a[2]>ambient?a:compact(a[0],a[1],a[2])
 }
 function add(v,k,n){
  if(!n)return v;
  if(typeof v==='number'&&k<3&&volume(v)+n<=ambient)return v+n*(1<<(7*k));
  const a=vector(v);a[k]+=n;return encode(a)
 }
 function combine(v,other){
  if(!v||!other)return v||other;
  if(typeof v==='number'&&typeof other==='number'&&volume(v)+volume(other)<=ambient)return v+other;
  const a=vector(v);
  for(let k=0;k<count;k++)a[k]+=amount(other,k);
  return encode(a)
 }
 function read(w,i){
  const v=w.gas[i],out={};
  for(let k=0;k<count;k++)out[keys[k]]=amount(v,k);
  return out
 }
 const open=(w,i)=>!w.tiles[i]&&w.water[i]<6;
 const poison=v=>v[4]>=6?'chlorine':v[sulfide]>=4?'sulfide':v[ammonia]>=8?'ammonia':'';
 function breathable(w,i){
  if(!open(w,i))return false;
  const v=w.gas[i];
  if(typeof v==='number')return (v&127)>=28&&(v>>7&127)<38&&(v>>14)<45;
  const oxygen=v[0]+v[7],pressure=volume(v);
  return oxygen>=28&&(!v[nitrogen]||oxygen*100>=28*pressure)&&
   v[1]<38&&v[2]+v[3]+v[5]<45&&!poison(v)&&v[6]<25&&pressure<=125
 }
 function hazard(w,i){
  const v=w.gas?.[i];
  if(!v||typeof v==='number'||!open(w,i))return '';
  const toxic=poison(v);
  if(toxic)return toxic;
  if(v[6]>=25&&(!w.temp||Thermal.at(w,i)>Thermal.hot))return 'steam';
  if(volume(v)>125)return 'pressure';
  return v[7]>=8&&breathable(w,i)?'polluted':''
 }
 // Sustained exposure causes illness. It fades in clean air, faster in bed.
 function exposure(actor,risk,dt,fresh,sleeping=false){
  if(risk==='polluted')actor.exposure=min(15,(actor.exposure||0)+dt);
  else if(fresh&&!risk&&actor.exposure)actor.exposure=max(0,actor.exposure-dt*(sleeping?2:.5));
  if(actor.exposure>=5)actor.sick=true;
  if(actor.sick&&!actor.exposure)actor.sick=false
 }
 function kind(w,i){
  const v=w.gas[i];
  if(!v||!volume(v))return 'vacuum';
  const danger=hazard(w,i);
  if(danger&&danger!=='pressure')return danger;
  if(breathable(w,i))return 'air';
  let best=0,peak=0;
  for(let k=1;k<count;k++){
   const n=amount(v,k);
   if(n>peak){best=k;peak=n}
  }
  if(volume(v)>125&&amount(v,0)>peak)return 'air';
  return peak>=12?gases[best]:'thin'
 }
 function label(v){
  const parts=[];
  for(let k=0;k<count;k++){
   const n=amount(v,k);
   if(n)parts.push(labels[k]+' '+n)
  }
  return parts.join('　')||'真空'
 }
 function describe(w,i,details=true){
  const v=w.gas[i],pressure=volume(v);
  if(!pressure)return '真空 · 无法呼吸';
  const state={chlorine:'氯气中毒',sulfide:'硫化氢中毒',ammonia:'氨气中毒',
   steam:'高温烫伤',polluted:'可呼吸 · 易生病',pressure:'压力危险'}[hazard(w,i)];
  return (state||(breathable(w,i)?'可呼吸':'缺氧'))+' · '+(pressure>100?'高压 ':'气压 ')+pressure+(details?' · '+label(v):'')
 }
 function init(w,air){
  if(w.gas)return;
  w.gas=Array(w.w*w.h).fill(0);w.gasTick=0;
  if(typeof Expedition!=='undefined'&&Expedition.seedGas)Expedition.seedGas(w,air);
  else for(let i=0;i<w.gas.length;i++)if(open(w,i))w.gas[i]=air[i]?100:0
 }
 // Fast path for the three common gases, including pre-expansion saves.
 const coBias=5,cmBias=9,omBias=5;
 // Move a proportional sample into a lower pressure tile. Cumulative
 // rounding ensures the transferred portions always sum to the request.
 function sample(v,n,total){
  const o=round((v&127)*n/total);
  const oc=round(((v&127)+(v>>7&127))*n/total);
  return compact(o,oc-o,n-oc)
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
 function compactPair(g,i,j,top){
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
 // Plan every species pair once, in order of relative density. Positive
 // transfers lift the lighter gas and move the heavier gas down by the same
 // amount. Horizontal mixing is unbiased. Neither operation changes pressure.
 const exchanges=[];
 for(let p=0;p<count;p++)for(let q=0;q<count;q++){
  const d=types[gases[p]].density-types[gases[q]].density;
  if(d>0)exchanges.push([p,q,1+4*d])
 }
 function transfer(source,dest,n,total){
  let sum=0,prev=0;
  for(let k=0;k<count;k++)if(source[k]){
   sum+=source[k];
   const next=round(sum*n/total),moved=next-prev;
   source[k]-=moved;dest[k]+=moved;prev=next
  }
 }
 function pair(w,i,j,top){
  const g=w.gas,left=g[i],right=g[j];
  if(w.temp&&left!==right&&w.temp[i]!==w.temp[j]){
   const delta=volume(left)-volume(right);
   if(delta>1)Thermal.carryGas(w,i,j,delta>>1);
   if(delta< -1)Thermal.carryGas(w,j,i,(-delta)>>1)
  }
  if(typeof left==='number'&&typeof right==='number')return compactPair(g,i,j,top);
  const va=volume(left),vb=volume(right),diff=va-vb;
  if(!diff){
   let mixed=false;
   for(let k=0;k<count;k++){
    const n=amount(left,k);
    if(n!==amount(right,k)||top&&n&&n!==va){mixed=true;break}
   }
   if(!mixed)return
  }
  const a=vector(left),b=vector(right);
  if(diff>1)transfer(a,b,diff>>1,va);
  if(diff< -1)transfer(b,a,-diff>>1,vb);
  const rate=top?20:6.4;
  for(let n=0;n<exchanges.length;n++){
   const e=exchanges[n],p=e[0],q=e[1];
   if(!a[p]&&!b[p]||!a[q]&&!b[q])continue;
   // Using full pressure here rounds every small exchange to zero in a
   // crowded mixture. Scale by the pair's own pressure, damping traces.
   const scale=rate*max(ambient/4,a[p]+a[q],b[p]+b[q]);
   const flow=round((a[p]*b[q]*(top?e[2]:1)-a[q]*b[p])/scale);
   if(!flow)continue;
   const moved=max(-min(a[q],b[p]),min(flow,a[p],b[q]));
   a[p]-=moved;b[p]+=moved;a[q]+=moved;b[q]-=moved
  }
  g[i]=encode(a);g[j]=encode(b)
 }
 function oxygen(w,i,n){
  if(open(w,i))w.gas[i]=add(w.gas[i],0,min(n,max(0,ambient-volume(w.gas[i]))))
 }
 function exhale(w,i,n){
  if(!open(w,i))return;
  const g=w.gas,clean=min(n,amount(g[i],0)),dirty=min(n-clean,amount(g[i],7));
  if(clean||dirty)g[i]=add(add(add(g[i],0,-clean),7,-dirty),1,clean+dirty)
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
 // Each tick turns four parts of hot steam into 1 kJ. Keep partial
 // condensate inside the machine. A blocked discharge stalls before intake.
 function drain(w,i,turbine=false){
  const W=w.w;
  const exits=turbine?[i+W,i-1,i+1]:[i+W,i-1,i+1,i];
  for(const j of exits){
   if(j<0||j>=w.gas.length||Math.abs(i%W-j%W)>1||w.tiles[j]||w.water[j]>=8)continue;
   if(w.temp)Thermal.mixLiquid(w,j,8000,1,'water');
   w.water[j]++;return true
  }
  return false
 }
 function steamPower(w,b,i,cells){
  const turbine=b.kind==='turbine',g=w.gas;
  let left=4,cold=false;
  const draws=[];
  for(const j of cells){
   const n=min(left,amount(g[j],6));
   if(!n)continue;
   if(w.temp&&w.temp[j]<10000){cold=true;continue}
   draws.push([j,n]);left-=n;
   if(!left)break
  }
  if(left){
   if(turbine)b.steamState=cold?'cold':'empty';
   return false
  }
  if(b.condensate===8&&!drain(w,i,turbine)){
   if(turbine)b.steamState='blocked';
   return false
  }
  for(const [j,n] of draws)g[j]=add(g[j],6,-n);
  b.condensate=((b.condensate||0)+4)%12;
  b.fuelKind='steam';
  if(turbine)b.steamState='running';
  return true
 }
 function generate(w,b,i,grid){
  b.active=false;
  if(!grid||grid.power>=grid.limit)return;
  const g=w.gas,cells=intake(w,i,4,-1);
  const air=cells.find(j=>amount(g[j],0)>=2);
  let fuel;
  if(b.kind==='turbine'){
   if(!steamPower(w,b,i,cells))return
  }else if(b.reserve>0)b.reserve--;
  else if(air!==undefined&&(fuel=cells.find(j=>amount(g[j],5)||amount(g[j],2)||amount(g[j],3)))!==undefined){
   const k=amount(g[fuel],5)?5:amount(g[fuel],2)?2:3;
   b.fuelKind=species[k];
   g[fuel]=add(g[fuel],k,-1);
   g[air]=add(g[air],0,-2);
   const out=volume(g[i])<ambient?i:air;
   g[out]=add(g[out],k===3?6:1,1);
   if(k===5)b.reserve=1
  }else if(w.liquid&&Liquid.burnFuel(w,i,cells.find(j=>amount(g[j],0)>=6))){
   b.fuelKind='oil';b.reserve=3
  }else if(!steamPower(w,b,i,cells))return;
  grid.power=min(grid.limit,grid.power+1);b.active=true
 }
 function machinery(w,b,grid){
  if(b.overheated){b.active=false;return}
  const i=b.y*w.w+b.x,g=w.gas;
  if(!open(w,i)){
   if(b.kind==='gasgen'||b.kind==='turbine')b.active=false;
   return
  }
  if(b.kind==='gasgen'||b.kind==='turbine')generate(w,b,i,grid);
  else if(b.active&&b.kind==='vent')oxygen(w,i,24);
  else if(b.active&&(b.kind==='scrubber'||b.kind==='farm')){
   const farm=b.kind==='farm';
   if(farm&&w.gasTick%6)return;
   let remaining=farm?1:6;
   for(const j of intake(w,i,farm?2:3,1)){
    for(const k of farm?[1]:[4,sulfide,ammonia,7,1]){
     const n=min(remaining,amount(g[j],k));
     if(!n)continue;
     g[j]=add(g[j],k,-n);
     if(farm||k===7)g[j]=add(g[j],0,n);
     if(k===ammonia)g[j]=add(g[j],nitrogen,n);
     remaining-=n;if(!remaining)return
    }
   }
  }else if(b.active&&b.kind==='fire'&&w.gasTick%6===0)exhale(w,i,2)
 }
 function react(w,i){
  const g=w.gas,v=g[i],W=w.w;
  if(typeof v==='number')return;
  // Chlorine neutralizes pollution, but an excess remains toxic.
  if(v[4]&&v[7]){
   const clean=min(4,v[7],v[4]*2);
   g[i]=add(add(add(v,4,-Math.ceil(clean/2)),7,-clean),0,clean)
  }
  // Ammonia traps a little CO2 each second, reducing the local gas load.
  if(v[ammonia]&&v[1]&&w.gasTick%6===0){
   const bound=min(2,v[ammonia],v[1]);
   g[i]=add(add(g[i],ammonia,-bound),1,-bound)
  }
  if(!w.temp&&v[6]>=12&&w.gasTick%6===0){
   const cool=j=>w.liquid?Liquid.coolant(w,j):w.water[j];
   if((cool(i)||cool(i+W)||cool(i-W)||i%W&&cool(i-1)||(i+1)%W&&cool(i+1))&&drain(w,i))
    g[i]=add(g[i],6,-12)
  }
 }
 // Nitrogen-rich pockets suppress ignition but do not produce oxygen.
 const inert=v=>amount(v,nitrogen)>0&&amount(v,nitrogen)*2>=volume(v);
 function flammable(v){
  return amount(v,0)>=12&&!inert(v)&&amount(v,2)+amount(v,3)+amount(v,5)+amount(v,sulfide)>=10
 }
 // Flames ignite only fuel mixed with oxygen in the same connected space.
 // A fireball consumes local fuel, makes hot exhaust and raises pressure.
 function igniteAt(w,start){
  const g=w.gas;
  if(!open(w,start))return;
  for(const i of intake(w,start,1,-1)){
   const v=g[i];
   if(!flammable(v))continue;
   if(w.blasts?.some(e=>e.i===i))continue;
   let power=0;
   for(const j of intake(w,i,1,-1)){
    if(inert(g[j]))continue;
    const a=vector(g[j]);
    for(const k of [5,3,2,sulfide]){
     const burnt=min(24,a[k],floor(a[0]/2));
     if(!burnt)continue;
     a[0]-=2*burnt;a[k]-=burnt;
     if(k===sulfide)a[7]+=burnt;
     else if(k!==3)a[1]+=burnt;
     a[6]+=min(limit-volume(a),burnt*(k===5?6:4));
     power+=burnt*(k===5?2:1)
    }
    g[j]=encode(a)
   }
   (w.blasts??=[]).push({i,life:5,power:min(60,power)});
   break
  }
 }
 // Only a clear vertical path to the sky replenishes the outdoor reservoir.
 // A roof or a column of deep water can seal a room above the original terrain.
 function skyline(w){
  const edge=new Uint16Array(w.w);
  for(let x=0;x<w.w;x++){
   let y=0;
   while(y<w.surface[x]&&open(w,y*w.w+x))y++;
   edge[x]=y
  }
  return edge
 }
 // Rising liquids push the existing mixture into the nearest air space.
 // A completely full or sealed pocket retains the excess until pressure falls.
 function displace(w,i){
  const g=w.gas,W=w.w;
  let v=vector(g[i]),remaining=volume(v);
  for(const j of [i-W,i-1,i+1,i+W]){
   if(!remaining)break;
   if(j<0||j>=g.length||Math.abs(j%W-i%W)>1||!open(w,j))continue;
   const n=min(remaining,limit-volume(g[j]));
   if(!n)continue;
   const dest=vector(g[j]);
   if(w.temp)Thermal.carryGas(w,i,j,n);
   transfer(v,dest,n,remaining);
   g[j]=encode(dest);remaining-=n
  }
  g[i]=encode(v)
 }
 function step(w,buildings=[],actors=[],grid=null){
  const g=w.gas,W=w.w,N=g.length;
  w.gasTick=((w.gasTick||0)+1)%12;
  if(w.blasts?.length)w.blasts=w.blasts.filter(e=>--e.life>0);
  const back=w.gasTick&1,sky=skyline(w);
  for(let n=0;n<N;n++){
   const i=back?N-1-n:n;
   if(w.tiles[i])continue;
   if(w.water[i]>=6){
    if(g[i])displace(w,i);
    continue
   }
   const x=i%W;
   if(i<sky[x]*W){
    g[i]=ambient;
    if(i<(sky[x]-1)*W&&(x+1===W||i<sky[x+1]*W))continue
   }
   if(x+1<W&&open(w,i+1))pair(w,i,i+1,false);
   if(i+W<N&&open(w,i+W))pair(w,i,i+W,true);
   if(typeof g[i]!=='number')react(w,i)
  }
  if(w.landing)oxygen(w,w.landing.y*W+w.landing.x,[17,10,14][w.planet]||14);
  for(const spring of w.springs||[])oxygen(w,spring.y*W+spring.x,12);
  if(!(w.gasTick%6))for(const a of actors)exhale(w,floor(a.y)*W+floor(a.x),1);
  for(const b of buildings){
   if(b.kind==='ranch'&&b.count&&w.gasTick%6===0)exhale(w,b.y*W+b.x,b.count);
   if(!grid?.network||b.kind!=='gasgen'&&b.kind!=='turbine')machinery(w,b,grid);
   if(b.active&&(b.kind==='fire'||b.kind==='torch'))igniteAt(w,b.y*W+b.x)
  }
  // Even a fresh-water-only world can absorb a gas. It has no liquid map
  // until a dose actually dissolves.
  return !!(window.Liquid&&w.gasTick%6===0&&Liquid.react(w,buildings,actors))
 }
 window.Gas={species,types,pack,amount,combine,add,read,volume,valid,limit,kind,describe,label,
  init,step,skyline,displace,inert,flammable,igniteAt,machinery,breathable,exhale,hazard,exposure,intake};
})();
