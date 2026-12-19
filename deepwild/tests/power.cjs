// node tests/power.cjs — six simulation steps per second, no game loop or UI.
'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const env={};
env.window=env;
vm.createContext(env);
for(const file of ['liquid.js','gas.js','thermal.js','heat.js','plumbing.js','ducts.js','power.js']){
  vm.runInContext(fs.readFileSync(__dirname+'/../'+file,'utf8'),env,{filename:file});
}
const Power=vm.runInContext('Power',env),{Gas}=env;
const W=24,H=15,at=(x,y)=>y*W+x;
const near=(n,expected)=>assert(Math.abs(n-expected)<1e-8,n+' != '+expected);
const copy=s=>JSON.parse(JSON.stringify(s));

function world(){
  const w={w:W,h:H,landing:{x:3,y:7},surface:Array(W).fill(0),springs:[],planet:0,
    tiles:Array(W*H).fill(2),gas:Array(W*H).fill(0),water:Array(W*H).fill(0),
    wires:{},pipes:{},ducts:{}};
  for(let y=2;y<H-1;y++)for(let x=1;x<W-1;x++)w.tiles[at(x,y)]=0;
  return {w,buildings:[]};
}
function wire({w},x1,x2,y,type=1){
  for(let x=x1;x<=x2;x++)w.wires[at(x,y)]=type;
}
function add({buildings},kind,x,y,fields={}){
  const b={kind,x,y,...fields};
  buildings.push(b);
  return b;
}
function advance({w,buildings},count=1){
  let total;
  for(let t=0;t<count;t++){
    total=Power.step(w,buildings);
    let expected=0;
    for(const b of buildings){
      if(!['mill','gasgen','battery'].includes(b.kind))continue;
      assert(b.charge>=0&&b.charge<=(b.kind==='battery'?100:20)+1e-8,'invalid '+b.kind+' charge');
      expected+=b.charge;
    }
    near(total,expected);
  }
  return total;
}
const inspect=({w,buildings},x,y)=>Power.inspect(w,buildings,x,y);
const reset=({w,buildings},x,y)=>Power.reset(w,buildings,x,y);

test('only orthogonal wire neighbours connect, and a device needs a wire on its own tile',()=>{
  const s=world();
  wire(s,2,8,5);
  wire(s,9,15,6,2);
  add(s,'mill',2,5,{active:true,charge:0});
  const first=add(s,'lamp',8,5),second=add(s,'lamp',15,6),unwired=add(s,'lamp',3,6);
  add(s,'battery',9,6,{charge:0});
  near(advance(s,6),5);
  assert(first.active&&!second.active&&!unwired.active);
  const a=inspect(s,6,5),b=inspect(s,11,6);
  assert.equal(a.limit,4);
  assert.equal(a.load,1);
  assert.equal(a.capacity,20);
  near(a.generated,6);
  near(a.stored,5);
  assert.equal(b.limit,10);
  assert.equal(b.capacity,100);
  near(b.generated,0);
  near(b.stored,0);
  s.w.wires[at(8,6)]=2;
  near(advance(s,6),9);
  assert(first.active&&second.active&&!unwired.active);
  const merged=inspect(s,14,6);
  assert.equal(merged.load,2);
  assert.equal(merged.limit,4);
  assert.equal(merged.capacity,120);
  near(merged.stored,9);
});

test('a full mill and battery retain their own charge after splitting the circuit',()=>{
  const s=world();
  wire(s,2,13,5);
  const mill=add(s,'mill',2,5,{active:true,charge:0});
  const battery=add(s,'battery',11,5,{charge:0});
  const lamp=add(s,'lamp',13,5,{off:true});
  near(advance(s,130),120);
  near(mill.charge,20);
  near(battery.charge,100);
  assert(!lamp.active);
  delete s.w.wires[at(7,5)];
  lamp.off=false;
  near(advance(s,6),119);
  assert(lamp.active);
  near(inspect(s,2,5).stored,20);
  near(inspect(s,11,5).stored,99);
  battery.charge=1/6;
  near(advance(s),20);
  assert(lamp.active);
  near(advance(s),20);
  assert(!lamp.active,'the other circuit must not supply an empty battery');
  mill.off=true;
  mill.charge=0;
  near(advance(s,6),0);
  near(inspect(s,2,5).generated,0);
});

