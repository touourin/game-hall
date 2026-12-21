'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const source=require('../simulation.cjs').source();
function scenario(body){
 const noop=()=>{},env={assert,visible:new Set(),redrawMap:false,Sound:{play:noop,scene:noop},
  startUI:noop,localStorage:{setItem:noop}};
 env.window=env;
 vm.runInNewContext(source+'\n;('+setup.toString()+')('+body.toString()+')',env)
}
function setup(body){
 const start=(seed=301,id=0)=>{newGame(seed,false,[0,1],id);reveal()};
 // Synthetic cut through an otherwise solid planet. All other spawn sites
 // are excluded so that a successful roll must use the newly opened floor.
 function clearing(x=20,y=61,n=9){
  start();
  w.tiles.fill(2);w.water.fill(0);w.temp.fill(2000);w.gas.fill(100);
  w.props=[];w.wildlife=[];s.seen.fill(0);
  for(let u=x;u<x+n;u++)for(let v=y-2;v<=y;v++)w.tiles[v*w.w+u]=0
 }
 function animal(species,x,y=61,extra={}){
  const a={id:w.ecology.nextId++,species,x,y,fromX:x,fromY:y,dir:1,move:1,young:0,
   health:100,wait:0,cooldown:0,...extra};
  w.wildlife.push(a);return a
 }
 const step=n=>{for(let i=0;i<n;i++)Wildlife.step(1/6)};
 body({start,clearing,animal,step})
}

test('each planet starts with sparse, seed-dependent encounters and no discovery of remote wildlife',()=>scenario(({start})=>{
 const kinds=new Set();
 for(let id=0;id<3;id++)for(let seed=61;seed<=66;seed++){
  start(seed,id);
  const local=w.wildlife.filter(a=>a.y===39&&Math.abs(a.x-112)<=8);
  assert.equal(local.length,1);
  assert.ok(w.wildlife.length<=7&&Wildlife.valid(w));
  assert.ok(w.wildlife.some(a=>!s.seen[a.y*w.w+a.x]));
  kinds.add(local[0].species)
 }
 assert.equal(kinds.size,3)
}));

test('fog, captain and camera do not control natural plants, grazers, wolves or bats',()=>scenario(({start,step})=>{
 function trace(x,y){
  start();s.p.x=x;s.p.y=y;s.seen.fill(x>50?1:0);s.elapsed=130;
  const encounters=[];
  for(let i=0;i<120;i++){
   w.ecology.until=1/6;step(1);s.spawnIn=0;spawn();
   for(const m of s.mobs){
    assert.ok(dist(m.x,m.y,w.landing.x+.5,w.landing.y+1)>=11);
    assert.ok(['wolf','bat'].includes(m.kind));
    encounters.push([m.kind,m.x,m.y])
   }
   s.mobs.length=0
  }
  assert.ok(encounters.some(([kind])=>kind==='wolf')&&encounters.some(([kind])=>kind==='bat'));
  assert.ok(encounters.length<35);
  assert.ok(w.wildlife.length>7&&w.wildlife.length<=14);
  const plants=w.props.filter(p=>p.natural);
  assert.ok(plants.length>0&&plants.length<=12);
  assert.ok(plants.some(p=>p.y<w.surface[p.x])&&plants.some(p=>p.y>w.surface[p.x]));
  return JSON.stringify({animals:w.wildlife,encounters,plants})
 }
 assert.equal(trace(114.5,40),trace(12.5,78));
 assert.ok(!s.seen.some(Boolean))
}));

test('low rolls apply once per 30 game seconds, even in a remote, freshly excavated room',()=>scenario(({clearing,step})=>{
 clearing();
 step(179);
 assert.ok(!w.props.length&&!w.wildlife.length);
 let plants=0,animals=0;
 for(let n=0;n<500;n++){
  w.ecology.until=1/6;step(1);
  assert.ok(w.props.length<=1&&w.wildlife.length<=1);
  plants+=w.props.length;animals+=w.wildlife.length;
  w.props=[];w.wildlife=[]
 }
 assert.ok(plants>60&&plants<120,plants);
 assert.ok(animals>25&&animals<80,animals);
 assert.ok(!s.seen.some(Boolean))
}));

