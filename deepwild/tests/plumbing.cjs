// node tests/plumbing.cjs
'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');

const worldScript = name => fs.readFileSync(__dirname + '/../' + name + '.js', 'utf8');
const sandbox = {};
sandbox.window = sandbox;
vm.runInNewContext(worldScript('liquid'), sandbox, {filename:'liquid.js'});
const P = vm.runInNewContext(worldScript('plumbing') + '\n;Plumbing', sandbox, {filename:'plumbing.js'});
for(const name of ['gas','thermal','heat','ducts'])vm.runInNewContext(worldScript(name),sandbox,{filename:name+'.js'});
const Power = vm.runInNewContext(worldScript('power') + '\n;Power', sandbox, {filename:'power.js'});
vm.runInNewContext(worldScript('world'), sandbox, {filename:'world.js'});
const {Geology,Liquid} = sandbox.window;
const W = 18, H = 14, at = (x,y) => y*W+x, tick = 1/6;
const source = at(3,11), target = at(13,3);
const total = w => w.water.reduce((a,b) => a+b, 0);
const copy = o => JSON.parse(JSON.stringify(o));
const near = (actual, expected) => assert.ok(Math.abs(actual-expected)<1e-8, actual+' != '+expected);

// A lower spring, a horizontal run and a riser to an upper cistern. Lay pipe
// explicitly so the flow tests don't depend on the route planning algorithm.
function fixture() {
  const tiles = Array(W*H).fill(7), water = Array(W*H).fill(0), pipes = {};
  for(let y=2;y<H-1;y++)for(let x=1;x<W-1;x++)tiles[at(x,y)]=0;
  water[source]=8;
  for(let x=4;x<=13;x++)pipes[at(x,10)]=0;
  for(let y=4;y<10;y++)pipes[at(13,y)]=0;
  const w={w:W,h:H,tiles,water,pipes,pipeStock:3,landing:{x:5,y:3},gas:Array(W*H).fill(0)};
  const buildings=[{kind:'pump',x:3,y:10,fuel:2},{kind:'outlet',x:13,y:3}];
  return {w,buildings,grid:{power:2}};
}

function step({w,buildings,grid}) {
  const before=total(w);
  P.step(w,buildings,grid);
  assert.equal(total(w),before,'water lost or created');
  assert(w.water.every(v=>Number.isInteger(v)&&v>=0&&v<=8),'invalid water level');
}

function idle(s,reason) {
  const before=copy(s);
  step(s);
  assert.deepEqual(s.w.water,before.w.water,'idle pump moved water');
  assert.equal(s.grid.power,before.grid.power,'idle pump drained grid');
  assert.equal(s.buildings[0].state,reason);
  for(const [i,b] of s.buildings.entries()){
    assert.equal(b.active,false,'idle network still active');
    assert.equal(b.fuel,before.buildings[i].fuel);
    assert.equal(b.sent,before.buildings[i].sent);
  }
  assert(Object.values(s.w.pipes).every(dir=>dir===0),'stale flow after shutdown');
}

test('pump moves one unit uphill per tick and stops when dry',()=>{
  const s=fixture(),[pump,out]=s.buildings;
  for(let n=1;n<=8;n++){
    step(s);
    assert.equal(s.w.water[source],8-n);
    assert.equal(s.w.water[target],n);
    assert.equal(pump.sent,n);assert.equal(out.sent,n);
    assert(pump.active&&out.active);
    assert.equal(pump.state,'flow');assert.equal(out.state,'flow');
    near(pump.fuel,2-n*tick);assert.equal(s.grid.power,2);
    for(let x=4;x<13;x++)assert.equal(s.w.pipes[at(x,10)],1);
    for(let y=4;y<=10;y++)assert.equal(s.w.pipes[at(13,y)],-W);
  }
  s.w.water[target]=0;
  idle(s,'empty');
  s.w.water[source]=1;
  step(s);
  assert.equal(s.w.water[target],1);
});

test('no outlet, broken elbow, repaired line and rock obstructing an existing pipe',()=>{
  const s=fixture(),out=s.buildings.pop();
  idle(s,'unlinked');
  s.buildings.push(out);
  step(s);
  const elbow=at(13,10);
  delete s.w.pipes[elbow];
  assert.equal(P.has(s.w,13,10),false);
  idle(s,'unlinked'); // the two diagonal neighbours must not connect
  s.w.pipes[elbow]=0;
  assert.equal(P.has(s.w,13,10),true);
  step(s);
  assert.equal(s.w.water[target],2);
  s.w.tiles[at(8,10)]=9;
  idle(s,'unlinked');
  assert.equal(P.valid(s.w),false);
});

