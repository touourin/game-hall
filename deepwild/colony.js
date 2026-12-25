// Solo saves rebuild routes on load. Co-op checkpoints retain work in flight.
const Colony=(()=>{
 const facilities=['bed','door','locker','kitchen','mill','battery','lamp','desk','ranch'];
 const {nameOf,skills:roles,jobs}=Residents;
 const action={dig:'开挖',gather:'采集',build:'施工',remove:'拆除',sleep:'睡觉',rest:'歇脚',eat:'吃饭',tend:'收获',cook:'做饭',power:'发电',study:'研习',escape:'撤离',yield:'让路'};
 const natural=['tree','fern','boulder','berry','mushroom','crystal','chest'];
 const MAX=480;
 const duo=()=>typeof Coop!=='undefined'&&Coop.live;
 // Solo exports share all hands. Unowned legacy orders bind on first assignment.
 const eligible=(a,j)=>!duo()||j.owner==null||j.owner===a.owner;
 const hasOrders=a=>s.colony.orders.some(j=>eligible(a,j));
 const canTake=(a,j)=>eligible(a,j)&&a.priorities[Residents.task(j.kind)]!==0&&
  (j.kind!=='capture'||!j.carrying||j.carrier===a.id);
 let ores=[],leaderTimer=0,obstacle='',obstacleTimer=0;
 let active=[],planning=false,dirty=true,revision=0,scanTimer=0;
 // Old valley worlds grant seals at guarded relics. Planets use survey goals.
 const gatherable=o=>natural.includes(o.kind)||!w.landing&&o.kind==='relic';
 function idle(){return {job:null,path:[],wait:0,progress:0,dx:0,dy:0,dir:0,alarm:''}}
 function init(){
  if(!s.colony){
   const founders=s.founders||[0];
   const start=(look,id)=>{
    const profile=Residents.pioneer(look);
    // In co-op the landing manifest alternates between the two players.
    const owner=founders.length===4?id%2:0;
    const settler=(x,y)=>Residents.settle(profile,id,x,y,owner);
    if(w.landing)return settler([109,116,107,118][id],39);
    const dx=id?2:-2;
    for(let j=0;j<24;j++){
     let x=w.spawn+dx+(j%2?-1:1)*Math.ceil(j/2),y=w.surface[x]-1;
     if(CrewPaths.standable(w,s.buildings,x,y))return settler(x,y)
    }
    return settler(floor(s.p.x),floor(s.p.y-.01))
   };
   s.colony={crew:founders.map(start),orders:[],auto:!!w.landing,power:0,meals:0,started:!!w.landing,planning:!!w.landing}
  }
  if(w.landing)s.colony.power=Power.init(w,s.buildings,s.colony.power);
  delete s.founders;Residents.migrate(s.colony,s.seed,!duo());
  ores=[];leaderTimer=0;obstacleTimer=0;obstacle='';
  s.colony.mining??=false;s.colony.assist??=true;
  active=s.colony.crew.map(idle);planning=!!s.colony.planning;scanTimer=0;changed();scan();
  // Solo saves rebuild paths. A captured animal is already with this worker,
  // so reserve their hands before any unrelated work can be assigned.
  for(const j of [...s.colony.orders])if(j.kind==='capture'&&j.carrying){
   const a=s.colony.crew[j.carrier],f=a&&search(a);
   if(a&&canTake(a,j)&&!reason(j)&&Number.isFinite(preference(a,f,j)))startJob(a,f,j);
   else{cancel(j);s.colony.orders.splice(s.colony.orders.indexOf(j),1)}
  }
 }
 function validate(c){
  if(c===undefined)return true;
  const inside=o=>o&&Number.isInteger(o.x)&&o.x>=0&&o.x<224&&Number.isInteger(o.y)&&o.y>=1&&o.y<113;
  return c&&Number.isFinite(c.meals)&&Number.isFinite(c.power)&&typeof c.auto==='boolean'&&
   Array.isArray(c.crew)&&c.crew.length>=1&&c.crew.length<=224*114&&c.crew.every((a,i)=>inside(a)&&a.id===i&&Object.hasOwn(roles,a.focus)&&
    ['level','points','xp','food','energy','air','dir','completed',...Object.keys(roles)].every(k=>Number.isFinite(a[k])))&&
   Residents.valid(c)&&Array.isArray(c.orders)&&c.orders.length<=MAX&&c.orders.every(o=>inside(o)&&(
    ['dig','gather','remove'].includes(o.kind)||o.kind==='build'&&Object.hasOwn(plans,o.plan)||
    o.kind==='capture'&&WildCapture.valid(o,c.crew)))
 }
 function changed(){dirty=true;revision++}
 function scan(){if(dirty){Habitat.scan(w,s.buildings);dirty=false}}
 function occupied(x,y){
  return s.colony.crew.some((a,i)=>{
   let to=active[i].path[0];
   return a.x===x&&(a.y===y||a.y-1===y)||!!(to&&to.x===x&&(to.y===y||to.y-1===y))
  })
 }
 function capacity(){return w.landing?Power.capacity(s.buildings):20+s.buildings.filter(o=>o.kind==='battery'&&!wet(o.x,o.y)).length*100}
 function drawPower(n){if(s.colony.power<n)return false;s.colony.power-=n;return true}
 function recruitCost(){
  let c=s.colony;
  if(!c.candidates.length)return '下批旅人还有 '+Math.ceil(Math.max(0,c.nextRecruit-s.elapsed))+' 秒到达';
  if(!s.home)return '需要一处据点木屋';
  if(s.buildings.filter(b=>b.kind==='bed'&&!wet(b.x,b.y)).length<c.crew.length+1)return '需备齐 '+(c.crew.length+1)+' 张干燥的床';
  if(w.landing&&Thermal.unsafe(w,s.home.y*w.w+s.home.x))return '木屋温度危险，先调节室温';
  if(!CrewPaths.standable(w,s.buildings,s.home.x,s.home.y,{safe:true}))return '木屋需要通风和立足点';
  return s.inv.food<4?'还需 '+(4-s.inv.food)+' 份口粮':''
 }
 function pass(){
  let c=s.colony;
  if(!c.candidates.length)return false;
  c.nextRecruit=s.elapsed+DAY;c.candidates=[];return true
 }
 function recruit(index=0,owner=0){
  let c=s.colony;
  if(recruitCost()||!Number.isInteger(index)||!c.candidates[index])return false;
  let who=Residents.settle(c.candidates[index],c.crew.length,s.home.x,s.home.y,owner);
  c.crew.push(who);active.push(idle());s.inv.food-=4;pass();
  if(!c.started)enable();
  sound('level');tell(nameOf(who)+' 加入了聚落');return true
 }
 function priority(id,k,v){
  const a=s.colony.crew[id];
  if(!a||!Object.hasOwn(jobs,k)||!Number.isInteger(v)||v<0||v>5)return false;
  a.priorities[k]=v;
  const r=active[id];
  if(v===0&&r.job&&Residents.task(r.job.kind)===k)reset(r);
  wakeWorkers();
  return true
 }
 function wakeWorkers(){
  scanTimer=0;
  for(const r of active)if(!r.job)r.wait=0
 }
 function enable(){
  let c=s.colony;
  if(!c.started){c.started=true;c.auto=true}
 }
 function jobName(j){
  if(j.kind==='capture')return (j.carrying?'护送':'捕捉')+Husbandry.animals[j.species].name;
  if(j.routine)return {harvest:'收获',collect:'收取畜产',feed:'喂养',bait:'放饵'}[j.routine];
  if(j.heatpipe)return '拆热管';
  if(j.wire)return '拆电线';
  if(j.duct)return '拆气管';
  if(j.pipe)return '拆管';
  return j.kind==='build'?names[j.plan]:action[j.kind]
 }
 function reason(j){
  let {x,y,kind,plan}=j;
  if(kind==='capture')return WildCapture.reason(j);
  if((j.pipe||j.duct)&&!LineStore.drain(w,j.pipe?'pipe':'duct',y*w.w+x))return '管内物质无处排放';
  if(kind==='gather'&&thing(x,y)?.guard)return '先用弩炮塔击败石碑守卫';
  if(kind==='dig'){
   let b=block(x,y),o=at(x,y-1),a=thing(x,y-1);
   if(!b||b===7)return '已清空';
   if(needsLaserUpgrade(b)&&!s.gear.axe)return '需要铜芯激光器';
   if(o&&needsFloor(o.kind))return '先拆除上方建筑';
   if(a&&!(a.ready>s.elapsed))return '先采集上方资源';
   // A descending shaft needs the upper rung before removing its floor.
   // A solid ceiling means the shaft is being dug upward from below.
   if(!block(x,y-1)&&at(x,y-1)?.kind!=='ladder'&&s.colony.orders.some(q=>q.plan==='ladder'&&q.x===x&&q.y===y-1))return '先铺上层木梯'
  }
  if(kind==='build'){
   if(block(x,y)&&!(crossesWall(plan)&&block(x,y)===9))return '等待挖掘';
   if(needsFloor(plan)&&s.colony.orders.some(q=>q.kind==='dig'&&q.x===x&&q.y===y+1))return '下方计划挖空';
   return placeReason(plan,x,y,true)
  }
  return ''
 }
 function finished(j){
  let {x,y,kind}=j,o=thing(x,y);
  if(kind==='capture')return WildCapture.stale(j);
  if(kind==='gather')return !o||!gatherable(o)||o.ready>s.elapsed;
  if(kind==='dig')return !block(x,y)||block(x,y)===7;
  if(j.wire)return !Power.has(w,x,y);
  if(Power.cable(j.plan))return Power.has(w,x,y)>=Power.rating(j.plan);
  if(j.heatpipe)return !Heat.hasPipe(w,x,y);
  if(j.plan==='heatpipe')return Heat.hasPipe(w,x,y);
  if(j.duct)return !Ducts.has(w,x,y);
  if(j.pipe)return !Plumbing.has(w,x,y);
  const line=Thermal.lineLayer(j.plan);
  if(line==='duct')return Ducts.has(w,x,y)||Ducts.port(at(x,y));
  if(line==='pipe')return Plumbing.has(w,x,y)||Plumbing.port(at(x,y));
  if(kind==='build')return !!at(x,y)||block(x,y)===9&&wallPlanKind(j.plan);
  if(kind==='remove')return !at(x,y)||at(x,y).kind==='beacon';
  return false
 }
 function cancel(j){
  if(j.kind==='capture')WildCapture.release(j);
  for(let r of active)if(r.job===j)reset(r)
 }
 // A single order in the list is more specific than an erase rectangle.
 // Remove its preparation jobs, but leave independent utility layers alone.
 function drop(order){
  const prepares=order.kind==='build'&&!conduitLayer(order.plan)||order.kind==='dig'&&order.parent==null;
  const cell=order.y*w.w+order.x;
  s.colony.orders=s.colony.orders.filter(j=>{
   if(j!==order&&!(prepares&&j.parent===cell))return true;
   cancel(j);return false
  });
  wakeWorkers();changed();sound('ui');save()
 }
 function reset(r){
  // An evacuation, blocked return route or disabled priority interrupts the
  // escort. The spent bait stays spent. Never reassign an animal mid-flight.
  const j=r.job;
  if(j?.kind==='capture'&&j.captive){
   WildCapture.release(j);
   const i=s.colony.orders.indexOf(j);
   if(i>=0)s.colony.orders.splice(i,1)
  }
  Object.assign(r,idle());r.wait=.08
 }
 function capture(id,seat){
  const list=s.colony.orders;
  if(list.length>=MAX)return '工单已满，先完成或取消部分任务';
  const job=WildCapture.plan(id,duo()?seat:undefined);
  if(typeof job==='string')return job;
  list.push(job);enable();wakeWorkers();sound('ui');save();
  return ''
 }
 function order(k,x,y,{priority=0,parent,owner}={}){
  let list=s.colony.orders;
  const removing=removesConduit(k);
  if(!w.landing&&(planetPlan(k)||removing))return 0;
  if(x<1||x>=w.w-1||y<2||y>=w.h-1||list.length>=MAX)return 0;
  const recovering=k==='gather'&&thing(x,y)?.kind==='chest';
  if(!removing&&!recovering&&!conduitLayer(k)&&Expedition.protectedCell(x,y))return 0;
  const add=(kind,plan)=>{
   if(list.length>=MAX||list.some(o=>o.kind===kind&&o.x===x&&o.y===y&&
     (kind!=='build'||conduitLayer(plan)===conduitLayer(o.plan))))return 0;
   const entry={kind,x,y,plan,priority,parent};
   if(duo()&&owner!=null)entry.owner=owner;
   list.push(entry);
   // Keep background progress only when the worker belongs to the issuer.
   if(kind==='dig'||kind==='gather'){
    const id=active.findIndex(r=>r.job?.kind===kind&&r.job.x===x&&r.job.y===y);
    if(id>=0){
     if(eligible(s.colony.crew[id],entry))active[id].job=entry;
     else reset(active[id])
    }
   }
   return 1
  };
  if(k==='unheatpipe'){
   if(!Heat.hasPipe(w,x,y)||!add('remove'))return 0;
   list[list.length-1].heatpipe=true;return 1
  }
  if(k==='heatpipe'){
   if(block(x,y)&&block(x,y)!==9||Heat.hasPipe(w,x,y))return 0;
   return add('build',k)
  }
  if(k==='unwire'){
   if(!Power.has(w,x,y)||!add('remove'))return 0;
   list[list.length-1].wire=true;return 1
  }
  if(Power.cable(k)){
   if(block(x,y)&&block(x,y)!==9||Power.has(w,x,y)>=Power.rating(k))return 0;
   return add('build',k)
  }
  if(k==='unduct'){
   if(!Ducts.has(w,x,y)||!add('remove'))return 0;
   list[list.length-1].duct=true;return 1
  }
  const line=Thermal.lineLayer(k);
  if(line==='duct'){
   if(block(x,y)&&block(x,y)!==9||Ducts.has(w,x,y)||Ducts.port(at(x,y))||
      list.some(j=>j.x===x&&j.y===y&&Ducts.kinds.includes(j.plan)))return 0;
   return add('build',k)
  }
  if(k==='unpipe'){
   if(!Plumbing.has(w,x,y)||!add('remove'))return 0;
   list[list.length-1].pipe=true;return 1
  }
  if(line==='pipe'){
   if(block(x,y)||Plumbing.has(w,x,y)||Plumbing.port(at(x,y))||
      list.some(j=>j.x===x&&j.y===y&&(wallPlanKind(j.plan)||j.plan==='pump'||j.plan==='outlet')))return 0;
   return add('build',k)
  }
  if(k==='dig'){
   if(!block(x,y)||block(x,y)===7)return 0;
   let o=thing(x,y-1);
   if(o&&natural.includes(o.kind)&&!(o.ready>s.elapsed))order('gather',x,y-1,{priority,parent:parent??y*w.w+x,owner});
   return add(k)
  }
  if(k==='gather'||k==='remove')return finished({kind:k,x,y})?0:add(k);
  if(!plans[k]||at(x,y)||block(x,y)===7||wallPlanKind(k)&&block(x,y))return 0;
  if(list.some(o=>o.kind==='build'&&o.x===x&&o.y===y&&
    (!conduitLayer(o.plan)||Thermal.lineLayer(o.plan)==='pipe'&&wallPlanKind(k))))return 0;
  if(list.length>MAX-6)return 0;
  const o=thing(x,y),prerequisite={priority,parent:y*w.w+x,owner};
  if(o&&!(o.ready>s.elapsed)){
   if(!natural.includes(o.kind))return 0;
   order('gather',x,y,prerequisite)
  }
  if(k==='pump'||k==='outlet'||Ducts.kinds.includes(k)){
   const layer=Ducts.kinds.includes(k)?'duct':'pipe';
   const end=list.find(j=>j.x===x&&j.y===y&&Thermal.lineLayer(j.plan)===layer);
   if(end){cancel(end);list.splice(list.indexOf(end),1)}
  }
  if(block(x,y))order('dig',x,y,prerequisite);
  let h=k==='camp'?3:facilities.includes(k)&&k!=='bed'?2:1;
  for(let i=1;i<h;i++)if(block(x,y-i))order('dig',x,y-i,prerequisite);
  return add('build',k)
 }
 function assign(k,a,b,owner){
  let x1=Math.max(1,Math.min(a.x,b.x)),x2=Math.min(w.w-2,Math.max(a.x,b.x)),
   y1=Math.max(2,Math.min(a.y,b.y)),y2=Math.min(w.h-2,Math.max(a.y,b.y));
  const inArea=o=>o.x>=x1&&o.x<=x2&&o.y>=y1&&o.y<=y2;
  let c=s.colony,n=0;
  if(conduitLayer(k)){
   for(const i of Plumbing.path(w,s.seen,a,b,crossesWall(k)))n+=order(k,i%w.w,floor(i/w.w),{owner})
  }else if(k==='erase'||k==='priority'){
   let selected=new Set(c.orders.filter(inArea).map(j=>j.y*w.w+j.x));
   c.orders=c.orders.filter(o=>{
    if(!inArea(o)&&!selected.has(o.parent))return true;
    n++;
    if(k==='priority'){o.priority=1;return true}
    cancel(o);return false
   })
  }else for(let y=y1;y<=y2;y++)for(let x=x1;x<=x2;x++){
   if(!s.seen[y*w.w+x])continue;
   n+=order(k,x,y,{owner})
  }
  if(n){
   enable();
   wakeWorkers();
   sound('ui');save()
  }
  return n
 }
 function starter(owner){
  const plan=(k,x,y)=>order(k,x,y,{owner});
  const c=s.colony;
  if(c.demo)return false;
  if(w.landing){
   let shaft=[110,109,108].find(x=>!at(x,39)&&!c.orders.some(j=>j.plan&&j.x===x&&j.y===39));
   if(!shaft||c.orders.length>MAX-45||s.buildings.some(o=>o.y>=40&&o.y<=44&&o.x>=shaft&&o.x<=shaft+8)){
    tell('井口已被占用，请自行规划');return false
   }
   for(let y=40;y<=44;y++)plan('ladder',shaft,y);
   plan('door',shaft+1,44);
   for(let x=shaft+2;x<=shaft+8;x++)for(let y=42;y<=44;y++)plan('dig',x,y);
   const beds=[3,7,2,8].slice(0,Math.max(2,c.crew.length));
   for(const offset of beds)plan('bed',shaft+offset,44);
   plan('torch',shaft+5,44);
   c.demo=true;wakeWorkers();save();return true
  }
  // Mirror the layout with the copper vein. Leave solid ground under the leader.
  let dir=thing(w.spawn+3,23)?.kind==='boulder'?1:thing(w.spawn-3,23)?.kind==='boulder'?-1:block(w.spawn+3,28)===4?1:-1;
  let x=w.spawn-2*dir,X=i=>x+dir*i;
  if(c.orders.length>MAX-40||s.buildings.some(o=>o.y>=23&&o.y<=28&&(o.x-x)*dir>=0&&(o.x-x)*dir<=8)){
   tell('出生地已有设施，请用框选自行规划');return false
  }
  for(let y=24;y<=28;y++)plan('ladder',x,y);
  plan('door',X(1),28);
  for(let i=2;i<=8;i++)for(let y=26;y<=28;y++)plan('dig',X(i),y);
  plan('bed',X(3),28);plan('torch',X(5),28);plan('bed',X(7),28);
  c.demo=true;wakeWorkers();save();return true
 }
 function required(a){return 22+a.level*10}
 function award(a,n,kind){
  if(a.level>=10)return;
  a.xp=Math.round((a.xp+Residents.experience(a,n,kind))*10)/10;
  if(a.xp>=required(a)){
   a.xp-=required(a);a.level++;a.points++;
   const unlock=a.level===2||a.level===5;
   float(a.x+.5,a.y-1,nameOf(a)+' 升至 '+a.level+' 级');sound('level');
   if(unlock)tell(nameOf(a)+' 解锁进阶技能位 · 按 R 装备',3)
  }
 }
 function role(j){return Residents.role(j.kind)}
 function effort(j){
  if(j.kind==='capture')return j.carrying?.75:2;
  if(j.kind==='dig')return (.88+.48*toughness[block(j.x,j.y)])*(s.gear.axe?.65:1);
  if(j.kind==='build'){
   if(conduitLayer(j.plan))return .65;
   return wallPlanKind(j.plan)||j.plan==='ladder'||j.plan==='torch'?1.25:3.6
  }
  if(j.kind==='gather')return thing(j.x,j.y)?.kind==='tree'?3:1.75;
  return {remove:1.6,tend:1.5,eat:1.5,study:15,cook:4,power:6}[j.kind]||1
 }
 function range(j){
  if(j.kind==='dig')return CrewPaths.miningRange(s.gear.axe);
  if(j.kind==='capture')return WildCapture.reach;
  return ['sleep','power','escape','yield'].includes(j.kind)?0:
   ['study','cook','tend','gather'].includes(j.kind)?1.75:2.68
 }
 function opts(j){return {avoidTarget:j.kind==='dig'||wallPlanKind(j.plan)}}
 function route(f,j){return CrewPaths.route(f,j.x,j.y,range(j),opts(j))}
 function claimed(j){
  return active.some(r=>r.job&&(r.job===j||j.kind!=='capture'&&r.job.x===j.x&&r.job.y===j.y&&r.job.kind===j.kind))
 }
 function freshCell(i){
  const x=i%w.w,y=floor(i/w.w)-1;
  return !Liquid.hazard(w,i)&&Geology.freshAir(w,x,y)&&!wet(x,y)
 }
 function safeCell(i){
  return freshCell(i)&&(!w.landing||!Thermal.unsafe(w,i))
 }
 // A resident's search can serve many offers. Keep fields separate until
 // the whole batch is matched, and never serialize these scratch buffers.
 const searches=new WeakMap();
 function search(a,safe=true){
  const f=CrewPaths.field(w,s.buildings,a.x,a.y,{safe,swim:!safe&&!!w.landing,reuse:searches.get(a)});
  searches.set(a,f);return f
 }
 function startJob(a,f,j){
  const r=active[a.id];
  r.job=j;r.path=route(f,j)||[];r.rev=revision;r.alarm='';r.wait=0;
  r.dx=r.dy=r.progress=0;r.effort=effort(j)
 }
 function preference(a,f,j){
  if(!canTake(a,j))return Infinity;
  if(j.kind==='capture'&&!WildCapture.canReturn(f,j))return Infinity;
  const task=Residents.task(j.kind),p=a.priorities[task];
  const d=CrewPaths.distance(f,j.x,j.y,range(j),opts(j));
  return d*.8-((p??3)-3)*1000-a[role(j)]*.4-(task===a.specialty?1.5:0)
 }
 function personalNeeds(a,f,safe){
  const r=active[a.id],c=s.colony,list=c.orders,low=a.energy<18,hungry=a.food<38&&(c.meals||s.inv.food);
  let best=null,cost=Infinity;
  function consider(j){
   if(claimed(j))return;
   const score=preference(a,f,j);
   if(score<cost){best=j;cost=score}
  }
  if(!safe){
   // Retreat by the shortest walk to breathable air at a safe temperature.
   let n=Infinity;
   for(let i=0;i<f.steps.length;i++)if(f.steps[i]&&f.steps[i]<n&&safeCell(i)){
    n=f.steps[i];best={kind:'escape',x:i%w.w,y:floor(i/w.w)}
   }
   if(!best){
    const i=a.y*w.w+a.x;
    r.alarm=Liquid.hazard(w,i)?'危险液体 · 求援':wet(a.x,a.y-1)?'被淹求援':
     w.landing&&Thermal.unsafe(w,i)?'温度危险 · 求援':'缺氧求援';
    r.wait=.6;return true
   }
  }else if(list.some(o=>wallPlanKind(o.plan)&&o.x===a.x&&(o.y===a.y||o.y===a.y-1))){
   // An idle worker must be able to vacate a future wall cell.
   for(let d=1;d<=5&&!best;d++)for(let dx=-d;dx<=d;dx++)for(let sign of [-1,1]){
    let x=a.x+dx,y=a.y+sign*(d-Math.abs(dx));
    if(list.some(o=>wallPlanKind(o.plan)&&o.x===x&&(o.y===y||o.y===y-1)))continue;
    consider({kind:'yield',x,y})
   }
  }else if(hungry)best={kind:'eat',x:a.x,y:a.y};
  else if(low||nightAt()>.4&&a.energy<56){
   for(let b of s.buildings)if(b.kind==='bed'&&!wet(b.x,b.y))consider({kind:'sleep',x:b.x,y:b.y});
   if(!best&&low)best={kind:'rest',x:a.x,y:a.y}
  }
  if(safe&&a.food<=0&&!hungry){r.alarm='断粮';r.wait=.7;return true}
  if(!best)return false;
  startJob(a,f,best);return true
 }
 function automaticWork(a,f){
  const r=active[a.id],c=s.colony,list=c.orders;
  const pending=hasOrders(a);
  let best=null,cost=Infinity;
  function consider(j,base){
   if(claimed(j)||reason(j))return;
   const score=base+preference(a,f,j);
   if(score<cost){best=j;cost=score}
  }
  if(c.mining&&a.priorities.dig)for(let j of ores)if(block(j.x,j.y)&&!list.some(o=>o.x===j.x&&o.y===j.y))consider(j,26);
  if(c.auto){
   let stores=s.buildings.filter(b=>b.kind==='locker'&&!wet(b.x,b.y)).length;
   let needs={wood:6+stores*3,stone:4+stores*3,food:4+stores*2,coal:1,seed:0};
   for(const b of s.buildings){
    if(b.kind==='ranch'&&eligible(a,b))needs[Husbandry.animals[b.species].feed]+=Math.max(1,b.count)
   }
   for(const j of list){
    if(j.kind!=='build'||!eligible(a,j))continue;
    for(const [k,v] of Object.entries(plans[j.plan][0]))if(k in needs)needs[k]+=v/(bundles[j.plan]?.size||1)
   }
   for(let o of w.props){
    if(!s.seen[o.y*w.w+o.x]||o.ready>s.elapsed||!natural.includes(o.kind))continue;
    let k={tree:'wood',fern:'wood',berry:'food',mushroom:'food',boulder:'stone'}[o.kind];
    const seeds=gatherLoot[o.kind]?.seed&&s.inv.seed<needs.seed;
    if(!k||!seeds&&s.inv[k]>=needs[k]&&!(k==='stone'&&s.inv.coal<needs.coal))continue;
    if(Math.abs(o.x-a.x)>22||list.some(j=>j.kind==='gather'&&j.x===o.x&&j.y===o.y))continue;
    consider({kind:'gather',x:o.x,y:o.y},seeds||s.inv[k]<2?-24:12)
   }
   for(let b of s.buildings){
    if(b.overheated||wet(b.x,b.y))continue;
    let kind,score=10;
    if(b.kind==='farm'||b.kind==='ranch'){
     const routine=Husbandry.task(b);
     if(routine)consider({kind:'tend',routine,x:b.x,y:b.y,owner:b.owner},-18);
     continue
    }
    if(b.kind==='kitchen'&&s.inv.coal>=1&&s.inv.food>=3&&c.meals<3)kind='cook';
    if(b.kind==='mill'&&a.energy>34&&(w.landing?Power.needsWork(w,b):c.power<capacity()*.55&&s.buildings.some(o=>o.kind==='lamp'||o.fuel===0))){kind='power';score=-9}
    if(!pending&&b.kind==='desk'&&a.energy>44&&a.food>44&&a.level<10){kind='study';score=54}
    if(kind)consider({kind,x:b.x,y:b.y},score)
   }
  }
  if(best)startJob(a,f,best);
  else{r.wait=.4+(a.id%6)*.025;r.alarm=pending?'等候工单':''}
 }
 // Only budget materials for matching. The resident still pays on completion.
 // A partially used bundle covers multiple simultaneous construction sites.
 function buildBudget(){
  const stock={...s.inv},parts={};
  function reserve(j,commit=true){
   if(j.kind==='capture'&&!j.carrying){
    const food=WildCapture.feed(j);
    if(!stock[food])return false;
    if(commit)stock[food]--;
    return true
   }
   if(j.kind!=='build')return true;
   const k=j.plan;
   parts[k]??=spareParts(k);
   if(parts[k]>0){if(commit)parts[k]--;return true}
   const cost=plans[k][0];
   for(const key in cost)if(stock[key]<cost[key])return false;
   if(!commit)return true;
   for(const key in cost)stock[key]-=cost[key];
   parts[k]=(bundles[k]?.size||1)-1;return true
  }
  for(const r of active)if(r.job)reserve(r.job);
  return reserve
 }
 // Try idle hands first. Reroute a provisional assignment only when its
 // previous order can still be covered. An in-flight order is never stolen.
 function match(order,assigned,visited){
  for(const {a} of order.bids)if(!assigned.has(a)){
   assigned.set(a,order);return true
  }
  for(const {a} of order.bids){
   if(visited.has(a))continue;
   visited.add(a);
   if(match(assigned.get(a),assigned,visited)){
    assigned.set(a,order);return true
   }
  }
  return false
 }
 function dispatch(ready,review){
  const list=s.colony.orders,workers=new Map();
  for(const a of ready){
   const safe=safeCell(a.y*w.w+a.x),f=search(a,safe);
   if(!personalNeeds(a,f,safe))workers.set(a,f)
  }
  // New instructions can redirect background collection and prospecting.
  // Never interrupt meals, rest, a retreat, or ongoing production.
  if(review&&list.length)for(const a of s.colony.crew){
   const j=active[a.id].job;
   if((j?.ore||j?.kind==='gather'||j?.kind==='study')&&!list.includes(j)&&safeCell(a.y*w.w+a.x))
    workers.set(a,search(a))
  }
  if(!workers.size)return;
  const offers=[];
  for(const j of list){
   if(claimed(j)||finished(j)||reason(j))continue;
   const bids=[];
   for(const [a,f] of workers){
    const score=preference(a,f,j);
    if(Number.isFinite(score))bids.push({a,score})
   }
   if(!bids.length)continue;
   bids.sort((a,b)=>a.score-b.score);
   const bias=j.plan==='ladder'?-45:j.kind==='gather'?-6:j.kind==='dig'?0:2;
   offers.push({j,bids,score:bids[0].score+bias})
  }
  if(offers.length){
   offers.sort((a,b)=>(b.j.priority||0)-(a.j.priority||0)||a.score-b.score);
   // Each animal or work site takes one worker of a given kind. Separate
   // pipe/wire layers may occupy the same tile.
   const assigned=new Map(),sites=new Set(),reserve=buildBudget();
   for(const order of offers){
    const {j}=order,key=j.kind+':'+(j.kind==='capture'?j.animal:j.y*w.w+j.x);
    if(sites.has(key)||!reserve(j,false)||!match(order,assigned,new Set()))continue;
    sites.add(key);reserve(j);
    if(assigned.size===workers.size)break
   }
   for(const [a,{j}] of assigned){
    if(duo())j.owner??=a.owner;
    else if(j.kind==='capture')delete j.owner;
    startJob(a,workers.get(a),j)
   }
  }
  for(const [a,f] of workers)if(!active[a.id].job)automaticWork(a,f)
 }
 function complete(a,j){
  let {kind,x,y,plan}=j,c=s.colony,o=at(x,y);
  if(finished(j)||reason(j)||j.ore&&(!c.mining||!OreSurvey.safe(w,s,x,y)))return;
  const skill=Residents.signature(a);
  switch(kind){
   case 'dig':{
    const ore=block(x,y);
    mine(x,y,true);
    if(block(x,y))return;
    skill.dig?.(a,j,ore);
    break
   }
   case 'build':
    if(!place(plan,x,y,true))return;
    if(j.owner!=null&&(plan==='farm'||plan==='ranch'))at(x,y).owner=j.owner;
    break;
   case 'remove':
    if(j.wire)unwire(x,y);
    else if(j.heatpipe)unheatpipe(x,y);
    else if(j.duct||j.pipe){if(!recoverLine(j.pipe?'pipe':'duct',x,y))return}
    else{
     remove(o);
     if(o.kind==='ranch')c.orders=c.orders.filter(other=>{
      if(other.kind!=='capture'||other.ranch!==y*w.w+x)return true;
      cancel(other);return false
     })
    }
    break;
   case 'gather':{
    const resource=thing(x,y);
    collect(resource,true);
    if(skill.tree&&resource.kind==='tree')gain({wood:1},x+.5,y);
    skill.gather?.(resource);
    break
   }
   case 'eat':
    if(c.meals){
     let dining=s.buildings.some(b=>b.kind==='kitchen'&&Habitat.benefit(b.x,b.y)==='dining');
     c.meals--;a.food=Math.min(100,a.food+(dining?90:72))
    }
    else if(s.inv.food){s.inv.food--;a.food=Math.min(100,a.food+45)}
    return;
   case 'tend':
    if(!o||!eligible(a,o)||!Husbandry.tend(o,a,j))return;
    break;
   case 'capture':
    if(!WildCapture.deliver(a,j))return;
    break;
   case 'cook':{
    if(o?.kind!=='kitchen'||!s.inv.coal||s.inv.food<2)return;
    const meals=3+(skill.meals||0);
    s.inv.food-=2;s.inv.coal--;c.meals+=meals;
    skill.cook?.(a);
    float(x,y,'热餐 +'+meals);Expedition.record(2);break
   }
   case 'study':
    if(o?.kind!=='desk')return;
    skill.study?.(a,j,award);break;
   case 'power':skill.power?.(a);break;
   default:return
  }
  a.completed++;
  const segment=conduitLayer(plan)||j.wire||j.heatpipe||j.pipe||j.duct;
  award(a,segment?1:({build:7,study:12,dig:4}[kind]||5),kind);
  let i=c.orders.indexOf(j);if(i>=0)c.orders.splice(i,1)
 }
 function falling(a,r,dt){
  // Gravity also applies before the first visit to the planner.
  if(!block(a.x,a.y+1)&&!wet(a.x,a.y)&&!CrewPaths.standable(w,s.buildings,a.x,a.y)){
   r.dy+=dt*6;if(r.dy>=1){a.y++;r.dy=0}return true
  }
  r.dy=0;return false
 }
 function advance(a,r,dt,ready){
  const feet=a.y*w.w+a.x,fresh=freshCell(feet);
  const extreme=w.landing&&Thermal.unsafe(w,feet),safe=fresh&&!extreme;
  const risk=w.landing?Liquid.hazard(w,feet)||Gas.hazard(w,feet-w.w):'';
  if(w.landing)Gas.exposure(a,risk,dt,fresh,r.job?.kind==='sleep'&&!r.path.length);
  const danger=risk&&risk!=='polluted';
  if(danger||extreme)a.energy=Math.max(0,a.energy-dt*(risk==='lava'||risk==='metal'?18:risk==='acid'?8:3));
  const airUse=Residents.airUse(a)*(danger?1.5:1);
  a.air=clamp(a.air+dt*(fresh?15:-airUse),0,100);
  let j=r.job,kind=j?.kind;
  if((kind==='power'||kind==='study'||kind==='cook')&&at(j.x,j.y)?.overheated){reset(r);return}
  if((!safe&&kind!=='escape'&&j)||(safe&&kind==='escape')){reset(r);return}
  let resting=kind==='sleep'||kind==='rest';
  const appetite=(Residents.food[a.trait]||1)*(Residents.equipped(a,'ration')?.85:1);
  a.food=Math.max(0,a.food-dt*(w.planet===2?1.2:1)*appetite*(s.hard?.4:.31)*(j&&!resting?1.2:.78));
  if(!resting||r.path.length)a.energy=Math.max(0,a.energy-dt*Residents.exertion(a,kind)*(kind==='power'?2.6:j?.66:.19));
  if(!j){
   if(falling(a,r,dt))return;
   if((r.wait-=dt)<=0)ready.push(a);
   return
  }
  // Replan moving targets at tile boundaries without resetting a partial
  // stride every time the animal advances.
  if(kind==='capture'&&!r.dx&&!r.dy&&WildCapture.follow(j)){
   r.rev=-1;r.progress=0
  }
  if(r.rev!==revision||r.path.length&&r.dy===0&&r.dx===0){
   if(finished(j)||reason(j)){reset(r);return}
   let next=r.path[0];
   if(r.rev!==revision||next&&!CrewPaths.standable(w,s.buildings,next.x,next.y,{safe:kind!=='escape',swim:kind==='escape'&&!!w.landing})){
    let path=route(CrewPaths.field(w,s.buildings,a.x,a.y,{safe:kind!=='escape',swim:kind==='escape'&&!!w.landing}),j);
    if(!path){reset(r);return}
    r.path=path;r.rev=revision;r.dx=r.dy=0
   }
  }
  if(r.path.length){
   let to=r.path[0],dx=to.x-a.x,dy=to.y-a.y;
   if(dx)a.dir=Math.sign(dx);
   const stride=dt*3.85*Residents.walking(a,kind)*(kind==='escape'&&wet(a.x,a.y)?.68:1);
   r.dx+=dx*stride;r.dy+=dy*stride;
   if(Math.abs(r.dx)>=1||Math.abs(r.dy)>=1){
    a.x=to.x;a.y=to.y;r.dx=r.dy=0;r.path.shift()
   }
   return
  }
  let {x,y}=j;
  // A wall, a loss of footing or a restored route can invalidate a shot.
  if(kind==='dig'&&!CrewPaths.canMine(w,s.buildings,a.x,a.y,x,y,s.gear.axe)){reset(r);return}
  if(['cook','study','tend'].includes(kind)&&wet(x,y)){reset(r);return}
  if(x!==a.x)a.dir=Math.sign(x-a.x);
  if(kind==='escape'||kind==='yield'){reset(r);return}
  if(resting){
   let bed=kind==='sleep';
   if(bed&&(at(x,y)?.kind!=='bed'||wet(x,y))){reset(r);return}
   const recovery=bed?(Habitat.benefit(x,y)==='dorm'?6.4:4):1.3;
   a.energy=Math.min(100,a.energy+dt*recovery*(bed&&Residents.equipped(a,'rest')?1.3:1));
   r.progress=a.energy/100;
   if(a.energy>=(bed?99:57)||a.food<15&&(s.inv.food||s.colony.meals))reset(r);
   return
  }
  let bonus=(1+.16*a[role(j)]+(a.specialty===Residents.task(kind)?.25:0)+.03*(a.level-1))*Residents.workRate(a,j);
  if(kind==='build'&&Habitat.benefit(x,y)==='shop')bonus*=1.3;
  if(kind==='study'&&hasOrders(a)){reset(r);return}
  if(kind==='power'){
   if(at(x,y)?.kind!=='mill'||wet(x,y)){reset(r);return}
   if(w.landing){
    const b=at(x,y),m=Power.inspect(w,s.buildings,x,y);
    if(b.off||m?.tripped||m&&m.stored>=m.capacity-1e-8){reset(r);return}
   }else s.colony.power=Math.min(capacity(),s.colony.power+dt*6*bonus*(Residents.signature(a).mill||1))
  }
  if(a.sick)bonus*=.7;
  r.progress+=dt*bonus/r.effort*(a.food<12?.5:1);
  if(r.progress>=1){
   if(kind==='capture'&&!j.carrying){
    const path=WildCapture.pickup(a,j);
    if(path){
     r.path=path;r.progress=0;r.effort=effort(j);r.rev=revision;
     return
    }
    reset(r);return
   }
   if(kind==='eat'||CrewPaths.standable(w,s.buildings,a.x,a.y))complete(a,j);
   reset(r)
  }
 }
 function assist(){
  const p=s.p,c=s.colony;
  if(duo()||!planning||!c.assist||p.cool>0||p.air<32||p.food<=0||p.hp<20)return;
  let pick,score=Infinity;
  for(let j of c.orders){
   if(j.kind!=='dig'||!block(j.x,j.y)||!laserReach(j.x,j.y)||claimed(j)||reason(j))continue;
   if(j.y===floor(p.y)&&Math.abs(p.x-j.x-.5)<.85||c.crew.some(a=>a.x===j.x&&a.y===j.y-1))continue;
   if([0,-w.w,-1,1].some(i=>w.water[j.y*w.w+j.x+i]>=5))continue;
   let d=gap(j)-(j.priority?10:0)-(s.chip?.i===j.y*w.w+j.x?5:0);
   if(d<score){score=d;pick=j}
  }
  if(!pick)return;
  p.f=pick.x+.5<p.x?-1:1;p.anim=.24;p.cool=s.skills.miner?.202:.282;
  mine(pick.x,pick.y);
  if(!block(pick.x,pick.y))c.orders.splice(c.orders.indexOf(pick),1)
 }
 function setOption(k,v){
  if(!['mining','auto','assist'].includes(k)||typeof v!=='boolean')return false;
  if(!s.colony.started)enable();
  s.colony[k]=v;scanTimer=0;
  for(let r of active){
   if(!v&&r.job&&(k==='mining'&&r.job.ore||k==='auto'&&!r.job.ore&&!s.colony.orders.includes(r.job)&&Object.hasOwn(jobs,r.job.kind)))reset(r);
   if(!r.job)r.wait=0
  }
  return true
 }
 function operator(mill){
  const id=active.findIndex(r=>r.job?.kind==='power'&&r.job.x===mill.x&&r.job.y===mill.y&&!r.path.length);
  return s.colony.crew[id]
 }
 function millRate(mill){
  const worker=operator(mill);
  return worker?Residents.signature(worker).mill||1:1
 }
 function step(dt){
  let c=s.colony;
  scan();
  if(!c.candidates.length&&s.elapsed>=c.nextRecruit){
   Residents.batch(c,s.seed,!duo());tell('三位旅人抵达据点 · 按 R 查看招募',4)
  }
  if(c.started){
   const review=(scanTimer-=dt)<=0;
   if(review){
    scanTimer=.4;
    c.orders=c.orders.filter(j=>{
     if(finished(j)){cancel(j);return false}
     if(j.kind==='capture'&&!claimed(j))WildCapture.follow(j);
     return true
    });
    // Regrowth during a long material shortage may cover a blueprint again.
    for(let j of c.orders)if(j.plan&&!conduitLayer(j.plan)||j.kind==='dig'){
     let y=j.plan?j.y:j.y-1,o=thing(j.x,y);
     if(o&&natural.includes(o.kind)&&!(o.ready>s.elapsed))
      order('gather',j.x,y,{priority:j.priority,parent:j.parent??j.y*w.w+j.x,owner:j.owner})
    }
    c.power=Math.min(c.power,capacity());
    ores=c.mining?OreSurvey.targets(w,s):[]
   }
   const ready=[];
   for(const a of c.crew)advance(a,active[a.id],dt,ready);
   if(ready.length||review&&c.orders.length)dispatch(ready,review);
   if((leaderTimer-=dt)<=0){leaderTimer=.09;assist()}
   if((obstacleTimer-=dt)<=0){
    obstacleTimer=.65;obstacle='';
    if(c.orders.length&&active.every(r=>!r.job)&&!s.p.anim){
     let diagnose=diagnostics(),why=diagnose(c.orders[0]);
     obstacle=why==='等待空闲居民'?'':why
    }
   }
  }else for(let a of c.crew)falling(a,active[a.id],dt)
  for(let o of s.buildings){
   if(!facilities.includes(o.kind)||o.kind==='ranch'||w.landing&&(o.kind==='lamp'||o.kind==='battery'))continue;
   if(o.overheated){o.active=false;continue}
   if(w.landing&&o.kind==='mill'){
    o.active=!o.off&&!wet(o.x,o.y)&&!!operator(o);
    continue
   }
   const task=o.kind==='desk'?'study':o.kind==='kitchen'?'cook':'power';
   const duty=active.some(r=>r.job?.kind===task&&r.job.x===o.x&&r.job.y===o.y&&!r.path.length);
   o.active=!wet(o.x,o.y)&&(o.kind==='lamp'?drawPower(dt*.5):o.kind==='door'?
    c.crew.some(a=>Math.abs(a.x-o.x)<1.1&&Math.abs(a.y-o.y)<1.5)||dist(s.p.x,s.p.y,o.x+.5,o.y+1)<1.1:
    o.kind==='battery'?c.power>0:['mill','desk','kitchen'].includes(o.kind)?duty:true)
  }
 }
 function assignedStatus(order){
  const id=active.findIndex(r=>r.job===order);
  if(id<0)return '';
  const worker=s.colony.crew[id];
  const r=active[id],working=!r.path.length&&!wallPlanKind(order.plan);
  return nameOf(worker)+' · '+status(worker)+(working?' '+floor(r.progress*100)+'%':'')
 }
 function diagnostics(){
  const reserve=buildBudget();
  let fields=s.colony.crew.map(a=>CrewPaths.field(w,s.buildings,a.x,a.y,{safe:true})),raw;
  const possible=(set,o)=>set.some((f,i)=>canTake(s.colony.crew[i],o)&&
   (o.kind!=='capture'||WildCapture.canReturn(f,o))&&
   Number.isFinite(CrewPaths.distance(f,o.x,o.y,range(o),opts(o))));
  return o=>{
   const assigned=assignedStatus(o);
   if(assigned)return assigned;
   if(!s.colony.crew.some(a=>canTake(a,o)))return (duo()&&o.owner!=null?'该队':'')+'全员禁做 · 按 R 调整优先级';
   let why=reason(o);if(why)return why;
   if(!reserve(o,false))return '材料已分给其他工单';
   if(possible(fields,o))return '等待空闲居民';
   raw??=s.colony.crew.map(a=>CrewPaths.field(w,s.buildings,a.x,a.y));
   if(!possible(raw,o))return o.kind==='dig'?'无通路 · 激光需直视矿面，先清障或铺梯':'无通路 · 铺梯或打通两格高的路';
   return w.landing?'沿途缺氧或温度异常 · 按 Q 探测':'沿途缺氧 · 接续供氧机'
  }
 }
 function status(a){
  let r=active[a.id];
  if(r.alarm)return r.alarm;
  if(a.sick)return '生病 · 效率 −30%';
  if(!r.job)return s.colony.started?'待命':'待派工';
  if(r.job.kind==='capture')return jobName(r.job);
  if(wallPlanKind(r.job.plan)){
   const name=r.job.plan==='insulated'?'建隔热墙':'筑墙';
   return r.path.length?'前往'+name:name+' '+floor(r.progress*100)+'%'
  }
  return r.path.length?'前往'+(r.job.routine?jobName(r.job):action[r.job.kind]):jobName(r.job)
 }
 function receive(data){
  planning=true;obstacle=data.obstacle||'';active=data.active;
  for(let r of active)if(r.order>=0)r.job=s.colony.orders[r.order];
  if(revision!==data.revision||data.first){revision=data.revision;dirty=true;scan()}
  else if(w.landing)Habitat.flood(w)
 }
 // Preserve scan cadence when a new worker resumes the world.
 // Older packets did not carry these timers and start with a fresh scan.
 function scheduler(){return {scanTimer,leaderTimer,obstacleTimer,ores}}
 function resume(data){
  receive({...data,first:true});
  // A pre-ownership checkpoint can have an unfinished task with a known worker.
  if(duo())for(const a of s.colony.crew){
   a.owner??=a.id%2;
   const r=active[a.id];
   if(r.order<0||!r.job)continue;
   r.job.owner??=a.owner;
   if(!eligible(a,r.job))reset(r)
  }
  if(data.scheduler)({scanTimer,leaderTimer,obstacleTimer,ores}=data.scheduler)
 }
 return {init,changed,receive,scheduler,resume,setOption,get obstacle(){return obstacle},get revision(){return revision},scan,step,enable,assignedStatus,diagnostics,validate,occupied,drawPower,capacity,millRate,recruitCost,recruit,pass,priority,starter,capture,assign,order,drop,reason,jobName,claimed,nameOf,jobs,roles,action,facilities,required,status,
  get active(){return active},get planning(){return planning},set planning(on){planning=on}}
})();
