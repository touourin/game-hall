// A thermal circuit runs on the same paid ticks as the electrical circuit.
'use strict';
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const scope={};scope.window=scope;
const files=['liquid','gas','thermal','heat','ducts','plumbing','power','world'];
const {Thermal,Heat,Gas,Power,Liquid,Geology}=vm.runInNewContext(files.map(n=>fs.readFileSync(__dirname+'/../'+n+'.js','utf8')).join('\n;\n')+'\n;({Thermal,Heat,Gas,Power,Liquid,Geology})',scope);
const W=21,H=12,idx=(x,y=6)=>y*W+x;
function box(t=22){
 const w={w:W,h:H,tiles:Array(W*H).fill(2),gas:Array(W*H).fill(0),
  landing:{x:18,y:3},water:Array(W*H).fill(0),surface:Array(W).fill(0),heatPipes:{},wires:{}};
 Thermal.init(w);w.temp.fill(t*100);return w
}
function air(w,i,v=100){w.tiles[i]=0;w.gas[i]=v}
function liquid(w,i,k='water',n=8){
 air(w,i,0);Liquid.set(w,i,k,n)
}
function line(w,a,z,y=6){
 for(let x=a;x<=z;x++){
  const i=idx(x,y);
  if(w.tiles[i])w.tiles[i]=9;
  w.heatPipes[i]=1
 }
}
function advance(w,devices,n=1){
 for(let j=0;j<n;j++){
  Geology.step(w);Power.step(w,devices);Gas.step(w,devices,[],{network:true});Thermal.step(w,devices)
 }
}
function rig(){
 // A sealed boiler, isolated from the magma pocket by a solid partition.
 const w=box(),devices=[{kind:'collector',x:3,y:6},{kind:'radiator',x:11,y:6},
  {kind:'turbine',x:13,y:6},{kind:'battery',x:14,y:6,charge:0}];
 liquid(w,idx(3,7),'lava');air(w,idx(3),0);
 for(let x=11;x<=14;x++)air(w,idx(x),0);
 liquid(w,idx(11,7));
 line(w,3,11);
 w.wires[idx(13)]=w.wires[idx(14)]=1;
 return {w,devices}
}
function cooling(){
 const w=box(42),devices=[{kind:'cooler',x:3,y:6,target:8},
  {kind:'radiator',x:11,y:6},{kind:'battery',x:4,y:6,charge:50}];
 for(const x of [2,3,4,11,12,13])air(w,idx(x));
 w.wires[idx(3)]=w.wires[idx(4)]=1;
 line(w,3,11);
 return {w,devices}
}
const joules=w=>w.temp.reduce((n,t,i)=>n+Thermal.capacity(w,i)*t,0);
const copy=x=>JSON.parse(JSON.stringify(x));
function inventory(w,devices){
 let units=0;
 for(let i=0;i<w.tiles.length;i++){
  units+=12*(Liquid.amount(w,i,'water')+(w.ice?.[i]||0))+Gas.amount(w.gas[i],6)
 }
 return units+devices.reduce((n,b)=>n+(b.condensate||0),0)
}

test('exhaust equals room heat removed plus compressor work, even at a submerged outlet',()=>{
 for(const pool of [false,true]){
  const {w,devices}=cooling(),[cooler,sink,battery]=devices;
  if(pool)liquid(w,idx(11));
  const start=joules(w);
  for(let n=1;n<=12;n++){
   Power.step(w,devices);
   assert.equal(joules(w)+sink.heatCarry,start+500*n);
   assert.equal(battery.charge,50-.5*n);
   assert.equal(cooler.heatRate,sink.heatRate);
   assert.equal(w.heatFlow[idx(5)],1);
   assert(Heat.valid(w,devices))
  }
  assert(w.temp[idx(3)]<4200&&w.temp[idx(11)]>4200)
 }
});

test('same-room exhaust adds compressor heat to the room',()=>{
 const {w,devices}=cooling();
 devices[1].x=2;
 w.heatPipes[idx(2)]=1;
 const t=joules(w);
 Power.step(w,devices);
 assert.equal(joules(w)-t,500);
 assert(w.temp[idx(2)]>4200);
 assert(w.temp[idx(4)]<4200)
});