test('intake respects walls, five-cell reach and nearby outlet exclusion',()=>{
  const s=fixture();
  s.w.water[source]=0;
  s.w.water[at(3,8)]=4;
  for(let x=1;x<W-1;x++)s.w.tiles[at(x,9)]=2;
  s.w.tiles[at(13,9)]=0; // allow the pipe to pass far beyond suction range
  idle(s,'empty');
  s.w.tiles[at(3,9)]=0;
  step(s);
  assert.equal(s.w.water[at(3,8)],3);
  s.w.water[at(3,8)]=0;
  s.w.water[at(9,10)]=4;
  idle(s,'empty');
  s.w.water[at(8,10)]=1;
  step(s);
  assert.equal(s.w.water[at(8,10)],0);
  s.buildings.push({kind:'outlet',x:2,y:10});
  s.w.water[at(2,10)]=3;
  idle(s,'empty');
});

test('full outlet and manual pause debit neither energy nor water',()=>{
  const s=fixture(),[pump,out]=s.buildings;
  s.w.water[target]=7;
  step(s);
  assert.equal(s.w.water[target],8);
  idle(s,'full');assert.equal(out.state,'full');
  pump.fuel=0;
  idle(s,'full');
  s.w.water[target]=3;
  pump.closed=true;
  idle(s,'paused');
  pump.closed=false;
  step(s);
  assert.equal(s.w.water[target],4);
  near(s.grid.power,2-tick);
});

test('coal first, partial tick paid from grid, insufficient power is atomic',()=>{
  const s=fixture(),pump=s.buildings[0];
  pump.fuel=1.5*tick;s.grid.power=1.5*tick;
  step(s);
  near(pump.fuel,.5*tick);near(s.grid.power,1.5*tick);
  step(s);
  assert.equal(pump.fuel,0);near(s.grid.power,tick);
  step(s);
  near(s.grid.power,0);assert.equal(pump.sent,3);
  idle(s,'power');
  pump.fuel=.25*tick;s.grid.power=.5*tick;
  idle(s,'power');
  s.grid.power=.75*tick;
  step(s);
  near(s.grid.power,0);assert.equal(pump.fuel,0);assert.equal(pump.sent,4);
});

test('multiple outputs alternate, skip full endpoints and resume identically after JSON save',()=>{
  const s=fixture(),other=at(3,3);
  s.buildings.push({kind:'outlet',x:3,y:3});
  for(let y=4;y<10;y++)s.w.pipes[at(3,y)]=0;
  step(s);
  const restored=copy(s);
  assert(P.valid(restored.w));
  assert.equal(restored.w.pipeStock,3);
  for(let n=0;n<3;n++){
    step(s);step(restored);
    assert.deepEqual(restored,s);
  }
  assert.equal(s.w.water[target],2);
  assert.equal(s.w.water[other],2);
  s.w.water[target]=8;
  step(s);step(s);
  assert.equal(s.w.water[other],4);
  assert.equal(s.buildings[1].state,'full');
  assert.equal(s.buildings[1].active,false);
  assert.equal(s.w.pipes[at(4,10)],0);
  s.w.water[other]=8;
  idle(s,'full');
});

test('two pumps competing for the last free unit only charge one pump',()=>{
  const s=fixture();
  const second={kind:'pump',x:13,y:11,fuel:1};
  s.buildings.push(second);
  s.w.water[at(13,11)]=6;
  s.w.water[target]=7;
  step(s);
  assert.equal(s.w.water[target],8);
  assert.equal(second.state,'full');
  assert.equal(second.fuel,1);
  assert.equal(s.w.water[at(13,11)],6);
  near(s.buildings[0].fuel,2-tick);
});

test('all nine liquid filters select a single component from a full eight-part mixture',()=>{
  for(const key of Liquid.keys){
    const s=fixture(),{w,buildings:[pump,out]}=s;
    pump.mode=out.mode=key;
    Liquid.set(w,source,'water',0);
    const batch=[key,...Liquid.keys.filter(k=>k!==key)].slice(0,8);
    for(const k of batch){
      const i=at(2,11);
      Liquid.set(w,i,k,1);
      assert.equal(Liquid.transfer(w,i,source,1,k),1);
    }
    step(s);
    for(const k of Liquid.keys){
      assert.equal(Liquid.amount(w,source,k),Number(batch.includes(k)&&k!==key));
      assert.equal(Liquid.amount(w,target,k),Number(k===key));
    }
    assert.equal(pump.liquid,key);assert.equal(out.liquid,key);
    assert(Object.keys(w.pipes).every(i=>w.pipeFlow[i]===key));
    assert(P.valid(w,s.buildings)&&Liquid.valid(w));
    idle(s,'nomatch');
    assert.equal(Object.keys(w.pipeFlow).length,0);
  }
});

