// Run with node tests/room-flood.cjs. No DOM, game loop or save is needed.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const env={};
env.window=env;
vm.createContext(env);
for(const file of ['liquid.js','world.js','rooms.js']){
  vm.runInContext(fs.readFileSync(__dirname+'/../'+file,'utf8'),env,{filename:file});
}
const {Habitat,Geology}=env;
function chamber(w=6,h=5){
  const tiles=Array(w*h).fill(9);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++)tiles[y*w+x]=0;
  return {w,h,tiles,water:Array(w*h).fill(0),surface:Array(w).fill(0)};
}

// One submerged facility matters even if most of the room is dry. Water
// updates may replace the array entirely, as happens in a remote snapshot.
for(const [fixture,kind,bonus] of [
  ['bed','dorm','休息 +60%'],['bench','shop','施工 +30%'],['desk','shop','施工 +30%'],
  ['farm','garden','生长 +50%'],['kitchen','dining','饱食 +25%']
]){
  const w=chamber(),item={kind:fixture,x:3,y:3},i=3*w.w+3;
  w.water[i]=5;
  const [room]=Habitat.scan(w,[item]);
  assert.equal(room.area,12);
  assert.equal(room.kind,kind);
  assert.equal(room.items[0],item);
  assert.equal(room.fill,5);
  assert.equal(room.flooded,true);
  assert.match(room.bonus,/暂停/);
  assert.equal(Habitat.benefit(1,1),null);
  const {name,items}=room;
  w.water=w.water.slice();
  w.water[i]=4;
  Habitat.flood(w);
  assert.equal(Habitat.at(3,3),room);
  assert.equal(room.name,name);
  assert.equal(room.items,items);
  assert.equal(room.fill,4);
  assert.equal(room.flooded,false);
  assert.equal(room.bonus,bonus);
  assert.equal(Habitat.benefit(1.5,1.5),kind);
  w.water[i]=0;
  Habitat.flood(w);
  assert.equal(room.fill,0);
  assert.equal(Habitat.benefit(3,3),kind);
}

// The door still separates the two memberships. A small pool away from
// the bed is harmless, but a half-submerged floor interrupts the bonus.
{
  const w=chamber(11),floor=3*w.w;
  w.tiles[w.w+5]=9;
  w.water[floor+5]=8;
  w.water[floor+1]=8;
  const rooms=Habitat.scan(w,[{kind:'door',x:5,y:3},{kind:'bed',x:4,y:3},{kind:'desk',x:7,y:3}]);
  assert.equal(rooms.length,2);
  const left=Habitat.at(1,3),right=Habitat.at(9,3);
  assert.equal(left.fill,8);
  assert.equal(right.fill,0);
  assert.equal(Habitat.benefit(4,3),'dorm');
  assert.equal(Habitat.benefit(5,2),null);
  assert.equal(Habitat.benefit(-1,3),null);
  w.water[floor+2]=5;
  Habitat.flood(w);
  assert.equal(left.fill,14);
  assert.equal(left.flooded,true);
  assert.equal(Habitat.benefit(4,3),null);
  assert.equal(Habitat.benefit(7,3),'shop');
  assert.equal(Habitat.rooms(),rooms);
}

// An enclosed reservoir has no production benefit. Count water volume,
// including partially filled cells, and exclude walls from its capacity.
{
  const w=chamber(),[pool]=Habitat.scan(w);
  assert.equal(pool.kind,'empty');
  assert.equal(Habitat.benefit(1,1),null);
  for(const depth of [1,4,5,8,10,0]){
    w.water.fill(depth);
    Habitat.flood(w);
    assert.equal(pool.fill,Math.min(100,Math.round(depth*100/8)));
    assert.equal(pool.flooded,depth>=5);
    assert.equal(Habitat.benefit(1,1),null);
  }
}

// Exercise real pumping without rebuilding the membership graph.
{
  const w=chamber(),pump={kind:'pump',x:2,y:3,active:true};
  const buildings=[pump,{kind:'bed',x:3,y:3}];
  w.water[3*w.w+2]=8;
  const [room]=Habitat.scan(w,buildings);
  assert.equal(room.flooded,false);
  w.water=w.tiles.map(id=>id?0:8);
  Habitat.flood(w);
  assert.equal(room.fill,100);
  assert.equal(Habitat.benefit(3,3),null);
  for(let i=0;i<30;i++){
    Geology.step(w,buildings);
    Habitat.flood(w);
    assert.equal(room.fill,Math.round(w.water.reduce((a,b)=>a+b,0)*100/96));
  }
  assert.equal(room.fill,0);
  assert.equal(Habitat.benefit(3,3),'dorm');
  assert.equal(Habitat.at(3,3),room);
}
console.log('Room flood checks passed: fixtures, snapshot updates, doors, reservoir volume and pump recovery.');
