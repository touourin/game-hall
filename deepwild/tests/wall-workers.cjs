// node --test deepwild/tests/wall-workers.cjs
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm');
const {create}=require('../coop-engine.cjs');

const seed=900012;
const mark=(key,x=108,y=39,u=x,v=y)=>({type:'assign',key,from:{x,y},to:{x:u,y:v}});
const priority=(id,value)=>({type:'priority',id,key:'build',value});
const speed=value=>({type:'speed',value});
const tile=(s,x=108,y=39)=>s.w.tiles[y*s.w.w+x];
const building=r=>r.job?.kind==='build'&&r.job.plan==='wall';
const send=(world,seat,command)=>assert.equal(world.act(seat,command),'');
function land(){
 const world=create(seed,false);
 for(let look=0;look<4;look++)send(world,look%2,{type:'pick',look});
 for(let seat=0;seat<2;seat++)send(world,seat,{type:'launch'});
 send(world,0,{type:'option',key:'auto',value:false});
 return world
}
function advance(world,steps){
 for(let n=0;n<steps;n++)world.advance(.1)
}
function until(world,check){
 for(let n=0;n<150;n++){
  const frame=world.snapshot(true);
  if(check(frame))return frame;
  world.advance(.1)
 }
 assert.fail('Wall job stalled: '+world.snapshot().obstacle)
}
function reload(frame){
 const restored=create(seed,false);
 restored.restore(JSON.parse(JSON.stringify(frame)));
 return restored
}

test('paused co-op drag adds blueprints only and honors disabled building priorities',()=>{
 const world=land(),{s}=world.snapshot(),stock=s.inv.stone;
 send(world,0,speed(0));
 send(world,1,mark('wall',108,37,110,37));
 assert.ok(world.act(0,mark('wall',108,37,110,37)),'duplicate drag');
 advance(world,30);
 assert.equal(s.elapsed,0);
 assert.equal(s.colony.orders.length,3);
 assert.ok(s.colony.orders.every(j=>j.kind==='build'&&j.plan==='wall'));
 for(const a of s.colony.crew)send(world,0,priority(a.id,0));
 send(world,1,mark('priority',108,37,110,37));
 send(world,1,speed(1));advance(world,50);
 assert.equal(s.colony.orders.length,3);
 assert(!world.snapshot().active.some(building));
 for(let x=108;x<=110;x++)assert.equal(tile(s,x,37),0);
 assert.equal(s.inv.stone,stock);
 send(world,1,priority(1,5));
 const frame=until(world,f=>f.active[1].progress>0);
 assert(building(frame.active[1]));
 assert.equal(frame.active.filter(building).length,1);
 assert.equal(s.inv.stone,stock);
 until(world,f=>!f.s.colony.orders.length);
 for(let x=108;x<=110;x++)assert.equal(tile(s,x,37),9);
 assert.equal(s.inv.stone,stock-3);
 assert.equal(s.colony.crew[1].completed,3);
});

test('restoring mid-construction keeps the assigned worker and progress and charges exactly once',()=>{
 const world=land(),{s}=world.snapshot(),stock=s.inv.stone;
 for(const a of s.colony.crew)send(world,0,priority(a.id,a.id===1?5:0));
 send(world,1,mark('wall'));
 const walking=until(world,f=>building(f.active[1])&&f.active[1].path.length);
 assert.equal(walking.active[1].progress,0);
 assert.equal(s.inv.stone,stock);
 const partial=until(world,f=>f.active[1].progress>.2);
 const progress=partial.active[1].progress;
 assert(progress<1);
 assert.equal(partial.active[1].job,partial.s.colony.orders[0]);
 assert.equal(tile(s),0);
 assert.equal(s.inv.stone,stock);
 send(world,1,speed(0));
 const resumed=reload(world.snapshot(true));
 advance(resumed,20);
 const paused=resumed.snapshot(true);
 assert.equal(paused.active[1].progress,progress);
 assert.equal(paused.active[1].job,paused.s.colony.orders[0]);
 assert.equal(tile(paused.s),0);
 assert.equal(paused.s.inv.stone,stock);
 send(resumed,0,speed(1));resumed.advance(.1);
 assert(resumed.snapshot().active[1].progress>progress);
 const done=until(resumed,f=>!f.s.colony.orders.length);
 assert.equal(tile(done.s),9);
 assert.equal(done.s.inv.stone,stock-1);
 assert.equal(done.s.colony.crew[1].completed,1);
 assert(!done.active.some(building));
 assert.ok(resumed.act(1,mark('wall')),'cannot order an existing wall');
 advance(resumed,40);
 assert.equal(done.s.inv.stone,stock-1);
});

test('partner cancels an in-progress wall without consuming stone or keeping a builder busy',()=>{
 const world=land(),{s}=world.snapshot(),stock=s.inv.stone;
 send(world,0,mark('wall'));
 until(world,f=>f.active.some(r=>building(r)&&r.progress>0));
 send(world,1,mark('erase'));
 assert.equal(s.colony.orders.length,0);
 assert(!world.snapshot().active.some(building));
 advance(world,40);
 assert.equal(tile(s),0);
 assert.equal(s.inv.stone,stock);
 assert(s.colony.crew.every(a=>a.completed===0));
});

test('solo walls wait for stone and an accessible worksite',()=>{
 const noop=()=>{},env={assert,visible:new Set(),redrawMap:false,Sound:{play:noop,scene:noop},
   startUI:noop,localStorage:{setItem:noop}};
 env.window=env;
 const modules=['liquid','gas','thermal','heat','ducts','plumbing','power','world','paths','rooms','game','husbandry','expedition',
  'residents','ore','colony','vision','survey','decisions'];
 const code=modules.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
 vm.runInNewContext(code+'\n;('+solo.toString()+')()',env);
});
function solo(){
 newGame(883,false,[0,1],0);reveal();
 Colony.setOption('auto',false);
 const drag=(x,y)=>Colony.assign('wall',{x,y},{x,y});
 const run=seconds=>{for(let i=0;i<seconds*60;i++)tick(1/60)};
 s.inv.stone=0;
 // Even the adventure hotbar must dispatch a worker.
 Colony.planning=false;
 chosen='wall';
 hit(108,39);
 assert.equal(s.colony.orders.length,1);
 assert.equal(s.colony.orders[0].plan,'wall');
 Colony.planning=true;
 run(4);
 assert.equal(block(108,39),0);
 assert.equal(s.colony.orders.length,1);
 assert.match(Colony.reason(s.colony.orders[0]),/石料/);
 assert(!Colony.active.some(r=>r.job?.plan==='wall'));
 s.inv.stone=2;
 assert.equal(place('wall',108,39),false);
 assert.equal(block(108,39),0);
 assert.equal(s.inv.stone,2);
 const sealed=w.pockets.find(p=>p.y>41&&s.seen[p.x+p.y*w.w]);
 assert.ok(sealed);
 assert.equal(drag(sealed.x,sealed.y),1,'surveyed but inaccessible lower chamber');
 run(10);
 assert.equal(block(108,39),9);
 assert.equal(block(sealed.x,sealed.y),0);
 assert.equal(s.inv.stone,1);
 assert.equal(s.colony.orders.length,1);
 assert.equal(s.colony.orders[0].x,sealed.x);
 assert.match(Colony.diagnostics()(s.colony.orders[0]),/通路|可达|路径/);
 assert(!Colony.active.some(r=>r.job?.plan==='wall'));
}
