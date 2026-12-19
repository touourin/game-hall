// node --test deepwild/tests/founders.cjs
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const {create}=require('../coop-engine.cjs');
const R=vm.runInNewContext(readFileSync(__dirname+'/../residents.js','utf8')+'\nResidents',{floor:Math.floor});
const pick=look=>({type:'pick',look});
const copy=value=>JSON.parse(JSON.stringify(value));

test('the eight-card draft can roll every pioneer, including all four rares',()=>{
 const available=new Set(),rolled=new Set();
 let rare=0;
 for(let seed=1;seed<=5000;seed++){
  const draft=R.draft(seed),cards=draft.offers[0],picks=[null,null,null,null];
  assert.deepEqual(cards,draft.offers[1]);
  assert.deepEqual(copy(cards.slice(0,4)),[0,1,2,3]);
  assert.equal(new Set(cards).size,8);
  for(const n of cards){
   available.add(n);
   if(R.rare(R.pioneer(n)))rare++;
  }
  assert.equal(R.choose(seed,draft,picks,0,{type:'random'}),'');
  for(const n of R.selection(picks,0))rolled.add(n);
 }
 assert.equal(available.size,18);
 assert.deepEqual(rolled,available);
 assert.ok(Math.abs(rare/20000-R.rareRate/100)<.01);
 assert.equal(new Set([...available].map(n=>R.nameOf(R.pioneer(n)))).size,18);
 assert.equal(new Set([...available].map(n=>R.art(R.pioneer(n)))).size,18);
});

test('refresh is per player, retains selected cards, and survives a cold restart',()=>{
 const world=create(4,false);
 const initial=copy(world.snapshot()),first=initial.draft.offers[0];
 const id=first.find(n=>R.rare(R.pioneer(n)));
 assert.equal(id,17);
 assert.ok(world.act(0,{type:'launch'}));
 assert.equal(world.act(0,pick(id)),'');
 assert.ok(world.act(1,pick(id)));
 for(let n=0;n<3;n++){
  assert.equal(world.act(0,{type:'shuffle'}),'');
  const {draft}=copy(world.snapshot());
  assert.equal(draft.rolls[0],n+1);
  assert.ok(draft.offers[0].includes(id));
  assert.deepEqual(draft.offers[1],first);
 }
 const saved=copy(world.snapshot());
 const restored=create(4,false);
 restored.restore(copy(saved));
 assert.ok(restored.act(0,{type:'shuffle'}));
 assert.deepEqual(copy(restored.snapshot()),saved);
 for(const game of [world,restored]){
  assert.equal(game.act(0,{type:'random'}),'');
  assert.equal(game.act(0,{type:'launch'}),'');
  assert.ok(game.act(0,pick(id)));
  assert.equal(game.act(0,{type:'launch'}),'');
  assert.equal(game.act(0,pick(id)),'');
  assert.equal(game.act(1,pick(id)),'');
  assert.equal(game.act(1,{type:'random'}),'');
  assert.equal(game.act(0,{type:'random'}),'');
  assert.equal(game.act(1,{type:'launch'}),'');
  assert.equal(game.summary(),null);
  assert.equal(game.act(0,{type:'launch'}),'');
  const crew=game.snapshot().s.colony.crew;
  assert.deepEqual(copy(crew.map(a=>a.owner)),[0,1,0,1]);
  assert.equal(crew[1].pioneer,id);
  assert.equal(crew[1].trait,'bloom');
  assert.equal(new Set(crew.map(a=>a.x)).size,4);
  assert.ok(R.valid(game.snapshot().s.colony));
 }
 assert.deepEqual(copy(restored.snapshot().picks),copy(world.snapshot().picks));
});

test('rare perks depend on actual work, and do not leak into old procedural looks',()=>{
 const [miner,scholar,builder,farmer]=[14,15,16,17].map(id=>R.pioneer(id));
 assert.equal(R.speed(miner,{kind:'dig'}),1.4);
 assert.equal(R.speed(miner,{kind:'build'}),1);
 assert.equal(R.energy[miner.trait],1.1);
 assert.equal(R.speed(scholar,{kind:'study'}),1.25);
 assert.equal(R.experience(scholar,1)*2,3);
 assert.equal(R.experience(scholar,7),10.5);
 assert.equal(R.harvest({...farmer,gather:3}),5);
 assert.equal(R.speed(builder,{kind:'build',plan:'bed'}),1.3);
 for(const plan of ['wire','heavywire','pipe','duct'])assert.equal(R.speed(builder,{kind:'build',plan}),1.6);
 assert.equal(R.food[farmer.trait],.85);
 for(const look of [1006,1017,1018,2**31-1])assert.equal(R.art(R.offer(1,look)),look);
 for(let look=6;look<18;look++){
  const old=R.offer(123,look);
  assert.equal(R.art(old),look);
  assert.ok(!R.rare(old));
  assert.notEqual(R.nameOf(old),R.nameOf(R.pioneer(look)));
 }
});

test('later waves use unique command IDs and exclude recruited rare residents',()=>{
 const colony={crew:[R.pioneer(17)],nextLook:18},offered=new Set(),personalities=new Set();
 for(let i=0;i<100;i++){
  R.batch(colony,1234);
  assert.ok(R.valid(colony));
  for(const a of colony.candidates){
   assert.equal(a.look,18+offered.size);
   offered.add(a.look);
   if(!R.rare(a))personalities.add(a.trait);
   assert.notEqual(a.pioneer,17);
  }
  for(const a of colony.candidates)if(R.rare(a))colony.crew.push(a);
 }
 assert.equal(colony.crew.length,4);
 assert.equal(personalities.size,10);
});

test('on each planet the automatic bedroom fits four and a fifth can join',()=>{
 for(const seed of [6,7,8]){
  const world=create(seed,false);
  for(const n of [0,1,2,3])assert.equal(world.act(n%2,pick(n)),'');
  for(const seat of [0,1])assert.equal(world.act(seat,{type:'launch'}),'');
  assert.equal(world.act(0,{type:'starter'}),'');
  const {s}=world.snapshot(),beds=()=>s.buildings.filter(o=>o.kind==='bed').length;
  for(let n=0;n<800 && s.colony.orders.length;n++)world.advance(.1);
  assert.equal(beds(),4);
  const recruit={type:'recruit',look:s.colony.candidates[0].look};
  assert.match(world.act(0,recruit),/5 张/);
  const point={x:108,y:39};
  assert.equal(world.act(1,{type:'assign',key:'bed',from:point,to:point}),'');
  for(let n=0;n<200&&beds()<5;n++)world.advance(.1);
  assert.equal(world.act(0,recruit),'');
  assert.equal(s.colony.crew.length,5);
  assert.ok(R.valid(s.colony));
 }
});
