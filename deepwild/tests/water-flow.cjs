// Run with node tests/water-flow.cjs. No engine, gas sources or pipe network.
'use strict';
const assert=require('node:assert/strict');
global.window={};
require('../liquid.js');
require('../world.js');
const {step,displace}=window.Geology;

function rock(w=16,h=14) {
  return {w,h,tiles:Array(w*h).fill(2),water:Array(w*h).fill(0),
    landing:{x:1,y:1},surface:Array(w).fill(0),phase:0};
}
const cell=(q,x,y)=>y*q.w+x;
function chamber(q,x1,y1,x2,y2,amount=0) {
  for (let y=y1; y<=y2; ++y) for (let x=x1; x<=x2; ++x) {
    const i=cell(q,x,y);
    q.tiles[i]=0;
    q.water[i]=amount;
  }
}
const volume=q=>q.water.reduce((a,b)=>a+b,0);
function check(q,total) {
  assert.equal(q.water.length,q.w*q.h);
  assert.equal(volume(q),total,'water must be conserved');
  assert(q.water.every((v,i)=>Number.isInteger(v) && v>=0 && v<=8 && (!v || !q.tiles[i])),
    'water must be in open tiles and within capacity');
}
function advance(q,ticks,buildings=[]) {
  const total=volume(q);
  for (let i=0; i<ticks; ++i) {
    step(q,buildings);
    check(q,total);
  }
}
function depth(q,x) {
  let sum=0;
  for (let y=0; y<q.h; ++y) sum+=q.water[cell(q,x,y)];
  return sum;
}

// Side breach through a stone wall. Water must actually reach the room,
// rise to several tiles deep and stop moving at the common surface.
{
  const q=rock();
  chamber(q,1,2,5,9,8);
  chamber(q,7,2,14,9);
  for (let y=2; y<=9; ++y) q.tiles[cell(q,6,y)]=9;
  const initial=q.water.slice();
  advance(q,12);
  assert.deepEqual(q.water,initial);
  chamber(q,6,9,6,9);
  advance(q,3);
  assert(q.water[cell(q,7,9)]>=6,'a submerged breach must rush into the room');
  assert.equal(depth(q,14),0,'the flood front must take time to cross the floor');
  const saved=JSON.parse(JSON.stringify(q));
  advance(q,60);
  advance(saved,60);
  assert.deepEqual(q,saved,'flow must resume identically after reload');
  for (let x=1; x<=14; ++x) assert.equal(depth(q,x),x===6 ? 8 : 24);
  const settled=q.water.slice();
  advance(q,20);
  assert.deepEqual(q.water,settled);
}

// Two narrow shafts joined by a fully submerged horizontal passage.
// A local downward-only rule would leave one arm tall and the other dry.
{
  const q=rock();
  chamber(q,2,2,2,11,8);
  chamber(q,3,11,8,11,8);
  chamber(q,9,2,9,11);
  q.water[cell(q,2,2)]=5;
  advance(q,36);
  assert(Math.abs(depth(q,2)-depth(q,9))<=1);
  assert(q.water[cell(q,9,7)]>0,'pressure must lift water up the far shaft');
  for (let x=3; x<=8; ++x) assert.equal(depth(q,x),8);
}

// Breaking a floor empties the ledge without instant vertical teleportation.
// The final unsplittable eighth must also find the lower outlet.
{
  const q=rock();
  chamber(q,1,2,14,4,8);
  chamber(q,1,6,14,12);
  advance(q,5);
  assert.equal(q.water[cell(q,9,5)],0);
  chamber(q,9,5,9,5);
  advance(q,1);
  assert(q.water[cell(q,9,5)]>0);
  assert.equal(q.water[cell(q,9,6)],0);
  advance(q,160);
  assert(q.water.slice(0,9*q.w).every(v=>!v),'no puddles left above the outlet');
  for (let x=1; x<=14; ++x) assert.equal(depth(q,x),24);
  q.water[cell(q,1,4)]=1;
  advance(q,32);
  assert(q.water.slice(0,9*q.w).every(v=>!v));
  assert.equal(volume(q),337);
}

// A raised opening must not siphon the lower half of the source reservoir.
{
  const q=rock();
  chamber(q,1,2,5,9,8);
  chamber(q,7,2,14,12);
  chamber(q,6,5,6,5);
  advance(q,140);
  for (let x=1; x<=5; ++x) assert.equal(depth(q,x),32);
  assert.equal(depth(q,6),0);
}

// A wall preview is pure. A successful commit distributes its contents
// through full neighbours into two pockets, without writing the wall itself.
{
  const q=rock();
  chamber(q,2,7,8,7,8);
  q.water[cell(q,2,7)]=5;
  q.water[cell(q,8,7)]=3;
  const before=JSON.parse(JSON.stringify(q));
  assert.equal(displace(q,5,7),true);
  assert.deepEqual(q,before);
  assert.equal(displace(q,5,7,true),true);
  assert.equal(q.tiles[cell(q,5,7)],0);
  assert.equal(q.water[cell(q,5,7)],0);
  check(q,volume(before));
  q.tiles[cell(q,5,7)]=9;
  chamber(q,9,7,14,7);
  const wet=q.water.slice();
  assert.equal(displace(q,3,7),false,'capacity beyond a wall is unreachable');
  assert.equal(displace(q,3,7,true),false);
  assert.deepEqual(q.water,wet);
  assert.equal(displace(q,5,7),false);
  assert.equal(displace(q,12,7),true);
  assert.equal(displace(q,-1,7),false);
  advance(q,30);
  assert.equal(depth(q,4),8);
  assert(depth(q,8)<8);
}

// Neither flow nor placement may wrap the end of a row. Partial capacity
// is insufficient and must not leave half a displacement on failure.
{
  const q=rock(6,6);
  chamber(q,4,2,5,2,8);
  chamber(q,0,3,1,3);
  q.water[cell(q,4,2)]=1;
  const before=q.water.slice();
  assert.equal(displace(q,5,2,true),false);
  assert.deepEqual(q.water,before);
  advance(q,20);
  assert.equal(depth(q,0)+depth(q,1),0);
}

// The original valley pump is a sink. Planet pumps must instead leave
// removal to the separate network, including when built on a wet cell.
{
  const q=rock();
  chamber(q,3,4,3,4,8);
  const pump={kind:'pump',active:true,x:3,y:4};
  advance(q,8,[pump]);
  assert.equal(volume(q),8);
  delete q.landing;
  step(q,[pump]);
  assert.equal(volume(q),0);
}
console.log('Planet flooding, pressure, runoff, wall placement, save/load and legacy pump OK');
