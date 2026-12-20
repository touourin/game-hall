// node tests/ducts.cjs — isolated gas transport, without atmospheric diffusion.
'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const env={};
env.window=env;
vm.createContext(env);
for(const file of ['liquid.js','gas.js','thermal.js','ducts.js']){
  vm.runInContext(fs.readFileSync(__dirname+'/../'+file,'utf8'),env,{filename:file});
}
const Ducts=vm.runInContext('Ducts',env), {Gas}=env;
const W=20,H=15,at=(x,y)=>y*W+x, source=at(4,5), target=at(16,8), second=at(11,4), third=at(13,12);
const tick=1/6,copy=o=>JSON.parse(JSON.stringify(o));
const near=(actual,expected)=>assert(Math.abs(actual-expected)<1e-8,actual+' != '+expected);
function mix(w,i){
  const {o2,co2,ch4}=Gas.read(w,i);
  return [o2,co2,ch4];
}
const amounts=v=>Array.from(Gas.species,(_,k)=>Gas.amount(v,k));
function totals(w){
  const sums=Array(Gas.species.length).fill(0);
  assert.equal(w.gas.length,W*H);
  for(let i=0;i<w.gas.length;i++){
    assert(Gas.valid(w.gas[i]),'invalid mixture or pressure at '+i);
    for(let k=0;k<sums.length;k++)sums[k]+=Gas.amount(w.gas[i],k);
  }
  return sums;
}

// The intake is exactly three steps north of the pump. A continuous stone
// wall separates its chamber from the three possible receiving ports.
function fixture(filterMode=null,gas=[43,32,25]){
  const w={w:W,h:H,tiles:Array(W*H).fill(2),water:Array(W*H).fill(0),
    gas:Array(W*H).fill(0),ducts:{},pipes:{},surface:Array(W).fill(0),springs:[],landing:{x:4,y:8}};
  for(let y=2;y<H-1;y++)for(let x=1;x<W-1;x++)w.tiles[at(x,y)]=x===7?9:0;
  w.gas[source]=Gas.pack(...gas);
  const buildings=[{kind:'gaspump',x:4,y:8,closed:false,fuel:120},{kind:'gasout',x:16,y:8,mode:'auto'}];
  for(let x=5;x<16;x++)w.ducts[at(x,8)]=0;
  if(filterMode){
    delete w.ducts[at(10,8)];
    buildings.push({kind:'gasfilter',x:10,y:8,mode:filterMode});
  }
  return {w,buildings,grid:{power:2}};
}
function branch({w,buildings},mode,lower=false){
  if(lower){
    for(let y=9;y<12;y++)w.ducts[at(13,y)]=0;
  }else{
    for(let y=4;y<8;y++)w.ducts[at(13,y)]=0;
    w.ducts[at(12,4)]=0;
  }
  buildings.push({kind:'gasout',x:lower?13:11,y:lower?12:4,mode});
}

// Verify the accounting against actual changes in the receiving cells,
// including the last partial delivery and frames where only one branch runs.
function step({w,buildings,grid}){
  const pump=buildings[0],fuel=pump.fuel,power=grid.power,before=totals(w);
  const sent=buildings.map(b=>b.sent??0),gas=w.gas.map(v=>Array.isArray(v)?v.slice():v);
  const pipes={...w.pipes},ductCells=Object.keys(w.ducts);
  Ducts.step(w,buildings,grid);
  assert.deepEqual(totals(w),before,'a species was lost, created or converted');
  assert.deepEqual(w.pipes,pipes,'gas transport modified the water network');
  assert.deepEqual(Object.keys(w.ducts),ductCells,'flow changed duct topology');
  for(const dir of Object.values(w.ducts))assert([0,1,-1,W,-W].includes(dir));
  let moved=0;
  for(const [n,b] of buildings.entries()){
    if(b.kind!=='gasout')continue;
    const i=at(b.x,b.y),received=Gas.volume(w.gas[i])-Gas.volume(gas[i]);
    assert(received>=0,'an outlet was used as a gas source');
    assert.equal(b.sent??0,sent[n]+received,'incorrect output meter');
    assert.equal(b.active,received>0,'stale outlet activity');
    moved+=received;
  }
  assert(moved>=0&&moved<=12,'pump exceeded 12 units in one frame');
  for(const [n,b] of buildings.entries()){
    if(b.kind==='gasout')continue;
    assert.equal(b.sent??0,sent[n]+moved,b.kind+' meter');
    assert.equal(b.active,moved>0,b.kind+' activity');
  }
  near(fuel-pump.fuel+power-grid.power,moved?tick:0);
  assert(pump.fuel>=0&&grid.power>=0);
  if(!moved){
    assert.deepEqual(w.gas,gas,'idle network moved gas');
    assert.equal(pump.fuel,fuel);
    assert.equal(grid.power,power);
    assert(Object.values(w.ducts).every(d=>!d),'stale direction on an inactive line');
  }
  return moved;
}
const idle=s=>assert.equal(step(s),0,'expected the network to stop');
const run=s=>assert(step(s)>0,'expected gas delivery');
function settle(s){
  for(let n=0;n<=100;n++)if(!step(s))return;
  assert.fail('a finite isolated source never stopped pumping');
}

