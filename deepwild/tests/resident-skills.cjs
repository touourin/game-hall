// node --test deepwild/tests/resident-skills.cjs
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {create}=require('../coop-engine.cjs');

const copy=data=>JSON.parse(JSON.stringify(data));
const talent=(id,key,value=true)=>({type:'talent',id,key,value});
function land(){
 const world=create(900012,false);
 for(let look=0;look<4;look++)assert.equal(world.act(look%2,{type:'pick',look}),'');
 for(const seat of [0,1])assert.equal(world.act(seat,{type:'launch'}),'');
 return world
}
function resume(world){
 const next=create(900012,false);
 next.restore(copy(world.snapshot(true)));
 return next
}

test('real construction earns a slot; paused co-op can switch skills and reload without spending points',()=>{
 const world=land(),{s}=world.snapshot();
 assert.match(world.act(0,talent(0,'miner')),/2 级/);
 assert.equal(world.act(1,{type:'starter'}),'');
 for(let n=0;n<800&&s.colony.orders.length;n++)world.advance(.1);
 const a=s.colony.crew.find(a=>a.level>=2);
 assert.ok(a);
 const points=a.points;
 assert.equal(world.act(0,{type:'speed',value:0}),'');
 assert.equal(world.act(1,talent(a.id,'miner')),'');
 assert.equal(world.act(0,talent(a.id,'miner')),''); // a delayed repeat is idempotent
 assert.match(world.act(0,talent(a.id,'stride')),/已满/);
 assert.equal(world.act(0,talent(a.id,'miner',false)),'');
 assert.equal(world.act(1,talent(a.id,'stride')),'');
 const restored=resume(world).snapshot().s.colony.crew[a.id];
 assert.deepEqual(copy(restored.talents),['stride']);
 assert.equal(restored.points,points);
 assert.equal(restored.completed,a.completed);
 assert.equal(restored.owner,a.owner);
});

test('second slot unlocks at five and rejects invalid, duplicate or excess skills in saves',()=>{
 const world=land(),a=world.snapshot().s.colony.crew[0];
 a.level=4;
 assert.equal(world.act(0,talent(0,'mason')),'');
 assert.ok(world.act(1,talent(0,'rest')));
 a.level=5;
 assert.equal(world.act(1,talent(0,'rest')),'');
 assert.ok(world.act(1,talent(0,'miner')));
 assert.ok(world.act(0,talent(0,'fake')));
 assert.ok(world.act(0,talent(0,'rest',1)));
 const c=copy(resume(world).snapshot().s.colony);
 const {R}=profiles();
 assert.ok(R.valid(c));
 for(const invalid of [['rest','rest'],['rest','miner','stride'],['fake'],null]){
  c.crew[0].talents=invalid;
  assert.equal(R.valid(c),false);
 }
 delete c.crew[0].talents;
 delete c.crew[0].pioneer;
 assert.ok(R.valid(c));
 assert.equal(R.nameOf(c.crew[0]),'砾火');
 assert.equal(R.signature(c.crew[0]).name,'裂岩钻');
});

function profiles(){
 const s={colony:{crew:[]},buildings:[]},items=[];
 const context={s,names:{},floor:Math.floor,nightAt:()=>1,block:()=>4,float(){},
  loot:{3:'coal',4:'copper',5:'gem',8:'gold'},gain:give=>items.push(copy(give))};
 context.window=context;
 const scripts=['liquid','gas','thermal','husbandry','residents'].map(k=>readFileSync(__dirname+'/../'+k+'.js','utf8'));
 const R=vm.runInNewContext(scripts.join('\n;\n')+'\nResidents',context);
 const crew=Array.from(R.roster,id=>R.settle(R.pioneer(id),id,id,0,0));
 s.colony.crew=crew;
 return {s,R,crew,items,context}
}

