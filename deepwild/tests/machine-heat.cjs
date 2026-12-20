'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const vm=require('node:vm'),fs=require('node:fs');
const scope={};scope.window=scope;
const source=['liquid','gas','thermal','heat','ducts','plumbing','power']
 .map(name=>fs.readFileSync(__dirname+'/../'+name+'.js','utf8')).join('\n;\n');
const {Power,Gas,Thermal}=vm.runInNewContext(source+'\n;({Power,Gas,Thermal})',scope);
const W=18,H=9,cell=x=>4*W+x,device=(kind,x)=>({x,y:4,kind});
const copy=o=>JSON.parse(JSON.stringify(o));
function room(){
 const n=W*H;
 return {w:W,h:H,planet:0,tiles:Array(n).fill(0),surface:Array(W).fill(0),wires:{},
  temp:Array(n).fill(2000),water:Array(n).fill(0),gas:Array(n).fill(0),heatTick:0}
}
function connect(w,a,b){
 for(let x=a;x<=b;x++)w.wires[cell(x)]=1
}
function step(w,list){
 Power.step(w,list);
 Thermal.step(w,list)
}

test('each machine heats its cell only during work, stops at its limit and remembers the cooling band',()=>{
 const kinds=['mill','gasgen','turbine','battery','lamp','vent','scrubber','pump','gaspump','gasfilter',
  'turret','desk','kitchen','bench','cooler','radiator','collector'];
 for(const kind of kinds){
  const w=room(),i=cell(4),b=device(kind,4);
  const {watts,stop,resume}=Thermal.machine(kind);
  assert.ok(stop>resume,kind);
  Thermal.step(w,[b]);
  assert.equal(w.temp[i],2000,kind);
  b.active=true;
  if(kind==='mill'||kind==='battery')b.exchanging=true;
  Thermal.step(w,[b]);
  assert.equal(w.temp[i],2000+watts/6,kind);
  w.temp[i]=stop*100;
  Thermal.protect(w,[b]);
  assert.ok(b.overheated&&!b.active&&!Thermal.running(b),kind);
  const loaded=copy(b);
  w.temp[i]=resume*100+1;
  Thermal.protect(w,[loaded]);assert.ok(loaded.overheated,kind);
  w.temp[i]--;
  Thermal.protect(w,[loaded]);assert.ok(!loaded.overheated,kind)
 }
});

test('a working lamp can overheat by itself, shed load and restart without resetting the breaker',()=>{
 const w=room(),b=device('battery',2),lamp=device('lamp',5),devices=[b,lamp];
 connect(w,2,5);b.charge=100;
 const {stop,resume}=Thermal.machine('lamp'),i=cell(5);
 w.temp.fill((stop-1)*100);w.temp[cell(2)]=2000;
 for(let n=0;n<60&&!lamp.overheated;n++)step(w,devices);
 assert.ok(lamp.overheated&&!lamp.active);
 const remaining=b.charge;
 step(w,devices);
 assert.equal(Power.inspect(w,devices,2,4).load,0);
 assert.equal(b.charge,remaining);
 w.temp[i]=resume*100;
 step(w,devices);assert.ok(lamp.active&&!lamp.overheated);
 lamp.off=true;w.temp[i]=stop*100;step(w,devices);
 w.temp[i]=resume*100;step(w,devices);
 assert.ok(lamp.off&&!lamp.active&&!lamp.overheated)
});

test('a hot battery keeps its charge but neither supplies current nor heats while idle',()=>{
 const w=room(),b=device('battery',3),lamp=device('lamp',4),devices=[b,lamp];
 connect(w,3,4);b.charge=20;lamp.off=true;
 step(w,devices);assert.equal(w.temp[cell(3)],2000);
 lamp.off=false;w.temp[cell(3)]=10000;
 step(w,devices);assert.ok(b.overheated&&!lamp.active);assert.equal(b.charge,20);
 w.temp.fill(2000);step(w,devices);
 assert.ok(lamp.active&&b.charge<20&&Thermal.running(b))
});

test('a submerged pump carries fractional temperature rises across a save',()=>{
 const w=room(),i=cell(4),b=device('pump',4);
 w.water[i]=8;b.active=true;
 const cap=Thermal.capacity(w,i);
 Thermal.step(w,[b]);
 assert.ok(b.heatRemainder>0&&b.heatRemainder<cap);
 const saved=copy({w,b});
 assert.ok(Thermal.valid(saved.w,[saved.b]));
 Thermal.step(saved.w,[saved.b]);
 const released=cap*(saved.w.temp[i]-2000)+saved.b.heatRemainder;
 assert.equal(released,Thermal.machine('pump').watts/3)
});

