'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {create}=require('../coop-engine.cjs');

const seed=900012;
const copy=x=>JSON.parse(JSON.stringify(x));
const send=(room,seat,action)=>assert.equal(room.act(seat,action),'',JSON.stringify(action));
const capture=id=>({type:'capture',id});
const priority=(id,value)=>({type:'priority',id,key:'tend',value});
const command=(type,j)=>({type,key:j.kind,id:j.animal,x:j.x,y:j.y,value:true});
function until(room,done){
 for(let n=0;n<300;n++){
  if(done(room.snapshot()))return;
  room.advance(.05)
 }
 assert.fail('Timed out waiting for resident · '+JSON.stringify(room.snapshot().s.colony.orders))
}
function animal(s,x,extra={}){
 const a={id:s.w.ecology.nextId++,x,y:39,fromX:x,fromY:39,move:1,wait:1,dir:1,young:0,
  species:'puff',health:100,cooldown:0,...extra};
 s.w.wildlife.push(a);
 return a
}
function start(){
 const room=create(seed,false);
 for(let look=0;look<4;look++)send(room,look%2,{type:'pick',look});
 for(const seat of [0,1])send(room,seat,{type:'launch'});
 const {s}=room.snapshot(),point={x:108,y:39};
 send(room,0,{type:'option',key:'auto',value:false});
 send(room,1,{type:'assign',key:'ranch',from:point,to:point});
 until(room,({s})=>!s.colony.orders.length);
 const b=s.buildings.find(o=>o.kind==='ranch');
 assert.equal(b.owner,1);
 s.inv.seed=8;
 s.w.wildlife=[];
 return {room,s,b}
}
function escort(){
 const {room,s,b}=start(),a=animal(s,118);
 send(room,1,capture(a.id));
 until(room,({s})=>s.colony.orders[0]?.carrying);
 return {room,s,b,a,j:s.colony.orders[0]}
}

test('the issuing team follows a moving adult and its assigned worker keeps the animal across a co-op save',()=>{
 const {room,s,b}=start(),a=animal(s,118);
 for(const id of [1,3])send(room,1,priority(id,0));
 send(room,1,capture(a.id));
 const j=s.colony.orders[0];
 assert.equal(j.owner,1);
 room.advance(.25);
 assert.ok(!room.snapshot().active.some(r=>r.job===j));
 send(room,1,priority(1,5));
 room.advance(.1);
 assert.equal(room.snapshot().active[1].job,j);
 Object.assign(a,{x:119,fromX:119});
 until(room,()=>j.x===119);
 assert.equal(s.inv.seed,8);
 until(room,()=>j.carrying);
 assert.equal(j.carrier,1);
 assert.equal(j.captive.id,a.id);
 assert.equal(s.inv.seed,7);
 assert.ok(!s.w.wildlife.some(o=>o.id===a.id));
 assert.equal(b.count,0);
 const saved=copy(room.snapshot(true)),loaded=create(seed,false);
 loaded.restore(saved);
 for(const run of [room,loaded]){
  const {s}=run.snapshot(),ranch=s.buildings.find(o=>o.kind==='ranch');
  const worker=s.colony.crew[1],job=s.colony.orders[0];
  let last=worker.x;
  assert.ok(last>ranch.x+3);
  for(let n=0;n<240&&ranch.count===0;n++){
   assert.equal(run.snapshot().active[1].job,job);
   run.advance(.05);
   assert.ok(Math.abs(last-worker.x)<=1);
   last=worker.x
  }
  assert.equal(ranch.count,1);
  assert.ok(Math.abs(worker.x-ranch.x)<=1);
  assert.ok(ranch.feed>89&&ranch.feed<=90);
  assert.equal(s.colony.orders.length,0);
  assert.equal(s.inv.seed,7)
 }
});

