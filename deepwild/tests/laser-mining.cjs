'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {create}=require('../coop-engine.cjs');
const simulation=require('../simulation.cjs').source();

function scenario(body){
 const noop=()=>{},env={assert,visible:new Set(),redrawMap:false,Sound:{play:noop,scene:noop},
  startUI:noop,localStorage:{setItem:noop}};
 env.window=env;
 vm.runInNewContext(simulation+'\n;('+setup.toString()+')('+body.toString()+')',env)
}
function setup(body){
 newGame(900012,false,[0],0);
 Colony.setOption('auto',false);Colony.setOption('assist',false);
 const worker=s.colony.crew[0],job=Colony.active[0];
 Object.assign(worker,{x:148,y:39});
 Object.assign(s.p,{x:145.5,y:40,cool:0});
 // One dry, oxygenated chamber. Nothing else is reachable or surveyed.
 w.tiles.fill(2);w.water.fill(0);w.gas.fill(0);w.temp.fill(2000);
 w.props=[];w.wildlife=[];s.seen.fill(0);
 const index=(x,y)=>y*w.w+x;
 function tile(x,y,id){
  const i=index(x,y);
  w.tiles[i]=id;w.gas[i]=id?0:100;s.seen[i]=1;Colony.changed()
 }
 for(let x=140;x<=158;x++)for(let y=31;y<=39;y++)tile(x,y,0);
 const mark=(key,x,y)=>Colony.assign(key,{x,y},{x,y});
 const run=frames=>{for(let n=0;n<frames;n++)Colony.step(1/60)};
 body({worker,job,index,tile,mark,run})
}

test('laser reach is radial from the waist and cannot remove unbraced footing',()=>scenario(({tile})=>{
 const can=(x,y,upgrade=false)=>CrewPaths.canMine(w,s.buildings,148,39,x,y,upgrade);
 assert.equal(CrewPaths.miningRange(false),5.5);
 assert.equal(CrewPaths.miningRange(true),7.5);
 tile(148,33,4);tile(149,33,4);
 assert.ok(can(148,33));assert.ok(!can(149,33));
 tile(148,33,0);tile(148,31,4);
 assert.ok(!can(148,31));assert.ok(can(148,31,true));
 assert.ok(!can(148,40,true));
 s.buildings.push({kind:'ladder',x:148,y:39});
 assert.ok(can(148,40))
}));

test('a diagonal shot needs clear intermediate tiles, including from below',()=>scenario(({tile})=>{
 const can=()=>CrewPaths.canMine(w,s.buildings,148,39,152,35,false);
 tile(152,35,4);
 assert.ok(can());
 // The ray grazes the bottom of (151,36) just after leaving (150,36).
 tile(151,36,2);assert.ok(!can());
 tile(151,36,0);assert.ok(can());
 tile(149,38,9);assert.ok(!can())
}));

test('a moving captain can shoot along the same column or row near a tile edge',()=>scenario(({tile})=>{
 const up=()=>CrewPaths.inBeam(w,148.98,39,148,34,false);
 const across=()=>CrewPaths.inBeam(w,148.5,39.98,153,39,false);
 tile(148,34,4);tile(153,39,4);
 // The right-hand wall and floor border the beams but do not intercept them.
 tile(149,37,2);
 assert.ok(up());assert.ok(across());
 tile(148,37,2);tile(150,39,2);
 assert.ok(!up());assert.ok(!across())
}));

test('a resident mines five tiles away without moving, then walks for an ordinary build',()=>scenario(({worker,job,tile,mark,run})=>{
 tile(153,38,4);
 const copper=s.inv.copper;
 assert.equal(mark('dig',153,38),1);
 run(8);
 assert.equal(job.job?.kind,'dig');assert.equal(job.path.length,0);
 assert.ok(job.progress>0);assert.equal(s.inv.copper,copper);
 run(180);
 assert.equal(worker.x,148);assert.equal(block(153,38),0);
 assert.equal(s.inv.copper,copper+2);assert.equal(worker.completed,1);
 assert.equal(mark('wall',153,38),1);
 run(1);assert.ok(job.path.length>0);assert.equal(job.progress,0);
 run(180);assert.equal(block(153,38),9);assert.ok(worker.x>148)
}));