test('overheated pumps and inline filters block flow, both on fuel and on the grid',()=>{
 for(const kind of ['pump','gaspump','gasfilter'])for(const wired of [false,true]){
  const w=room(),water=kind==='pump',pump=device(water?'pump':'gaspump',4);
  const battery=device('battery',2),out=device(water?'outlet':'gasout',15);
  const list=[battery,pump,out];
  battery.charge=40;pump.fuel=120;
  if(wired)connect(w,2,4);
  const link=water?(w.pipes={}):(w.ducts={});
  for(let x=5;x<15;x++)link[cell(x)]=0;
  if(water)w.water[cell(3)]=8;
  else w.gas[cell(3)]=Gas.pack(100);
  const hot=kind==='gasfilter'?device(kind,9):pump;
  if(hot!==pump){list.push(hot);delete link[cell(9)]}
  const spec=Thermal.machine(kind);
  w.temp[cell(hot.x)]=spec.stop*100;
  step(w,list);
  assert.ok(hot.overheated&&!pump.active&&!out.active);
  assert.equal(battery.charge,40);assert.equal(pump.fuel,120);
  assert.equal(Power.inspect(w,list,2,4).load,0);
  assert.equal(out.sent,undefined);
  w.temp[cell(hot.x)]=spec.resume*100;
  step(w,list);
  assert.ok(!hot.overheated&&pump.active&&!out.sent,kind);
  for(let n=0;n<Object.keys(link).length;n++)step(w,list);
  assert.ok(out.sent>0,kind);
  assert.equal(pump.fuel<120,!wired);assert.equal(battery.charge<40,wired)
 }
});

test('an overheated generator stops consuming gas, and a hot air vent cannot produce oxygen',()=>{
 const w=room(),gen=device('gasgen',2),vent=device('vent',9),list=[gen,vent];
 connect(w,2,9);
 w.gas[cell(2)]=Gas.pack(48,0,20);
 w.temp.fill(22000);
 Power.step(w,list);
 Gas.machinery(w,vent);
 assert.equal(w.gas[cell(2)],Gas.pack(48,0,20));
 assert.equal(w.gas[cell(9)],0);
 assert.equal(gen.charge,0);assert.ok(gen.overheated&&vent.overheated);
 w.temp.fill(2000);Power.step(w,list);Gas.machinery(w,vent);
 assert.ok(gen.active&&vent.active&&gen.charge>0&&w.gas[cell(9)]>0)
});

test('a hot cooler or sink disables both the compressor and its electrical load',()=>{
 for(const x of [4,12]){
  const w=room(),cooler=device('cooler',4),sink=device('radiator',12),battery=device('battery',2);
  const list=[cooler,sink,battery];
  cooler.target=8;battery.charge=50;
  connect(w,2,4);w.heatPipes={};
  for(let j=4;j<=12;j++)w.heatPipes[cell(j)]=1;
  w.gas[cell(4)]=w.gas[cell(12)]=100;
  w.temp[cell(x)]=50000;
  step(w,list);
  assert.equal(battery.charge,50);
  assert.ok(!cooler.active&&!sink.active&&!w.heatFlow);
  w.temp.fill(2000);step(w,list);
  assert.ok(cooler.active&&sink.active&&w.heatFlow);
  assert.equal(battery.charge,49.5)
 }
});

test('co-op crafting heats one bench and its lockout survives a room checkpoint',()=>{
 const {create}=require('../coop-engine.cjs');
 const game=create(900012,false);
 for(let look=0;look<4;look++)assert.equal(game.act(look%2,{type:'pick',look}),'');
 for(let i=0;i<2;i++)assert.equal(game.act(i,{type:'launch'}),'');
 const {s}=game.snapshot(),w=s.w,bench={kind:'bench',x:109,y:39,active:true,fuel:null},i=39*w.w+109;
 s.buildings.push(bench);
 Object.assign(s.inv,{wood:6,copper:20,gem:6});
 const {stop,joules}=Thermal.machine('bench');
 const legacy=copy(game.snapshot(true)),paused=create(900012,false);
 legacy.s.w.temp[i]=stop*100;
 legacy.speed=0;
 paused.restore(legacy);
 assert.ok(paused.snapshot().s.buildings.at(-1).overheated);
 paused.act(0,{type:'gear',key:'axe'});
 assert.ok(!paused.snapshot().s.gear.axe);
 w.temp[i]=stop*100-1;
 assert.equal(game.act(0,{type:'gear',key:'axe'}),'');
 assert.ok(s.gear.axe&&bench.overheated);
 assert.equal(w.temp[i],stop*100-1+joules);
 w.temp[i]=stop*100-1;
 const clone=create(900012,false);
 clone.restore(copy(game.snapshot(true)));
 assert.equal(clone.act(1,{type:'gear',key:'tank'}),'');
 const restored=clone.snapshot().s;
 assert.ok(!restored.gear.tank&&restored.buildings.at(-1).overheated);
 assert.equal(restored.inv.copper,15)
});

test('old saves are accepted, invalid latched states and residual heat are rejected',()=>{
 const w=room(),b=device('pump',6);
 assert.ok(Thermal.valid(w,[b]));
 for(const patch of [{overheated:1},{heatRemainder:-1},{heatRemainder:1.5},{exchanging:true},
  {kind:'door',overheated:true}]){
  assert.ok(!Thermal.valid(w,[{...b,...patch}]))
 }
});