test('a single weak segment trips only its own circuit and requires a safe reset',()=>{
  const s=world();
  wire(s,2,16,5,2);
  s.w.wires[at(6,5)]=1;
  add(s,'battery',2,5,{charge:30});
  const lamps=Array.from({length:5},(_,i)=>add(s,'lamp',10+i,5));
  wire(s,2,8,11);
  add(s,'mill',2,11,{active:true,charge:0});
  const other=add(s,'lamp',8,11);
  near(advance(s,6),35);
  const fault=inspect(s,14,5);
  assert.equal(fault.limit,4);
  assert.equal(fault.load,5);
  assert.equal(fault.tripped,true);
  assert(lamps.every(b=>!b.active));
  assert(other.active&&!inspect(s,2,11).tripped);
  assert.equal(reset(s,2,5),false);
  assert(inspect(s,6,5).tripped);
  lamps[0].off=true;
  advance(s);
  assert(inspect(s,14,5).tripped,'a trip must stay latched until reset');
  near(inspect(s,2,5).stored,30);
  const restored=copy(s);
  assert(inspect(restored,2,5).tripped);
  assert.equal(reset(restored,6,5),true);
  advance(restored,6);
  const live=inspect(restored,14,5);
  assert.equal(live.tripped,false);
  assert.equal(live.load,4);
  near(live.stored,26);
  assert(!restored.buildings[1].active);
  assert(restored.buildings.slice(2,6).every(b=>b.active));
});

test('heavy wire delivers ten kW but cuts off an eleven kW load',()=>{
  const s=world();
  wire(s,2,16,7,2);
  add(s,'battery',2,7,{charge:40});
  const lamps=Array.from({length:10},(_,i)=>add(s,'lamp',5+i,7));
  near(advance(s,6),30);
  assert(lamps.every(b=>b.active));
  assert.equal(inspect(s,16,7).limit,10);
  const extra=add(s,'lamp',15,7);
  near(advance(s),30);
  assert(inspect(s,2,7).tripped);
  assert(!extra.active&&lamps.every(b=>!b.active));
  assert.equal(reset(s,16,7),false);
});

test('methane generation consumes fuel only while the network can take its output',()=>{
  const s=world(),i=at(2,5);
  wire(s,2,7,5);
  const generator=add(s,'gasgen',2,5,{charge:0});
  const lamp=add(s,'lamp',7,5);
  s.w.gas[i]=Gas.pack(30,0,20);
  near(advance(s,6),5);
  assert(generator.active&&lamp.active);
  assert.equal(inspect(s,4,5).generated,6);
  assert.equal(s.w.gas[i],Gas.pack(18,6,14));
  generator.charge=20;
  lamp.off=true;
  near(advance(s),20);
  assert(!generator.active);
  assert.equal(s.w.gas[i],Gas.pack(18,6,14));
  generator.off=true;
  lamp.off=false;
  near(advance(s,6),19);
  assert.equal(s.w.gas[i],Gas.pack(18,6,14));
});

// Pipe and duct routes are independent of the vertical wire between pumps.
// Outlets are beyond suction range. Use real fluids and check both endpoints.
const waterIn=at(3,5),waterOut=at(17,5),gasIn=at(3,10),gasOut=at(17,10);
function pumps(linked=true){
  const s=world(),{w}=s;
  wire(s,2,4,5);
  wire(s,2,4,10);
  if(linked)for(let y=6;y<10;y++)w.wires[at(4,y)]=1;
  add(s,'battery',2,5,{charge:10});
  add(s,'pump',4,5,{closed:false,fuel:120});
  add(s,'gaspump',4,10,{closed:false,fuel:120});
  add(s,'outlet',17,5);
  add(s,'gasout',17,10,{mode:'auto'});
  for(let x=5;x<17;x++)w.pipes[at(x,5)]=w.ducts[at(x,10)]=0;
  w.water[waterIn]=8;
  w.gas[gasIn]=Gas.pack(100,0,0);
  return s;
}
function delivery({w,buildings:[,pump,gas,waterPort,gasPort]},water,oxygen){
  assert.equal(w.water[waterIn],8-water);
  assert.equal(w.water[waterOut],water);
  assert.equal(w.gas[gasIn],Gas.pack(100-oxygen,0,0));
  assert.equal(w.gas[gasOut],Gas.pack(oxygen,0,0));
  for(const b of [pump,waterPort])assert.equal(b.sent??0,water);
  for(const b of [gas,gasPort])assert.equal(b.sent??0,oxygen);
  assert.equal(pump.fuel,120);
  assert.equal(gas.fuel,120);
}

test('running pumps draw two kW each, closed, dry or broken routes draw nothing',()=>{
  const s=pumps(),[,pump,gas]=s.buildings;
  near(advance(s,6),6);
  assert(pump.active&&gas.active&&pump.electric&&gas.electric);
  assert.equal(inspect(s,4,7).load,4);
  delivery(s,6,72);
  gas.closed=true;
  near(advance(s,2),6-4/6);
  delivery(s,8,72);
  assert(pump.active&&!gas.active);
  gas.closed=false;
  delete s.w.ducts[at(11,10)];
  near(advance(s,6),6-4/6);
  assert(!pump.active&&!gas.active);
  delivery(s,8,72);
  s.w.ducts[at(11,10)]=0;
  near(advance(s),5);
  delivery(s,8,84);
  assert(!pump.active&&gas.active);
});