test('base lasers walk into range and a saved axe upgrade unlocks distant hard ore',()=>scenario(({worker,job,tile,mark,run})=>{
 tile(155,38,4);
 assert.equal(mark('dig',155,38),1);
 run(1);assert.ok(job.path.length>0);
 run(240);assert.ok(worker.x>148);assert.equal(block(155,38),0);
 worker.x=148;tile(155,38,5);
 assert.equal(mark('dig',155,38),1);
 run(180);assert.equal(block(155,38),5);assert.ok(!job.job);
 const gems=s.inv.gem;
 s.gear.axe=true;
 assert.ok(save());resumeGame();
 const restored=Colony.active[0];
 run(8);assert.equal(restored.job?.kind,'dig');assert.equal(restored.path.length,0);
 run(180);assert.equal(s.colony.crew[0].x,148);assert.equal(block(155,38),0);
 assert.equal(s.inv.gem,gems+1)
}));

test('a new wall cuts off an in-flight beam until there is a clear route again',()=>scenario(({job,tile,mark,run})=>{
 tile(153,38,4);assert.equal(mark('dig',153,38),1);
 run(8);assert.ok(job.progress>0);
 for(let y=31;y<=39;y++)tile(151,y,9);
 run(240);
 assert.equal(block(153,38),4);assert.equal(s.inv.copper,0);
 assert.equal(s.colony.orders.length,1);assert.ok(!job.job);
 tile(151,38,0);tile(151,39,0);
 run(240);assert.equal(block(153,38),0);assert.equal(s.inv.copper,2)
}));

test('automatic prospecting reaches a high seam but skips fog and rechecks leaks before payout',()=>scenario(({index,job,tile,run})=>{
 const rock=index(148,33);
 for(let x=140;x<=158;x++)tile(x,33,2);
 tile(148,33,4);s.seen[rock]=0;
 Colony.setOption('mining',true);
 run(80);assert.ok(!job.job);
 s.seen[rock]=1;
 Colony.setOption('mining',true);run(8);
 assert.ok(job.job?.ore&&job.progress>0);
 assert.equal(job.path.length,0);assert.equal(job.job.y,33);
 w.water[rock-w.w]=8;
 run(180);assert.equal(w.tiles[rock],4);assert.equal(s.inv.copper,0);
 w.water[rock-w.w]=0;
 run(240);assert.equal(w.tiles[rock],0);assert.equal(s.inv.copper,2)
}));

test('solo assistance aims the captain at the selected rock and respects solid cover',()=>scenario(({tile,mark,run})=>{
 Colony.priority(0,'dig',0);Colony.setOption('assist',true);
 tile(150,38,4);tile(147,38,2);tile(147,39,2);
 assert.equal(mark('dig',150,38),1);
 run(12);assert.ok(!s.p.laser);assert.equal(s.chip,null);
 tile(147,38,0);tile(147,39,0);run(10);
 assert.equal(s.p.laser?.x,150);assert.equal(s.p.laser?.y,38);
 assert.ok(s.p.anim>0)
}));

test('co-op keeps a long-range order with the issuing team and pays once after loading',()=>{
 const seed=900012,room=create(seed,false);
 const send=(seat,a)=>assert.equal(room.act(seat,a),'',JSON.stringify(a));
 for(let look=0;look<4;look++)send(look%2,{type:'pick',look});
 for(const seat of [0,1])send(seat,{type:'launch'});
 send(0,{type:'option',key:'auto',value:false});
 const {s}=room.snapshot(),target={x:114,y:37},i=target.y*s.w.w+target.x;
 // Seat one's worker is five tiles away. The closest resident belongs to seat two.
 s.w.tiles[i]=4;s.w.gas[i]=0;
 send(0,{type:'assign',key:'dig',from:target,to:target});
 room.advance(.2);
 const snapshot=JSON.parse(JSON.stringify(room.snapshot(true)));
 const active=snapshot.active.findIndex(r=>r.order===0);
 assert.equal(active,0);assert.equal(snapshot.active[active].path.length,0);
 assert.ok(snapshot.active[active].progress>0);
 const restored=create(seed,false);
 restored.restore(snapshot);
 assert.equal(restored.snapshot().active[active].progress,snapshot.active[active].progress);
 for(let n=0;n<40;n++)restored.advance(.1);
 const saved=restored.snapshot().s;
 assert.equal(saved.colony.crew[active].x,109);
 assert.equal(saved.colony.crew[active].owner,0);
 assert.equal(saved.colony.orders.length,0);
 assert.equal(saved.w.tiles[i],0);assert.equal(saved.inv.copper,s.inv.copper+2);
 assert.deepEqual(Array.from(saved.colony.crew,a=>a.completed),[1,0,0,0])
});
