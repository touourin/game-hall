'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {create}=require('../coop-engine.cjs');
const context={};
context.window=context;
for(const file of ['liquid','gas','thermal','world','paths']){
 vm.runInNewContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),context,{filename:file+'.js'})
}
const {Liquid,Gas,Geology,CrewPaths}=context;
const W=12,H=14,I=7*W+5;
const copy=x=>JSON.parse(JSON.stringify(x));
const cell=i=>({x:i%W,y:Math.floor(i/W)});
function box(){
 return {w:W,h:H,tiles:Array(W*H).fill(2),water:Array(W*H).fill(0),gas:Array(W*H).fill(0),
  landing:{x:1,y:1},surface:Array(W).fill(0)}
}
function fill(w,i,k,n=8){
 w.tiles[i]=0;Liquid.set(w,i,k,n)
}
function gas(w,i,v){
 w.tiles[i]=0;w.gas[i]=v
}
function totals(w){
 return Array.from(Liquid.keys,k=>w.water.reduce((sum,_,i)=>sum+Liquid.amount(w,i,k),0))
}
function check(w){
 assert(Liquid.valid(w));
 assert(w.water.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=8&&(!n||!w.tiles[i])));
 assert(w.gas.every(Gas.valid))
}
function second(w,buildings=[],actors=[]){
 for(let n=0;n<6;n++)Gas.step(w,buildings,actors);
 check(w)
}

test('freshwater saves need no conversion, and invalid contents are rejected',()=>{
 const w=box();
 w.tiles[I]=0;w.water[I]=8;
 assert.equal(Liquid.kind(w,I),'water');
 assert.equal(Liquid.amount(w,I,'water'),8);
 assert(Liquid.valid(w));
 for(const liquid of [null,[],{[I]:0},{[I]:-1},{[I]:0x100000000},{[I]:0x90000000},{[I]:0.5},{[I]:0x4113},{[I+1]:1},{'01':2}]){
  assert(!Liquid.valid({...w,liquid}))
 }
 for(const k of Liquid.keys){
  fill(w,I,k);
  assert.equal(Liquid.amount(copy(w),I,k),8);
  assert.equal(Liquid.kind(w,I),k);
  assert(Liquid.valid(w));
 }
});

test('falling, stratification, wall displacement and resuming preserve the original five quantities',()=>{
 const w=box();
 for(let n=0;n<5;n++)fill(w,I-W*n,['oil','water','sewage','brine','lava'][n]);
 const original=totals(w);
 for(let n=0;n<40;n++){Geology.step(w);check(w)}
 assert.deepEqual(totals(w),original);
 assert.deepEqual([0,1,2,3,4].map(n=>Liquid.kind(w,I-W*n)),['lava','brine','sewage','water','oil']);
 const before=copy(w);
 assert(!Geology.displace(w,5,7,true));
 assert.deepEqual(copy(w),before);
 w.tiles[I+1]=0;
 assert(Geology.displace(w,5,7,true));
 w.tiles[I]=9;
 assert.equal(Liquid.amount(w,I+1,'lava'),8);
 const resumed=copy(w);
 for(let n=0;n<48;n++){Geology.step(w);Geology.step(resumed);check(w)}
 assert.deepEqual(copy(w),copy(resumed));
 assert.deepEqual(totals(w),original)
});

test('two identical mixed cells continue to separate by density',()=>{
 const w=box();
 for(const i of [I,I-W]){
  fill(w,i,'water',4);fill(w,I+1,'oil',4);
  Liquid.transfer(w,I+1,i,4)
 }
 w.tiles[I+1]=2;
 for(let n=0;n<6;n++)Geology.step(w);
 assert.equal(Liquid.amount(w,I-W,'oil'),8);
 assert.equal(Liquid.amount(w,I,'water'),8);
 check(w)
});

test('a breach drains a mixed reservoir under pressure without transmuting its contents',()=>{
 const w=box();
 for(let y=3;y<=10;y++)for(let x=1;x<11;x++){
  const i=y*W+x;
  if(x===5)continue;
  if(x<5&&y>=6)fill(w,i,Liquid.keys[y-6]);
  else w.tiles[i]=0
 }
 const before=totals(w);
 for(let n=0;n<30;n++)Geology.step(w);
 assert(!w.water[10*W+6]);
 w.tiles[10*W+5]=0;
 for(let n=0;n<120;n++){
  Geology.step(w);check(w);
  assert.deepEqual(totals(w),before)
 }
 assert(w.water[10*W+8]&&w.water[10*W+3])
});

test('rising liquids compress the air above a pool and never vent through a seal',()=>{
 const w=box();
 gas(w,I,Gas.pack(70,30));gas(w,I-W,Gas.pack(90));
 fill(w,I,'water',6);
 Gas.step(w);
 assert.equal(w.gas[I],0);
 assert.equal(Gas.volume(w.gas[I-W]),190);
 assert.equal(Gas.amount(w.gas[I-W],1),30);
 assert.equal(Gas.hazard(w,I-W),'pressure');
 gas(w,I,Gas.pack(100));
 Gas.step(w);
 assert.equal(Gas.volume(w.gas[I-W]),Gas.limit);
 assert.equal(Gas.volume(w.gas[I]),50,'excess gas remains trapped');
 gas(w,I+2,0);
 Gas.step(w);
 assert.equal(Gas.volume(w.gas[I+2]),0);
 gas(w,I+1,0);
 second(w);
 assert.equal(w.gas[I],0);
 assert.equal(w.gas.reduce((n,v)=>n+Gas.volume(v),0),290)
});

