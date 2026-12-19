// The construction tests place real co-op orders. Isolated breaker and
// exposure checks stage the circuit and the surrounding environment.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../coop-engine.cjs');
const seed=900012,at=(x,y=39)=>y*224+x;
const send=(game,seat,command)=>assert.equal(game.act(seat,command),'');
const assign=(key,x,y=39,end=x)=>({type:'assign',key,from:{x,y},to:{x:end,y}});
const priority=(id,key,value)=>({type:'priority',id,key,value});
const copy=o=>JSON.parse(JSON.stringify(o));
const device=(s,k)=>s.buildings.find(b=>b.kind===k);
const circuit=(s,x)=>s.w.circuits[s.w.powerNet[at(x)]];
function launch(){
 const game=create(seed,false);
 for(let look=0;look<4;look++)send(game,look%2,{type:'pick',look});
 for(let seat=0;seat<2;seat++)send(game,seat,{type:'launch'});
 send(game,0,{type:'option',key:'auto',value:false});
 return game
}
function resume(game){
 const next=create(seed,false);
 next.restore(copy(game.snapshot(true)));
 return next
}
function until(game,condition){
 for(let i=0;i<250;i++){
  const frame=game.snapshot();
  if(condition(frame))return frame;
  game.advance(.1)
 }
 assert.fail('Stalled: '+game.snapshot().obstacle)
}
function finish(game){return until(game,f=>f.s.colony.orders.length===0).s}
function powerTick(game){
 const {w}=game.snapshot().s,t=w.heatTick;
 for(let n=0;n<14&&t===w.heatTick;n++)game.advance(.02);
 assert.notEqual(w.heatTick,t)
}

test('insulated walls require workers, preserve progress, and return their own materials',()=>{
 const game=launch(),{s}=game.snapshot();
 const stock=copy(s.inv);
 for(const a of s.colony.crew)send(game,0,priority(a.id,'build',0));
 const area=assign('insulated',107,37,108);
 send(game,1,area);
 assert(game.act(0,area));
 assert(game.act(1,assign('wall',107,37)));
 assert(game.act(0,assign('pipe',108,37)));
 game.advance(.4);
 assert.equal(s.colony.orders.length,2);
 assert.equal(s.w.tiles[at(107,37)],0);
 assert.equal(s.w.insulation?.[at(107,37)],undefined);
 assert.deepEqual(copy(s.inv),stock);
 assert(s.colony.orders.every(j=>j.owner===1));
 send(game,1,priority(1,'build',5));
 const frame=until(game,f=>f.active[1].progress>.15);
 assert.equal(frame.active[1].job.plan,'insulated');
 assert.deepEqual(copy(s.inv),stock);
 const continued=resume(game);
 assert.equal(continued.snapshot().active[1].progress,frame.active[1].progress);
 const done=finish(continued);
 assert.equal(done.inv.stone,stock.stone-4);assert.equal(done.inv.coal,stock.coal-2);
 assert.equal(done.colony.crew[1].completed,2);
 for(const i of [at(107,37),at(108,37)]){
  assert.equal(done.w.tiles[i],9);
  assert.equal(done.w.insulation[i],1)
 }
 send(continued,0,assign('dig',107,37,108));finish(continued);
 assert.equal(done.inv.stone,stock.stone);assert.equal(done.inv.coal,stock.coal);
 assert.deepEqual(Object.keys(done.w.insulation),[]);
 send(continued,1,assign('wall',107,37));finish(continued);
 assert.equal(done.w.tiles[at(107,37)],9);
 assert(!done.w.insulation[at(107,37)])
});

test('no workshop or electricity means no cooling. Both players can set a powered thermostat',()=>{
 const game=launch(),{s}=game.snapshot();
 Object.assign(s.inv,{stone:30,copper:30,wood:30,coal:10});
 send(game,0,assign('cooler',107));
 game.advance(.4);
 assert(!device(s,'cooler'));assert.equal(s.inv.copper,30);
 send(game,1,assign('bench',108));finish(game);
 const cooler=device(s,'cooler');
 assert(cooler);assert.equal(cooler.target,22);
 assert.equal(s.inv.copper,30-2-4);assert.equal(s.inv.stone,30-5-2);
 const set=value=>({type:'settemp',x:107,y:39,value});
 for(const value of [true,'8',0,70,-15,8.1,undefined])assert(game.act(1,set(value)));
 assert(game.act(1,{...set(8),planet:1}));
 assert(game.act(1,{...set(8),x:108}));
 assert(game.act(1,{type:'power',key:'coal',x:107,y:39,value:true}));
 assert.equal(cooler.target,22);
 send(game,0,set(-10));powerTick(game);
 assert.equal(cooler.target,-10);assert(!cooler.active);
 send(game,0,assign('radiator',115));send(game,1,assign('heatpipe',107,39,115));finish(game);
 send(game,1,assign('battery',110));send(game,0,assign('wire',107,39,110));finish(game);
 powerTick(game);
 const battery=device(s,'battery');
 assert(!cooler.active);assert.equal(battery.charge,0);
 battery.charge=40;
 send(game,1,set(30));powerTick(game);
 assert.equal(circuit(s,107).load,0);assert.equal(battery.charge,40);
 const before=s.w.temp[at(107)];
 send(game,0,set(8));powerTick(game);
 assert(cooler.active);
 assert.equal(circuit(s,107).draw,3);
 assert.equal(battery.charge,39.5);
 assert(s.w.temp[at(107)]<before);
 const restored=resume(game);
 for(let n=0;n<10;n++){game.advance(.1);restored.advance(.1)}
 const other=restored.snapshot().s;
 assert.deepEqual(copy(device(other,'cooler')),copy(cooler));
 assert.equal(device(other,'battery').charge,battery.charge);
 assert.deepEqual(copy(other.w.temp),copy(s.w.temp));
 send(game,1,{type:'power',key:'off',x:107,y:39,value:true});
 const stored=battery.charge;
 powerTick(game);
 assert(!cooler.active);assert.equal(battery.charge,stored)
});