test('rejects protected, hidden and nonexistent targets and reserves all free spaces without changing the species',()=>{
 const {room,s,b}=start();
 const a=animal(s,117),child=animal(s,115,{young:20}),other=animal(s,120,{species:'beetle'});
 for(const id of [0,-1,true,1.5,NaN,'1',child.id,other.id,9999])assert.ok(room.act(1,capture(id)));
 assert.ok(room.act(0,capture(a.id)));
 assert.ok(room.act(1,{...capture(a.id),owner:1}));
 assert.ok(room.act(1,{...capture(a.id),planet:2}));
 const i=a.y*s.w.w+a.x;
 s.seen[i]=0;assert.ok(room.act(1,capture(a.id)));s.seen[i]=1;
 b.lure=7;assert.ok(room.act(1,capture(a.id)));b.lure=0;
 s.inv.seed=0;assert.ok(room.act(1,capture(a.id)));s.inv.seed=3;
 send(room,1,capture(a.id));
 assert.ok(room.act(1,capture(a.id)));
 assert.ok(room.act(1,{type:'husbandry',key:'species',x:b.x,y:b.y,value:'beetle'}));
 assert.equal(b.species,'puff');
 send(room,1,capture(animal(s,110).id));
 send(room,1,capture(animal(s,114).id));
 assert.ok(room.act(1,capture(animal(s,116).id)));
 assert.equal(s.colony.orders.length,3);
 const first=s.colony.orders[0];
 send(room,1,command('boost',first));assert.equal(first.priority,1);
 send(room,1,command('drop',first));
 assert.equal(s.colony.orders.length,2);assert.equal(s.inv.seed,3)
});

test('two beetles can join an established herd in parallel without a birth claiming their reserved slots',()=>{
 const {room,s,b}=start();
 Object.assign(b,{species:'beetle',count:1,feed:85,nest:164.99,breed:true});
 s.inv.stone=5;
 for(const x of [115,118])send(room,1,capture(animal(s,x,{species:'beetle',wait:6}).id));
 until(room,()=>s.colony.orders.length===2&&s.colony.orders.every(j=>j.carrying));
 assert.equal(new Set(Array.from(s.colony.orders,j=>j.carrier)).size,2);
 assert.equal(b.count,1);
 until(room,()=>!s.colony.orders.length);
 assert.equal(b.count,3);assert.equal(b.young,0);assert.equal(b.nest,164.99);
 assert.equal(s.inv.stone,3);assert.equal(s.inv.seed,8);
 assert.ok(b.feed>225&&b.feed<=265)
});

test('a single available ration assigns only one capture until more feed is supplied',()=>{
 const {room,s,b}=start();
 s.inv.seed=1;
 for(const x of [117,119])send(room,1,capture(animal(s,x,{wait:9}).id));
 room.advance(.1);
 assert.equal(room.snapshot().active.filter(r=>r.job?.kind==='capture').length,1);
 until(room,()=>b.count===1);
 assert.equal(s.colony.orders.length,1);assert.equal(s.inv.seed,0);
 s.inv.seed++;
 until(room,()=>b.count===2);
 assert.equal(s.colony.orders.length,0);assert.equal(s.inv.seed,0)
});

test('a solid wall blocks the return route and a lost target clears its reservation',()=>{
 const {room,s,b}=start(),a=animal(s,118);
 for(let y=31;y<=39;y++)s.w.tiles[y*s.w.w+110]=9;
 send(room,1,capture(a.id));
 for(let i=0;i<10;i++)room.advance(.2);
 assert.equal(s.colony.orders.length,1);
 assert.equal(b.count,0);assert.equal(s.inv.seed,8);
 assert.ok(room.snapshot().active.every(r=>r.job?.kind!=='capture'));
 s.w.wildlife.splice(s.w.wildlife.indexOf(a),1);
 until(room,()=>!s.colony.orders.length);
 assert.equal(b.count,0);assert.equal(s.inv.seed,8);
 send(room,1,{type:'husbandry',key:'species',x:b.x,y:b.y,value:'beetle'})
});

