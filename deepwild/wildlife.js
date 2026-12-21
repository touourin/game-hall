// Planet-local encounters, independent of the camera, fog and expedition leader.
// Persist both the random stream and the remaining simulation time on each planet.
const Wildlife=(()=>{
 'use strict';
 const interval=30,animalLimit=14,plantLimit=12;
 const plantChance=.18,animalChance=.10,pairDistance=4,birthChance=.12;
 const species=Object.keys(Husbandry.animals);
 const range=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max;
 const inside=(z,x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>0&&x<z.w-1&&y>0&&y<z.h-1;
 function validAnimal(z,a){
  return a&&Number.isInteger(a.id)&&a.id>0&&a.id<=2147483647&&species.includes(a.species)&&
   inside(z,a.x,a.y)&&inside(z,a.fromX,a.fromY)&&Math.abs(a.fromX-a.x)<=1&&Math.abs(a.fromY-a.y)<=1&&
   [1,-1].includes(a.dir)&&range(a.move,1)&&range(a.health,100)&&a.health>0&&
   range(a.young,Husbandry.juvenileTime)&&range(a.wait,10)&&range(a.cooldown,Husbandry.gestation)
 }
 function valid(z,orders=[]){
  const e=z.ecology,list=z.wildlife;
  if(e===undefined&&list===undefined)return !orders.some(j=>j.kind==='capture');
  if(!e||!Number.isInteger(e.seed)||!range(e.seed,0xffffffff)||!range(e.until,interval)||
    !Number.isInteger(e.nextId)||e.nextId<1||e.nextId>2147483648||
    !Array.isArray(list)||list.length+orders.filter(j=>j.carrying).length>animalLimit)return false;
  return list.every(a=>validAnimal(z,a)&&a.id<e.nextId)&&
   new Set(list.map(a=>a.id)).size===list.length&&new Set(list.map(a=>a.y*z.w+a.x)).size===list.length
 }
 function roll(){
  const e=w.ecology;
  e.seed=(Math.imul(e.seed,1664525)+1013904223)>>>0;
  return e.seed/4294967296
 }
 const pick=list=>list[Math.floor(roll()*list.length)];
 const find=id=>w.wildlife?.find(a=>a.id===id);
 const animalAt=(x,y)=>w.wildlife?.find(a=>a.x===x&&a.y===y);
 const occupied=(x,y)=>animalAt(x,y)||s.colony.crew.some(a=>a.x===x&&(a.y===y||a.y-1===y));
 const terrain=(x,y)=>inside(w,x,y)&&!block(x,y)&&!w.water[y*w.w+x]&&!Expedition.protectedCell(x,y);
 const ground=(x,y)=>terrain(x,y)&&!!block(x,y+1);
 const vacant=(x,y)=>!occupied(x,y)&&!thing(x,y)&&!at(x,y)&&!at(x,y+1)&&
  !s.colony.orders.some(j=>j.x===x&&j.y>=y&&j.y<=y+1);
 function suitable(x,y,spec){
  if(!Geology.freshAir(w,x,y))return false;
  const t=Thermal.at(w,y*w.w+x);
  return t>=spec.min&&t<=spec.max
 }
 // An infrequent successful roll gets one search across the current terrain.
 // Draw from both surface and cave floors so newly dug rooms have a chance too.
 function site(accept){
  const upper=[],lower=[];
  for(let x=1;x<w.w-1;x++)for(let y=1;y<w.h-1;y++){
   const i=y*w.w+x;
   if(w.tiles[i]||!w.tiles[i+w.w]||!ground(x,y)||!vacant(x,y)||!accept(x,y))continue;
   (y<w.surface[x]?upper:lower).push({x,y})
  }
  if(!upper.length)return pick(lower);
  return pick(lower.length&&roll()<.5?lower:upper)
 }
 function sprout(){
  if(w.props.filter(p=>p.natural).length>=plantLimit)return;
  const spot=site((x,y)=>!block(x,y-1)&&!at(x,y-1)&&suitable(x,y,{min:-8,max:46}));
  if(!spot)return;
  const {x,y}=spot;
  let kind=pick(y<w.surface[x]?['fern','berry','tree']:['mushroom','mushroom','fern']);
  if(kind==='tree'&&[1,2,3,4,5].some(n=>!terrain(x,y-n)||!vacant(x,y-n)))kind='fern';
  w.props.push({kind,x,y,natural:true,alien:!!w.landing})
 }
 // Include animals already in a resident's arms in the population budget so
 // cancellation can always return the same animal without overflowing the save.
 const room=()=>w.wildlife.length+s.colony.orders.filter(j=>j.carrying).length<animalLimit&&w.ecology.nextId<=2147483647;
 function add(key,x,y,young=0){
  if(!room())return;
  const animal={id:w.ecology.nextId++,species:key,x,y,fromX:x,fromY:y,move:1,dir:roll()<.5?-1:1,
   young,health:100,wait:1+roll()*3,cooldown:0};
  w.wildlife.push(animal);
  return animal
 }
 function populate(key,starter=false){
  const spec=Husbandry.animals[key];
  const p=site((x,y)=>suitable(x,y,spec)&&
   (starter?y===w.landing.y&&Math.abs(x-w.landing.x)<=8:dist(x,y,w.landing.x,w.landing.y)>10));
  if(p)return add(key,p.x,p.y)
 }
 function init(){
  if(w.ecology)return;
  const mixed=Math.imul(w.seed^(w.seed>>>16),0x85ebca6b);
  w.ecology={seed:(mixed^0xa7f41d8b)>>>0,until:interval,nextId:1};
  w.wildlife=[];
  if(!w.landing)return;
  // One random encounter in the starting cavern, with sparse pairs further out.
  const first=pick(species);
  if(!populate(first,true)){
   for(const key of species)if(key!==first&&populate(key,true))break
  }
  for(const key of species){
   const a=populate(key);
   if(a&&roll()<.5)neighbour(a)
  }
 }
 function take(id){
  const i=w.wildlife.findIndex(a=>a.id===id);
  if(i>=0)return w.wildlife.splice(i,1)[0]
 }
 function release(a,x,y){
  if(find(a.id))return;
  // Prefer nearby ground, then the worker's open tile if the room is flooded.
  const points=[{x,y}];
  for(let r=1;r<=5;r++)for(let u=-r;u<=r;u++)for(let v=-r;v<=r;v++){
   if(Math.max(Math.abs(u),Math.abs(v))===r&&canSee(x+.5,y+.5,x+u+.5,y+v+.5))points.push({x:x+u,y:y+v})
  }
  const free=p=>inside(w,p.x,p.y)&&!block(p.x,p.y)&&!animalAt(p.x,p.y);
  const p=points.find(p=>free(p)&&ground(p.x,p.y)&&!at(p.x,p.y))||points.find(free)||
   site((x,y)=>suitable(x,y,Husbandry.animals[a.species]));
  if(!p)return;
  Object.assign(a,{x:p.x,y:p.y,fromX:p.x,fromY:p.y,move:1,wait:2});
  w.wildlife.push(a)
 }
 // Ground dwellers can climb one step. A bird can hover up to three tiles
 // above a ledge, and must have a clear passage for every individual move.
 function options(a){
  const bird=a.species==='glider',spec=Husbandry.animals[a.species];
  const candidates=[];
  for(const dx of [a.dir,-a.dir,0])for(const dy of [0,1,-1]){
   const x=a.x+dx,y=a.y+dy;
   if((!dx&&!dy)||!terrain(x,y)||animalAt(x,y)||!suitable(x,y,spec))continue;
   if(!dx&&!bird&&dy<0)continue;
   if(!block(x,y+1)&&!(bird&&(block(x,y+2)||block(x,y+3))))continue;
   if(dx&&dy&&(dy<0?block(a.x,y):block(x,a.y)))continue;
   if(at(x,y)?.kind==='door')continue;
   candidates.push({x,y})
  }
  return candidates
 }
 function neighbour(a,young=0){
  const open=options(a).filter(p=>vacant(p.x,p.y));
  if(open.length){
   const {x,y}=pick(open);
   return add(a.species,x,y,young)
  }
 }
 function breed(){
  const available=a=>!a.young&&!a.cooldown&&a.health>=80&&terrain(a.x,a.y)&&suitable(a.x,a.y,Husbandry.animals[a.species]);
  const adults=w.wildlife.filter(available);
  while(adults.length>1&&room()){
   const a=adults.pop();
   const i=adults.findIndex(b=>b.species===a.species&&dist(a.x,a.y,b.x,b.y)<=pairDistance&&
    canSee(a.x+.5,a.y+.5,b.x+.5,b.y+.5));
   if(i<0)continue;
   const [b]=adults.splice(i,1);
   if(roll()<birthChance&&(neighbour(a,Husbandry.juvenileTime)||neighbour(b,Husbandry.juvenileTime))){
    a.cooldown=b.cooldown=Husbandry.gestation
   }
  }
 }
 function approached(a){
  return Colony.active.some((r,i)=>{
   if(r.job?.kind!=='capture'||r.job.animal!==a.id)return false;
   const worker=s.colony.crew[i];
   return dist(worker.x,worker.y,a.x,a.y)<=1.75&&canSee(worker.x+.5,worker.y,a.x+.5,a.y+.5)
  })
 }
 function move(a,x,y){
  a.dir=Math.sign(x-a.x)||a.dir;
  a.fromX=a.x;a.fromY=a.y;a.move=0;
  a.x=x;a.y=y
 }
 function roam(a,dt){
  a.move=Math.min(1,a.move+dt*2);
  a.cooldown=Math.max(0,a.cooldown-dt);
  if(block(a.x,a.y)){
   take(a.id);release(a,a.x,a.y);
   return
  }
  const safe=!w.water[a.y*w.w+a.x]&&suitable(a.x,a.y,Husbandry.animals[a.species]);
  if(safe){
   a.health=Math.min(100,a.health+dt);
   a.young=Math.max(0,a.young-dt)
  }else{
   a.health-=4*dt;
   if(a.health<=0){take(a.id);return}
  }
  a.wait=Math.max(0,a.wait-dt);
  if(a.move<1)return;
  // Excavation can remove the floor under a moving animal.
  if(a.species!=='glider'&&!block(a.x,a.y+1)&&a.y<w.h-2&&!animalAt(a.x,a.y+1)){
   move(a,a.x,a.y+1);return
  }
  if(safe&&(a.wait>0||approached(a)))return;
  a.wait=1+roll()*2.5;
  const moves=options(a);
  if(!moves.length)return;
  const p=roll()<.54?moves[0]:pick(moves);
  move(a,p.x,p.y)
 }
 function step(dt){
  for(const a of [...w.wildlife])roam(a,dt);
  w.ecology.until-=dt;
  if(w.ecology.until>1e-8)return;
  w.ecology.until=interval;
  if(roll()<plantChance)sprout();
  if(!w.landing)return;
  breed();
  if(room()&&roll()<animalChance)populate(pick(species))
 }
 // Hostile encounters share the planet's random stream, never the leader's
 // position. A bat needs an open cave, a wolf needs dry ground at night.
 function predators(){
  if(s.spawnIn>0||s.mobs.filter(m=>!m.origin).length>=Math.min(6,2+day()))return;
  s.spawnIn=(s.hard?20:25)+roll()*10;
  if(roll()>=.14)return;
  const wolf=nightAt()>=.34&&roll()<.55;
  const spot=site((x,y)=>!block(x,y-1)&&(wolf?y<w.surface[x]:y>w.surface[x]+6)&&
   (!w.landing||dist(x,y,w.landing.x,w.landing.y)>=11));
  if(spot)summon(wolf?'wolf':'bat',spot.x+.5,spot.y+1)
 }
 return {init,step,predators,find,at:animalAt,take,release,valid,validAnimal,interval,pairDistance,birthChance}
})();
