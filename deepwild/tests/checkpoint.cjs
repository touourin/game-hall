// node --test deepwild/tests/checkpoint.cjs
'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const {spawnSync} = require('node:child_process');
const {gzipSync, gunzipSync} = require('node:zlib');
const {create} = require('../coop-engine.cjs');

const seed = 900012;
const pick = look => ({type:'pick', look});
const launch = {type:'launch'};
function land(world, ids=[0,1,2,3]) {
  ids.forEach((n,i)=>assert.equal(world.act(i%2,pick(n)), ''));
  for(const seat of [0,1]) assert.equal(world.act(seat,launch), '');
}
const speed = value => ({type:'speed', value});
const mark = (key,x,y,u=x,v=y) => ({type:'assign',key,from:{x,y},to:{x:u,y:v}});
const tunnel = w => w.springSide === -1 ? mark('dig',101,38,102,39) : mark('dig',121,38,122,39);
const pack = data => gzipSync(JSON.stringify(data)).toString('base64');
const encode = world => pack(world.snapshot(true));
const decode = frame => JSON.parse(gunzipSync(Buffer.from(frame.packet, 'base64')));
const copy = world => JSON.parse(JSON.stringify(world.snapshot(true)));
function coldStart(packet, actions = []) {
  // One isolated process per load. Exercise the hall's cache-miss handshake.
  const request = {id:'new-session', seed, hard:false, tick:1, actions};
  const input = [request, {...request, packet}].map(row => JSON.stringify(row)+'\n').join('');
  const run = spawnSync(process.execPath, [require.resolve('../worker.cjs')], {
    input, encoding:'utf8', maxBuffer:4*1024*1024,
  });
  assert.equal(run.status, 0, run.stderr);
  const [miss, frame] = run.stdout.trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(miss, {restore:true});
  assert.deepEqual(frame.errors, ['', ''], run.stderr);
  return frame;
}
function advance(world, count) {
  for (let step = 0; step < count; step++) world.advance(.1);
}

test('the hall and worker show the same reserved card in an old draft and wait for reconnect', () => {
  const sent = [];
  const browser = {
    page:'title', panel:'', floor:Math.floor, location:{protocol:'https:'},
    DeepwildHall:{duo:true, submit:action=>sent.push(action)},
    Expedition:{worlds:[{},{},{}]}, openPanel(){}, button:()=>'', $:()=>null,
  };
  browser.window = browser;
  const files = ['residents','people-ui','coop'].map(name=>readFileSync(__dirname+'/../'+name+'.js','utf8'));
  const client = vm.runInNewContext(files.join('\n;\n')+'\nCoop', browser);
  // In an old room player one selected 5. A fresh draw for seed 4 does not offer 5.
  const old = {seed:4, hard:false, picks:[5,null]};
  const frame = {roomCode:'TEST', seat:0, tick:1, online:[true,false]};
  client.fromHall(frame,old);
  const buttons = client.panelBody().match(/<button[^>]+data-op="(?:pick|draft)-[^"]+"[^>]*>/g);
  assert.ok(buttons.length && buttons.every(button=>button.includes('disabled')));
  client.submit({type:'shuffle'});
  assert.equal(sent.length, 0);
  client.fromHall({...frame, online:[true,true]},old);
  const cards = [...client.panelBody().matchAll(/data-op="pick-(\d+)"/g)].map(match=>Number(match[1]));
  const world = create(old.seed,old.hard);
  world.restore(old);
  assert.deepEqual(cards, Array.from(world.snapshot().draft.offers[0]));
  assert.ok(cards.includes(5));
  client.submit(pick(5));
  assert.deepEqual(sent, [pick(5)]);
  assert.equal(world.act(0,sent[0]), '');
  assert.deepEqual(Array.from(world.snapshot().picks), [null,null,null,null]);
});

test('partial selection has no save summary, then four founders land after both confirmations', () => {
  const world = create(seed, false);
  assert.equal(world.act(0, pick(2)), '');
  const partial = coldStart(encode(world));
  assert.equal(partial.summary, null);
  const waiting = coldStart(partial.packet, [[1,pick(1)], [0,pick(0)], [1,pick(3)], [0,launch]]);
  assert.equal(waiting.summary, null);
  assert.deepEqual(decode(waiting).draft.ready, [true,false]);
  const landed = coldStart(waiting.packet, [[1,launch], [0,speed(0)]]);
  assert.deepEqual(landed.summary, {day:1, planet:0, crew:4});
  const data = decode(landed);
  assert.deepEqual(data.s.colony.crew.map(a => [a.owner,a.look]), [[0,2],[1,1],[0,0],[1,3]]);
  assert.equal(data.s.elapsed, 0);
  assert.throws(() => create(seed + 1, false).restore(data), /Checkpoint/);
  assert.throws(() => create(seed, true).restore(data), /Checkpoint/);
});

