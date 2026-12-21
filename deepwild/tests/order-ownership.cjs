// Exercise the authoritative seats, including pre-ownership saves and solo exports.
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm');
const {create}=require('../coop-engine.cjs');

const seed=900012;
const send=(room,seat,action)=>assert.equal(room.act(seat,action),'',JSON.stringify(action));
const wall=(x,end=x)=>({type:'assign',key:'wall',from:{x,y:37},to:{x:end,y:37}});
const save=room=>JSON.parse(JSON.stringify(room.snapshot(true)));
function resume(data){
 const room=create(seed,false);
 room.restore(data);
 return room
}
function land(){
 const room=create(seed,false);
 for(let look=0;look<4;look++)send(room,look%2,{type:'pick',look});
 for(const seat of [0,1])send(room,seat,{type:'launch'});
 return room
}
function workers(room,count){
 const {s,active}=room.snapshot(),ids=[];
 active.forEach((r,id)=>{
  if(r.order<0)return;
  assert.equal(r.job,s.colony.orders[r.order]);
  assert.equal(r.job.owner,s.colony.crew[id].owner);
  ids.push(id)
 });
 assert.equal(ids.length,count);
 return ids
}

test('legacy work keeps its worker and progress, unstarted orders bind on first claim',()=>{
 const room=land();
 send(room,1,wall(116));room.advance(.25);
 send(room,0,wall(108));send(room,1,wall(118));
 const old=save(room),id=old.active.findIndex(r=>r.order===0);
 assert(id>=0&&old.active[id].progress>0);
 const progress=old.active[id].progress;
 for(const a of old.s.colony.crew)delete a.owner;
 for(const j of old.s.colony.orders)delete j.owner;
 for(const r of old.active)if(r.job)delete r.job.owner;
 const next=resume(old),{s,active}=next.snapshot();
 assert.deepEqual(Array.from(s.colony.crew,a=>a.owner),[0,1,0,1]);
 assert.equal(active[id].progress,progress);
 assert.equal(s.colony.orders[0].owner,id%2);
 assert(s.colony.orders.slice(1).every(j=>j.owner==null));
 next.advance(.1);
 workers(next,3);
 assert.deepEqual(Array.from(s.colony.orders.slice(1),j=>j.owner),[0,1]);
 workers(resume(save(next)),3)
});

test('a fifth resident belongs to the recruiting seat even after reloading',()=>{
 for(const seat of [0,1]){
  const room=land(),{s}=room.snapshot();
  for(const x of [107,108,110,115,116])s.buildings.push({kind:'bed',x,y:39,active:false,fuel:null});
  send(room,seat,{type:'recruit',look:s.colony.candidates[0].look});
  assert.equal(s.colony.crew[4].owner,seat);
  const next=resume(save(room));
  send(next,seat,wall(107,109));next.advance(.1);
  assert.deepEqual(workers(next,3),[seat,seat+2,4]);
  const legacy=save(room);
  delete legacy.s.colony.crew[4].owner;
  assert.equal(resume(legacy).snapshot().s.colony.crew[4].owner,0)
 }
});

test('pending orders keep the issuing seat on both planets across a restart and return flight',()=>{
 const room=land(),{s}=room.snapshot();
 s.w.springReached=true;s.foundry=true;s.inv.copper=4;
 send(room,1,wall(108));send(room,0,wall(116));
 send(room,1,{type:'travel',id:1});
 send(room,0,wall(108));send(room,1,wall(116));
 const next=resume(save(room));
 send(next,0,{type:'travel',id:0});
 const back=next.snapshot().s;
 const owners=site=>Array.from(site.orders,j=>[j.x,j.owner]);
 assert.deepEqual(owners(back.colony),[[108,1],[116,0]]);
 assert.deepEqual(owners(back.outposts[1]),[[108,0],[116,1]]);
 next.advance(.1);workers(next,2)
});

test('a solo import lets all four residents take orders issued by one seat',()=>{
 const room=land();
 send(room,1,wall(115,118));
 assert(room.snapshot().s.colony.orders.every(j=>j.owner===1));
 const noop=()=>{},data=JSON.stringify(room.snapshot().s);
 const env={visible:new Set(),redrawMap:false,startUI:noop,Sound:{play:noop,scene:noop},
  localStorage:{getItem:()=>data,setItem:noop}};
 env.window=env;
 const files=['liquid','gas','thermal','heat','ducts','plumbing','power','world','paths','rooms','game','husbandry',
  'expedition','residents','ore','colony','vision','survey','decisions'];
 const code=files.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
 const active=vm.runInNewContext(code+'\n;resumeGame();tick(1/60);Colony.active',env);
 assert.deepEqual(Array.from(active.filter(r=>r.job?.plan==='wall'),r=>r.job.x).sort(),[115,116,117,118])
});
