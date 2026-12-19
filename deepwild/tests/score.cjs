'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// Test the musical transport against the audio clock, independent of any
// simulation ticks or browser autoplay permissions.
function fixture() {
  const starts = [], gains = [];
  const node = () => ({connect(dest) {return dest}, disconnect() {}});
  const param = () => ({
    value: 0,
    setTargetAtTime(value) { this.value = value },
    setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
  });
  const ctx = {
    sampleRate: 8000, currentTime: 0,
    createGain() {
      const gain = param();
      gains.push(gain);
      return {...node(), gain};
    },
    createBuffer(channels, n) {return {getChannelData: () => new Float32Array(n)}},
    createBiquadFilter() {return {...node(), frequency: param()}},
    createConvolver: node,
    createPeriodicWave: node,
    createOscillator() {
      return {
        ...node(), frequency: param(), setPeriodicWave() {},
        start(at) {starts.push([at, this.frequency.value])}, stop() {},
      };
    },
  };
  const code = fs.readFileSync(__dirname + '/../score.js', 'utf8');
  const score = vm.runInNewContext(code + '\nDeepwildScore.create(ctx, {})', {
    ctx, setTimeout: fn => fn(),
  });
  return {ctx, score, gains, starts};
}

test('first downbeat survives delayed activation and a stalled clock never replays missed notes', () => {
  const {ctx, score, starts} = fixture();
  ctx.currentTime = 1.5;
  score.schedule();
  assert.ok(starts.some(([at, f]) => at >= 1.5 && Math.abs(f - 440) < .01));
  const initial = starts.length;
  score.schedule();
  assert.equal(starts.length, initial);
  ctx.currentTime = 123;
  score.schedule();
  assert.ok(starts.length > initial && starts.length - initial < 25);
  assert.ok(starts.slice(initial).every(([at]) => at >= 123));
});

test('underground and danger changes remix the same voices and a full cycle stays in range', () => {
  const {ctx, score, gains, starts} = fixture();
  score.scene(0, 0, false, 0, false);
  const daylight = gains.map(g => g.value);
  score.scene(55, 1, false, 2, false);
  assert.ok(gains.some((g,i) => g.value > daylight[i]));
  assert.ok(gains.some((g,i) => g.value < daylight[i]));
  score.scene(55, 1, true, 2, false);
  const alarm = gains.find((g,i) => !daylight[i] && g.value > 0);
  assert.ok(alarm);
  score.scene(55, 1, true, 2, true);
  assert.equal(alarm.value, 0);
  assert.equal(starts.length, 0);
  for (; ctx.currentTime < 200; ctx.currentTime += .1) score.schedule();
  assert.ok(starts.length > 500);
  assert.ok(starts.every(([at, hz]) => at >= 0 && hz > 40 && hz < 5000));
  score.stop();
});
