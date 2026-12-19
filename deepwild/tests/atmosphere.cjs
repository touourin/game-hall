// Exercise closed gas cells before involving the terrain or a server.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {create}=require('../coop-engine.cjs');
const context={};
context.window=context;
vm.runInNewContext(fs.readFileSync(__dirname+'/../gas.js','utf8'),context);
const {Gas}=context;
const copy=v=>JSON.parse(JSON.stringify(v));
const W=10,H=12,at=(x,y)=>y*W+x;
const index=at(4,5);
function box(){
 return {w:W,h:H,surface:Array(W).fill(0),tiles:Array(W*H).fill(2),
  water:Array(W*H).fill(0),gas:Array(W*H).fill(0)}
}
function fill(w,i,v){w.tiles[i]=0;w.gas[i]=v}
function totals(w){
 return Gas.species.map((_,k)=>w.gas.reduce((n,v)=>n+Gas.amount(v,k),0))
}
function advance(w,n,buildings=[]){
 for(let i=0;i<n;i++){
  Gas.step(w,buildings);
  assert(w.gas.every(Gas.valid),'invalid partial amount or pressure')
 }
}

test('legacy cells, eleven-component mixtures and compressed pockets survive JSON',()=>{
 for(const parts of [[0,0,0],[53,31,16],[1,2,3,4,5,6,7,8],[0,0,0,0,240,0,0,0],[190,0,0],[1,2,3,4,5,6,7,8,9,10,11]]){
  const packed=Gas.pack(...parts),v=copy(packed);
  if(parts.length===3&&parts[0]<=100)assert.equal(v,parts[0]+128*parts[1]+16384*parts[2]);
  assert(Gas.valid(v));
  for(let k=0;k<Gas.species.length;k++)assert.equal(Gas.amount(v,k),parts[k]||0);
  const sum=Gas.combine(v,Gas.pack(1));
  assert.equal(Gas.volume(sum),Gas.volume(v)+1);
  assert.deepEqual(copy(packed),v);
 }
 for(const invalid of [-1,null,[10,20],[1,2,3,4,5,-1,0,0],Gas.pack(241),Gas.pack(0,0,0,1.2),
   Array(9).fill(1),Array(10).fill(1),[1,2,3,4,5,6,7,8,9,10,-1],Array(11).fill(22)])
  assert(!Gas.valid(invalid));
});

test('eight-slot saves gain new components lazily and remain immutable during displacement',()=>{
 const old=Object.freeze([70,0,0,15,0,0,0,0]),w=box();
 assert(Gas.valid(old));
 assert.equal(Gas.volume(old),85);
 for(const k of [8,9,10])assert.equal(Gas.amount(old,k),0);
 assert.deepEqual(copy(Gas.add(old,10,12)),[...old,0,0,12]);
 assert.deepEqual(copy(Gas.combine(old,Gas.add(0,9,8))),[...old,0,8,0]);
 fill(w,index,old);fill(w,index+1,Gas.add(0,8,80));
 const start=totals(w);
 advance(w,3);
 w.water[index]=8;advance(w,1);
 assert.equal(w.gas[index],0);
 assert.deepEqual(totals(w),start);
 assert.equal(old.length,8)
});

test('an excavated vacuum takes air, compressed gas rushes in and seals stop it',()=>{
 for(const barrier of ['wall','water']){
  const w=box();
  fill(w,index,Gas.pack(0,0,0,210));
  fill(w,index+1,0);fill(w,index+2,0);
  if(barrier==='wall')w.tiles[index+1]=9;
  else w.water[index+1]=6;
  advance(w,10);
  assert.equal(Gas.volume(w.gas[index]),210);
  assert.equal(Gas.kind(w,index+2),'vacuum');
  assert.equal(Gas.hazard(w,index),'pressure');
  w.tiles[index+1]=w.water[index+1]=0;
  advance(w,1);
  assert.ok(Gas.volume(w.gas[index+1])>=50);
  advance(w,25);
  assert.equal(totals(w)[3],210);
  assert.ok(Math.abs(Gas.volume(w.gas[index+2])-70)<=1);
 }
 const w=box();
 fill(w,index,Gas.pack(100));fill(w,index+1,0);advance(w,1);
 assert.equal(w.gas[index],50);assert.equal(w.gas[index+1],50);
});

test('a roof above the surface prevents outdoor oxygen from replacing a sealed atmosphere',()=>{
 const w=box();
 w.surface.fill(8);
 for(let y=0;y<4;y++)fill(w,at(4,y),0);
 fill(w,index,Gas.pack(0,0,0,0,95));
 advance(w,4);
 assert.equal(Gas.hazard(w,index),'chlorine');
 assert.equal(Gas.amount(w.gas[index],4),95);
 fill(w,index-W,0);
 advance(w,2);
 assert.equal(w.gas[index],100);
});