test('all signatures are distinct and scoped to the correct tasks, materials and radius',()=>{
 const {s,R,crew,items,context}=profiles();
 const signature=id=>R.signature(crew[id]);
 assert.equal(new Set(crew.map(a=>R.signature(a).name)).size,34);
 assert.equal(R.workRate(crew[0],{kind:'dig'}),1.25);
 context.block=()=>2;
 assert.equal(R.workRate(crew[0],{kind:'dig'}),1);
 assert.equal(signature(10).work({kind:'dig'}),1.3);
 assert.equal(R.workRate(crew[1],{kind:'build',plan:'wall'}),1.3);
 assert.equal(R.workRate(crew[1],{kind:'build',plan:'bed'}),1);
 assert.equal(signature(2).seed,1);
 assert.equal(R.walking(crew[3],'gather'),1.35);
 assert.equal(signature(4).meals,1);
 assert.equal(R.exertion(crew[5],'power'),.65);
 assert.equal(R.workRate(crew[6],{kind:'study'}),1.3*1.4);
 assert.equal(signature(7).tree,true);
 const taught=[];
 signature(8).study(crew[8],{},(a,n)=>taught.push([a.id,n]));
 assert.deepEqual(taught,[[5,3],[6,3],[7,3],[9,3],[10,3],[11,3]]);
 signature(9).power(crew[9]);
 assert.equal(crew[9].energy,99);
 signature(11).cook(crew[11]);
 assert.equal(crew[10].energy,100);
 assert.equal(crew[11].energy,94);
 assert.equal(crew[15].energy,94);
 assert.equal(R.workRate(crew[12],{kind:'build',plan:'door'}),1.35);
 assert.equal(R.walking(crew[13],'escape'),.94*1.5);
 for(const id of [4,2,4,4])signature(14).dig(crew[14],{},id);
 assert.equal(items.length,0);
 const a=copy(crew[14]);
 R.signature(a).dig(a,{},8);
 assert.deepEqual(items,[{gold:1}]);
 crew[15].energy=35;signature(15).study(crew[15]);
 assert.equal(crew[15].energy,47);
 assert.equal(R.workRate(crew[16],{kind:'remove'}),1.5);
 s.buildings=[0,1,2,3,4].map(x=>({x,y:0,kind:'farm',active:x!==2,age:x===3?90:10}));
 signature(17).tend(crew[17],{x:0,y:0});
 assert.deepEqual(s.buildings.map(f=>f.age),[10,22,10,95,10]);
 for(let i=18;i<100;i++)assert.ok(R.signature(R.offer(2,i)).name);
});

test('legendary residents refine coal and copper, improve construction or feed companions',()=>{
 const {R,crew,items}=profiles(),[miner,builder,cook]=crew.slice(18);
 assert.equal(R.workRate(miner,{kind:'dig'}),1.5);
 assert.equal(R.workRate(miner,{kind:'build'}),1);
 assert.equal(R.exertion(miner,'dig'),.85);
 for(const ore of [2,3,4,5,8])R.signature(miner).dig(miner,{x:2,y:3},ore);
 assert.deepEqual(items,[{coal:1},{copper:1}]);
 for(const kind of ['build','remove','dig']){
  assert.equal(R.workRate(builder,{kind}),kind==='dig'?1:1.5);
  assert.equal(R.walking(builder,kind),kind==='dig'?1:1.5);
  assert.equal(R.exertion(builder,kind),kind==='dig'?1:.75);
 }
 assert.equal(R.workRate(cook,{kind:'tend'}),1.4);
 assert.equal(R.workRate(cook,{kind:'cook'}),1.4);
 assert.equal(R.workRate(cook,{kind:'power'}),1);
 assert.equal(R.signature(cook).meals,2);
 builder.energy=98;
 R.signature(cook).cook(cook);
 assert.deepEqual(crew.slice(16,24).map(a=>a.energy),[94,99,99,100,94,99,99,99]);
});

