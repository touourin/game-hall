// Build through the same orders and worker scheduler used by both seats.
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {create}=require('../coop-engine.cjs');
const seed=900012,cell=(x,y=39)=>y*224+x;
const assign=(key,x,y=39,u=x,v=y)=>({type:'assign',key,from:{x,y},to:{x:u,y:v}});
const priority=(id,value)=>({type:'priority',key:'build',id,value});
const send=(room,seat,cmd)=>assert.equal(room.act(seat,cmd),'',JSON.stringify(cmd));
const device=(s,kind)=>s.buildings.find(b=>b.kind===kind);
function launch(copper=40){
 const room=create(seed,false);
 for(let look=0;look<4;look++)send(room,look%2,{type:'pick',look});
 for(let seat=0;seat<2;seat++)send(room,seat,{type:'launch'});
 send(room,0,{type:'option',key:'auto',value:false});
 Object.assign(room.snapshot().s.inv,{wood:30,stone:40,copper,coal:10});
 return room
}
function until(room,ready){
 for(let n=0;n<300;n++){
  const frame=room.snapshot();
  if(ready(frame))return frame.s;
  room.advance(.1)
 }
 const {s,obstacle}=room.snapshot();
 assert.fail(obstacle+' '+JSON.stringify(s.colony.orders))
}
const finish=room=>until(room,f=>!f.s.colony.orders.length);

test('heat pipe bundles need workshop, copper and a builder, including after checkpoint restore',()=>{
 const game=launch(3),{s}=game.snapshot();
 const run=assign('heatpipe',107,39,115);
 send(game,1,run);
 assert.equal(s.colony.orders.length,9);
 assert(game.act(0,run));
 game.advance(.4);
 assert.equal(s.inv.copper,3);
 assert(!s.w.heatPipes);
 send(game,0,assign('bench',108));
 until(game,f=>f.s.colony.orders.length===1);
 assert.equal(s.inv.copper,0);
 assert.equal(s.w.heatStock,0);
 assert.equal(Object.keys(s.w.heatPipes).length,8);
 for(const worker of s.colony.crew)send(game,1,priority(worker.id,0));
 s.inv.copper=1;
 const pending=s.colony.orders[0];
 send(game,0,{type:'boost',key:'build',plan:'heatpipe',x:pending.x,y:pending.y,value:true});
 game.advance(.4);
 assert.equal(s.inv.copper,1);
 assert.equal(pending.priority,1);
 assert.equal(pending.owner,1);
 send(game,1,priority(1,5));
 until(game,f=>f.active[1].job?.plan==='heatpipe'&&f.active[1].progress>0);
 const next=create(seed,false);
 next.restore(JSON.parse(JSON.stringify(game.snapshot(true))));
 assert.equal(next.snapshot().active[1].progress,game.snapshot().active[1].progress);
 const done=finish(next);
 assert.equal(done.inv.copper,0);
 assert.equal(done.w.heatStock,7);
 for(let x=107;x<=115;x++)assert.equal(done.w.heatPipes[cell(x)],1);
 send(next,1,assign('unheatpipe',108));
 assert(done.colony.orders[0].heatpipe);
 finish(next);
 assert.equal(done.w.heatStock,8);
 assert.equal(done.w.heatPipes[cell(108)],undefined);
 assert.equal(device(done,'bench').x,108);
 send(next,1,assign('heatpipe',108));finish(next);
 assert.equal(done.w.heatStock,7);
 assert.equal(done.inv.copper,0)
});

test('workers route a live cooling line through insulation without disturbing other layers',()=>{
 const game=launch(),{s}=game.snapshot(),{w}=s;
 send(game,0,assign('bench',108));finish(game);
 send(game,1,assign('insulated',110,37));finish(game);
 send(game,0,assign('heatpipe',107,39,107,37));
 send(game,1,assign('heatpipe',107,37,115));
 send(game,1,assign('cooler',107));
 send(game,0,assign('radiator',115,37));
 send(game,0,assign('battery',110));
 send(game,1,assign('wire',107,39,110));
 send(game,1,assign('pipe',107));
 send(game,0,assign('duct',107));
 assert(game.act(0,assign('heatpipe',107,40)));
 finish(game);
 assert.equal(w.heatStock,5);
 assert.equal(w.insulation[cell(110,37)],1);
 assert.equal(w.heatPipes[cell(110,37)],1);
 assert.equal(w.heatPipes[cell(115,37)],1);
 const battery=device(s,'battery'),cooler=device(s,'cooler');
 battery.charge=80;
 send(game,1,{type:'settemp',x:107,y:39,value:8});
 until(game,()=>cooler.active);
 assert(device(s,'radiator').active);
 assert(w.heatFlow[cell(110,37)]);
 send(game,0,assign('unheatpipe',107));
 finish(game);
 game.advance(.4);
 assert(!cooler.active);
 assert(!w.heatPipes[cell(107)]);
 assert.equal(device(s,'cooler'),cooler);
 assert.equal(w.wires[cell(107)],1);
 assert(Object.hasOwn(w.pipes,cell(107)));
 assert(Object.hasOwn(w.ducts,cell(107)));
 send(game,1,assign('heatpipe',107));finish(game);
 until(game,()=>cooler.active);
 send(game,0,assign('remove',115,37));finish(game);
 game.advance(.4);
 assert(!device(s,'radiator')&&!cooler.active);
 assert(w.heatPipes[cell(115,37)])
});

test('a submerged radiator, suspended collector and grounded steam turbine share the same settlement',()=>{
 const game=launch(),{s}=game.snapshot();
 send(game,1,assign('radiator',104,40));
 send(game,0,assign('collector',103,37));
 send(game,1,assign('turbine',107));
 game.advance(.4);
 assert.equal(s.buildings.length,0);
 send(game,0,assign('bench',108));finish(game);
 assert.equal(s.w.water[cell(104,40)],8);
 assert.equal(device(s,'radiator').y,40);
 assert.equal(device(s,'collector').y,37);
 assert.equal(device(s,'turbine').x,107);
 assert.equal(s.inv.copper,40-2-1-2-4);
 assert.equal(s.inv.stone,40-5-1-2-3);
 send(game,1,assign('heatpipe',103,37,104,40));
 send(game,0,assign('wire',107));finish(game);
 assert.equal(s.w.heatPipes[cell(104,40)],1);
 assert.equal(s.w.heatPipes[cell(103,37)],1);
 assert.equal(s.w.heatStock,3);
 game.advance(.4);
 const circuit=s.w.circuits[s.w.powerNet[cell(107)]];
 assert.equal(circuit.capacity,20);
 assert.equal(circuit.sources,1);
 send(game,1,{type:'power',key:'off',x:107,y:39,value:true});
 assert(device(s,'turbine').off);
 send(game,0,assign('turbine',115,37));
 game.advance(.4);
 assert.equal(s.colony.orders.length,1);
 assert.equal(s.buildings.filter(b=>b.kind==='turbine').length,1)
});
