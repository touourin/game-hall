// w.water is the total fill in eighths. Only non-fresh constituents need
// storage. Eight 4-bit quantities fit in one unsigned 32-bit number. The original
// four occupy the same low digits even when loading pre-expansion saves.
// Fresh water is the remainder, so an old save needs no migration.
const Liquid=window.Liquid=(()=>{
 'use strict';
 const types={
  water:  {name:'淡水',color:'#a2e9ff',map:'#429afa',density:1},
  sewage: {name:'污水',color:'#dff582',map:'#7d9731',density:1.02},
  brine:  {name:'盐水',color:'#9cfcf6',map:'#23c5d0',density:1.1},
  oil:    {name:'石油',color:'#d8b4ff',map:'#673d8a',density:.8},
  lava:   {name:'岩浆',color:'#ffd487',map:'#ff5617',density:2.7,initial:820,mass:40},
  lox:    {name:'液氧',color:'#c2ddff',map:'#658bfe',density:1.14,initial:-205,mass:6},
  lhydrogen:{name:'液氢',color:'#f3d6ff',map:'#bd8ff6',density:.07,initial:-265,mass:6},
  acid:   {name:'硫酸',color:'#efff91',map:'#8edd26',density:1.84},
  metal:  {name:'液态金属',color:'#ffebb4',map:'#ee8d54',density:7,initial:1080,mass:20}
 };
 const keys=Object.keys(types);
 const units=Object.fromEntries(keys.map((k,i)=>[k,i?16**(i-1):0]));
 const light=keys.slice().sort((a,b)=>types[a].density-types[b].density);
 const heavy=light.slice().reverse();
 function nonFresh(v){
  // The top digit can have its high bit set (eight units of metal).
  let sum=0;
  for(;v;v>>>=4)sum+=v&15;
  return sum
 }
 const capacity=8;
 // A radiator skips molten cells. Its largest possible receiving mass is
 // a cell filled with the heaviest non-molten liquid.
 const maxSinkMass=capacity*Math.max(...keys.filter(k=>k!=='lava'&&k!=='metal').map(k=>types[k].mass||1));
 const full=new Set(keys.map(k=>capacity*units[k]));
 function valid(w){
  if(w.liquid===undefined)return true;
  if(!w.liquid||typeof w.liquid!=='object'||Array.isArray(w.liquid))return false;
  return Object.entries(w.liquid).every(([key,v])=>{
   const i=+key;
   return Number.isInteger(i)&&String(i)===key&&i>=0&&i<w.w*w.h&&
    Number.isInteger(v)&&v>0&&v<=0xffffffff&&!w.tiles[i]&&nonFresh(v)<=w.water[i]
  })
 }
 function amount(w,i,k){
  if(!w.water[i])return 0;
  const v=w.liquid?.[i]||0;
  return k==='water'?w.water[i]-nonFresh(v):(v/units[k])&15
 }
 function kind(w,i){
  if(!w.water[i])return '';
  if(!w.liquid?.[i])return 'water';
  let best='',peak=0;
  for(const k of light){
   const n=amount(w,i,k);
   if(n>peak){best=k;peak=n}
  }
  return best
 }
 function label(w,i){
  const parts=[];
  for(const k of light){
   const n=amount(w,i,k);
   if(n)parts.push(types[k].name+' '+n)
  }
  return parts.join('　')
 }
 function write(w,i,v){
  if(v)(w.liquid??={})[i]=v;
  else if(w.liquid)delete w.liquid[i]
 }
 function set(w,i,k,n){
  if(!Object.hasOwn(units,k)||!Number.isInteger(n)||n<0||n>capacity||
    !Number.isInteger(i)||i<0||i>=w.water.length||w.tiles[i]&&n)throw Error('Invalid liquid cell');
  if(types[k].initial!==undefined&&n&&w.temp)w.temp[i]=types[k].initial*100;
  w.water[i]=n;write(w,i,n*units[k])
 }
 // Internal quantity changes are paired: move, convert, or consume as fuel.
 function change(w,i,k,n){
  w.water[i]+=n;
  if(k!=='water')write(w,i,(w.liquid?.[i]||0)+n*units[k])
 }
 function transfer(w,from,to,n,key,route){
  if(from===to||!w.water[from]||w.tiles[to]||!(w.water[to]<capacity)||!Number.isInteger(n)||n<1)return 0;
  const take=Math.min(n,w.water[from],capacity-w.water[to]);
  if(!w.liquid?.[from]){
   if(key&&key!=='water')return 0;
   if(w.temp)Thermal.carryLiquid(w,from,to,take,'water',route);
   w.water[from]-=take;w.water[to]+=take;return take
  }
  // Draw from the bottom when falling, from the surface on an overflow.
  const order=key?[key]:Math.floor(to/w.w)>Math.floor(from/w.w)?heavy:light;
  let left=take;
  for(const k of order){
   const moved=Math.min(left,amount(w,from,k));
   if(!moved)continue;
   if(w.temp)Thermal.carryLiquid(w,from,to,moved,k,route);
   change(w,from,k,-moved);change(w,to,k,moved);
   left-=moved;if(!left)break
  }
  return take-left
 }
 function flow(w,from,to,n){
  const v=w.liquid?.[from];
  if(v){
   const k=kind(w,from);
   if(k==='lava'||k==='metal')n=Math.min(n,1);
   if(k==='oil')n=Math.min(n,3)
  }
  return transfer(w,from,to,n)
 }
 // At equal fill the volume solver is at rest. Exchange equal quantities
 // across a vertical interface until the denser component is underneath.
 function settle(w,top,bottom){
  if(!w.water[top]||!w.water[bottom]||!w.liquid?.[top]&&!w.liquid?.[bottom])return;
  // Identical *mixtures* still separate. Only a full column of a single
  // constituent may skip the density comparison.
  if(w.liquid[top]===w.liquid[bottom]&&full.has(w.liquid[top]))return;
  const sink=heavy.find(k=>amount(w,top,k)),rise=light.find(k=>amount(w,bottom,k));
  if(types[sink].density<=types[rise].density)return;
  const n=Math.min(2,amount(w,top,sink),amount(w,bottom,rise));
  if(w.temp&&w.temp[top]!==w.temp[bottom]){
   Thermal.exchangeLiquid(w,top,bottom,n*(types[sink].mass||1),n*(types[rise].mass||1))
  }
  const delta=(units[sink]-units[rise])*n;
  write(w,top,(w.liquid[top]||0)-delta);
  write(w,bottom,(w.liquid[bottom]||0)+delta)
 }
 const hot=(w,i)=>!!(w.liquid?.[i]&0xf000f000);
 const cryogenic=(w,i)=>!!(w.liquid?.[i]&0x00ff0000);
 function mass(w,i){
  const v=w.liquid?.[i];
  if(!v)return w.water[i];
  return w.water[i]+(types.lava.mass-1)*((v>>>12)&15)+(types.lox.mass-1)*((v>>>16)&15)+
   (types.lhydrogen.mass-1)*((v>>>20)&15)+(types.metal.mass-1)*(v>>>28)
 }
 // Feet, head, or the pool supporting a swimmer.
 function hazard(w,i){
  if(!w.liquid)return '';
  const below=w.water[i+w.w]>=6?w.liquid[i+w.w]:0;
  const v=w.liquid[i]|w.liquid[i-w.w]|below;
  return v&0xf000?'lava':v&0xf0000000?'metal':v&0xf000000?'acid':''
 }
 const lavaContact=(w,i)=>hazard(w,i)==='lava';
 const coolant=(w,i)=>!!w.water[i]&&(!w.liquid?.[i]||amount(w,i,'water')>0||amount(w,i,'sewage')>0);
 function neighbors(w,i){
  const cells=[i],W=w.w;
  if(i>=W)cells.push(i-W);
  if(i%W)cells.push(i-1);
  if(i%W<W-1)cells.push(i+1);
  if(i+W<w.water.length)cells.push(i+W);
  return cells
 }
 // A generator can skim a pool touching its inlet, without drawing
 // through a wall. Oxygen is spent only if there is oil to burn.
 function burnFuel(w,i,air){
  if(!w.liquid||air===undefined)return false;
  const j=neighbors(w,i).find(j=>amount(w,j,'oil'));
  if(j===undefined)return false;
  change(w,j,'oil',-1);
  w.gas[air]=Gas.add(Gas.add(w.gas[air],OXYGEN,-6),CARBON,6);
  return true
 }
 // React at exposed surfaces once per second, after the gas exchange.
 // One liquid unit of water is exactly twelve units of steam in either direction.
 const OXYGEN=0,CARBON=1,CHLORINE=4,STEAM=6,POLLUTED=7,SULFIDE=9,AMMONIA=10;
 const gasCell=(w,i)=>!w.tiles[i]&&w.water[i]<6;
 const gasHas=(w,i,k,n)=>gasCell(w,i)&&Gas.amount(w.gas[i],k)>=n;
 function vaporize(w,i,k,vent){
  if(vent===undefined||Gas.volume(w.gas[vent])>Gas.limit-12)return false;
  change(w,i,k,-1);
  if(w.temp)Thermal.carryGas(w,i,vent,12);
  w.gas[vent]=Gas.add(w.gas[vent],STEAM,12);
  return true
 }
 function sewage(w,i,cells){
  const disinfect=cells.find(j=>gasHas(w,j,CHLORINE,2));
  if(disinfect!==undefined){
   w.gas[disinfect]=Gas.add(w.gas[disinfect],CHLORINE,-2);
   change(w,i,'sewage',-1);change(w,i,'water',1);
   return
  }
  const surface=cells.find(j=>gasHas(w,j,OXYGEN,1));
  if(surface===undefined)return;
  const v=w.gas[surface],n=Math.min(4,Gas.amount(v,OXYGEN));
  w.gas[surface]=Gas.add(Gas.add(v,OXYGEN,-n),POLLUTED,n)
 }
 function burn(w,i,cells,flames){
  if(!cells.some(j=>flames.has(j)||hot(w,j)))return;
  const air=cells.find(j=>gasHas(w,j,OXYGEN,8)&&Gas.volume(w.gas[j])<=Gas.limit-8&&
   !Gas.inert(w.gas[j]));
  if(air===undefined)return;
  change(w,i,'oil',-1);
  const exhaust=Gas.add(Gas.add(w.gas[air],OXYGEN,-8),CARBON,8);
  w.gas[air]=Gas.add(exhaust,STEAM,8);
  Gas.igniteAt(w,air);
  if(!w.blasts?.some(e=>e.i===air))(w.blasts??=[]).push({i:air,life:5,power:14})
 }
 function canHarden(w,i,buildings,actors){
  const x=i%w.w,y=Math.floor(i/w.w),here=p=>p.x===x&&p.y===y;
  if(w.pipes?.[i]!==undefined||w.ducts?.[i]!==undefined||w.wires?.[i]||w.heatPipes?.[i])return false;
  if(w.landing&&Math.abs(x-w.landing.x)<=1&&Math.abs(y-w.landing.y)<=2)return false;
  if(w.springs?.some(o=>x===o.x&&(y===o.y||y===o.y+1)))return false;
  return !buildings.some(b=>b.x===x&&b.y>=y&&b.y<=y+(b.kind==='camp'?2:1))&&!w.props?.some(here)&&
   !actors.some(a=>Math.abs(a.x-x)<=.5&&y>=a.y-1&&y<=a.y+2)
 }
 function quench(w,i,cells,buildings,actors){
  for(const j of cells)if(gasCell(w,j)&&Gas.flammable(w.gas[j]))Gas.igniteAt(w,j);
  const metal=!amount(w,i,'lava');
  if(metal&&(!w.temp||w.temp[i]<10000))return false;
  const source=cells.find(j=>coolant(w,j)||amount(w,j,'brine'));
  if(source===undefined)return false;
  const k=amount(w,source,'water')?'water':amount(w,source,'brine')?'brine':'sewage';
  // Vent from either side of the contact. In a completely submerged joint
  // allow steam to rise up the connected liquid column, never through rock.
  let vent;
  for(const j of [...cells,...neighbors(w,source)]){
   if(j!==i&&gasCell(w,j)&&Gas.volume(w.gas[j])<=Gas.limit-12){vent=j;break}
  }
  if(vent===undefined){
   for(let j=source-w.w;j>=0&&!w.tiles[j];j-=w.w){
    if(w.water[j]>=6)continue;
    if(j!==i)vent=j;
    break
   }
  }
  if(!vaporize(w,source,k,vent))return false;
  if(metal){
   // The metal exchanges heat, then solidifies in the thermal step.
   w.temp[i]-=Math.round(3200/Thermal.capacity(w,i));
   return false
  }
  change(w,i,'lava',-1);
  // Never entomb an actor, overwrite a utility or erase trapped gas.
  if(w.water[i]||!canHarden(w,i,buildings,actors))return false;
  if(Gas.volume(w.gas[i])+Gas.volume(w.gas[vent])>Gas.limit)return false;
  w.gas[vent]=Gas.combine(w.gas[vent],w.gas[i]);w.gas[i]=0;
  w.tiles[i]=6;
  return true
 }
 function replace(w,i,from,to){
  change(w,i,from,-1);change(w,i,to,1)
 }
 // Local game reactions share a face or a cell and use discrete doses.
 // Corrosion strips a copper deposit without opening a path under buildings.
 function acid(w,i,cells){
  const base=cells.find(j=>gasHas(w,j,AMMONIA,4));
  if(base!==undefined){
   w.gas[base]=Gas.add(w.gas[base],AMMONIA,-4);
   replace(w,i,'acid','brine');return
  }
  const water=cells.find(j=>amount(w,j,'water'));
  if(water!==undefined){
   replace(w,water,'water','sewage');replace(w,i,'acid','sewage');
   if(w.temp)w.temp[i]=Math.min(140000,w.temp[i]+800);
   return
  }
  const vein=cells.find(j=>w.tiles[j]===4);
  if(vein===undefined)return;
  w.tiles[vein]=2;replace(w,i,'acid','sewage');
  return true
 }
 // Process wet gas interfaces as fresh water itself has no sparse entry.
 function dissolve(w){
  for(let i=0;i<w.gas.length;i++){
   const v=w.gas[i];
   if(typeof v==='number'||!(v[SULFIDE]>=4||v[AMMONIA]>=4)||!gasCell(w,i))continue;
   const cells=neighbors(w,i);
   if(v[AMMONIA]>=4&&cells.some(j=>amount(w,j,'acid')))continue;
   const water=cells.find(j=>amount(w,j,'water'));
   if(water===undefined)continue;
   if(v[SULFIDE]>=4&&Gas.amount(v,OXYGEN)>=4){
    w.gas[i]=Gas.add(Gas.add(v,SULFIDE,-4),OXYGEN,-4);
    replace(w,water,'water','acid')
   }else if(v[AMMONIA]>=4){
    w.gas[i]=Gas.add(v,AMMONIA,-4);
    replace(w,water,'water','sewage')
   }
  }
 }
 function react(w,buildings=[],actors=[]){
  const flames=new Set();
  for(const b of buildings)if(b.active&&(b.kind==='fire'||b.kind==='torch'))flames.add(b.y*w.w+b.x);
  let hardened=false;
  // Do not let one contact both create and consume a new steam pocket in the
  // same tick. Resolve heat after distillation and oil fires.
  const molten=[];
  for(const id in w.liquid){
   const i=Number(id),v=w.liquid[i],cells=neighbors(w,i);
   if(v&0x0f000000&&acid(w,i,cells))hardened=true;
   if(v&0x000f)sewage(w,i,cells);
   if(!w.temp&&(v&0x00f0)){
    const steam=cells.find(j=>gasHas(w,j,STEAM,25)&&Gas.volume(w.gas[j])<=Gas.limit-12);
    if(steam!==undefined)vaporize(w,i,'brine',steam)
   }
   if(v&0x0f00)burn(w,i,cells,flames);
   if(v&0xf000f000)molten.push(i)
  }
  dissolve(w);
  for(const i of molten)if(quench(w,i,neighbors(w,i),buildings,actors))hardened=true;
  return hardened
 }
 return {types,keys,capacity,maxSinkMass,valid,set,kind,label,amount,transfer,flow,settle,hot,cryogenic,mass,hazard,lavaContact,coolant,burnFuel,react,canHarden,vaporize,change}
})();