test('cooling follows the breaker, wiring and flood state of a live circuit',()=>{
 const game=launch(),{s}=game.snapshot();
 const cooler={kind:'cooler',x:107,y:39,target:-10,fuel:null};
 const battery={kind:'battery',x:110,y:39,charge:12};
 const vent={kind:'vent',x:109,y:39,electric:true,fuel:0};
 s.buildings.push(cooler,battery,vent,{kind:'radiator',x:115,y:39});
 s.w.heatPipes={};for(let x=107;x<=115;x++)s.w.heatPipes[at(x)]=1;
 for(let x=107;x<=110;x++)s.w.wires[at(x)]=1;
 powerTick(game);
 assert.equal(circuit(s,107).load,5);
 assert(circuit(s,107).tripped&&!cooler.active);
 assert.equal(battery.charge,12);
 const reset={type:'power',key:'reset',x:110,y:39};
 assert(game.act(1,reset));
 send(game,0,{type:'power',key:'off',x:109,y:39,value:true});
 assert(circuit(s,107).tripped);
 send(game,1,reset);
 powerTick(game);
 assert(!circuit(s,107).tripped&&cooler.active);
 assert.equal(battery.charge,11.5);
 // Even before the next clock tick, turning the second load back on trips
 // the line and the compressor is no longer shown as running.
 send(game,1,{type:'power',key:'off',x:109,y:39,value:false});
 assert(circuit(s,107).tripped&&!cooler.active);
 send(game,0,{type:'power',key:'off',x:109,y:39,value:true});
 send(game,0,reset);
 delete s.w.wires[at(107)];
 powerTick(game);
 assert(!cooler.active);assert.equal(battery.charge,11.5);
 s.w.wires[at(107)]=1;
 for(let x=105;x<=108;x++)s.w.water[at(x)]=8;
 powerTick(game);
 assert(s.w.water[at(107)]>=5);
 assert(circuit(s,107).live);
 assert.equal(circuit(s,107).load,0);
 assert(!cooler.active);assert.equal(battery.charge,11.5)
});

test('breaking ice with an ordinary pick restores liquid and awards no ore',()=>{
 const game=launch(),{s}=game.snapshot(),i=at(115,38);
 for(const a of s.colony.crew)send(game,0,priority(a.id,'dig',0));
 const stock=copy(s.inv);
 s.w.tiles[i]=11;(s.w.ice??={})[i]=7;s.w.temp[i]=-100;s.w.gas[i]=0;
 send(game,1,assign('dig',115,38));
 game.advance(.4);
 assert.equal(s.w.tiles[i],11,'the captain cannot take a disabled team order');
 send(game,1,priority(1,'dig',5));
 until(game,()=>s.w.tiles[i]===0);
 assert.equal(s.w.tiles[i],0);
 assert.equal(s.w.ice[i],undefined);assert.equal(s.w.water[i],7);
 assert.deepEqual(copy(s.inv),stock)
});

test('local heat and cold trigger evacuation and require protection even close to the lander',()=>{
 for(const t of [-1700,5600]){
  const game=launch(),{s}=game.snapshot();
  const worker=s.colony.crew[0],head=at(worker.x,worker.y-1);
  const player=at(Math.floor(s.p.x),Math.floor(s.p.y-1.28));
  s.w.temp[head]=s.w.temp[player]=t;
  game.advance(.05);
  assert.equal(game.snapshot().active[0].job?.kind,'escape');
  assert.equal(worker.air,100);
  assert(s.p.hp<100);const hp=s.p.hp;
  s.gear.coat=true;
  game.advance(.05);
  assert.equal(s.p.hp,hp)
 }
});