test('advanced effects combine with individual skills and turn off on removal',()=>{
 const {R,crew,s}=profiles(),a=crew[1];
 a.level=5;
 const rate=(kind,plan)=>R.workRate(a,{kind,plan});
 for(const [key,kind,plan,multiplier] of [
  ['mason','build','wall',1.15],['miner','dig',null,1.15],
  ['botany','gather',null,1.2],['botany','tend',null,1.2]
 ]){
  const base=rate(kind,plan);
  R.equip(a,key,true);
  assert.equal(rate(kind,plan),base*multiplier);
  R.equip(a,key,false);
  assert.equal(rate(kind,plan),base);
 }
 R.equip(a,'breath',true);R.equip(a,'stride',true);
 assert.equal(R.walking(a,'escape'),.92*1.15*1.2);
 R.equip(a,'breath',false);R.equip(a,'mentor',true);
 assert.equal(R.experience(a,5),6);
 s.colony.crew=[a];
 assert.equal(R.experience(a,5),5);
});

test('new rare skills respect resource types, proximity, prior experience and air use',()=>{
 const {R,crew,items}=profiles();
 const [picker,cook,dj,diver,miner,teacher]=crew.slice(21);
 for(const kind of ['berry','tree','mushroom','fern'])R.signature(picker).gather({kind,x:2,y:3});
 assert.deepEqual(items,[{food:1,seed:1},{food:1,seed:1}]);
 for(const a of crew){a.energy=80;a.food=75}
 R.signature(cook).cook(cook);
 assert.equal(crew[19].food,85);
 assert.equal(crew[18].food,75);
 assert.equal(cook.food,75);
 R.signature(dj).power(dj);
 assert.equal(crew[26].energy,84);
 assert.equal(crew[27].energy,80);
 assert.equal(R.exertion(dj,'power'),.55);
 assert.equal(R.exertion(dj,'build'),1);
 assert.equal(R.airUse(diver),6*.55);
 diver.talents=['breath'];
 assert.equal(R.airUse(diver),3.9*.55);
 for(const plan of ['pipe','heatpipe','duct','gasfilter','gaspump','pump']){
  assert.equal(R.workRate(diver,{kind:'build',plan}),1.65);
 }
 assert.equal(R.workRate(diver,{kind:'build',plan:'wire'}),1);
 assert.equal(R.experience(miner,4,'dig'),6);
 assert.equal(R.experience(miner,4,'build'),4);
 for(const ore of [2,6,9,4,11,2])R.signature(miner).dig(miner,{},ore);
 assert.equal(items.length,2);
 const reloaded=copy(miner);
 R.signature(reloaded).dig(reloaded,{x:2,y:3},6);
 assert.deepEqual(items[2],{coal:1});
 for(const a of crew)a.level=3;
 crew[3].level=crew[8].level=2;crew[3].xp=9;
 teacher.level=1;
 const awards=[];
 R.signature(teacher).study(teacher,{},(b,n)=>awards.push([b.id,n]));
 assert.deepEqual(awards,[[8,6]]);
});

test('legendary equipment and teamwork bonuses stay scoped and do not stack',()=>{
 const {R,crew,items,context}=profiles();
 const [drummer,farmer,runner,smelter,researcher,healer,weaver]=crew.slice(27);
 assert.equal(R.exertion(drummer,'power'),.4);
 assert.equal(R.harvest(farmer),4);
 assert.equal(R.walking(runner,'gather'),1.4);
 context.nightAt=()=>0;
 assert.equal(R.walking(runner,'gather'),1);
 for(const ore of [2,4,5,6,8,9])R.signature(smelter).dig(smelter,{x:3,y:2},ore);
 assert.deepEqual(items,[{gem:1},{gold:1}]);
 context.block=()=>6;
 assert.equal(R.workRate(smelter,{kind:'dig',x:3,y:2}),1.8);
 assert.equal(R.experience(researcher,10),13);
 assert.equal(R.signature(healer).meals,1);
 context.conduitLayer=k=>k==='wire';
 const job={kind:'build',plan:'wall'};
 assert.equal(R.workRate(weaver,job),1.4);
 assert.equal(R.workRate(weaver,{...job,plan:'wire'}),1.8);
 assert.equal(R.workRate(smelter,job),1.25);
 assert.equal(R.workRate(runner,job),1);
 assert.equal(R.workRate(smelter,{kind:'remove'}),1);
 crew.push(copy(weaver));
 assert.equal(R.workRate(smelter,job),1.25)
});