test('a direct line mixes gas across a stone wall and stops on empty intake',()=>{
  const s=fixture(),{w,buildings:[pump,out]}=s;
  run(s);
  assert(Object.values(w.ducts).every(d=>d===1));
  settle(s);
  assert.deepEqual(mix(w,target),[43,32,25]);
  assert.equal(w.gas[source],0);
  assert.equal(pump.sent,100);
  assert.equal(out.sent,100);
  w.gas[target]=0;
  idle(s);
});

test('a broken line cannot borrow water pipes, cross solid rock or retain stale flow',()=>{
  const s=fixture(),i=at(8,8);
  run(s);
  delete s.w.ducts[i];
  s.w.pipes[i]=-1;
  idle(s);
  s.w.ducts[i]=0;
  s.w.tiles[i]=2;
  idle(s);
  s.w.tiles[i]=0;
  run(s);
  s.buildings.pop();
  idle(s);
});

test('intake uses a three-step open path, blocked by walls and deep water',()=>{
  const s=fixture(),{w}=s,i=at(4,6);
  w.gas[at(4,4)]=w.gas[source];w.gas[source]=0;
  idle(s);
  w.gas[source]=w.gas[at(4,4)];w.gas[at(4,4)]=0;
  w.tiles[i]=9;
  idle(s);
  w.tiles[i]=0;w.water[i]=6;
  idle(s);
  w.water[i]=0;
  run(s);
});

test('manual shutdown and flooding at any device stop the entire series circuit',()=>{
  const s=fixture('oxygen',[100,0,0]),[pump]=s.buildings;
  run(s);
  pump.closed=true;
  idle(s);
  pump.closed=false;
  for(const b of s.buildings){
    const i=at(b.x,b.y);
    s.w.water[i]=5;
    idle(s);
    s.w.water[i]=4;
    run(s);
    s.w.water[i]=0;
  }
});

test('no filter means no selected or residual gas, even on an intact line',()=>{
  const s=fixture(),out=s.buildings[1];
  for(const mode of [...Gas.species,'rest']){
    out.mode=mode;
    idle(s);
  }
  out.mode='auto';
  run(s);
});

test('automatic outlet follows live filter changes and leaves rejected gas at the intake',()=>{
  const s=fixture('oxygen'),{w,buildings:[pump,out,filter]}=s;
  settle(s);
  assert.deepEqual(mix(w,target),[43,0,0]);
  assert.deepEqual(mix(w,source),[0,32,25]);
  filter.mode='carbon';
  settle(s);
  assert.deepEqual(mix(w,target),[43,32,0]);
  assert.deepEqual(mix(w,source),[0,0,25]);
  filter.mode='methane';
  settle(s);
  assert.deepEqual(mix(w,target),[43,32,25]);
  assert.equal(w.gas[source],0);
  assert.equal(pump.sent,100);
  assert.equal(out.sent,100);
});