test('empty ground supports new life while flooding, heat, vacuum, buildings and work sites exclude it',()=>scenario(({clearing,step})=>{
 clearing(20,61,6);const base=61*w.w;
 w.water[base+20]=6;w.gas[base+21]=0;w.temp[base+22]=12000;
 s.buildings.push({x:23,y:61,kind:'farm'});
 s.colony.orders.push({x:24,y:61,kind:'build',plan:'bed'});
 for(let i=0;i<100;i++){w.ecology.until=1/6;step(1);w.wildlife=[]}
 assert.equal(w.props.length,1);
 assert.equal(w.props[0].x,25);assert.equal(w.props[0].y,61);
 assert.ok(w.props[0].natural);
 const stock=s.inv.food+s.inv.seed;
 collect(w.props[0],true);
 assert.ok(s.inv.food+s.inv.seed>stock)
}));

test('three species move one tile at a time, stay clear of rock and form local breeding pairs',()=>scenario(({clearing,animal,step})=>{
 for(const key of ['puff','beetle','glider']){
  clearing();
  const a=animal(key,21),b=animal(key,24);
  for(let v=59;v<=61;v++)w.tiles[v*w.w+26]=2;
  const visited=new Set();
  for(let i=0;i<170;i++){
   step(1);
   assert.ok(!block(a.x,a.y)&&a.x<26&&b.x<26&&Wildlife.valid(w));
   if(key!=='glider')assert.ok(block(a.x,a.y+1));
   visited.add(a.y*w.w+a.x)
  }
  assert.ok(visited.size>1);
  for(let i=0;i<100&&!a.cooldown;i++){
   w.ecology.until=1/6;step(1);
   w.wildlife=w.wildlife.filter(o=>o===a||o===b||o.young);
   w.props=[]
  }
  const child=w.wildlife.find(o=>o.young>0);
  assert.equal(child?.species,key);assert.equal(child.young,45);
  assert.equal(a.cooldown,165);assert.equal(b.cooldown,165);
  step(271);
  assert.equal(child.young,0);
  assert.ok(Wildlife.valid(w))
 }
}));

test('rock separates mates and digging away a floor makes a ground animal drop',()=>scenario(({clearing,animal,step})=>{
 clearing(20,61,3);
 const a=animal('puff',20),b=animal('puff',22);
 for(let v=59;v<=61;v++)w.tiles[v*w.w+21]=2;
 for(let i=0;i<100;i++){
  w.ecology.until=1/6;step(1);
  assert.equal(a.cooldown+b.cooldown,0)
 }
 w.tiles[62*w.w+20]=0;
 step(4);assert.equal(a.y,62)
}));

test('saves preserve the local clock, ids and next rolls, including after a round trip',()=>scenario(({start,step})=>{
 start();step(85);
 const checkpoint=JSON.stringify(w);
 step(380);const result=JSON.stringify(w);
 w=s.w=JSON.parse(checkpoint);step(380);
 assert.equal(JSON.stringify(w),result);
 const before=JSON.stringify([w.wildlife,w.ecology]);
 w.springReached=true;s.foundry=true;s.inv.copper=9;
 assert.equal(Expedition.travel(1),'');step(95);
 assert.equal(Expedition.travel(0),'');
 assert.equal(JSON.stringify([w.wildlife,w.ecology]),before);
 assert.ok(Wildlife.valid(w));
 const a=w.wildlife[0];
 for(const patch of [{young:46},{id:0},{health:0},{dir:2},{species:'rock'},{fromX:-1},{move:2}]){
  assert.ok(!Wildlife.validAnimal(w,{...a,...patch}))
 }
 assert.ok(!Wildlife.valid({...w,wildlife:[a,a]}));
 delete w.ecology;delete w.wildlife;
 assert.ok(Wildlife.valid(w));Wildlife.init();
 assert.ok(Wildlife.valid(w)&&w.wildlife.length)
}));

test('distance no longer despawns roaming predators and cooldowns never suppress relic guards',()=>scenario(({start})=>{
 start();s.spawnIn=50;
 w.props.push({x:115,y:39,kind:'relic',guard:true});spawn();spawn();
 assert.equal(s.mobs.length,1);assert.equal(s.mobs[0].kind,'golem');
 summon('bat',12.5,8);
 const m=s.mobs[1];liveMob(m,.1);assert.ok(m.hp>0);assert.notEqual(m.x,12.5);
 m.life=.01;liveMob(m,.1);assert.equal(m.hp,0)
}));
