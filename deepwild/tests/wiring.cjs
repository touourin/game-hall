// node tests/wiring.cjs — build and operate a real settlement through the
// same commands as the planner. Only the supply of raw materials is staged.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const storage=new Map(),noop=()=>{};
const env={
  assert,console,visible:new Set(),redrawMap:false,startUI:noop,resetView:noop,closePanel:noop,
  openPanel:k=>assert.fail('unexpected panel '+k),Sound:{scene:noop,play:noop},
  localStorage:{getItem:key=>storage.get(key),setItem:(key,data)=>storage.set(key,data)}
};
env.window=env;
vm.createContext(env);
for(const name of ['liquid','gas','thermal','heat','ducts','plumbing','power','world','paths','rooms','game','husbandry','expedition',
                   'residents','ore','colony','vision','survey','decisions']){
  vm.runInContext(fs.readFileSync(__dirname+'/../'+name+'.js','utf8'),env,{filename:name+'.js'});
}
vm.runInContext('('+settlement.toString()+')()',env,{filename:'wiring.cjs'});

function settlement(){
  const nearValue=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' != '+b);
  const cable=(x,y=39)=>Power.has(w,x,y);
  const circuit=x=>Power.inspect(w,s.buildings,x,39);
  const completed=()=>s.colony.crew.reduce((n,a)=>n+a.completed,0);
  const drag=(key,x,u=x,y=39,v=y)=>Decisions.apply({type:'assign',key,from:{x,y},to:{x:u,y:v}});
  const order=(...args)=>assert.equal(drag(...args),'',args.join(' '));
  const control=(key,x,value)=>Decisions.apply({type:'power',key,x,y:39,value});
  const toggle=(x,off)=>assert.equal(control('off',x,off),'');
  function start(copper){
    newGame(883,false,[1,5],0);
    reveal();
    Object.assign(s.inv,{wood:60,stone:60,food:50,coal:30,copper});
    assert.equal(Decisions.apply({type:'option',key:'assist',value:false}),'');
    assert.equal(s.colony.crew.length,2);
    assert(!s.foundry);
  }
  function run(seconds){
    for(let n=0;n<seconds*60;n++)tick(1/60);
    assert(!panel);
  }
  function until(check,description,seconds=60){
    for(let n=0;n<seconds*10&&!check();n++)run(.1);
    const pending=s.colony.orders.map(j=>[j.plan||j.kind,j.x,j.y,Colony.reason(j)]).join(' | ');
    assert(check(),description+' pending '+pending+' '+Colony.obstacle);
  }
  function finish(){
    until(()=>s.colony.orders.length===0,'residents did not finish their orders');
    run(.3);
  }
  function reload(){
    const old=s;
    assert(save());
    latestSave=''; // Exercise localStorage rather than the in-memory fallback.
    resumeGame();
    assert.notEqual(s,old);
    assert.notEqual(w,old.w);
    assert(Power.valid(w,s.buildings)&&Colony.validate(s.colony));
    reveal();
  }

  // One copper buys twelve ordinary sections. The thirteenth request must
  // wait without spending a second copper or creating a negative inventory.
  start(0);
  order('wire',107,119);
  assert.equal(s.colony.orders.length,13);
  assert(drag('wire',107,119),'a duplicate drag should be rejected');
  run(2);
  assert.equal(Object.keys(w.wires).length,0);
  assert(s.colony.orders.every(j=>/铜/.test(Colony.reason(j))));
  s.inv.copper=1;
  until(()=>s.colony.orders.length===1,'install first bundle');
  assert.equal(Object.keys(w.wires).length,12);
  assert.equal(w.wireStock,0);
  assert.equal(s.inv.copper,0);
  assert.match(Colony.reason(s.colony.orders[0]),/铜/);
  reload();
  assert.equal(s.colony.orders.length,1);
  s.inv.copper=4;
  finish();
  assert.equal(s.inv.copper,3);
  assert.equal(w.wireStock,11);
  assert.equal(Object.keys(w.wires).length,13);
  assert(completed()>=13);

  // Upgrades stay on the queue until the workshop is built. It can itself
  // be built on an existing wire. Four upgraded sections refund four shorts.
  order('heavywire',107,110);
  run(3);
  assert.equal(s.colony.orders.length,4);
  assert(s.colony.orders.every(j=>/工坊/.test(Colony.reason(j))));
  assert.equal(s.inv.copper,3);
  order('bench',108);
  finish();
  assert(s.foundry&&workshopReady());
  assert.equal(at(108,39).kind,'bench');
  assert.equal(s.inv.copper,0);
  assert.equal(w.heavywireStock,0);
  assert.equal(w.wireStock,15);
  for(let x=107;x<=119;x++)assert.equal(cable(x),x<=110?2:1);
  order('unwire',108);
  finish();
  assert.equal(cable(108),0);
  assert.equal(at(108,39).kind,'bench');
  assert.equal(w.heavywireStock,1);
  order('heavywire',108);
  finish();
  assert.equal(w.heavywireStock,0);
  assert.equal(cable(108),2);
  assert.equal(s.inv.copper,0);
  assert(drag('wire',107,110),'an ordinary wire must not downgrade a heavy one');
  order('wall',110,110,37);
  finish();
  assert.equal(block(110,37),9);
  order('wire',109,111,37);
  finish();
  for(let x=109;x<=111;x++)assert.equal(cable(x,37),1);
  assert.equal(block(110,37),9);
  assert.equal(w.wireStock,12);
  console.log('Resident wiring orders, costs, workshop unlock, recovery and stone wall crossing OK');

  // Build the machines first. The engineer must really walk to the mill
  // and pedal before the builder connects anything to it.
  start(50);
  order('bench',108);
  finish();
  order('mill',107);
  order('battery',110);
  order('lamp',114,118);
  finish();
  const lamps=()=>[114,115,116,117,118].map(x=>at(x,39));
  assert.equal(at(107,39).kind,'mill');
  assert.equal(at(110,39).kind,'battery');
  assert(lamps().every(b=>b.kind==='lamp'&&!b.active));
  until(()=>at(107,39).charge>=12,'resident generation at the isolated mill');
  nearValue(at(110,39).charge,0);
  toggle(118,true);
  const copper=s.inv.copper,jobs=completed();
  order('wire',107,118);
  assert.equal(s.colony.orders.length,12);
  assert(s.colony.orders.every(j=>j.kind==='build'&&j.plan==='wire'));
  finish();
  assert(completed()>=jobs+12);
  assert.equal(s.inv.copper,copper-1);
  for(let x=107;x<=118;x++)assert.equal(cable(x),1);
  until(()=>at(110,39).charge>4&&circuit(107).stored>14&&lamps().slice(0,4).every(b=>b.active),
    'connected generator, storage and four live lights');
  assert.equal(circuit(107).capacity,120);
  assert.equal(circuit(118).limit,4);
  assert.equal(circuit(110).load,4);
  assert(!lamps()[4].active);
  assert.deepEqual(circuit(107),circuit(118));

  // Disable generation for a measured second of battery operation.
  toggle(107,true);
  const before=s.colony.power;
  run(1);
  nearValue(s.colony.power,before-4);
  assert.equal(circuit(110).generated,0);
  toggle(118,false);
  run(.5);
  assert(circuit(107).tripped);
  assert.equal(circuit(118).load,5);
  assert(lamps().every(b=>!b.active));
  assert.match(control('reset',112),/负载|升级/);
  const stored=[at(107,39).charge,at(110,39).charge],power=s.colony.power;
  assert(power>0);
  reload();
  assert.equal(at(107,39).off,true);
  assert(circuit(110).tripped);
  assert.deepEqual([at(107,39).charge,at(110,39).charge],stored);
  nearValue(s.colony.power,power);
  run(.5);
  assert(circuit(110).tripped&&lamps().every(b=>!b.active));
  nearValue(s.colony.power,power);
  console.log('Pedalling, wiring across devices, battery discharge, trip and actual save/resume OK');

  // A single remaining ordinary section keeps the entire circuit at 4 kW.
  // Upgrading it restores the rating, but residents still need a reset.
  order('heavywire',107,117);
  finish();
  assert.equal(circuit(107).limit,4);
  assert(circuit(118).tripped);
  assert(control('reset',110));
  assert.equal(w.wireStock,11);
  assert.equal(w.heavywireStock,1);
  order('heavywire',118);
  finish();
  assert.equal(circuit(107).limit,10);
  assert.equal(w.heavywireStock,0);
  assert.equal(w.wireStock,12);
  assert.equal(s.inv.copper,copper-4);
  assert.equal(control('reset',112),'');
  run(.5);
  assert(!circuit(107).tripped&&lamps().every(b=>b.active));
  nearValue(s.colony.power,power-2.5);
  toggle(107,false);
  until(()=>circuit(107).generated===6,'restart mill');
  order('unwire',112);
  finish();
  assert.equal(cable(112),0);
  assert.equal(w.heavywireStock,1);
  assert.equal(circuit(110).capacity,120);
  assert.equal(circuit(114).capacity,0);
  assert(lamps().every(b=>!b.active));
  order('heavywire',112);
  finish();
  assert.equal(w.heavywireStock,0);
  assert.equal(s.inv.copper,copper-4);
  until(()=>lamps().every(b=>b.active),'reconnect lamp circuit');
  assert.equal(circuit(114).limit,10);
  console.log('Partial and whole circuit upgrades, manual reset, disconnect and stock reuse OK');

  start(50);
  order('bench',108);
  finish();
  s.inv.gem=1;
  for(const [x,kind] of [[106,'vent'],[110,'scrubber'],[116,'turret']])order(kind,x);
  finish();
  for(const x of [106,110,116]){
    const b=at(x,39),before=b.fuel,coal=s.inv.coal;
    assert(before<120);
    assert.equal(control('fuel',x),'');
    nearValue(b.fuel,before+120);
    assert(control('fuel',x),'cannot overfill');
    assert.equal(s.inv.coal,coal-1);
    assert.equal(control('coal',x,false),'');
    assert(control('fuel',x),'cannot burn coal while connected to the grid');
    assert.equal(s.inv.coal,coal-1)
  }
  assert(control('fuel',108),'workshop is not a coal-powered device');
  reload();
  assert(at(110,39).fuel>=120);
  console.log('Refuel life support and defense devices from the shared planning controls OK');

  start(5);
  recover(true);recover(true);reveal();
  const bag=w.props.find(p=>p.kind==='chest'&&Expedition.protectedCell(p.x,p.y));
  assert(bag);
  assert(drag('wall',bag.x,bag.x,bag.y),'no building on the lander');
  order('gather',bag.x,bag.x,bag.y);
  finish();
  assert(!w.props.includes(bag));
  console.log('Residents can retrieve dropped items from protected ground without building there');
}