test('residual branch gets only the rejected species, with flow arrows at both elbows',()=>{
  const s=fixture('carbon'),{w}=s;
  branch(s,'rest');
  let branchRan=false;
  for(let n=0;n<100&&step(s);n++){
    const active=s.buildings[3].active;
    for(let y=5;y<8;y++)assert.equal(w.ducts[at(13,y)],active?-W:0);
    for(let x=12;x<=13;x++)assert.equal(w.ducts[at(x,4)],active?-1:0);
    branchRan||=active;
  }
  assert(branchRan);
  assert.deepEqual(mix(w,target),[0,32,0]);
  assert.deepEqual(mix(w,second),[43,0,25]);
  assert.equal(w.gas[source],0);
  idle(s);
});

test('three specified outlets share one budget and resume identically after JSON restore',()=>{
  const s=fixture('methane'),{w}=s;
  s.buildings[1].mode='oxygen';
  branch(s,'carbon');
  branch(s,'methane',true);
  run(s);
  const saved=copy(s);
  settle(s);
  settle(saved);
  assert.deepEqual(saved,s);
  assert.deepEqual(mix(w,target),[43,0,0]);
  assert.deepEqual(mix(w,second),[0,32,0]);
  assert.deepEqual(mix(w,third),[0,0,25]);
});

test('pressure is per outlet cell and counts every gas, including the final free unit',()=>{
  const s=fixture('oxygen'),{w}=s;
  w.gas[target]=Gas.pack(0,51,48);
  assert.equal(step(s),1);
  assert.deepEqual(mix(w,target),[1,51,48]);
  idle(s);
  branch(s,'rest');
  settle(s);
  assert.deepEqual(mix(w,source),[42,0,0]);
  assert.deepEqual(mix(w,second),[0,32,25]);
  assert.equal(w.gas[target+1],0,'a full outlet must not inject into an adjacent cell');
});

test('a full dedicated branch keeps its gas out of the residual branch',()=>{
  const s=fixture('oxygen'),{w}=s;
  branch(s,'carbon');
  branch(s,'rest',true);
  w.gas[second]=Gas.pack(0,100,0);
  for(let n=0;n<100&&step(s);n++){
    for(let y=9;y<=11;y++)assert.equal(w.ducts[at(13,y)],s.buildings[4].active?W:0);
  }
  assert.deepEqual(mix(w,target),[43,0,0]);
  assert.deepEqual(mix(w,second),[0,100,0]);
  assert.deepEqual(mix(w,third),[0,0,25]);
  assert.deepEqual(mix(w,source),[0,32,0]);
  w.gas[second]=0;
  settle(s);
  assert.deepEqual(mix(w,second),[0,32,0]);
  assert.equal(w.gas[source],0);
});

test('coal pays first, the grid pays only for a full active tick, power loss is atomic',()=>{
  const s=fixture(),pump=s.buildings[0];
  pump.fuel=tick;s.grid.power=tick;
  run(s);
  near(pump.fuel,0);near(s.grid.power,tick);
  run(s);
  near(s.grid.power,0);
  idle(s);
  s.grid.power=tick/2;
  idle(s);
  s.grid.power=1;
  run(s);
  near(s.grid.power,1-tick);
  pump.fuel=tick/2;s.grid.power=tick/4;
  idle(s);
  s.grid.power=tick/2;
  run(s);
  near(pump.fuel,0);near(s.grid.power,0);
});