test('eleven species mix and stratify without losing a unit in closed nonreacting rooms',()=>{
 // Keep chlorine/pollution and ammonia/carbon dioxide apart.
 for(const order of [[4,1,0,6,5,2,3],[1,7,0,6,5,2,3],[4,9,0,8,6,5,10,2,3]]){
  const w=box();
  for(let row=0;row<order.length;row++)for(let x=1;x<=8;x++)
   fill(w,at(x,row+2),Gas.add(0,order[row],x%2?150:50));
  const initial=totals(w);
  advance(w,180);
  assert.deepEqual(totals(w),initial);
  const y=k=>w.gas.reduce((sum,v,i)=>sum+Math.floor(i/W)*Gas.amount(v,k),0)/initial[k];
  assert(y(3)<y(0));
  if(initial[1]){
   assert(y(0)<y(1));
   assert(y(2)<y(1)&&y(5)<y(1)&&y(6)<y(1));
   if(initial[4])assert(y(4)>y(1))
  }else{
   assert(y(10)<y(8)&&y(8)<y(0));
   assert(y(9)>y(0)&&y(9)<y(4))
  }
 }
});

test('nitrogen suppresses ignition and dilutes oxygen without becoming breathable itself',()=>{
 const w=box();
 fill(w,index,Gas.add(0,8,100));
 advance(w,12);
 assert.equal(Gas.kind(w,index),'nitrogen');
 assert.equal(Gas.read(w,index).n2,100);
 assert.equal(Gas.read(w,index).o2,0);
 assert(!Gas.breathable(w,index));
 w.gas[index]=Gas.add(28,8,72);
 assert(Gas.breathable(w,index));
 w.gas[index]=Gas.add(w.gas[index],8,1);
 assert(!Gas.breathable(w,index));
 const fuel=Gas.pack(26,0,24),diluted=Gas.add(fuel,8,50);
 assert(Gas.flammable(fuel));assert(!Gas.flammable(diluted));
 w.gas[index]=diluted;Gas.igniteAt(w,index);
 assert(!w.blasts);assert.deepEqual(copy(w.gas[index]),copy(diluted))
});

test('sulfide and ammonia trigger separate toxic alarms and can be scrubbed without free oxygen',()=>{
 const w=box(),scrubber={kind:'scrubber',x:4,y:5,active:true};
 for(const [k,threshold,name] of [[9,4,'sulfide'],[10,8,'ammonia']]){
  fill(w,index,Gas.add(80,k,threshold-1));
  assert(Gas.breathable(w,index));assert.equal(Gas.hazard(w,index),'');
  w.gas[index]=Gas.add(w.gas[index],k,1);
  assert(!Gas.breathable(w,index));assert.equal(Gas.hazard(w,index),name);
  assert.equal(Gas.kind(w,index),name);
  assert(Gas.describe(w,index).includes(Gas.types[name].name));
  advance(w,2,[scrubber]);
  assert.equal(Gas.read(w,index).n2,k===10?threshold:0);
  assert.equal(Gas.amount(w.gas[index],k),0);assert.equal(Gas.amount(w.gas[index],0),80);
  assert(Gas.breathable(w,index))
 }
});

test('ammonia binds local CO2 and a sulfide flame gives off polluted exhaust',()=>{
 const w=box();
 fill(w,index,Gas.add(Gas.pack(0,10),10,16));
 advance(w,6);
 assert.equal(Gas.read(w,index).nh3,14);assert.equal(Gas.read(w,index).co2,8);
 w.gas[index]=Gas.add(64,9,16);
 assert.equal(Gas.read(w,index).h2s,16);assert(Gas.flammable(w.gas[index]));
 Gas.igniteAt(w,index);
 assert.equal(w.blasts.length,1);assert(Gas.valid(w.gas[index]));
 const gas=Gas.read(w,index);
 assert.equal(gas.h2s,0);assert(gas.steam>0&&gas.polluted>0&&gas.o2<64)
});

test('a gas tick can dissolve a new gas in a freshwater-only save',()=>{
 const world={};
 world.window=world;
 for(const file of ['gas','liquid'])vm.runInNewContext(fs.readFileSync(__dirname+'/../'+file+'.js','utf8'),world);
 for(const [k,product] of [[9,'acid'],[10,'sewage']]){
  const w=box(),pool=index+1;
  fill(w,index,Gas.add(80,k,12));fill(w,pool,0);w.water[pool]=8;
  for(let t=0;t<5;t++)world.Gas.step(w);
  assert.equal(w.liquid,undefined);
  world.Gas.step(w);
  assert.equal(world.Liquid.amount(w,pool,product),1);
  assert.equal(world.Liquid.amount(w,pool,'water'),7);
  assert.equal(Gas.amount(w.gas[index],k),8);
  assert.equal(Gas.amount(w.gas[index],0),k===9?76:80)
 }
});