test('paused work, routes, assignments and parallel scheduling survive a worker restart', () => {
  const world = create(seed, false);
  land(world, [0,2,1,3]);
  world.act(1,{type:'priority', id:0, key:'dig', value:5});
  world.act(0,tunnel(world.snapshot().s.w));
  world.act(1,mark('dig',115,40,116,40));
  advance(world,6);
  world.act(1,speed(0));
  const original = copy(world);
  assert.ok(original.active.some(r => r.order >= 0 && r.path.length > 1));
  assert.ok(original.active.some(r => r.order >= 0 && r.progress > 0));
  const paused = coldStart(encode(world));
  assert.deepEqual(decode(paused), original);
  const loaded = create(seed, false);
  loaded.restore(decode(paused));
  const snapshot = loaded.snapshot(true);
  for (const r of snapshot.active) assert.equal(r.job, snapshot.s.colony.orders[r.order]);
  for (const simulation of [world,loaded]) {
    simulation.act(1,speed(2));
    advance(simulation,60);
  }
  assert.ok(loaded.snapshot().s.inv.copper >= 6);
  assert.equal(loaded.snapshot().s.colony.orders.length, 0);
  assert.deepEqual(copy(loaded), copy(world));
});

test('a legacy checkpoint keeps new recruits, priorities and the next arrival date', () => {
  const world = create(seed, false);
  // Before two founders per seat, a settled world had two interleaved picks.
  const prior = create(seed, false);
  land(prior);
  const checkpoint = copy(prior);
  checkpoint.picks.length=checkpoint.active.length=checkpoint.s.colony.crew.length=2;
  for (const resident of checkpoint.s.colony.crew) delete resident.pioneer;
  world.restore(checkpoint);
  const {s} = world.snapshot();
  Object.assign(s.inv, {wood:90, stone:90, food:90});
  assert.equal(world.act(0,mark('bed',106,39,108,39)), '');
  advance(world,250);
  const look = s.colony.candidates[1].look;
  assert.equal(world.act(1,{type:'recruit',look}), '');
  assert.equal(world.act(0,{type:'priority',id:2,key:'dig',value:5}), '');
  advance(world,1800);
  world.act(1,speed(0));
  const legacy = copy(world);
  delete legacy.scheduler;
  delete legacy.notices;
  assert.ok(legacy.s.colony.nextRecruit > legacy.s.elapsed);
  const result = coldStart(pack(legacy));
  assert.deepEqual(result.summary, {day:2, planet:0, crew:3});
  assert.deepEqual(decode(result).s.colony, legacy.s.colony);
});

test('working grid, water, gas, stored planets and travel survive separate cooperative sessions', () => {
  const world = create(seed, false);
  land(world, [1,0,2,3]);
  // Supply raw materials only. Residents do the mining, building and pedalling.
  const {s} = world.snapshot();
  Object.assign(s.inv, {copper:90,wood:90,stone:90,coal:40,food:40});
  function finish(...orders) {
    for (const order of orders) assert.equal(world.act(0, order), '');
    for (let i=0; i<600 && s.colony.orders.length; i++) world.advance(.1);
    assert.equal(s.colony.orders.length, 0);
    advance(world,4);
  }
  finish(tunnel(s.w), mark('bench',108,39));
  finish(mark('mill',110,39), mark('battery',116,39), mark('lamp',115,39),
    mark('wire',110,39,116,39), mark('pipe',109,38,115,38), mark('duct',109,38,115,38));
  advance(world,100);
  assert.ok(s.w.gas.some(Boolean) && s.w.water.some(Boolean) && s.w.springReached);
  assert.ok(s.buildings.find(b => b.kind === 'battery').charge > 0);
  assert.ok(Object.values(s.w.circuits).some(c => c.draw > 0));
  assert.ok(s.w.ducts && s.w.pipes && s.w.wires);
  world.act(0,speed(0));
  const paused = coldStart(encode(world));
  assert.deepEqual(decode(paused), copy(world));
  const trip = coldStart(paused.packet, [[1,{type:'travel',id:1}]]);
  assert.deepEqual(trip.summary, {day:1,planet:1,crew:4});
  assert.deepEqual(decode(trip).s.outposts[0].w, decode(paused).s.w);
  const back = coldStart(trip.packet, [[0,{type:'travel',id:0}], [1,speed(1)]]);
  assert.equal(back.summary.planet, 0);
  const recovered = decode(back).s;
  assert.ok(recovered.elapsed > s.elapsed);
  assert.ok(recovered.outposts[1]);
  assert.ok(recovered.foundry && recovered.buildings.find(b => b.kind === 'battery').charge > 0);
});