test('two pumps sharing a nearly full outlet cannot both spend fuel for one free unit',()=>{
  const {w,buildings,grid}=fixture(),[pump,out]=buildings;
  const other={kind:'gaspump',x:4,y:11,closed:false,fuel:120};
  buildings.push(other);
  for(let y=9;y<=11;y++)w.ducts[at(5,y)]=0;
  w.gas[at(4,12)]=Gas.pack(0,0,80);
  w.gas[target]=Gas.pack(33,33,33);
  const before=totals(w);
  Ducts.step(w,buildings,grid);
  assert.deepEqual(totals(w),before);
  assert.equal(Gas.volume(w.gas[target]),100);
  assert.equal(out.sent,1);
  assert.equal([pump,other].filter(b=>b.active).length,1);
  assert.equal((pump.sent??0)+(other.sent??0),1);
  near(pump.fuel+other.fuel,240-tick);
  assert.equal(grid.power,2);
  const full=w.gas.slice();
  Ducts.step(w,buildings,grid);
  assert.deepEqual(w.gas,full);
  assert(buildings.every(b=>!b.active));
  near(pump.fuel+other.fuel,240-tick);
});
test('two open rooms share the same oxygen supply evenly even at maximum throughput',()=>{
 const s=fixture('oxygen',[100,0,0]);
 branch(s,'oxygen',true);
 for(let n=0;n<6;n++)step(s);
 assert.equal(s.buildings[1].sent,36);
 assert.equal(s.buildings.at(-1).sent,36)
});
test('only a sky-exposed surface port can exhaust into the open atmosphere',()=>{
 const s=fixture('carbon',[44,30,26]),{w,buildings,grid}=s;
 const out=buildings[1];
 w.surface[out.x]=out.y+2;
 w.gas[target]=Gas.pack(100,0,0);
 idle(s);
 for(let y=out.y-1;y>=0;y--)w.tiles[at(out.x,y)]=0;
 Ducts.step(w,buildings,grid);
 assert(out.outdoors&&out.active);
 assert.equal(out.releasedcarbon,12);
 assert.equal(out.sent,12);
 assert.deepEqual(mix(w,target),[100,0,0]);
 assert.deepEqual(mix(w,source),[44,18,26]);
 w.tiles[at(out.x,out.y-1)]=9;
 idle(s);
 assert.equal(out.outdoors,false)
});

test('every filter mode isolates its component and preserves the other ten on reload',()=>{
  const gases=['oxygen','carbon','methane','hydrogen','chlorine','natural','steam','polluted','nitrogen','sulfide','ammonia'];
  assert.deepEqual(Array.from(Ducts.species),gases);
  const sourceMix=[8,11,10,9,7,9,11,10,8,9,8];
  for(const [k,mode] of gases.entries()){
    const s=fixture(mode,sourceMix),{w,buildings}=s;
    branch(s,'rest');
    assert(Ducts.allowed('gasfilter',mode)&&Ducts.allowed('gasout',mode));
    assert(Ducts.valid(w,buildings));
    assert.equal(step(s),12);
    const [pump,out,filter,other]=buildings;
    assert.deepEqual(amounts(pump.flow),amounts(filter.flow));
    assert.deepEqual(amounts(w.ductFlow[at(6,8)]),amounts(pump.flow));
    assert.deepEqual(amounts(w.ductFlow[at(13,4)]),amounts(other.flow));
    assert.equal(Ducts.color(out.flow),Ducts.colors[k]);
    const restored=copy(s);
    settle(s);settle(restored);
    assert.deepEqual(copy(restored),copy(s));
    assert.deepEqual(amounts(w.gas[target]),sourceMix.map((n,i)=>i===k?n:0),mode);
    assert.deepEqual(amounts(w.gas[second]),sourceMix.map((n,i)=>i===k?0:n),mode);
    assert.equal(Gas.volume(w.gas[source]),0);
    assert.equal(out.sent,sourceMix[k]);
    assert.equal(other.sent,100-sourceMix[k]);
  }
});

test('legacy eight-slot cells accept new gas through a filter and keep old pipe readings',()=>{
  const s=fixture('ammonia',[0,0,0,0,0,0,0,0,11,7,12]),{w}=s;
  const old=[54,3,2,1,3,4,0,0];
  w.gas[target]=old;
  w.ductFlow={[at(6,8)]:old};
  assert.equal(Ducts.color(w.ductFlow[at(6,8)]),'#d4c4ff');
  assert(Ducts.valid(w,s.buildings));
  settle(s);
  assert.deepEqual(amounts(w.gas[target]),[54,3,2,1,3,4,0,0,0,0,12]);
  assert.deepEqual(old,[54,3,2,1,3,4,0,0]);
  assert.deepEqual(amounts(w.gas[source]),[0,0,0,0,0,0,0,0,11,7,0]);
});