test('only the powered pump runs when two independent circuits share a world',()=>{
  const s=pumps(false),[,pump,gas]=s.buildings;
  add(s,'battery',2,10,{charge:0});
  near(advance(s,3),9);
  delivery(s,3,0);
  assert(pump.active&&!gas.active);
  s.buildings[0].charge=0;
  s.buildings.at(-1).charge=1;
  near(advance(s,3),0);
  delivery(s,3,36);
  assert(!pump.active&&gas.active);
  near(advance(s),0);
  assert(!pump.active&&!gas.active);
});

test('disconnecting electric pumps cannot silently switch them back to coal',()=>{
  const s=pumps();
  const stored=advance(s);
  delivery(s,1,12);
  delete s.w.wires[at(4,5)];
  delete s.w.wires[at(4,10)];
  const restored=copy(s);
  near(advance(restored,4),stored);
  delivery(restored,1,12);
  assert(restored.buildings.slice(1).every(b=>!b.active));
  restored.w.wires[at(4,5)]=restored.w.wires[at(4,10)]=1;
  near(advance(restored),stored-4/6);
  delivery(restored,2,24);
});

test('an overload blocks both fluid transfers until the lamp is switched off and reset succeeds',()=>{
  const s=pumps();
  const lamp=add(s,'lamp',4,7);
  near(advance(s),10);
  assert(inspect(s,4,5).tripped);
  assert.equal(reset(s,2,5),false);
  delivery(s,0,0);
  lamp.off=true;
  assert.equal(reset(s,4,10),true);
  near(advance(s),10-4/6);
  delivery(s,1,12);
});

test('a full water outlet and a missing gas filter do not count toward an overload',()=>{
  const s=pumps(),[,pump,gas,,out]=s.buildings;
  const lamp=add(s,'lamp',4,7);
  s.w.water[waterOut]=8;
  out.mode='oxygen';
  near(advance(s,6),9);
  assert(lamp.active&&!pump.active&&!gas.active);
  assert.equal(inspect(s,4,7).load,1);
  assert.equal(s.w.water[waterIn],8);
  assert.equal(s.w.gas[gasIn],100);
  s.w.water[waterOut]=0;
  near(advance(s),8.5);
  assert(lamp.active&&pump.active&&!gas.active);
  assert.equal(inspect(s,4,7).load,3);
  out.mode='auto';
  near(advance(s),8.5);
  assert(inspect(s,4,7).tripped);
  delivery(s,1,0);
});

test('explicit coal mode powers both pumps independently of an empty circuit',()=>{
  const s=pumps(),[battery,pump,gas]=s.buildings;
  battery.charge=0;
  near(advance(s),0);
  delivery(s,0,0);
  pump.coalMode=gas.coalMode=true;
  near(advance(s,6),0);
  near(pump.fuel,119);
  near(gas.fuel,119);
  assert.equal(s.w.water[waterOut],6);
  assert.equal(s.w.gas[gasOut],72);
  assert.equal(inspect(s,4,7).load,0);
  pump.coalMode=gas.coalMode=false;
  near(advance(s),0);
  assert(!pump.active&&!gas.active);
  near(pump.fuel,119);
  near(gas.fuel,119);
});

test('flooding isolates battery charge and submerged loads without deleting energy',()=>{
  const s=world();
  wire(s,3,9,6);
  const battery=add(s,'battery',3,6,{charge:8}),lamp=add(s,'lamp',7,6);
  near(advance(s,6),7);
  s.w.water[at(3,6)]=5;
  near(advance(s,12),7);
  assert(!lamp.active&&!battery.active);
  assert.equal(inspect(s,7,6).capacity,0);
  s.w.water[at(3,6)]=0;s.w.water[at(7,6)]=5;
  near(advance(s,6),7);
  assert(!lamp.active&&battery.active);
  assert.equal(inspect(s,7,6).load,0);
  s.w.water[at(7,6)]=0;
  near(advance(s,6),6);
  assert(lamp.active);
});

test('older saves migrate charge once, bad segments and phantom trip latches are rejected',()=>{
  const s=world(),{w,buildings}=s;
  delete w.wires;
  const battery=add(s,'battery',3,6),generator=add(s,'mill',9,6);
  near(Power.init(w,buildings,110),110);
  near(battery.charge,100);near(generator.charge,10);
  near(Power.init(w,buildings,120),110);
  wire(s,3,9,6);
  assert(Power.valid(w,buildings));
  w.trips[at(10,6)]=1;
  assert(!Power.valid(w,buildings));
  delete w.trips[at(10,6)];
  w.wires[at(3,6)]=3;assert(!Power.valid(w,buildings));
  w.wires[at(3,6)]=1;w.tiles[at(3,6)]=2;assert(!Power.valid(w,buildings));
  w.tiles[at(3,6)]=0;battery.charge=101;assert(!Power.valid(w,buildings));
  battery.charge=100;assert(Power.valid(w,buildings));
});
