// Thermal fixtures run at the same six power / atmosphere ticks per second
// as a settlement. No renderer or timer is needed.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const scope={};scope.window=scope;
const modules=['liquid','gas','thermal','heat','ducts','plumbing','power','world','expedition'];
const {Thermal,Gas,Liquid,Geology,Power,Expedition}=vm.runInNewContext(
 modules.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n')+
 '\n;({Thermal,Gas,Liquid,Geology,Power,Expedition})',scope);
const W=15,H=11,idx=(x,y=5)=>y*W+x,center=idx(7);
const copy=x=>JSON.parse(JSON.stringify(x));
function box(t=22){
 const w={w:W,h:H,tiles:Array(W*H).fill(2),gas:Array(W*H).fill(0),
  water:Array(W*H).fill(0),surface:Array(W).fill(0)};
 Thermal.init(w);w.temp.fill(t*100);return w
}
function air(w,i,v=100){w.tiles[i]=0;w.gas[i]=v}
function liquid(w,i,k='water',n=8){
 air(w,i,0);Liquid.set(w,i,k,n)
}
function advance(w,seconds,buildings=[],actors=[]){
 for(let n=0;n<seconds*6;n++){
  Power.step(w,buildings);
  Gas.step(w,buildings,actors);
  Thermal.step(w,buildings,actors)
 }
 assert(Thermal.valid(w,buildings)&&Liquid.valid(w)&&w.gas.every(Gas.valid))
}
const volume=w=>12*(w.water.reduce((n,v)=>n+v,0)+Object.values(w.ice||{}).reduce((n,v)=>n+v,0))+
 w.gas.reduce((n,v)=>n+Gas.amount(v,6),0);

test('heat crosses natural rock and reaches air without crossing the map seam',()=>{
 const w=box();liquid(w,center-1,'lava');air(w,center+1);
 liquid(w,idx(14,1),'lava');
 advance(w,10);
 assert(Thermal.at(w,center)>Thermal.at(w,center+1));
 assert(Thermal.at(w,center+1)>30);
 assert.equal(Thermal.at(w,idx(0,2)),22);
 assert(Thermal.at(w,center-1)<820&&Thermal.at(w,center-1)>750,'magma loses heat to the rock');
 assert.equal(w.tiles[center],2)
});

test('lava behind rock boils a cold tank without touching the water',()=>{
 const w=box();
 for(let y=1;y<=9;y++)liquid(w,idx(5,y),'lava');
 liquid(w,center);air(w,center-W,0);
 const initial=volume(w);
 advance(w,20);
 assert(Thermal.at(w,center)>40);
 assert.equal(w.water[center],8);
 advance(w,40);
 assert.equal(w.tiles[center-1],2);
 assert.equal(w.water[center],0);
 assert.equal(Gas.amount(w.gas[center-W],6)+Gas.amount(w.gas[center],6),96);
 assert.equal(volume(w),initial)
});

test('direct contact produces hot steam and leaves a hot basalt block',()=>{
 const w=box();
 liquid(w,center,'lava',1);liquid(w,center+1);air(w,center-W,100);
 advance(w,1);
 assert.equal(w.tiles[center],6);
 assert.equal(w.water[center+1],7);
 assert.equal(Gas.amount(w.gas[center-W],6),12);
 assert(Thermal.at(w,center)>Thermal.at(w,center-W));
 assert(Thermal.at(w,center-W)>100)
});

test('the same hot reservoir drives far less heat through an insulated partition',()=>{
 function run(insulated){
  const w=box();
  for(let y=1;y<=9;y++){
   liquid(w,idx(4,y),'lava');
   w.tiles[idx(5,y)]=9;
   if(insulated)(w.insulation??={})[idx(5,y)]=1;
   for(let x=6;x<=11;x++)air(w,idx(x,y))
  }
  advance(w,20);
  return Thermal.at(w,idx(6))
 }
 const plain=run(false),insulated=run(true);
 assert(plain>52&&insulated<25);
 assert(plain-insulated>50)
});

test('boiling and condensation conserve water; saturation cannot destroy it',()=>{
 const w=box(112);
 liquid(w,center);air(w,center-W,0);
 advance(w,1);
 assert.equal(w.water[center],7);
 assert.equal(Gas.amount(w.gas[center-W],6),12);
 assert.equal(volume(w),96);
 w.temp.fill(2000);
 advance(w,1);
 assert.equal(Gas.amount(w.gas[center-W],6),0);
 assert.equal(volume(w),96);
 assert.equal(w.water[center]+w.water[center-W],8);
 const tank=box(108);liquid(tank,center);
 tank.gas[center]=Gas.pack(235);
 advance(tank,3);
 assert.equal(tank.water[center],8);
 assert.equal(Gas.volume(tank.gas[center]),235);
 const brine=box(101);liquid(brine,center,'brine');
 advance(brine,1);assert.equal(brine.water[center],8);
 brine.temp.fill(10400);advance(brine,1);
 assert.equal(Liquid.amount(brine,center,'brine'),7);
 assert.equal(volume(brine),96)
});