test('a high-pressure cell can supply gas but never draws pump power as a destination',()=>{
  const s=fixture('steam',[0,0,0,0,0,0,210,0]),{w,buildings}=s;
  const [pump]=buildings,check=new Set();
  pump.electric=true;
  w.gas[target]=Gas.pack(0,0,0,120,0,0,0,60);
  Ducts.step(w,buildings,{check});
  assert.equal(check.size,0);
  idle(s);
  assert.equal(pump.state,'full');
  assert.equal(Gas.volume(w.gas[source]),210);
  w.gas[target]=Gas.pack(0,0,0,40,0,0,0,59);
  Ducts.step(w,buildings,{check});
  assert(check.has(at(pump.x,pump.y)));
  assert.equal(step(s),1);
  assert.deepEqual(amounts(w.gas[target]),[0,0,0,40,0,0,1,59,0,0,0]);
  branch(s,'steam',true);
  settle(s);
  assert.equal(Gas.volume(w.gas[source]),109);
  assert.equal(Gas.volume(w.gas[third]),100);
  assert.equal(pump.sent,101);
});

test('a dedicated full outlet never spills its gas into the residual line',()=>{
  const s=fixture('chlorine',[0,0,0,0,25,28,39,8]),{w}=s;
  branch(s,'natural');branch(s,'rest',true);
  w.gas[second]=Gas.pack(0,0,0,0,0,0,0,150);
  settle(s);
  assert.deepEqual(amounts(w.gas[target]),[0,0,0,0,25,0,0,0,0,0,0]);
  assert.deepEqual(amounts(w.gas[third]),[0,0,0,0,0,0,39,8,0,0,0]);
  assert.deepEqual(amounts(w.gas[source]),[0,0,0,0,0,28,0,0,0,0,0]);
  w.gas[second]=0;
  settle(s);
  assert.deepEqual(amounts(w.gas[second]),[0,0,0,0,0,28,0,0,0,0,0]);
});

test('outdoor exhaust accounts for every species from a high-pressure source',()=>{
  const sourceMix=[13,16,22,24,27,25,16,18,11,17,21];
  const {w,buildings,grid}=fixture(null,sourceMix),out=buildings[1];
  w.surface[out.x]=out.y+1;
  w.gas[target]=Gas.pack(100,0,0);
  for(let y=0;y<out.y;y++)w.tiles[at(out.x,y)]=0;
  for(let n=0;n<20;n++)Ducts.step(w,buildings,grid);
  assert.equal(out.sent,210);
  assert.deepEqual(Array.from(Ducts.species,k=>out['released'+k]),sourceMix);
  assert.equal(Gas.volume(w.gas[source]),0);
  assert.equal(w.gas[target],100);
  assert(Ducts.valid(w,buildings));
  out.releasedpolluted=-1;
  assert(!Ducts.valid(w,buildings));
});

// Planets have a temperature field and real stored gas. The intake and
// delivery meters now differ by the exact quantity still in the network.
function planet(filter=null,gas=[24]){
 const s=fixture(filter,gas);
 s.w.temp=Array(W*H).fill(2000);
 return s
}
function inventory(s){
 const sums=totals(s.w);
 for(const p of Object.values(s.w.ductContents||{})){
  assert.ok(Gas.volume(p.gas)>0&&Gas.volume(p.gas)<=12);
  for(const [k,n] of amounts(p.gas).entries())sums[k]+=n
 }
 for(const b of s.buildings)Gas.species.forEach((kind,k)=>sums[k]+=b['released'+kind]||0);
 return sums
}
function stroke(s){
 const before=inventory(s);
 Ducts.step(s.w,s.buildings,s.grid);
 assert.deepEqual(inventory(s),before);
 assert.ok(Ducts.valid(s.w,s.buildings));
 return s.buildings[0].active
}

