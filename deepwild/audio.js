// All sounds share one noise buffer. The game clock drives the ambience.
(() => {
  let ctx, noise, master, wind, hollow, enabled = false, away = false;
  let nextNature, nextPhrase, lastScene;
  const sources = new Set(), last = new Map();
  const random = (a, b) => a + Math.random() * (b - a);
  const clamp = n => Math.max(0, Math.min(1, n));
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);

  function source(node, dest, start, stop) {
    sources.add(node);
    node.onended = () => sources.delete(node);
    node.connect(dest);
    if (node.buffer) node.start(start, random(0, 1));
    else node.start(start);
    if (stop) node.stop(stop);
  }
  function air(filter, frequency, q, start, stop) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), vol = ctx.createGain();
    src.buffer = noise;
    src.loop = true;
    f.type = filter;
    f.frequency.value = frequency;
    f.Q.value = q;
    vol.gain.value = 0;
    f.connect(vol).connect(master);
    source(src, f, start, stop);
    return vol.gain;
  }
  function silence() {
    if (!master) return;
    master.disconnect();
    master = wind = hollow = null;
    for (const s of sources) s.stop();
    sources.clear();
    last.clear();
    ctx.suspend().catch(() => {});
  }
  function sync() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!enabled || away || document.hidden || !Audio) return silence();
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (!ctx) {
      try { ctx = new Audio({latencyHint: 'interactive'}); } catch { return; }
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = random(-1, 1);
    }
    if (master && ctx.state === 'running') return;
    ctx.resume().catch(() => {});
    if (master) return;
    master = ctx.createGain();
    master.gain.value = .55;
    const guard = ctx.createDynamicsCompressor();
    guard.threshold.value = -17;
    guard.ratio.value = 5;
    guard.knee.value = 9;
    master.connect(guard).connect(ctx.destination);
    const now = ctx.currentTime;
    wind = air('bandpass', 610, .84, now);
    hollow = air('bandpass', 143, 2.6, now);
    lastScene = -1;
    nextNature = now + random(1.6, 3.6);
    nextPhrase = now + random(6, 11);
  }
  function enable(value) {
    enabled = !!value;
    sync();
  }
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => { away = true; silence(); });
  window.addEventListener('pageshow', () => { away = false; sync(); });
  for (const name of ['pointerdown', 'keydown', 'touchend']) {
    window.addEventListener(name, () => {
      if (enabled && (!master || ctx.state !== 'running')) sync();
    }, {passive:true});
  }

  function envelope(param, at, duration, peak, attack) {
    param.setValueAtTime(0, at);
    param.linearRampToValueAtTime(peak, at + attack);
    param.exponentialRampToValueAtTime(.00008, at + duration);
  }
  function tone(from, to, duration, volume, delay = 0, wave = 'sine', attack = .006) {
    const osc = ctx.createOscillator(), v = ctx.createGain(), at = ctx.currentTime + delay;
    osc.type = wave;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + duration * .76);
    envelope(v.gain, at, duration, volume, attack);
    v.connect(master);
    source(osc, v, at, at + duration);
  }
  function rustle(freq, length, volume, delay = 0, attack = .004) {
    const at = ctx.currentTime + delay;
    envelope(air('bandpass', freq, .95, at, at + length), at, length, volume, attack);
  }
  function chime(notes, spacing, volume, length = .68) {
    notes.forEach((note, i) => {
      const f = hz(note), delay = spacing * i;
      tone(f, f, length, volume, delay, 'sine', .016);
      tone(f * 2.002, f * 2, length * .56, volume * .25, delay + .01);
    });
  }

  function scene(depth, night, danger) {
    if (!master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - lastScene < .15) return;
    lastScene = now;
    const cave = clamp(depth / 14), dark = clamp(night);
    const breeze = .074 + .027 * Math.sin(.47 * now) + .018 * Math.sin(.915 * now);
    wind.setTargetAtTime(breeze * (1 - cave) * (1 - .45 * dark), now, 1.1);
    hollow.setTargetAtTime(.18 * cave + .026 * dark + (danger ? .08 : 0), now, 1.3);
    if (now > nextNature) {
      nextNature = now + random(4, 11);
      if (cave > .52) {
        const f = random(560, 1060);
        tone(f, f * 1.8, .11, .033);
        tone(f * 1.4, f * 1.65, .33, .011, .13);
        tone(f * 1.45, f * 1.6, .5, .005, .35);
      } else if (dark > .5) {
        for (let i = 0; i < 4; ++i) tone(3070, 3020, .064, .005, .082 * i, 'sine', .016);
      } else {
        const f = random(1350, 1930);
        tone(f, f * 1.46, .16, .017, 0, 'sine', .05);
        tone(f * 1.35, f * .91, .23, .014, .18, 'sine', .06);
      }
    }
    if (danger) nextPhrase = Math.max(nextPhrase, now + 6);
    if (now > nextPhrase) {
      nextPhrase = now + random(24, 43);
      const phrase = cave > .5 ? [50,57,64,65,57] : dark > .5 ? [57,64,65,72,69] : [62,69,74,76,69];
      chime(phrase, random(.45,.71), .032, 2.8);
    }
  }

  function play(event) {
    if (!master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const cooldown = event === 'alert' ? 2 : event === 'hurt' ? .32 : .067;
    if (last.has(event) && now - last.get(event) < cooldown) return;
    last.set(event, now);
    const f = random(.94, 1.06);
    switch (event) {
      case 'pick':
        rustle(1300,.1,.23); tone(1207*f,988*f,.15,.05); tone(190,75,.082,.12); break;
      case 'dig':
        rustle(610,.22,.34); rustle(1790,.13,.12,.042); tone(117,54,.16,.11); break;
      case 'chop':
        tone(315*f,153,.116,.14,0,'triangle'); rustle(820,.14,.24); break;
      case 'loot': chime([76,81],.063,.061,.26); break;
      case 'build':
        tone(180,73,.145,.2); rustle(630,.12,.26); chime([62,69],.078,.085,.37); break;
      case 'hit':
        rustle(1840,.13,.24); tone(176*f,48,.2,.21,0,'triangle'); break;
      case 'hurt':
        tone(209,63,.36,.185,0,'triangle'); rustle(440,.32,.41); break;
      case 'swing':
        rustle(1370,.16,.15,0,.06); tone(490,137,.15,.039,0,'sine',.046); break;
      case 'eat':
        rustle(2010,.095,.13); rustle(1130,.14,.16,.086); tone(245,320,.13,.069,.12); break;
      case 'level': chime([62,69,74,78],.095,.085); break;
      case 'relic': chime([50,57,64,65,76],.139,.066,1.85); break;
      case 'win': chime([50,57,62,66,69,74,76,81],.169,.076,2.1); break;
      case 'die': chime([62,57,53,50,38],.251,.083,1.72); break;
      case 'jump':
        tone(173,369,.147,.054,0,'sine',.019); rustle(560,.126,.11); break;
      case 'ui': tone(740,631,.081,.047); break;
      case 'alert':
        tone(440,432,.26,.085); tone(440,432,.28,.069,.25); break;
      case 'splash':
        rustle(872,.46,.24,0,.032); rustle(2160,.32,.115,.08);
        tone(310,730,.104,.061,.093); tone(429,920,.126,.043,.155); break;
    }
  }
  window.Sound = {enable, scene, play};
})();
