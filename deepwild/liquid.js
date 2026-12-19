// w.water is the total fill in eighths. Only non-fresh constituents need
// storage. Four 4-bit quantities fit in one integer, even in a mixed cell.
// Fresh water is the remainder, so an old save needs no migration.
const Liquid=window.Liquid=(()=>{
 'use strict';
 const types={
  water:  {name:'淡水',color:'#a2e9ff',map:'#429afa',density:1},
  sewage: {name:'污水',color:'#dff582',map:'#7d9731',density:1.02},
  brine:  {name:'盐水',color:'#9cfcf6',map:'#23c5d0',density:1.1},
  oil:    {name:'石油',color:'#d8b4ff',map:'#673d8a',density:.8},
  lava:   {name:'岩浆',color:'#ffd487',map:'#ff5617',density:2.7}
 };
 const keys=Object.keys(types);
 const units={water:0,sewage:1,brine:16,oil:256,lava:4096};
 const light=keys.slice().sort((a,b)=>types[a].density-types[b].density);
 const heavy=light.slice().reverse();
 const nonFresh=v=>(v&15)+(v>>4&15)+(v>>8&15)+(v>>12);
 const capacity=8;
 const full=new Set(keys.map(k=>capacity*units[k]));
 function valid(w){
  if(w.liquid===undefined)return true;
  if(!w.liquid||typeof w.liquid!=='object'||Array.isArray(w.liquid))return false;
  return Object.entries(w.liquid).every(([key,v])=>{
   const i=+key;
   return Number.isInteger(i)&&String(i)===key&&i>=0&&i<w.w*w.h&&
    Number.isInteger(v)&&v>0&&v<=0xffff&&!w.tiles[i]&&nonFresh(v)<=w.water[i]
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
  if(k==='lava'&&n&&w.temp)w.temp[i]=82000;
  w.water[i]=n;write(w,i,n*units[k])
 }
 // Internal quantity changes are paired: move, convert, or consume as fuel.
 function change(w,i,k,n){
  w.water[i]+=n;
  if(k!=='water')write(w,i,(w.liquid?.[i]||0)+n*units[k])
 }
 function transfer(w,from,to,n,key){
  if(from===to||!w.water[from]||w.tiles[to]||!(w.water[to]<capacity)||!Number.isInteger(n)||n<1)return 0;
  const take=Math.min(n,w.water[from],capacity-w.water[to]);
  if(!w.liquid?.[from]){
   if(key&&key!=='water')return 0;
   if(w.temp)Thermal.carryLiquid(w,from,to,take);
   w.water[from]-=take;w.water[to]+=take;return take
  }
  // Draw from the bottom when falling, from the surface on an overflow.
  const order=key?[key]:Math.floor(to/w.w)>Math.floor(from/w.w)?heavy:light;
  let left=take;
  for(const k of order){
   const moved=Math.min(left,amount(w,from,k));
   if(!moved)continue;
   if(w.temp)Thermal.carryLiquid(w,from,to,moved,k);
   change(w,from,k,-moved);change(w,to,k,moved);
   left-=moved;if(!left)break
  }
  return take-left
 }
 function flow(w,from,to,n){
  const v=w.liquid?.[from];
  if(v){
   const k=kind(w,from);
   if(k==='lava')n=Math.min(n,1);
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
  const delta=(units[sink]-units[rise])*n;
  write(w,top,(w.liquid[top]||0)-delta);
  write(w,bottom,(w.liquid[bottom]||0)+delta)
 }
 const hot=(w,i)=>!!(w.liquid?.[i]&0xf000);
 // Worker coordinates are at the feet. A full tile also supports a
 // swimmer immediately above its surface, including on a molten pool.
 const lavaContact=(w,i)=>hot(w,i)||hot(w,i-w.w)||w.water[i+w.w]>=6&&hot(w,i+w.w);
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
 const OXYGEN=0,CARBON=1,METHANE=2,HYDROGEN=3,CHLORINE=4,NATURAL=5,STEAM=6,POLLUTED=7;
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
  const air=cells.find(j=>gasHas(w,j,OXYGEN,8)&&Gas.volume(w.gas[j])<=Gas.limit-8);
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
  // Heat can ignite a fuel/oxygen mixture touching the lava, even without oil.
  for(const j of cells)if(gasHas(w,j,OXYGEN,12)){
   const g=w.gas[j];
   if(Gas.amount(g,METHANE)+Gas.amount(g,HYDROGEN)+Gas.amount(g,NATURAL)>=10)Gas.igniteAt(w,j)
  }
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
  change(w,i,'lava',-1);
  // Never entomb an actor, overwrite a utility or erase trapped gas.
  if(w.water[i]||!canHarden(w,i,buildings,actors))return false;
  if(Gas.volume(w.gas[i])+Gas.volume(w.gas[vent])>Gas.limit)return false;
  w.gas[vent]=Gas.combine(w.gas[vent],w.gas[i]);w.gas[i]=0;
  w.tiles[i]=6;
  return true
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
   if(v&0x000f)sewage(w,i,cells);
   if(!w.temp&&(v&0x00f0)){
    const steam=cells.find(j=>gasHas(w,j,STEAM,25)&&Gas.volume(w.gas[j])<=Gas.limit-12);
    if(steam!==undefined)vaporize(w,i,'brine',steam)
   }
   if(v&0x0f00)burn(w,i,cells,flames);
   if(v&0xf000)molten.push(i)
  }
  for(const i of molten)if(quench(w,i,neighbors(w,i),buildings,actors))hardened=true;
  return hardened
 }
 return {types,keys,valid,set,kind,label,amount,transfer,flow,settle,hot,lavaContact,coolant,burnFuel,react,canHarden,vaporize}
})();
