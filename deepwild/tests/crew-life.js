// node tests/logic-sim.cjs crew-life
// Seed 2, regular starting kit. No resource grants, teleports, time skips,
// terrain edits or forced resident stats. logic-sim stubs the renderer, so
// mark only the local area that is visible from the daylight starting point.
(() => {
 const hz=Number(process.env.RATE||30);
 const tile=(x,y=23)=>({x,y});
 function beginVillage(auto=true){
  reset(2,false,[0,1]);
  for(let x=102;x<=122;x++)for(let y=14;y<=30;y++)s.seen[y*w.w+x]=1;
  Colony.enable();Colony.planning=true;
  if(!auto)s.colony.auto=false;
 }
 function request(k,x,y=23){
  const v=tile(x,y);
  assert(Colony.assign(k,v,v)>0,'Could not order '+k+' at '+x+','+y);
 }
 function reload(){
  const snapshot=JSON.stringify(s.colony);
  assert(Colony.validate(s.colony));
  assert(save());resumeGame();
  assert.equal(JSON.stringify(s.colony),snapshot);
  assert.equal(Colony.active.length,s.colony.crew.length);
  assert(Colony.active.every(r=>!r.job&&!r.path.length));
  Colony.planning=true;
 }

 // Cancellation must interrupt work in progress and survive a reload.
 for(const [kind,x,y] of [['bed',111,23],['dig',111,24],['gather',109,23]]){
  beginVillage(false);
  const target=tile(x,y);
  const state=()=>JSON.stringify([s.inv,s.buildings,block(x,y),thing(x,y)]);
  const before=state();
  request(kind,x,y);
  assert.equal(Colony.assign('priority',target,target),1);
  const order=s.colony.orders[0];
  assert.equal(order.priority,1);
  for(let n=0;n<4*hz&&!Colony.active.some(r=>r.job===order&&r.progress>.1);n++)run(1,[],hz);
  assert(Colony.active.some(r=>r.job===order&&r.progress>.1));
  assert.equal(Colony.assign('erase',target,target),1);
  assert(!Colony.claimed(order));
  assert(!s.colony.orders.length);
  run(hz*4,[],hz);assert.equal(state(),before);
  reload();run(hz*3,[],hz);assert.equal(state(),before);
 }
 beginVillage(false);
 request('camp',111,26);request('bed',113);
 assert(Colony.assign('erase',tile(111,24),tile(111,26))>0);
 assert.equal(s.colony.orders.length,1);
 assert.equal(s.colony.orders[0].plan,'bed');
 run(hz*8,[],hz);
 assert.equal(at(113,23)?.kind,'bed');
 assert([24,25,26].every(y=>block(111,y)));
 log('Cancelled active building, digging and gathering. Area erase preserved an unrelated job.');

 beginVillage();
 function denied(){
  const n=s.colony.crew.length,food=s.inv.food;
  assert(Colony.recruitCost());
  Colony.recruit();
  assert.equal(s.colony.crew.length,n);
  assert.equal(s.inv.food,food);
 }
 function hire(){
  const n=s.colony.crew.length,food=s.inv.food;
  assert.equal(Colony.recruitCost(),'');
  Colony.recruit();
  assert.equal(s.colony.crew.length,n+1);
  const a=s.colony.crew[n];
  assert.equal(a.id,n);
  assert.equal(a.x,s.home.x);assert.equal(a.y,s.home.y);
  assert.equal(s.inv.food,food-4);
  assert.equal(Colony.active.length,n+1);
 }
 denied(); // No house.
 assert(Colony.starter());
 const stats={dormTicks:0,starts:0,study:0,generated:0,drained:0,lit:0,
   meals:0,poweredGrowth:0,harvests:0,peak:0};
 const slept=new Set(),generated=new Set(),before=[];
 for(let sec=1;sec<=1800;sec++){
  if(sec===51){
   Colony.scan();
   assert.equal(Habitat.rooms().find(r=>r.kind==='dorm')?.area,21);
   request('camp',112);request('farm',111);
  }
  if(sec===100){
   assert(hasCamp());
   assert.equal(s.buildings.filter(b=>b.kind==='bed').length,2);
   denied(); // The third bed has not been built.
   request('bench',110);request('mill',113);request('lamp',108);
   request('battery',109);request('dig',108,29);request('bed',110,28);
  }
  if(sec===350){assert(s.colony.orders.length>0);reload()}
  if(sec===500){hire();denied()}
  if(sec===540){
   request('bed',112,28);request('farm',106);
   request('desk',117);request('kitchen',119);
  }
  if(sec===1020){hire();denied()} // Recruitment cooldown.
  if(sec===1250)reload();
  const c=s.colony;
  for(let frame=0;frame<hz;frame++){
   for(const a of c.crew){
    const r=Colony.active[a.id];
    const b=before[a.id]||(before[a.id]={});
    b.job=r.job;b.working=!r.path.length;b.energy=a.energy;
    b.experience=a.xp;b.level=a.level;
   }
   const power=c.power,meals=c.meals,harvest=s.harvest;
   const farm=at(111,23),age=farm?.age;
   run(1,[],hz);
   assert(!panel,'Simulation stopped at '+s.elapsed+' with '+panel+' '+killCause);
   assert(c.power>=0&&c.power<=Colony.capacity()+1e-6);
   stats.peak=Math.max(stats.peak,c.power);
   if(c.power>power)stats.generated++;
   if(c.power<power)stats.drained++;
   if(meals<c.meals)stats.meals+=c.meals-meals;
   if(harvest<s.harvest)stats.harvests+=s.harvest-harvest;
   if(at(108,23)?.active){
    stats.lit++;
    if(farm&&age<94&&Math.abs((farm.age-age)*hz-1.35)<1e-6)stats.poweredGrowth++;
   }
   const beds=new Set();
   for(const a of c.crew){
    const b=before[a.id],job=Colony.active[a.id].job;
    if(job?.kind==='study'&&job!==b.job){
     assert.equal(c.orders.length,0,'A resident started studying while orders were pending');
     stats.starts++;
    }
    if(job?.kind==='sleep'){
     const key=job.x+','+job.y;
     assert(!beds.has(key),'Double-booked bed '+key);
     beds.add(key);
    }
    if(!b.working||!b.job)continue;
    const {kind,x,y}=b.job;
    if(kind==='sleep'&&a.energy>b.energy&&a.energy<99&&Habitat.at(x,y)?.kind==='dorm'){
     assert(Math.abs((a.energy-b.energy)*hz-6.4)<1e-6,'Unexpected dorm recovery rate');
     slept.add(a.id);stats.dormTicks++;
    }
    if(kind==='power'&&c.power>power)generated.add(a.id);
    if(kind==='study'&&(a.level>b.level||a.xp>b.experience))stats.study++;
   }
  }
  if(sec%60===0){
   assert(Colony.validate(c));
   assert(Object.values(s.inv).every(v=>v>=0));
   assert(c.crew.every(a=>a.food>0&&a.air>0));
  }
 }
 assert.equal(s.colony.crew.length,4);
 assert.equal(s.deaths,0);
 assert.equal(s.colony.orders.length,0);
 assert.equal(Colony.capacity(),120);
 assert(stats.peak>20&&stats.generated>hz*5&&stats.drained>hz*100);
 assert(generated.size>=2&&slept.size>=2);
 assert(stats.harvests>=20&&stats.harvests===s.harvest);
 assert(stats.poweredGrowth>hz*100&&stats.study>3&&stats.meals>=3);
 // Only one desk. A session may be interrupted by the second reload or still
 // be under way at the end of the test. Repeated immediate restarts are a bug.
 assert(stats.starts<=stats.study+2,'Study jobs repeatedly restarted without awarding XP');
 assert(s.colony.crew.every(a=>a.level>1&&a.points===a.level-1&&a.completed>0));
 const summary={hz,seconds:Math.round(s.elapsed),harvests:s.harvest,
  rations:s.inv.food,hotMealsProduced:stats.meals,peakPower:Math.round(stats.peak),
  power:Math.round(s.colony.power),poweredGrowthSeconds:Math.round(stats.poweredGrowth/hz),
  workersGenerating:generated.size,dormSleepers:slept.size,studyStarts:stats.starts,
  studyCompletions:stats.study,levels:s.colony.crew.map(a=>a.level),deaths:s.deaths};

 // Removing storage must bring the power grid back under the base limit.
 request('remove',109);
 run(20*hz,[],hz);
 assert(!at(109,23));
 assert.equal(Colony.capacity(),20);
 assert(s.colony.power>=0&&s.colony.power<=20);

 // The starting three rations are insufficient even when the beds and house
 // are ready. An actual berry harvest unlocks recruitment and leaves one.
 beginVillage(false);
 for(const x of [107,109,116,120])request('gather',x);
 request('camp',112);
 for(const x of [110,111,113])request('bed',x);
 run(45*hz,[],hz);
 assert.equal(s.inv.food,3);
 assert.match(Colony.recruitCost(),/口粮/);
 denied();
 request('gather',115);run(8*hz,[],hz);hire();
 assert.equal(s.inv.food,1);
 log('Crew simulation',summary);
})();