test('sewage pollutes exposed oxygen, chlorine disinfects water, rock blocks both',()=>{
 const w=box();
 fill(w,I,'sewage');
 gas(w,I-W,Gas.pack(100));
 gas(w,I+2,Gas.pack(0,0,0,0,60));
 second(w);
 assert.equal(Gas.amount(w.gas[I-W],7),4);
 assert.equal(Gas.amount(w.gas[I-W],0),96);
 assert.equal(Gas.amount(w.gas[I+2],4),60);
 assert.equal(Liquid.amount(w,I,'sewage'),8);
 w.gas[I-W]=Gas.pack(0,0,0,0,16);
 for(let n=0;n<8;n++)second(w);
 assert.equal(Liquid.amount(w,I,'water'),8);
 assert.equal(w.gas[I-W],0)
});

test('steam distills brine, a cold pool recovers the same quantity as freshwater',()=>{
 const w=box();
 fill(w,I,'brine');gas(w,I-W,Gas.pack(0,0,0,0,0,0,36));
 second(w);
 assert.equal(Liquid.amount(w,I,'brine'),7);
 assert.equal(Gas.amount(w.gas[I-W],6),48);
 fill(w,I,'water',6);
 second(w);
 assert.equal(Liquid.amount(w,I,'water'),7);
 assert.equal(Gas.amount(w.gas[I-W],6),36);
 fill(w,I,'oil',8);
 second(w);
 assert.equal(Gas.amount(w.gas[I-W],6),36,'oil is not a cold water surface')
});

test('oil fires require oxygen and nearby heat, make exhaust, and leave sealed tanks intact',()=>{
 const flame={...cell(I-W),kind:'torch',active:true};
 const w=box();
 fill(w,I,'oil');gas(w,I-W,0);
 second(w,[flame]);
 assert.equal(w.water[I],8);
 w.gas[I-W]=Gas.pack(100);
 second(w,[{...flame,active:false}]);
 assert.equal(w.water[I],8);
 second(w,[flame]);
 assert.equal(w.water[I],7);
 assert.equal(Gas.amount(w.gas[I-W],0),92);
 assert.equal(Gas.amount(w.gas[I-W],1),8);
 assert.equal(Gas.amount(w.gas[I-W],6),8);
 assert(w.blasts.length);
 fill(w,I+1,'lava');
 second(w);
 assert.equal(w.water[I],6);
 const isolated=box();
 fill(isolated,I,'oil');gas(isolated,I-2*W,Gas.pack(100));
 second(isolated,[{...flame,y:5}]);
 assert.equal(isolated.water[I],8)
});

test('magma vents steam, hardens only in free space and cannot ignite gas through rock',()=>{
 for(const protect of ['none','pipe','actor','machine','wire','duct']){
  const w=box();
  fill(w,I,'lava',1);fill(w,I+1,'water');
  gas(w,I-W,0);
  gas(w,I-2,Gas.pack(60,0,40));
  if(protect==='wire')w.wires={[I]:1};
  if(protect==='pipe')w.pipes={[I]:0};
  if(protect==='duct')w.ducts={[I]:0};
  const buildings=protect==='machine'?[{...cell(I),kind:'pump'}]:[];
  const actors=protect==='actor'?[cell(I-W)]:[];
  second(w,buildings,actors);
  assert.equal(w.water[I+1],7);
  assert.equal(Gas.amount(w.gas[I-W],6),12);
  assert.equal(w.tiles[I],protect==='none'?6:0);
  assert.equal(w.gas[I-2],Gas.pack(60,0,40));
  assert(!w.blasts?.length)
 }
 const w=box();fill(w,I,'lava');gas(w,I-W,Gas.pack(60,0,40));
 second(w);assert(w.blasts.length)
});

test('oil is consumed next to the generator only with enough oxygen and room for energy',()=>{
 const w=box(),b={...cell(I),kind:'gasgen'},grid={power:0,limit:4};
 gas(w,I,Gas.pack(3));fill(w,I+1,'oil');
 Gas.machinery(w,b,grid);
 assert.equal(grid.power,0);assert.equal(w.water[I+1],8);
 gas(w,I,Gas.pack(90));
 for(let n=0;n<8;n++)Gas.machinery(w,b,grid);
 assert.equal(grid.power,4);assert.equal(b.fuelKind,'oil');
 assert.equal(w.water[I+1],7);
 assert.equal(Gas.amount(w.gas[I],1),6);
 assert.equal(Gas.amount(w.gas[I],0),84)
});

test('workers avoid molten tiles even with good oxygen at head height',()=>{
 const w=box();
 gas(w,I-W,Gas.pack(100));fill(w,I,'lava',1);
 assert(!CrewPaths.standable(w,[],5,7,{safe:true}));
 fill(w,I,'water',1);
 assert(CrewPaths.standable(w,[],5,7,{safe:true}))
});

test('liquid chemistry, gas exchange and energy resume exactly after a co-op restart',()=>{
 const world=create(4293,false);
 for(let look=0;look<4;look++)assert.equal(world.act(look%2,{type:'pick',look}),'');
 for(let seat=0;seat<2;seat++)assert.equal(world.act(seat,{type:'launch'}),'');
 const {s}=world.snapshot(),w=s.w;
 const pool=107+39*w.w;
 fill(w,pool,'oil',4);
 s.buildings.push({x:108,y:39,kind:'gasgen',active:true,fuel:null});
 world.advance(.36);
 assert.equal(s.buildings.at(-1).fuelKind,'oil');
 const resumed=create(4293,false);
 resumed.restore(copy(world.snapshot(true)));
 for(let n=0;n<30;n++){world.advance(.1);resumed.advance(.1)}
 const state=game=>{
  const {s}=game.snapshot(true);
  check(s.w);
  return copy([s.w.water,s.w.liquid,s.w.tiles,s.w.gas,s.w.blasts,s.colony.crew,s.buildings,s.p])
 };
 assert.deepEqual(state(world),state(resumed))
});