test('cancel, evacuation, changing priority or losing the pen releases one animal at the carrier and never refunds spent food',()=>{
 for(const cause of ['drop','erase','evacuate','priority','demolish']){
  const {room,s,b,j,a}=escort();
  const worker=s.colony.crew[j.carrier],drop=command('drop',j);
  const x=worker.x;
  if(cause==='drop')send(room,1,drop);
  if(cause==='erase'){
   const from={x:j.x,y:j.y};
   send(room,1,{type:'assign',key:'erase',from,to:from})
  }
  if(cause==='evacuate')s.w.temp[worker.y*s.w.w+worker.x]=9200;
  if(cause==='priority')send(room,1,priority(worker.id,0));
  if(cause==='demolish')s.buildings.splice(s.buildings.indexOf(b),1);
  until(room,()=>!s.colony.orders.length);
  assert.ok(room.act(1,drop));
  const found=s.w.wildlife.filter(o=>o.id===a.id);
  assert.equal(found.length,1,cause);
  assert.ok(Math.abs(found[0].x-x)<=3,cause);
  assert.equal(b.count,0);assert.equal(s.inv.seed,7)
 }
});

test('dismantling a ranch by work order stops its active escort immediately',()=>{
 const {room,s,b,a}=escort(),from={x:b.x,y:b.y};
 send(room,0,{type:'assign',key:'remove',from,to:from});
 until(room,()=>!s.buildings.includes(b));
 assert.equal(s.colony.orders.length,0);
 assert.equal(s.w.wildlife.filter(o=>o.id===a.id).length,1);
 assert.equal(b.count,0)
});

test('travelling waits for an escort, while a pending capture remains on the original planet',()=>{
 const {room,s,a,j}=escort();
 Object.assign(s.inv,{copper:20,coal:10});s.w.springReached=true;s.foundry=true;
 assert.ok(room.act(1,{type:'travel',id:1}));
 send(room,1,command('drop',j));
 send(room,1,capture(a.id));
 send(room,1,{type:'travel',id:1});
 assert.equal(s.colony.orders.length,0);
 assert.equal(s.outposts[0].orders[0].animal,a.id);
 send(room,1,{type:'travel',id:0});
 assert.equal(s.colony.orders[0].animal,a.id);
 assert.equal(s.colony.orders[0].owner,1)
});

function solo(saved){
 const noop=()=>{},env={visible:new Set(),redrawMap:false,startUI:noop,Sound:{play:noop,scene:noop},
  localStorage:{getItem:()=>JSON.stringify(saved),setItem:noop},assert};
 env.window=env;
 const code=require('../simulation.cjs').source();
 return vm.runInNewContext(code+'\n;resumeGame();({s,w,Colony,WildCapture,tick})',env)
}
test('a pending co-op order exported to solo can be completed by another team’s worker and saved mid-trip',()=>{
 const {room,s:original}=start();
 for(const id of [1,3])send(room,1,priority(id,0));
 send(room,1,capture(animal(original,116,{wait:8}).id));
 const {s,w,tick,WildCapture}=solo(copy(original)),j=s.colony.orders[0];
 for(let i=0;i<600&&!j.carrying;i++)tick(1/60);
 assert.ok(j.carrying);assert.equal(s.colony.crew[j.carrier].owner,0);
 assert.ok(WildCapture.validOrders(w,s.buildings,[j],s.colony.crew))
});

test('solo imports rebuild the exact carrier path and reject forged duplicate animals or reservations',()=>{
 const {s:original}=escort();
 const {s,w,Colony,WildCapture,tick}=solo(copy(original));
 const j=s.colony.orders[0],b=s.buildings.find(o=>o.kind==='ranch');
 const valid=orders=>WildCapture.validOrders(w,s.buildings,orders,s.colony.crew);
 assert.ok(Colony.validate(s.colony)&&valid([j]));
 assert.equal(Colony.active[j.carrier].job,j);
 assert.equal(WildCapture.reserved(b),1);
 assert.ok(!valid([j,copy(j)]));
 for(const patch of [{carrier:99},{ranch:1},{captive:null},{animal:9},{species:'beetle'},{carrying:false},{feed:90}]){
  assert.ok(!valid([{...j,...patch}]))
 }
 w.wildlife.push(copy(j.captive));assert.ok(!valid([j]));w.wildlife.pop();
 for(let i=0;i<600&&!b.count;i++)tick(1/60);
 assert.equal(b.count,1);assert.equal(s.inv.seed,7);
 assert.equal(WildCapture.reserved(b),0)
});
