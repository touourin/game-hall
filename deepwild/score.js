// 《星海归途》 — an original score for Deepwild. Each bar has eight eighth notes.
// Harmony and transport are shared by the layers, so a change of depth or an
// emergency can change the arrangement without cutting to a different song.
const DeepwildScore = (() => {
  const eighth = 60 / 78 / 2;
  // Bass, then four voices in close inversions. D major / B minor.
  const chords = {
    D:  [38, 54, 57, 62, 64],  G:  [31, 55, 59, 62, 66],
    Bm: [35, 54, 57, 61, 62],  A:  [33, 52, 57, 61, 64],
    Em: [40, 55, 59, 62, 66],  Fm: [42, 54, 57, 61, 64],
    DA: [33, 54, 57, 62, 66],  As: [33, 52, 57, 59, 62],
    DF: [42, 54, 57, 62, 64],  G6: [31, 52, 55, 59, 62],
  };
  // Melody entries are [onset, MIDI note, held eighths]. Leave space for
  // the answering instrument, especially during the descent in bars 17–24.
  const bars = [
    ['D',  [0,69,3],[3,74,2],[5,76,1],[6,78,3]],
    ['G',  [2,76,1],[3,74,3],[7,71,1]],
    ['Bm', [0,69,2],[2,66,3],[6,62,2]],
    ['As', [0,64,5],[6,66,1],[7,69,1]],
    ['Em', [0,71,3],[3,74,1],[4,78,2],[6,76,2]],
    ['DF', [0,69,4],[5,66,2]],
    ['G6', [0,67,2],[2,71,1],[3,74,3],[6,71,1]],
    ['A',  [0,69,5]],

    ['D',  [0,69,2],[3,74,2],[5,76,1],[6,78,2]],
    ['G',  [0,83,3],[3,81,1],[4,78,3]],
    ['Bm', [1,76,1],[2,74,3],[6,69,2]],
    ['Fm', [0,73,4],[5,69,2]],
    ['Em', [0,67,2],[3,71,1],[4,76,3]],
    ['DA', [0,74,3],[4,69,3]],
    ['As', [0,71,2],[2,69,1],[3,64,4]],
    ['A',  [6,61,1],[7,64,1]],

    ['Bm', [0,66,4],[5,69,1],[6,71,3]],
    ['Fm', [3,69,2],[5,64,3]],
    ['G',  [1,62,3],[4,66,2],[6,67,2]],
    ['D',  [0,69,5]],
    ['Em', [2,71,2],[4,67,3]],
    ['Bm', [0,66,3],[3,62,3]],
    ['G6', [0,59,4],[5,62,1],[6,64,2]],
    ['As', [0,64,5],[6,69,2]],

    ['G',  [0,71,2],[2,74,2],[5,78,1],[6,81,3]],
    ['D',  [2,78,1],[3,76,2],[5,74,3]],
    ['Em', [0,76,2],[3,71,3],[6,67,2]],
    ['Bm', [0,66,5],[6,69,2]],
    ['G',  [0,71,2],[2,74,2],[4,78,2],[6,76,2]],
    ['DA', [0,74,4],[5,69,3]],
    ['As', [0,64,3],[3,66,1],[4,69,3]],
    ['D',  [0,62,6]],
  ];

  function create(ctx, destination) {
    const gain = (to, value = 1) => {
      const g = ctx.createGain();
      g.gain.value = value;
      g.connect(to);
      return g;
    };
    const output = gain(destination, 0);
    const room = ctx.createConvolver();
    const impulse = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 2.7), ctx.sampleRate);
    // Seeded, damped stereo reflections. Never consume the simulation's RNG.
    let seed = 819;
    for (let side = 0; side < 2; side++) {
      const samples = impulse.getChannelData(side);
      let low = 0;
      for (let i = Math.floor(ctx.sampleRate * .026); i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        low += .26 * (seed / 2147483648 - 1 - low);
        samples[i] = low * (1 - i / samples.length) ** 3.4;
      }
    }
    room.buffer = impulse;
    room.connect(gain(output, .24));
    const mix = ctx.createBiquadFilter();
    mix.type = 'lowpass';
    mix.frequency.value = 4200;
    mix.connect(output);
    mix.connect(room);
    const bed = gain(mix), keys = gain(mix), harp = gain(mix), glass = gain(mix);
    const pulse = gain(mix, 0);
    const wave = partials => ctx.createPeriodicWave(new Float32Array(partials.length), new Float32Array(partials));
    const felt = wave([0, 1, .36, .12, .055, .046, .018, .012]);
    const bow = wave([0, 1, .28, .19, .075, .05, .022]);
    const wood = wave([0, 1, .07, .24, .065, .016]);
    const round = wave([0, 1, .24, .08]);
    const voices = new Set();
    function note(bus, timbre, midi, at, peak, attack, length, pan, cents = 0) {
      const osc = ctx.createOscillator();
      if (timbre) osc.setPeriodicWave(timbre);
      osc.frequency.value = 440 * 2 ** ((midi - 69 + cents / 100) / 12);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(peak, at + attack);
      env.gain.exponentialRampToValueAtTime(.00003, at + length);
      env.gain.linearRampToValueAtTime(0, at + length + .035);
      osc.connect(env);
      if (pan && ctx.createStereoPanner) {
        const stereo = ctx.createStereoPanner();
        stereo.pan.value = pan;
        env.connect(stereo).connect(bus);
      } else env.connect(bus);
      voices.add(osc);
      osc.onended = () => voices.delete(osc);
      osc.start(at);
      osc.stop(at + length + .04);
    }

    let step = 0, next, planet = 0;
    function arrange(n, at) {
      const bar = Math.floor(n / 8) % bars.length;
      const pos = n % 8;
      const repeat = Math.floor(n / (8 * bars.length)) % 2;
      const phrase = bars[bar], chord = chords[phrase[0]];
      const rest = bar === 15 || bar === 31;
      const echo = (bar >= 16 && bar < 24) || repeat;
      if (pos === 0) {
        note(bed, round, chord[0], at, .092, .15, 4.9, 0);
        // Slow, slightly detuned bowed voices on opposite sides.
        for (let i = 1; i <= 4; i++) {
          note(bed, bow, chord[i], at + i * .04, .025, .8 + i * .09, 5.3, i % 2 ? .55 : -.55, i * 3 - 7);
          note(bed, null, chord[i], at + .08, .016, 1.24, 5.6, i % 2 ? -.38 : .38, 7 - i * 3);
        }
      }
      const lead = phrase.find((v, i) => i && v[0] === pos);
      if (lead) {
        const pitch = lead[1], len = lead[2] * eighth + 1.45;
        const v = pos === 0 ? .15 : lead[2] === 1 ? .088 : .121;
        note(keys, planet === 1 ? wood : felt, pitch, at, v, .012, len, -.14);
        note(keys, null, pitch, at + .011, v * .55, .032, len + .43, .18, -4);
        note(keys, null, pitch + 12, at, v * .27, .005, .73, .12, 3);
        if (echo || planet === 2) note(glass, null, pitch + 12, at + eighth * 1.5, v * .24, .04, 1.75, .52);
      }
      const pattern = echo ? [1,0,3,2,0,4,0,2] : [0,2,3,0,1,0,4,0];
      const part = pattern[pos];
      if (part && !rest) {
        note(harp, wood, chord[part], at + .022, pos % 2 ? .045 : .061, .009, 1.22, -.45);
        if (pos === 6 || (planet === 2 && pos === 2)) {
          note(glass, null, chord[part] + 12, at + .03, .043, .02, 2.3, .6);
          note(glass, null, chord[part] + 31, at + .03, .007, .009, .62, .65, 6);
        }
      }
      if (pos === 4 && !rest) note(bed, round, chord[0] + 12, at, .052, .06, 1.5, .12);
      if (pos % 2 === 0 || pos === 3) {
        // Muted low ostinato under an emergency. Never mask the alert chime.
        note(pulse, wood, chord[0] + (pos === 3 ? 19 : 12), at, pos === 0 ? .123 : .082, .013, .48, 0);
        if (pos % 4 === 0) note(pulse, null, chord[0], at, .108, .025, .66, 0);
      }
    }

    function scene(depth, night, danger, world, quiet) {
      planet = world;
      const now = ctx.currentTime;
      const deep = Math.max(0, Math.min(1, (depth - 11) / 23));
      const target = (bus, level, glide = 1.6) => bus.gain.setTargetAtTime(level, now, glide);
      target(bed, quiet ? .56 : danger ? .76 : 1);
      target(keys, quiet ? .38 : danger ? .25 : 1 - deep * .46 - night * .14);
      target(harp, quiet || danger ? .16 : .92 - night * .46 - deep * .26);
      target(glass, danger ? .06 : quiet ? .46 : .54 + deep * .74 + night * .3);
      target(pulse, danger && !quiet ? 1 : 0, danger ? .35 : 1.45);
      mix.frequency.setTargetAtTime(4600 - 1600 * deep - 940 * night, now, 1.9);
    }
    function schedule(now = ctx.currentTime) {
      next ??= now + .045;
      // After a long main-thread stall, skip missed beats, never play a burst.
      if (next < now) {
        const skipped = Math.ceil((now - next) / eighth);
        step += skipped;
        next += skipped * eighth;
      }
      while (next < now + .55) {
        arrange(step++, next);
        next += eighth;
      }
    }
    function volume(value) {
      output.gain.setTargetAtTime(value * .77, ctx.currentTime, .055);
    }
    function stop() {
      // A short release avoids clicks when the player mutes a held chord.
      const now = ctx.currentTime;
      output.gain.setTargetAtTime(0, now, .009);
      for (const osc of voices) osc.stop(now + .065);
      setTimeout(() => {
        voices.clear();
        output.disconnect();
        room.disconnect();
        mix.disconnect();
      }, 85);
    }
    return { scene, schedule, volume, stop };
  }
  return { create };
})();