test('polluted air can be breathed, causes illness and can be disinfected or scrubbed',()=>{
 const w=box(),actor={};
 fill(w,index,Gas.pack(0,0,0,0,0,0,0,80));
 assert(Gas.breathable(w,index));
 for(let t=0;t<6;t++)Gas.exposure(actor,Gas.hazard(w,index),1,true);
 assert(actor.sick);
 for(const risk of ['chlorine','steam','pressure','']){
  Gas.exposure(actor,risk,20,false,true);
  assert.equal(actor.exposure,6,'illness cannot heal without fresh air')
 }
 Gas.exhale(w,index,1);
 assert.equal(Gas.amount(w.gas[index],7),79);
 assert.equal(Gas.amount(w.gas[index],1),1);
 w.gas[index]=Gas.add(w.gas[index],4,60);
 assert(!Gas.breathable(w,index));
 assert.equal(Gas.hazard(w,index),'chlorine');
 advance(w,30);
 assert.equal(Gas.amount(w.gas[index],7),0);
 assert.equal(Gas.amount(w.gas[index],0),79);
 assert.equal(Gas.hazard(w,index),'chlorine','excess chlorine stays hazardous');
 advance(w,5,[{kind:'scrubber',active:true,x:4,y:5}]);
 assert(Gas.breathable(w,index));
 Gas.exposure(actor,'',4,true,true);
 assert(!actor.sick);
});

test('steam condenses against water, never through a solid wall',()=>{
 const w=box();fill(w,index,Gas.pack(0,0,0,0,0,0,84));
 fill(w,index+2,0);w.water[index+2]=8;
 assert.equal(Gas.hazard(w,index),'steam');
 advance(w,18);assert.equal(Gas.volume(w.gas[index]),84);
 fill(w,index+1,0);w.water[index+1]=8;
 advance(w,18);
 assert.equal(w.water[index],3);
 assert.equal(Gas.amount(w.gas[index],6),48);
});

test('fuel and oxygen require a nearby exposed flame, walls protect adjoining rooms',()=>{
 const flame={kind:'torch',active:true,x:4,y:5};
 for(const k of [2,3,5]){
  const w=box();fill(w,index,Gas.add(0,k,40));
  advance(w,2,[flame]);assert(!w.blasts);
  w.gas[index]=Gas.add(w.gas[index],0,60);
  fill(w,index+2,w.gas[index]);
  advance(w,3,[{...flame,kind:'lamp'}]);assert(!w.blasts);
  advance(w,1,[flame]);
  assert.equal(w.blasts.length,1);
  assert(Gas.amount(w.gas[index],k)<40);
  assert(Gas.amount(w.gas[index],6)>0);
  assert.equal(Gas.amount(w.gas[index+2],k),40);
  assert.equal(Gas.amount(w.gas[index],1)>0,k!==3);
  advance(w,6);assert.equal(w.blasts.length,0);
 }
});

test('alternative fuels and steam supply power only under load; exhaust and condensate stay local',()=>{
 for(const k of [2,3,5,6]){
  const w=box(),machine={kind:'gasgen',x:4,y:5},grid={power:0,limit:3};
  fill(w,index,Gas.add(k===6?0:20,k,40));
  for(let n=0;n<3;n++)Gas.machinery(w,machine,grid);
  assert.equal(grid.power,3);assert.equal(machine.fuelKind,Gas.species[k]);
  if(k===6)assert.equal(w.water[index],1);
  else{
   assert.equal(Gas.amount(w.gas[index],k),k===5?38:37);
   assert.equal(Gas.amount(w.gas[index],k===3?6:1),k===5?2:3)
  }
  const before=copy(w.gas[index]);
  Gas.machinery(w,machine,grid);
  assert.deepEqual(copy(w.gas[index]),before);assert(!machine.active);
 }
});

test('a live reaction resumes identically after a co-op worker restart',()=>{
 const world=create(4284,false);
 for(let look=0;look<4;look++)assert.equal(world.act(look%2,{type:'pick',look}),'');
 for(const seat of [0,1])assert.equal(world.act(seat,{type:'launch'}),'');
 const {s}=world.snapshot(),w=s.w;
 const i=w.w*39+107;
 w.gas[i]=Gas.pack(70,0,0,0,0,100);
 s.buildings.push({x:107,y:39,kind:'torch',active:true,fuel:null});
 world.advance(.2);
 assert.ok(w.blasts?.length);
 const next=create(4284,false);
 next.restore(copy(world.snapshot(true)));
 for(let step=0;step<18;step++){
  world.advance(.1);next.advance(.1)
 }
 const gasState=game=>{
  const {s}=game.snapshot(true);
  return copy([s.w.gas,s.w.water,s.w.gasTick,s.w.blasts,s.colony.crew,s.p])
 };
 assert.deepEqual(gasState(next),gasState(world));
});
