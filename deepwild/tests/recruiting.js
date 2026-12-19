// node tests/logic-sim.cjs recruiting
// Solo mode. Supply construction materials and advance the simulation clock
// directly; use the real placement, recruitment, save/load and candidate logic.
(() => {
 const colony=()=>s.colony,jobs=Object.keys(Colony.jobs);
 const copy=value=>JSON.parse(JSON.stringify(value));
 const profile=a=>({
  name:Colony.nameOf(a),look:a.look,trait:a.trait,specialty:a.specialty,
  priorities:copy(a.priorities)
 });
 function verify(crewCount,waiting=3){
  const c=colony();
  assert.equal(c.crew.length,crewCount);
  assert.equal(Colony.active.length,crewCount);
  assert.equal(c.candidates.length,waiting);
  assert(Number.isFinite(c.nextRecruit));
  assert(Colony.validate(c),'The game rejected its own settlement data');
  c.crew.forEach((a,i)=>assert.equal(a.id,i));
  const all=[...c.crew,...c.candidates];
  for(const a of all){
   const n=Colony.nameOf(a);
   assert(typeof n==='string'&&n.trim()&&!n.includes('undefined'),'Missing display name');
   assert(Number.isInteger(a.look)&&a.look>=0,'Missing portrait ID for '+n);
   assert(typeof a.trait==='string'&&Object.hasOwn(Residents.traits,a.trait),'Missing trait for '+n);
   assert(jobs.includes(a.specialty),'Unknown specialty for '+n);
   for(const key of jobs){
    const p=a.priorities[key];
    assert(Number.isInteger(p)&&p>=0&&p<=5,'Invalid '+key+' priority for '+n);
   }
  }
  assert.equal(new Set(all.map(a=>a.look)).size,all.length,'Duplicate portrait');
  assert.equal(new Set(all.map(a=>Colony.nameOf(a))).size,all.length,'Duplicate name');
 }
 function reload(){
  const old=s;
  assert(save());
  assert(readSave(),'Save unreadable');
  resumeGame();
  assert.notEqual(s,old,'Load silently failed');
 }
 function roundTrip(){
  const c=colony(),snapshot=copy(c),food=s.inv.food,t=s.elapsed;
  reload();
  assert.deepEqual(copy(colony()),snapshot,'Reload changed applicants, crew, or their cooldown');
  assert.equal(s.inv.food,food);
  assert.equal(s.elapsed,t);
  verify(c.crew.length,c.candidates.length);
 }
 function advance(t){
  assert(t>=s.elapsed);
  s.elapsed=t;
  Colony.step(1/60);
 }
 function denied(index=0){
  const old=copy(colony()),food=s.inv.food;
  assert.equal(Colony.recruit(index),false);
  assert.equal(s.inv.food,food);
  assert.deepEqual(copy(colony()),old,'Denied hire mutated recruitment state');
 }
 function cooldown(){
  const c=colony(),due=c.nextRecruit,n=c.crew.length;
  assert.equal(due,s.elapsed+200);
  verify(n,0);
  // Even a second click with room and supplies cannot hire another applicant.
  denied();denied(2);
  advance(due-.25);
  verify(n,0);
  denied();
  assert.equal(Colony.pass(),false);
  assert.equal(c.nextRecruit,due,'A second pass delayed the next group');
  roundTrip();
  advance(due);
  verify(n);
  roundTrip();
 }
 function start(explicit=false){
  if(explicit)newGame(2,false,[0]);else reset(2);
  verify(1);
  Colony.enable();
  colony().auto=false;
 }
 // Legacy saves either have no settlement, or the former two-resident shape.
 start();delete s.colony;reload();verify(1);roundTrip();
 s.colony={crew:[0,1].map(i=>({
  id:i,x:w.spawn+(i?2:-2),y:23,dir:i?-1:1,focus:i?'build':'dig',
  level:i+2,xp:7,points:1,dig:+!i,build:i,service:0,gather:0,
  food:74,energy:63,air:100,completed:9+i
 })),orders:[],auto:false,started:true,power:0,meals:0};
 reload();verify(2);
 assert.equal(colony().crew[1].completed,10);
 assert.equal(colony().crew[1].level,3);
 roundTrip();

 // New solo founders and the arriving legend keep their identity on reload.
 newGame(55,false,[18,20],0);
 assert(colony().crew.every(Residents.legendary));
 assert.equal(colony().candidates.find(Residents.legendary)?.pioneer,33);
 roundTrip();
 // These traveler command IDs overlap newer named founders in old saves.
 for(const first of [18,21,30,33]){
  start(true);
  colony().candidates=[first,first+1,first+2].map(look=>Residents.offer(s.seed,look));
  colony().nextLook=first+3;
  roundTrip();
  assert(colony().candidates.every(a=>a.pioneer===undefined))
 }

 // A solo miner must prefer the higher-ranked job even to a closer pickup.
 // Disabling a discipline releases its claim without deleting the work order.
 start(true);
 assert(Colony.priority(0,'dig',5));
 assert(Colony.priority(0,'gather',1));
 assert(Colony.order('gather',109,23));
 assert(Colony.order('dig',111,24));
 const dig=colony().orders.find(o=>o.kind==='dig');
 const original=block(111,24),stone=s.inv.stone;
 run(12);assert(Colony.claimed(dig));assert(Colony.active[0].progress>0);
 assert(Colony.priority(0,'dig',0));
 assert(!Colony.claimed(dig));
 run(240);assert.equal(s.inv.stone,stone+4);
 assert.equal(block(111,24),original);
 assert.equal(colony().orders.length,1);
 assert.match(Colony.diagnostics()(dig),/禁做/);
 roundTrip();run(60);assert.equal(block(111,24),original);
 assert(Colony.priority(0,'dig',5));
 run(180);assert.equal(block(111,24),0);
 assert.equal(colony().orders.length,0);

 start();roundTrip();
 const first=copy(colony().candidates);
 advance(211);
 assert.deepEqual(copy(colony().candidates),first,'Waiting applicants vanished without a decision');
 const beforePass=s.inv.food;
 assert.equal(Colony.pass(),true);
 assert.equal(s.inv.food,beforePass);
 cooldown();
 assert.notDeepEqual(copy(colony().candidates),first,'Pass returned the same three applicants');

 start(true);
 Object.assign(s.inv,{wood:100,stone:20,food:48});
 const bedAt=x=>{
  const prop=thing(x,23);
  if(prop)collect(prop,true);
  assert(place('bed',x,23,true),'Unable to prepare bed '+x);
 };
 denied(); // No camp.
 assert(place('camp',112,23,true));
 denied(); // No beds.
 bedAt(110);denied(); // One bed for two people.
 bedAt(114);
 const bed=23*w.w+114,head=22*w.w+112;
 w.water[bed]=8;denied();w.water[bed]=0;
 w.water[head]=8;denied();w.water[head]=0;
 s.inv.food=3;denied();s.inv.food=48;
 assert.equal(Colony.recruitCost(),'');
 denied(-1);denied(3);
 // Leave a thirteenth spare bed. Only the cooldown limits consecutive hires.
 for(const x of [111,113,108,116,106,118,105,120,104,119,103])bedAt(x);
 const initialFood=s.inv.food; // Clearing the beds may also gather wild berries.
 jobs.forEach((key,i)=>assert(Colony.priority(0,key,[0,5,2,4][i%4])));
 assert(!Colony.priority(0,'dig',6));
 assert(!Colony.priority(0,'dig',-1));
 assert(!Colony.priority(0,'dig',2.5));
 assert(!Colony.priority(0,'unknown',2));
 assert(!Colony.priority(99,'dig',2));
 roundTrip();

 for(let n=1;n<12;n++){
  const c=colony(),index=(n+1)%3,chosen=profile(c.candidates[index]),food=s.inv.food;
  assert.equal(Colony.recruitCost(),'');
  const success=index===0?Colony.recruit():Colony.recruit(index);
  assert.equal(success,true,'Rejected resident #'+(n+1));
  assert.equal(s.inv.food,food-4);
  verify(n+1,0);
  assert.deepEqual(profile(c.crew[n]),chosen,'Hired the wrong candidate');
  assert(CrewPaths.standable(w,s.buildings,c.crew[n].x,c.crew[n].y,{safe:true}));
  cooldown();
 }
 assert.equal(initialFood-s.inv.food,44);
 assert.equal(Colony.recruitCost(),'','A hidden limit still blocks the next recruit');
 assert.equal(colony().crew[0].priorities[jobs[0]],0);
 assert.equal(colony().crew[0].priorities[jobs[1]],5);
 log('Solo recruitment passed', {residents:colony().crew.length,applicants:colony().candidates.length,
  daysWaited:s.elapsed/DAY,foodSpent:initialFood-s.inv.food,names:colony().crew.map(a=>Colony.nameOf(a))});
})();