test('missing source, broken run, missing outlet, vacuum or heat saturation cannot debit a cooler',()=>{
 for(const fault of ['old','source','gap','sink','vacuum','hot','unwired','off']){
  const {w,devices}=cooling(),[cooler,sink,battery]=devices;
  if(fault==='old')delete w.heatPipes;
  if(fault==='source')delete w.heatPipes[idx(3)];
  if(fault==='gap')delete w.heatPipes[idx(6)];
  if(fault==='sink')delete w.heatPipes[idx(11)];
  if(fault==='vacuum')w.gas.fill(0);
  if(fault==='hot')w.temp[idx(11)]=w.temp[idx(12)]=25000;
  if(fault==='unwired')delete w.wires[idx(3)];
  if(fault==='off')cooler.off=true;
  const t=copy(w.temp);
  Power.step(w,devices);
  assert.equal(battery.charge,50,fault);
  assert(!cooler.active&&!sink.active);
  assert(!w.heatFlow);assert.deepEqual(copy(w.temp),t)
 }
});

test('a looped branch bypasses a saturated sink, disconnecting a pipe stops transfer',()=>{
 const {w,devices}=cooling();
 devices.push({kind:'radiator',x:13,y:6});
 line(w,11,13);line(w,6,9,5);
 w.temp[idx(11)]=w.temp[idx(12)]=25000;
 Power.step(w,devices);
 assert(devices[3].active&&!devices[1].active);
 assert.equal(w.heatFlow[idx(12)],1);
 delete w.heatPipes[idx(10)];
 const previous=joules(w);
 Power.step(w,devices);
 assert(!devices[0].active&&!w.heatFlow);
 assert.equal(joules(w),previous);
 assert.equal(devices[2].charge,49.5)
});

test('collector removes only the heat delivered, does not pull through a wall or a cold rock',()=>{
 const {w,devices}=rig();
 const energy=joules(w),[collector,radiator]=devices;
 Power.step(w,devices);
 assert(collector.active&&radiator.active);
 assert.equal(joules(w)+radiator.heatCarry,energy);
 const rock=idx(3,7);
 assert(w.temp[rock]<82000);
 Liquid.set(w,rock,'lava',0);w.tiles[rock]=2;w.temp[rock]=11999;
 liquid(w,idx(3,8),'lava');
 Power.step(w,devices);
 assert(!collector.active);assert.equal(collector.heatState,'cold');
 w.temp[rock]=18000;Power.step(w,devices);
 assert(collector.active&&w.temp[rock]<18000);
 w.temp[rock]=14500;w.temp[idx(11,7)]=15000;
 Power.step(w,devices);
 assert(!collector.active)
});

test('a nearly balanced hot rock and pool converge without exchanging places',()=>{
 const {w,devices}=rig(),rock=idx(3,7);
 Liquid.set(w,rock,'lava',0);w.tiles[rock]=2;
 w.temp[rock]=15200;
 for(let x=10;x<=12;x++){
  liquid(w,idx(x,6));w.temp[idx(x,6)]=15100
 }
 w.temp[idx(11,7)]=15100;
 const start=joules(w);
 for(let i=0;i<10;i++)Power.step(w,devices);
 assert(w.temp[rock]<15200&&w.temp[rock]>=w.temp[idx(11,7)]);
 assert.equal(joules(w)+(devices[1].heatCarry||0),start)
});

test('cooled lava sets into basalt without burying a heat conduit',()=>{
 for(const protectedCell of [true,false]){
  const w=box(),i=idx(4);
  liquid(w,i,'lava');w.temp[i]=44000;
  if(protectedCell)w.heatPipes[i]=1;
  advance(w,[],6);
  assert.equal(w.tiles[i],protectedCell?0:6);
  assert.equal(w.water[i],protectedCell?8:0);
  assert(Liquid.valid(w)&&Heat.valid(w))
 }
});

test('cold steam, blocked condensate and full batteries preserve the intake',()=>{
 const w=box(80),i=idx(10),turbine={kind:'turbine',x:10,y:6},list=[turbine];
 air(w,i,Gas.pack(0,0,0,0,0,0,16));air(w,i-1,0);
 Power.step(w,list);
 assert.equal(turbine.steamState,'cold');
 assert.equal(turbine.charge,0);assert.equal(Gas.amount(w.gas[i],6),16);
 w.temp[i]=10500;turbine.charge=20;
 Power.step(w,list);
 assert.equal(Gas.amount(w.gas[i],6),16);assert.equal(turbine.steamState,'idle');
 turbine.charge=0;
 for(let j=0;j<3;j++)Power.step(w,list);
 assert.equal(turbine.charge,3);assert.equal(w.water[i-1],1);assert.equal(w.temp[i-1],8000);assert.equal(turbine.condensate,0);
 // Even with a dry base and hot steam, a full drain blocks intake.
 turbine.condensate=8;w.water[i-1]=8;
 const before=Gas.amount(w.gas[i],6);
 Power.step(w,list);
 assert.equal(turbine.charge,3);
 assert.equal(Gas.amount(w.gas[i],6),before);
 assert.equal(turbine.condensate,8);assert.equal(turbine.steamState,'blocked')
});