test('dedicated outlets reserve their liquid even while full, others keep flowing',()=>{
  const s=fixture(),{w,buildings:[pump,out]}=s,other=at(3,3);
  s.buildings.push({kind:'outlet',x:3,y:3,mode:'auto'});
  for(let y=4;y<10;y++)w.pipes[at(3,y)]=0;
  out.mode='oil';
  Liquid.set(w,source,'oil',4);
  Liquid.set(w,at(1,10),'brine',3);
  Liquid.set(w,target,'oil',7);
  step(s);
  assert.equal(Liquid.amount(w,target,'oil'),8);
  for(let n=1;n<=3;n++){
    step(s);
    assert.equal(Liquid.amount(w,other,'brine'),n);
    assert.equal(Liquid.amount(w,other,'oil'),0);
    assert.equal(Liquid.amount(w,source,'oil'),3);
  }
  idle(s,'full');
  assert.equal(pump.sent,4);
  out.mode='water';step(s);
  assert.equal(Liquid.amount(w,other,'oil'),1);
  assert.equal(Liquid.amount(w,other,'brine'),3);
  assert.equal(Liquid.amount(w,target,'oil'),8);
});

test('a mismatched outlet is idle and a matching one works after reload',()=>{
  const s=fixture(),{w,buildings:[pump,out]}=s;
  Liquid.set(w,source,'sewage',7);
  out.mode='brine';
  idle(s,'unmatched');
  pump.mode=out.mode='sewage';
  step(s);
  const restored=copy(s);
  assert(P.valid(restored.w,restored.buildings));
  for(let i=0;i<6;i++){
    step(s);step(restored);
    assert.deepEqual(copy(restored),copy(s));
  }
  assert.equal(Liquid.amount(w,target,'sewage'),7);
  assert.equal(Liquid.amount(w,target,'water'),0);
  assert.equal(w.liquid[source],undefined);
});

test('the breaker sees only a deliverable liquid and its preview never pumps',()=>{
  const {w,buildings}=fixture(),[pump,out]=buildings;
  const battery={kind:'battery',x:3,y:9,charge:2};
  buildings.push(battery);
  w.wires={[at(3,9)]:1,[at(3,10)]:1};
  Liquid.set(w,source,'oil',4);
  out.mode='sewage';
  Power.step(w,buildings);
  assert.equal(Power.inspect(w,buildings,3,10).load,0);
  assert.equal(battery.charge,2);
  out.mode='oil';
  Power.init(w,buildings);
  assert.equal(Power.inspect(w,buildings,3,10).load,2);
  assert.equal(w.water[target],0);
  assert.equal(Liquid.amount(w,source,'oil'),4);
  assert.equal(battery.charge,2);
  Power.step(w,buildings);
  near(battery.charge,2-2*tick);
  assert.equal(Liquid.amount(w,target,'oil'),1);
  assert.equal(pump.fuel,2);
  assert.equal(pump.sent,1);
});

test('save validation accepts legacy pumps and checks modes, delivery, counters and paths',()=>{
  const s=fixture(),{w,buildings}=s;
  assert(P.valid(w,buildings));
  step(s);
  assert(P.valid(w,buildings));
  for(const field of [{mode:'steam'},{mode:['water']},{mode:null},{liquid:'auto'},
    {turnoil:-1},{sent:1.3},{closed:0},{fuel:-1},{x:0}]){
    assert(!P.valid(w,[{...buildings[0],...field},buildings[1]]));
  }
  for(const pipeFlow of [null,[],{[at(4,10)]:'steam'},{[target]:'oil'}]){
    assert(!P.valid({...w,pipeFlow},buildings));
  }
});

test('old saves work and invalid directions, stock, bounds or solid cells are rejected',()=>{
  const {w}=fixture();
  assert(P.valid(w));
  for(const bad of [null,[],{[at(2,2)]:W+1},{[at(0,3)]:0},{[at(3,1)]:0},{[W*H]:1},{bad:1}]){
    assert.equal(P.valid({...w,pipes:bad}),false);
  }
  for(const stock of [-1,.5,'8'])assert.equal(P.valid({...w,pipeStock:stock}),false);
  delete w.pipes;delete w.pipeStock;
  assert(P.valid(w));
  assert.equal(P.has(w,4,10),false);
});

