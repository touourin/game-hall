// A capture order owns a pen slot from the time it is issued. Only a resident
// who has reached the animal can consume feed and move it out of the wild list.
const WildCapture=(()=>{
 'use strict';
 const isCapture=j=>j?.kind==='capture';
 const idOK=id=>Number.isSafeInteger(id)&&id>0;
 const slot=b=>b.y*w.w+b.x;
 const owned=(b,seat)=>seat==null||b.owner==null||b.owner===seat;
 const orders=()=>s?.colony?.orders||[];
 const feed=j=>Husbandry.animals[j.species].feed;
 const room=b=>b.lure?0:Husbandry.capacity-b.count;
 const pen=j=>at(j.ranch%w.w,floor(j.ranch/w.w));
 // CrewPaths measures from the worker's waist, so use a short reach to
 // exclude targets two rows above the worker's feet.
 const reach=1.25;
 const reachable=(f,b)=>Number.isFinite(CrewPaths.distance(f,b.x,b.y,reach));
 function reserved(b){
  if(b?.kind!=='ranch')return 0;
  const i=slot(b);
  return orders().reduce((n,j)=>n+Number(isCapture(j)&&j.ranch===i),0)
 }
 function available(animal,seat){
  return s.buildings.filter(b=>b.kind==='ranch'&&b.species===animal.species&&owned(b,seat))
 }
 function hint(animal,seat){
  if(!w.landing||!animal||!idOK(animal.id)||!(animal.health>0)||!s.seen[slot(animal)])return '野生动物已离开探索范围';
  if(animal.young>0)return '幼崽受保护，长大后才能捕捉';
  if(orders().some(j=>isCapture(j)&&j.animal===animal.id))return '已有捕捉工单';
  const pens=available(animal,seat);
  if(!pens.length)return '需要'+(seat==null?'':'本队的')+Husbandry.animals[animal.species].name+'牧场';
  const free=pens.filter(b=>room(b)>reserved(b));
  if(!free.length)return pens.some(b=>b.lure)?'牧场已放诱饵，请等首只入住':'牧场已满或栏位已预留';
  if(free.every(b=>Husbandry.stress(b)))return '牧场不适宜 · '+Husbandry.stress(free[0]);
  if(!s.inv[feed(animal)])return '捕捉需 1 份'+names[feed(animal)];
  return ''
 }
 function plan(id,seat){
  const animal=idOK(id)&&Wildlife.find(id);
  const why=hint(animal,seat);
  if(why)return why;
  const pens=available(animal,seat).filter(b=>room(b)>reserved(b)&&!Husbandry.stress(b));
  const distance=b=>dist(b.x,b.y,animal.x,animal.y);
  pens.sort((a,b)=>distance(a)-distance(b));
  // Prefer a reachable stable when a wall splits two otherwise suitable pens.
  let target=pens[0];
  if(pens.length>1){
   const fields=s.colony.crew.filter(a=>owned(a,seat)).map(a=>CrewPaths.field(w,s.buildings,a.x,a.y,{safe:true}));
   target=pens.find(b=>fields.some(f=>reachable(f,b)&&reachable(f,animal)))||target
  }
  const {species,x,y}=animal;
  const j={kind:'capture',animal:id,species,x,y,ranch:slot(target),priority:0,carrying:false};
  if(seat!=null)j.owner=seat;
  return j
 }
 function stale(j){
  const b=pen(j);
  if(b?.kind!=='ranch'||b.species!==j.species||!owned(b,j.owner)||room(b)<=0)return true;
  if(j.carrying)return !j.captive;
  const a=Wildlife.find(j.animal);
  return !a||a.health<=0||a.young>0||a.species!==j.species||!s.seen[slot(a)]
 }
 function follow(j){
  if(j.carrying)return false;
  const a=Wildlife.find(j.animal);
  if(!a||!s.seen[slot(a)]||a.x===j.x&&a.y===j.y)return false;
  j.x=a.x;j.y=a.y;
  return true
 }
 function reason(j){
  if(stale(j))return '目标或牧场已失效';
  const why=Husbandry.stress(pen(j));
  if(why)return '牧场不适宜 · '+why;
  if(!j.carrying&&!s.inv[feed(j)])return '捕捉需 1 份'+names[feed(j)];
  return ''
 }
 function canReturn(f,j){return j.carrying||reachable(f,pen(j))}
 function contact(a,j){
  return !block(j.x,j.y)&&dist(a.x,a.y,j.x,j.y)<=1.75&&canSee(a.x+.5,a.y,j.x+.5,j.y+.5)
 }
 function pickup(a,j){
  if(j.carrying||reason(j)||follow(j)||!contact(a,j)||!CrewPaths.standable(w,s.buildings,a.x,a.y))return false;
  const b=pen(j);
  const path=CrewPaths.route(CrewPaths.field(w,s.buildings,a.x,a.y,{safe:true}),b.x,b.y,reach);
  if(!path)return false;
  const animal=Wildlife.take(j.animal);
  if(!animal)return false;
  s.inv[feed(j)]--;
  Object.assign(j,{x:b.x,y:b.y,carrying:true,carrier:a.id,captive:animal});
  float(a.x,a.y-1,'捕获 · 护送回栏');
  return path
 }
 function deliver(a,j){
  if(!j.carrying||j.carrier!==a.id||reason(j)||!contact(a,j))return false;
  if(Husbandry.admit(pen(j),j.captive)===false)return false;
  delete j.captive;
  return true
 }
 function release(j){
  if(!j.captive)return;
  const a=s.colony.crew[j.carrier]||j.captive;
  if(!Wildlife.find(j.animal))Wildlife.release(j.captive,a.x,a.y);
  delete j.captive
 }
 function valid(j,crew){
  if(!idOK(j.animal)||!Number.isInteger(j.ranch)||j.ranch<224||j.ranch>=224*113||
    !Number.isInteger(j.x)||j.x<0||j.x>=224||!Number.isInteger(j.y)||j.y<1||j.y>=113||
    typeof j.species!=='string'||!Object.hasOwn(Husbandry.animals,j.species)||
    j.owner!==undefined&&![0,1].includes(j.owner)||typeof j.carrying!=='boolean'||
    ![0,1].includes(j.priority)||Object.keys(j).some(k=>!fields.has(k)))return false;
  if(!j.carrying)return j.carrier===undefined&&j.captive===undefined;
  const a=crew[j.carrier],o=j.captive;
  return Number.isInteger(j.carrier)&&!!a&&owned(a,j.owner)&&j.ranch===j.y*224+j.x&&
    o?.id===j.animal&&o.species===j.species&&o.young===0&&Number.isFinite(o.health)&&o.health>0&&o.health<=100
 }
 const fields=new Set(['kind','animal','species','x','y','ranch','priority','owner','carrying','carrier','captive']);
 function validOrders(world,buildings,list,crew){
  const animals=new Set(),workers=new Set(),slots=new Map();
  for(const j of list){
   if(!isCapture(j))continue;
   if(!world.landing||!valid(j,crew)||animals.has(j.animal)||!(j.animal<world.ecology?.nextId))return false;
   animals.add(j.animal);
   const b=buildings.find(o=>o.kind==='ranch'&&o.y*world.w+o.x===j.ranch);
   if(!b||!owned(b,j.owner)||b.species!==j.species)return false;
   const count=(slots.get(b)||0)+1;
   if(count>room(b))return false;
   slots.set(b,count);
   const a=world.wildlife?.find(o=>o.id===j.animal);
   if(j.carrying){
    if(a||workers.has(j.carrier)||!Wildlife.validAnimal(world,j.captive))return false;
    workers.add(j.carrier)
   }else if(a&&(a.species!==j.species||a.young>0))return false
  }
  return true
 }
 return {hint,reserved,plan,stale,reason,feed,reach,follow,canReturn,pickup,deliver,release,valid,validOrders}
})();