test('magma runs a closed water cycle, produces real charge and replays an in-flight transfer',()=>{
 const {w,devices}=rig(),[collector,radiator,turbine,battery]=devices;
 assert.equal(inventory(w,devices),96);
 advance(w,devices,19);
 assert.equal(turbine.condensate,4);assert.equal(turbine.steamState,'running');
 assert(collector.active&&radiator.active);
 const world=copy(w),clone=copy(devices);
 for(let n=0;n<135;n++){
  advance(w,devices);advance(world,clone);
  assert.equal(inventory(w,devices),96);
  assert(Heat.valid(w,devices)&&Thermal.valid(w,devices)&&Power.valid(w,devices))
 }
 assert(w.temp[idx(3,7)]<80000);
 assert(battery.charge>50);
 assert.deepEqual(copy(world),copy(w));
 assert.deepEqual(copy(clone),copy(devices))
});

test('reject malformed pipes, flow directions, residue and diagnostic fields in a save',()=>{
 const {w,devices}=rig();advance(w,devices,1);
 assert(Heat.valid(w,devices));
 for(const bad of [{heatPipes:null},{heatPipes:{[idx(1)]:1}},{heatPipes:{[idx(3)]:2}},
  {heatStock:-1},{heatFlow:{[idx(3)]:2}},{heatFlow:{[idx(3)]:-1}}]){
  assert(!Heat.valid({...w,...bad},devices))
 }
 for(const bad of [{heatRate:-1},{heatCarry:49},{heatState:'oops'},{steamState:'running'}]){
  assert(!Heat.valid(w,[{...devices[1],...bad}]))
 }
});

test('a radiator submerged in cryogen keeps sub-degree heat across a save',()=>{
 for(const k of ['lox','lhydrogen']){
  const {w,devices}=cooling();
  liquid(w,idx(11),k);advance(w,devices);
  const carry=devices[1].heatCarry;
  assert(carry>8&&carry<Thermal.capacity(w,idx(11)));
  const restored=copy(w),clone=copy(devices);
  assert(Heat.valid(restored,clone));
  advance(w,devices,6);advance(restored,clone,6);
  assert.deepEqual(copy(w),copy(restored));assert.deepEqual(copy(devices),copy(clone))
 }
});

test('both deep-cold presets need heavy wiring, export their heat and liquefy a sealed gas charge',()=>{
 for(const [target,gas,key] of [[-200,0,'lox'],[-265,3,'lhydrogen']]){
  const w=box(),devices=[{kind:'cooler',x:3,y:6,target},{kind:'battery',x:5,y:6,charge:100},
   {kind:'radiator',x:11,y:6}];
  const [cooler,battery,sink]=devices,cell=idx(3),basin=idx(3,7);
  air(w,cell,Gas.add(0,gas,48));air(w,basin,0);air(w,idx(5));
  for(let x=10;x<=12;x++)for(let y=5;y<=7;y++)liquid(w,idx(x,y));
  w.insulation={};
  for(let x=2;x<=4;x++)for(let y=5;y<=8;y++){
   const i=idx(x,y);
   if(w.tiles[i]){w.tiles[i]=9;w.insulation[i]=1}
  }
  line(w,3,11);w.wires[cell]=w.wires[idx(4)]=w.wires[idx(5)]=1;
  advance(w,devices);
  assert(Power.inspect(w,devices,3,6).tripped);
  assert.equal(battery.charge,100);
  w.wires[cell]=w.wires[idx(4)]=w.wires[idx(5)]=2;
  assert(Power.reset(w,devices,3,6));
  advance(w,devices);
  assert.equal(battery.charge,99);assert(cooler.active&&sink.heatRate>6);
  assert.equal(Power.inspect(w,devices,3,6).draw,6);
  for(let n=0;n<110;n++){
   advance(w,devices);
   assert.equal([cell,basin].reduce((v,i)=>v+Gas.amount(w.gas[i],gas)+12*Liquid.amount(w,i,key),0),48)
  }
  assert(Liquid.amount(w,basin,key)>0,key+' should collect below the cold head');
  assert(Thermal.valid(w,devices)&&Heat.valid(w,devices)&&Power.valid(w,devices)&&Liquid.valid(w))
 }
});