test('preview follows visible open cells around rock and fog, never crosses sealed columns',()=>{
  const {w}=fixture(),seen=Array(W*H).fill(1),a={x:3,y:7},b={x:13,y:7};
  const preview=()=>Array.from(P.path(w,seen,a,b));
  assert.equal(preview().length,11);
  w.tiles[at(7,7)]=2;
  seen[at(9,7)]=0;seen[at(7,6)]=0;
  const detour=preview();
  assert.equal(detour.length,13);assert.deepEqual(detour,preview());
  assert.equal(detour[0],at(a.x,a.y));assert.equal(detour.at(-1),at(b.x,b.y));
  for(const [n,i] of detour.entries()){
    assert(seen[i]&&!w.tiles[i]);
    if(n){
      const prev=detour[n-1];
      assert.equal(Math.abs(i%W-prev%W)+Math.abs(Math.floor(i/W)-Math.floor(prev/W)),1);
    }
  }
  seen[at(b.x,b.y)]=0;assert.deepEqual(preview(),[]);
  seen[at(b.x,b.y)]=1;
  for(let y=2;y<H-1;y++)seen[at(8,y)]=0;
  assert.deepEqual(preview(),[]);
  seen.fill(1);
  for(let y=2;y<H-1;y++)w.tiles[at(8,y)]=9;
  assert.deepEqual(preview(),[]);
});

test('planet physics followed by pipe flow conserves water across active frames',()=>{
  const s=fixture();
  // Enclose both cells so normal gravity cannot move the water.
  for(const [x,y] of [[2,11],[4,11],[3,12],[12,3],[14,3],[13,4]])s.w.tiles[at(x,y)]=2;
  // Turn into the outlet from above instead of through its floor.
  for(let y=2;y<=9;y++)s.w.pipes[at(11,y)]=0;
  for(let y=4;y<=10;y++)delete s.w.pipes[at(13,y)];
  delete s.w.pipes[at(12,10)];
  s.w.pipes[at(12,2)]=s.w.pipes[at(13,2)]=0;
  assert(P.valid(s.w));
  for(let n=1;n<=6;n++){
    Geology.step(s.w,s.buildings);
    assert.equal(total(s.w),8,'legacy drain erased stored water at frame '+n);
    step(s);
    assert.equal(s.w.water[source],8-n);
    assert.equal(s.w.water[target],n);
    assert.equal(s.w.pipes[at(13,2)],W);
    assert.equal(s.buildings[0].sent,n);
  }
});

test('both seats can configure a live pipeline and resume its exact flow after restart',()=>{
  const {create}=require('../coop-engine.cjs'),seed=285,world=create(seed,false);
  for(let look=0;look<4;look++)assert.equal(world.act(look%2,{type:'pick',look}),'');
  for(const seat of [0,1])assert.equal(world.act(seat,{type:'launch'}),'');
  const {s}=world.snapshot(),{w}=s;
  const cell=(x,y)=>y*w.w+x,src=cell(108,39),dst=cell(116,39);
  // Two closed basins connected by an overhead pipe.
  for(const i of [src,dst])w.tiles[i-1]=w.tiles[i+1]=2;
  Liquid.set(w,src,'brine',8);
  w.pipes={};
  for(let x=108;x<=116;x++)w.pipes[cell(x,38)]=0;
  s.buildings.push({kind:'pump',x:108,y:39,fuel:12},{kind:'outlet',x:116,y:39});
  const command=(x,value)=>({type:'liquidmode',x,y:39,value,planet:w.planet});
  assert.equal(world.act(0,command(108,'brine')),'');
  assert.equal(world.act(1,command(116,'brine')),'');
  assert(world.act(1,command(116,'steam')));
  assert(world.act(0,command(109,'oil')));
  assert(world.act(0,{...command(108,'water'),planet:2}));
  world.advance(.2);
  assert.equal(Liquid.amount(w,dst,'brine'),0);
  assert.equal(w.pipeContents[cell(108,38)].key,'brine');
  const resumed=create(seed,false);
  resumed.restore(copy(world.snapshot(true)));
  for(let i=0;i<20;i++){
    world.advance(.1);resumed.advance(.1);
  }
  const data=sim=>{
    const {s}=sim.snapshot(true),{w}=s;
    assert(P.valid(w,s.buildings)&&Liquid.valid(w));
    return copy([s.buildings,w.water,w.liquid,w.pipes,w.pipeFlow,w.pipeContents]);
  };
  assert(Liquid.amount(w,dst,'brine')>1);
  assert.deepEqual(data(resumed),data(world));
});