test('ice stores the original quantity, thaws and does not entomb occupants or utilities',()=>{
 for(const n of [1,4,8]){
  const w=box(-7);liquid(w,center,'water',n);
  advance(w,1);
  assert.equal(w.tiles[center],11);
  assert.equal(w.ice[center],n);
  assert.equal(w.water[center],0);
  assert.equal(volume(w),n*12);
  const resumed=copy(w);resumed.temp.fill(800);
  advance(resumed,1);
  assert.equal(resumed.tiles[center],0);
  assert.equal(resumed.water[center],n);
  assert.equal(resumed.ice[center],undefined)
 }
 for(const guard of ['actor','building','wire','pipe','duct']){
  const w=box(-7);liquid(w,center);
  if(guard==='wire')w.wires={[center]:1};
  if(guard==='pipe')w.pipes={[center]:0};
  if(guard==='duct')w.ducts={[center]:0};
  advance(w,2,guard==='building'?[{kind:'bed',x:7,y:5}]:[],guard==='actor'?[{x:7,y:4}]:[]);
  assert.equal(w.tiles[center],0);
  assert.equal(w.water[center],8)
 }
});

test('hot fluids carry energy to a cold tank and mix by quantity',()=>{
 const w=box(10);liquid(w,center);liquid(w,center+1,'water',6);
 w.temp[center]=9000;
 Liquid.transfer(w,center,center+1,2,'water');
 assert.equal(Thermal.at(w,center+1),30);
 assert.equal(Thermal.at(w,center),90);
 air(w,idx(1),Gas.pack(100));air(w,idx(2),0);
 w.temp[idx(1)]=8000;
 Gas.step(w);
 assert.equal(Thermal.at(w,idx(2)),80)
});

function exhaust(w,devices){
 // Through a player-built partition and into a separate air pocket.
 const x=devices[1].x;
 devices.push({kind:'radiator',x:12,y:5});
 for(let y=4;y<=6;y++)for(let j=11;j<=13;j++)air(w,idx(j,y));
 w.heatPipes={};
 for(let j=x;j<=12;j++){
  const i=idx(j);
  if(w.tiles[i])w.tiles[i]=9;
  w.heatPipes[i]=1
 }
}

test('powered cooling is local, does not cross a barrier and stops on loss of power',()=>{
 const w=box(40),devices=[{kind:'battery',x:6,y:5,charge:100},{kind:'cooler',x:7,y:5,target:22}];
 for(let y=3;y<=7;y++)for(let x=5;x<=9;x++)air(w,idx(x,y));
 air(w,idx(11));
 exhaust(w,devices);
 w.wires={[idx(6)]:1,[idx(7)]:1};
 Power.init(w,devices);
 advance(w,5,devices);
 assert.equal(Thermal.at(w,center),22);
 assert(Thermal.at(w,center+1)<23&&Thermal.at(w,idx(11))>39);
 assert.equal(devices[0].charge,85);
 delete w.wires[center];
 advance(w,10,devices);
 assert(!devices[1].active);
 assert.equal(devices[0].charge,85);
 assert(Thermal.at(w,center)>25)
});

test('subzero setting makes a frozen pool, and stored heat is identical after restart',()=>{
 const w=box(5),devices=[{kind:'battery',x:6,y:5,charge:100},{kind:'cooler',x:7,y:5,target:-10}];
 for(let y=4;y<=6;y++)for(let x=5;x<=9;x++)air(w,idx(x,y));
 liquid(w,idx(9,6),'water',7);
 exhaust(w,devices);
 w.wires={[idx(6)]:1,[idx(7)]:1};
 Power.init(w,devices);advance(w,2,devices);
 const replay=copy(w),devices2=copy(devices);
 advance(w,8,devices);advance(replay,8,devices2);
 assert.equal(w.tiles[idx(9,6)],11);
 assert.equal(w.ice[idx(9,6)],7);
 assert.deepEqual(copy(w),copy(replay));
 assert.deepEqual(copy(devices),copy(devices2))
});

test('old worlds acquire temperatures once, corrupt ice and wall records fail validation',()=>{
 const w=box();delete w.temp;delete w.heatTick;
 assert(Thermal.valid(w));Thermal.init(w);
 w.temp[center]=3170;Thermal.init(w);
 assert.equal(Thermal.at(w,center),31.7);
 for(const edit of [{temp:[2]},{temp:w.temp.map(()=>Infinity)},{heatTick:-1},
   {ice:{[center]:2}},{insulation:{[center]:1}},{insulation:[]}]){
  assert(!Thermal.valid({...w,...edit}))
 }
 w.tiles[center]=11;
 assert(!Thermal.valid(w));
 w.ice={[center]:8};
 assert(Thermal.valid(w));
 assert(!Thermal.valid(w,[{kind:'cooler',target:400}]))
});

test('landing stays usable beside a natural lava lens and frost freezes distant water',()=>{
 for(const [seed,id] of [[61,0],[8976,1],[60382,2]]){
  const w=Expedition.make(seed,id);
  for(let n=0;n<720;n++){
   Geology.step(w);Gas.step(w);Thermal.step(w);
   if(n%6===5)assert(!Thermal.unsafe(w,39*w.w+114),'temperature at the starting position')
  }
  if(id===2)assert(Object.keys(w.ice||{}).length>0);
  assert(Thermal.valid(w))
 }
});