test('phase changes are selective, reversible, pressure limited and stable inside the deadband',()=>{
 for(const [point,gas,key] of [[-183,0,'lox'],[-253,3,'lhydrogen']]){
  const w=box(point),i=idx(4);
  air(w,i,Gas.add(Gas.add(0,8,30),gas,24));
  function second(t){
   w.temp.fill(t*100);
   for(let n=0;n<6;n++)Thermal.step(w)
  }
  second(point+.1);assert.equal(w.water[i],0);
  second(point);second(point);assert.equal(Liquid.amount(w,i,key),2);
  assert.equal(Gas.amount(w.gas[i],gas),0);assert.equal(Gas.amount(w.gas[i],8),30);
  second(point+2);assert.equal(w.water[i],2);
  w.gas[i]=Gas.add(0,8,Gas.limit-11);second(point+4);assert.equal(w.water[i],2);
  w.gas[i]=Gas.add(0,8,30);second(point+3);second(point+3);
  assert.equal(w.water[i],0);assert.equal(Gas.amount(w.gas[i],gas),24);
  assert.equal(Gas.amount(w.gas[i],8),30);
  assert(Thermal.valid(w)&&Liquid.valid(w))
 }
});

test('a full metal cell survives a save, carries heat as it sinks and cannot solidify over a wire',()=>{
 const w=box(),a=idx(4),b=idx(4,7);
 liquid(w,a,'metal');liquid(w,b,'lhydrogen');
 assert.equal(copy(w).liquid[a],0x80000000);assert(Liquid.valid(copy(w)));
 const energy=()=>Liquid.mass(w,a)*w.temp[a]+Liquid.mass(w,b)*w.temp[b];
 const before=energy();
 for(let n=0;n<4;n++)Liquid.settle(w,a,b);
 assert(Math.abs(energy()-before)<4*(Liquid.mass(w,a)+Liquid.mass(w,b)));
 assert.equal(Liquid.amount(w,a,'lhydrogen'),8);assert.equal(Liquid.amount(w,b,'metal'),8);
 assert(w.temp[a]<108000&&w.temp[b]>65000);
 assert(Liquid.valid(w));assert.equal(Liquid.hazard(w,a),'metal');
 Liquid.set(w,a,'water',1);
 const t=w.temp[b];
 Liquid.react(w);
 assert(w.temp[b]<t);assert.equal(Gas.amount(w.gas[a],6),12);
 assert.equal(Liquid.amount(w,b,'metal'),8);
 w.temp.fill(64000);w.wires[b]=2;
 for(let n=0;n<6;n++)Thermal.step(w);
 assert.equal(w.tiles[b],0);
 delete w.wires[b];
 for(let n=0;n<6;n++)Thermal.step(w);
 assert.equal(w.tiles[b],4);assert.equal(w.water[b],0);assert(Liquid.valid(w))
});

test('sulfide and oxygen react at wet surfaces, acid neutralizes, dilutes or corrodes copper',()=>{
 const w=box(),i=idx(3),j=idx(3,5);
 liquid(w,i);air(w,j,Gas.add(40,9,4));Liquid.react(w);
 assert.equal(Gas.amount(w.gas[j],0),36);assert.equal(Gas.amount(w.gas[j],9),0);
 assert.equal(Liquid.amount(w,i,'acid'),1);assert.equal(Liquid.hazard(w,i),'acid');
 w.gas[j]=Gas.add(0,10,4);Liquid.react(w);
 assert.equal(Liquid.amount(w,i,'brine'),1);assert.equal(Gas.volume(w.gas[j]),0);
 liquid(w,j,'acid',1);const t=w.temp[j];Liquid.react(w);
 assert.equal(Liquid.amount(w,j,'sewage'),1);assert.equal(Liquid.amount(w,i,'sewage'),1);
 assert(w.temp[j]>t);
 liquid(w,idx(8),'acid',1);w.tiles[idx(9)]=4;assert(Liquid.react(w));
 assert.equal(w.tiles[idx(9)],2);assert.equal(Liquid.amount(w,idx(8),'sewage'),1);
 assert(Liquid.valid(w))
});