test('one paid stroke advances one segment, dry lines finish delivery, previews and lost power preserve gas',()=>{
 const s=planet(),{w,buildings,grid}=s,[pump,out]=buildings;
 w.temp[source]=1200;
 assert.ok(stroke(s));
 assert.equal(pump.sent,12);
 assert.equal(out.sent,undefined);
 assert.deepEqual(copy(w.ductContents),{[at(5,8)]:{gas:12,t:1200}});
 pump.electric=true;
 const before=copy(s),check=new Set();
 Ducts.step(w,buildings,{check});
 assert.ok(check.has(at(4,8)));
 assert.deepEqual(copy(s),before);
 grid.paid=new Set();
 assert.ok(!stroke(s));
 assert.equal(pump.state,'power');
 assert.equal(pump.fuel,before.buildings[0].fuel);
 assert.deepEqual(copy(w.ductContents),before.w.ductContents);
 grid.paid.add(pump);
 assert.ok(stroke(s));
 assert.equal(pump.sent,24);
 assert.equal(w.gas[source],0);
 assert.equal(w.ductContents[at(6,8)].t,1200);
 const held=copy(w.ductContents);
 for(const stopping of [{closed:true},{overheated:true}]){
  Object.assign(pump,stopping);
  assert.ok(!stroke(s));
  assert.deepEqual(copy(w.ductContents),held);
  delete pump[Object.keys(stopping)[0]]
 }
 w.gas[target]=100;
 assert.ok(!stroke(s));
 assert.deepEqual(copy(w.ductContents),held);
 w.gas[target]=0;
 for(let x=7;x<=15;x++){
  assert.ok(stroke(s));assert.equal(w.ductContents[at(x,8)].gas,12);
  assert.equal(out.sent,undefined)
 }
 assert.ok(stroke(s));assert.equal(out.sent,12);
 assert.equal(w.temp[target],1200);
 assert.ok(stroke(s));assert.equal(out.sent,24);
 assert.equal(Object.keys(w.ductContents).length,0);
 assert.ok(!stroke(s));assert.equal(pump.state,'empty')
});

test('merging neighboring intakes preserves fractional heat in transit and when saved',()=>{
 const s=planet(null,[4]),{w}=s;
 w.gas[at(4,8)]=Gas.pack(6);
 w.temp[source]=2001;
 assert.ok(stroke(s));
 const packet=w.ductContents[at(5,8)];
 assert.equal(Gas.volume(packet.gas),10);
 assert.equal(packet.t,2000.4);
 const saved=copy(s);
 assert.ok(stroke(saved));
 assert.equal(saved.w.ductContents[at(6,8)].t,packet.t)
});

test('reassigning an outlet holds incompatible gas that has already crossed the filter',()=>{
 const s=planet('oxygen',[12]),{w,buildings:[pump,out,filter]}=s;
 for(let n=0;n<6;n++)assert.ok(stroke(s));
 assert.equal(filter.sent,12);
 const held=copy(w.ductContents),fuel=pump.fuel;
 out.mode='carbon';
 assert.ok(!stroke(s));
 assert.equal(pump.state,'nomatch');
 assert.deepEqual(copy(w.ductContents),held);
 assert.equal(pump.fuel,fuel);
 out.mode='oxygen';
 for(let n=0;n<5;n++)assert.ok(stroke(s));
 assert.equal(out.sent,12);
 assert.equal(filter.sent,12);
 assert.equal(w.gas[target],12)
});

test('stopped steam continues to exchange heat, plugs the series path and reopens only when hot enough',()=>{
 const s=planet(null,[0,0,0,0,0,0,12]),{w,buildings:[pump,out]}=s;
 const first=at(5,8);
 w.temp[source]=12000;w.ductKind={[first]:'radiantduct'};
 assert.ok(stroke(s));
 pump.closed=true;
 assert.ok(!stroke(s));
 const fuel=pump.fuel;
 env.LineStore.step(w);
 assert.ok(w.ductContents[first].t<9500);
 assert.ok(w.temp[first]>2000);
 assert.equal(w.ductContents[first].phase,'water');
 pump.closed=false;
 assert.ok(!stroke(s));
 assert.equal(pump.state,'blocked');
 assert.equal(pump.fuel,fuel);
 assert.equal(out.sent,undefined);
 assert.ok(Ducts.valid(copy(w),s.buildings));
 w.temp[first]=16000;
 for(let n=0;n<5&&w.ductContents[first].phase;n++)env.LineStore.step(w);
 assert.equal(w.ductContents[first].phase,undefined);
 assert.ok(stroke(s));assert.equal(Gas.amount(w.ductContents[first+1].gas,6),12)
});

