// Private line protocol with the hall. No listener, account credentials or
// second invite code. Each game ID has an independent JS context.
'use strict';
const {createInterface} = require('node:readline');
const {gzipSync, gunzipSync} = require('node:zlib');
const {create} = require('./coop-engine.cjs');

const worlds = new Map();
function simulate({id, tick, seed, hard, packet, actions}) {
  let cached = worlds.get(id);
  if (!cached || cached.tick !== tick) {
    if (tick && !packet) return {restore: true};
    const world = create(seed, hard);
    if (packet) world.restore(JSON.parse(gunzipSync(Buffer.from(packet,'base64'), {
      maxOutputLength: 16 * 1024 * 1024,
    })));
    cached = {world, tick};
  }
  // Do not reuse partially advanced state if a command or tick throws.
  worlds.delete(id);
  const {world} = cached;
  const errors = ['', ''];
  for (const [seat, action] of actions) {
    const error = world.act(seat, action);
    if (error) errors[seat] ||= error;
  }
  world.advance(.1);
  const state = world.snapshot(true);
  const data = gzipSync(JSON.stringify(state), {level: 2}).toString('base64');
  worlds.set(id, {world, tick: tick + 1, last: Date.now()});
  // The room's compressed packet is the durable state, including all
  // previously visited planets. Unused VM contexts are just a local cache.
  if (worlds.size > 24) worlds.delete(worlds.keys().next().value);
  return {
    packet: data, summary: world.summary(), picks: state.picks, speed: state.speed ?? 1, errors,
    panel: state.panel || '', dead: !!state.s?.dead, won: !!state.s?.won,
  };
}
setInterval(() => {
  for (const [id, entry] of worlds) if (Date.now() - entry.last > 120000) worlds.delete(id);
}, 60000).unref();

createInterface({input:process.stdin, crlfDelay:Infinity}).on('line', line => {
  try {
    process.stdout.write(JSON.stringify(simulate(JSON.parse(line)))+'\n');
  } catch (error) {
    console.error('Deepwild simulation step failed:', error.message);
    process.stdout.write('{"failed":true}\n');
  }
});
