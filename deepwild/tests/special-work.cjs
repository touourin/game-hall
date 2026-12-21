// Exercise signature effects through real construction, scheduling and world ticks.
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm');
const modules=['liquid','gas','thermal','heat','ducts','plumbing','power','world','paths','rooms','game','husbandry',
 'expedition','residents','ore','colony','vision','survey','decisions'];
const source=modules.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
function scenario(body){
 const noop=()=>{},env={assert,visible:new Set(),redrawMap:false,Sound:{play:noop,scene:noop},
  startUI:noop,localStorage:{setItem:noop}};
 env.window=env;
 vm.runInNewContext(source+'\n;('+setup.toString()+')('+body.toString()+')',env)
}
function setup(body){
 function start(founders){
  newGame(900012,false,founders,0);reveal();
  // Provide building supplies and finish construction before automatic jobs start.
  Object.assign(s.inv,{wood:20,stone:15,copper:10});
  Colony.setOption('auto',false);
  return s.colony.crew
 }
 function until(done){
  for(let i=0;i<1200&&!done();i++)tick(1/60);
  assert.ok(done(),Colony.obstacle||'timed out waiting for work')
 }
 function order(kind,x){
  const cell={x,y:39};
  assert.equal(Colony.assign(kind,cell,cell),1);
  until(()=>!s.colony.orders.length)
 }
 body({start,until,order})
}

test('雷铎 increases only the operated mill to 9 kW and charges its actual circuit',()=>scenario(({start,order,until})=>{
 start([27,5]);
 order('mill',109);order('mill',116);
 const grid=x=>Power.inspect(w,s.buildings,x,39);
 Colony.setOption('auto',true);
 until(()=>grid(109)?.generated&&grid(116)?.generated);
 assert.equal(grid(109).generated,9);
 assert.equal(grid(116).generated,6);
 const first=at(109,39),second=at(116,39),a=first.charge,b=second.charge;
 until(()=>first.charge>a);
 assert.equal(first.charge-a,1.5);
 assert.equal(second.charge-b,1);
 assert(Colony.priority(0,'power',0));
 until(()=>!grid(109).generated);
 assert.equal(grid(116).generated,6)
}));

test('云鲸 charts the nearest unknown pocket without granting sight or connecting the spring',()=>scenario(({start,order,until})=>{
 const [researcher]=start([31]);
 order('bench',110);order('desk',109);
 const cell=p=>p.y*w.w+p.x,distance=p=>(p.x-109)**2+(p.y-39)**2;
 const unknown=w.pockets.filter(p=>!s.seen[cell(p)]).sort((a,b)=>distance(a)-distance(b));
 assert(unknown.length>=2);
 const done=researcher.completed;
 Colony.setOption('auto',true);
 until(()=>researcher.completed>done);
 reveal();
 assert(s.seen[cell(unknown[0])]);
 assert(!s.seen[cell(unknown.at(-1))]);
 assert(!visible.has(cell(unknown[0])));
 assert(!w.springReached);
 assert.match(Expedition.lock(1),/连通氧泉/)
}));

test('绯绫 cures pollution and restores energy only within three tiles when cooking finishes',()=>scenario(({start,order,until})=>{
 const crew=start([32,0,1,2]);
 order('kitchen',109);
 for(const a of crew.slice(1))assert(Colony.priority(a.id,'cook',0));
 Colony.setOption('auto',true);
 until(()=>Colony.active[0].job?.kind==='cook'&&Colony.active[0].progress>.5);
 for(const a of crew){
  a.energy=50;
  Gas.exposure(a,'polluted',10,true);
  assert(a.sick)
 }
 until(()=>s.colony.meals>0);
 assert.equal(s.colony.meals,4);
 for(const a of [crew[0],crew[2]]){
  assert.equal(a.exposure,0);
  assert.equal(a.sick,false);
  assert(a.energy>55&&a.energy<=58)
 }
 for(const a of [crew[1],crew[3]])assert(a.sick&&a.exposure>0&&a.energy<50)
}));

test('夜航 halves berry regrowth while 苔铃 increases food and seed yields',()=>scenario(({start,order})=>{
 function gather(id){
  start([id]);
  const berry=thing(117,39),{food,seed}=s.inv;
  assert.equal(berry.kind,'berry');
  order('gather',117);
  return {time:berry.ready-s.elapsed,food:s.inv.food-food,seed:s.inv.seed-seed}
 }
 const normal=gather(3);
 assert(normal.time>0);
 assert.deepEqual(gather(29),{...normal,time:normal.time/2});
 assert.deepEqual(gather(21),{...normal,food:normal.food+1,seed:normal.seed+1})
}));

test('鹿葵 leaves a growing root after an automatic harvest',()=>scenario(({start,order,until})=>{
 start([28]);
 order('farm',109);
 const farm=at(109,39),food=s.inv.food;
 farm.age=95;
 Colony.setOption('auto',true);
 until(()=>s.harvest===1);
 assert.equal(s.inv.food-food,4);
 assert(farm.age>=35&&farm.age<36)
}));
