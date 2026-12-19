// Real co-op commands, default automation, four founders and normal starting stock.
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {create}=require('../coop-engine.cjs');
const seed=900012;
const send=(room,seat,cmd)=>assert.equal(room.act(seat,cmd),'',JSON.stringify(cmd));
const mark=(key,x,y=37,end=x)=>({type:'assign',key,from:{x,y},to:{x:end,y}});
const speed=value=>({type:'speed',value});
function land(){
 const room=create(seed,false);
 for(let look=0;look<4;look++)send(room,look%2,{type:'pick',look});
 for(const seat of [0,1])send(room,seat,{type:'launch'});
 assert.deepEqual(Array.from(room.snapshot().s.colony.crew,a=>a.owner),[0,1,0,1]);
 return room
}
function reload(room){
 const next=create(seed,false);
 next.restore(JSON.parse(JSON.stringify(room.snapshot(true))));
 return next
}
// Exclude personal and automatic work. Every assigned order has one worker,
// and the worker, order and checkpoint index must agree on whose job it is.
function assigned(room,expected){
 const {s,active}=room.snapshot(),{crew,orders}=s.colony;
 const counts=[0,0],claimed=new Set(),progress=[];
 for(const [id,r] of active.entries()){
  if(r.order<0)continue;
  assert.equal(r.job,orders[r.order]);
  assert.equal(r.job.owner,crew[id].owner);
  assert(!claimed.has(r.order),'duplicate assignment');
  claimed.add(r.order);
  counts[r.job.owner]++;
  progress.push([id,r.job.x,r.progress])
 }
 if(expected)assert.deepEqual(counts,expected);
 return progress
}
function finish(room){
 const {s}=room.snapshot();
 for(let i=0;i<300&&s.colony.orders.length;i++){
  assigned(room);
  room.advance(.1)
 }
 assert.equal(s.colony.orders.length,0);
 return s
}

test('a forged owner and partner urgency cannot divert a batch to the closer team',()=>{
 const room=land(),{s}=room.snapshot();
 const batch=mark('wall',115,37,118);
 // Rejection and server-side normalization are both safe for an untrusted field.
 if(room.act(0,{...batch,owner:1})){
  assert.equal(s.colony.orders.length,0);
  send(room,0,batch)
 }
 assert(room.act(1,batch),'the partner cannot reclaim the same cells by repeating a drag');
 send(room,1,mark('priority',115,37,118));
 assert.equal(s.colony.orders.length,4);
 assert(s.colony.orders.every(j=>j.owner===0&&j.priority===1));
 room.advance(1/60);
 assigned(room,[2,0]);
 for(const id of [0,2])send(room,0,{type:'priority',id,key:'build',value:0});
 room.advance(.4);
 assigned(room,[0,0]);
 assert.equal(s.colony.orders.length,4);
 for(const id of [0,2])send(room,0,{type:'priority',id,key:'build',value:5});
 finish(room);
 assert.equal(s.inv.stone,1);
 assert(s.colony.crew.filter(a=>a.owner===1).every(a=>a.completed===0))
});

test('a flexible miner builds when a teammate can only dig',()=>{
 const room=land();
 send(room,0,{type:'priority',id:2,key:'build',value:0});
 send(room,0,mark('dig',108,40));
 send(room,0,mark('wall',107));
 room.advance(1/60);
 assigned(room,[2,0]);
 const {active}=room.snapshot();
 assert.equal(active[2].job.kind,'dig');
 assert.equal(active[0].job.plan,'wall')
});

test('both teams progress in parallel through pause, restore and partner cancellation',()=>{
 const room=land(),{s}=room.snapshot(),stock=s.inv.stone;
 send(room,0,speed(0));
 send(room,1,mark('wall',117,37,118));
 send(room,0,mark('wall',107,37,108));
 room.advance(.4);
 assert.equal(s.elapsed,0);
 assert.equal(s.colony.orders.length,4);
 send(room,1,speed(1));
 room.advance(.4);
 send(room,1,speed(0));
 const before=assigned(room,[2,2]);
 assert(before.every(([,,p])=>p>0&&p<1));
 assert.equal(s.inv.stone,stock);

 const restored=reload(room);
 restored.advance(.4);
 assert.deepEqual(assigned(restored,[2,2]),before);
 send(restored,1,mark('erase',108));
 send(restored,0,mark('wall',109));
 assert.deepEqual(assigned(restored,[1,2]),before.filter(([,x])=>x!==108));
 send(restored,0,speed(1));
 restored.advance(.1);
 assigned(restored,[2,2]);
 const {w,inv,colony}=finish(restored);
 assert.equal(w.tiles[37*w.w+108],0);
 for(const x of [107,109,117,118])assert.equal(w.tiles[37*w.w+x],9);
 assert.equal(inv.stone,stock-4);
 assert(colony.crew.every(a=>a.completed===1))
});

test('a ladder below a berry bush keeps its team for gathering, mining and construction',()=>{
 const room=land();
 send(room,1,mark('ladder',117,40));
 const {orders}=room.snapshot().s.colony;
 assert.deepEqual(Array.from(orders,o=>[o.kind,o.owner]),[['gather',1],['dig',1],['build',1]]);
 room.advance(.4);
 assigned(room,[0,1]);
 const restored=reload(room);
 const {buildings,colony}=finish(restored);
 assert(buildings.some(b=>b.kind==='ladder'&&b.x===117&&b.y===40));
 assert.equal(colony.crew.reduce((n,a)=>n+(a.owner===1?a.completed:0),0),3)
});

test('a player order can take over an automatic harvest without borrowing the other team',()=>{
 const room=land();
 send(room,0,mark('bed',107,39,108));
 const {colony}=finish(room);
 room.advance(.2);
 const {active}=room.snapshot();
 const id=active.findIndex(r=>r.job?.kind==='gather'&&r.progress>0&&r.order<0);
 assert(id>=0,'building two beds should trigger automatic wood collection');
 const {x,y}=active[id].job,seat=1-colony.crew[id].owner;
 send(room,seat,mark('gather',x,y));
 room.advance(.1);
 assigned(room,seat?[0,1]:[1,0]);
 assert.equal(room.snapshot().active.filter(r=>r.job?.kind==='gather'&&r.job.x===x&&r.job.y===y).length,1);
 finish(room)
});

test('a bedroom plan stays with its issuer and leaves the other team free to study',()=>{
 const room=land(),{s}=room.snapshot();
 s.buildings.push({kind:'desk',x:116,y:39,active:false});
 room.advance(.2);
 const student=room.snapshot().active.findIndex(r=>r.job?.kind==='study');
 assert(student>=0);
 const seat=1-s.colony.crew[student].owner;
 send(room,seat,{type:'starter'});
 assert(s.colony.orders.some(j=>j.plan==='bed'));
 assert(s.colony.orders.every(j=>j.owner===seat));
 room.advance(.25);
 assert.equal(room.snapshot().active[student].job?.kind,'study');
 assigned(room)
});