test('live filter branches and saved in-flight parcels conserve all species before and after a restart',()=>{
 const gas=[8,11,10,9,7,9,11,10,8,9,8];
 const s=planet('ammonia',gas),{w,buildings:[pump,out,filter]}=s;
 branch(s,'rest');
 for(let n=0;n<5;n++)assert.ok(stroke(s));
 assert.equal(filter.sent,undefined);
 assert.equal(out.sent,undefined);
 const clone=copy(s);
 for(let n=0;n<40;n++){
  const on=stroke(s);
  assert.equal(stroke(clone),on);
  if(!on)break
 }
 assert.deepEqual(copy(s),copy(clone));
 assert.equal(pump.sent,100);
 assert.equal(filter.sent,100);
 assert.equal(out.sent,8);
 assert.equal(s.buildings[3].sent,92);
 assert.equal(Object.keys(w.ductContents).length,0);
 assert.deepEqual(amounts(w.gas[target]),gas.map((v,k)=>k===10?v:0));
 assert.deepEqual(amounts(w.gas[second]),gas.map((v,k)=>k===10?0:v))
});

test('a blocked dedicated outlet never redirects its species to a residual branch',()=>{
 const s=planet('carbon',[24,12,0,0,0,0,24]),{w}=s;
 branch(s,'steam');branch(s,'rest',true);
 const plug=at(12,4);
 w.ductContents={[plug]:{t:6000,gas:Gas.add(0,6,12),phase:'water'}};
 for(let n=0;n<40;n++)if(!stroke(s))break;
 assert.equal(Gas.amount(w.gas[source],6),24);
 assert.equal(Gas.amount(w.gas[target],1),12);
 assert.equal(Gas.amount(w.gas[third],0),24);
 assert.equal(Gas.amount(w.gas[third],6),0);
 assert.equal(w.gas[second],0);
 assert.equal(w.ductContents[plug].phase,'water')
});

test('a flooded dedicated outlet reserves its gas in transit while other branches keep flowing',()=>{
 const s=planet('oxygen',[3,6,3]),{w,buildings:[pump,out,filter]}=s;
 branch(s,'carbon');branch(s,'rest',true);
 for(let n=0;n<5;n++)assert.ok(stroke(s));
 w.water[second]=5;
 for(let n=0;n<20;n++)if(!stroke(s))break;
 assert.equal(s.buildings[3].state,'flooded');
 assert.equal(pump.state,'flooded');
 assert.equal(w.gas[target],Gas.pack(3));
 assert.equal(w.gas[third],Gas.pack(0,0,3));
 assert.equal(w.gas[second],0);
 assert.equal(w.ductContents[at(9,8)].gas,Gas.pack(0,6));
 assert.equal(filter.sent,6);
 const fuel=pump.fuel;
 assert.ok(!stroke(s));
 assert.equal(pump.fuel,fuel);
 w.water[second]=4;
 for(let n=0;n<20;n++)if(!stroke(s))break;
 assert.equal(w.gas[second],Gas.pack(0,6));
 assert.equal(filter.sent,12);
 assert.equal(out.sent,3);
 assert.equal(Object.keys(w.ductContents).length,0)
});

test('two pumps sharing the first segment cannot move its contents twice in one tick',()=>{
 const s=planet(),{w,buildings}=s;
 const other={kind:'gaspump',x:5,y:9,closed:false,fuel:120};
 buildings.push(other);
 w.gas[at(5,10)]=Gas.pack(0,40);
 assert.ok(stroke(s));
 assert.deepEqual(Object.keys(w.ductContents),[String(at(5,8))]);
 assert.equal(other.fuel,120);
 assert.ok(stroke(s));
 assert.equal(w.ductContents[at(7,8)],undefined);
 assert.equal(other.fuel,120)
});
