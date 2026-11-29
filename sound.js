const runnerSound = (() => {
  const button = document.getElementById("mute-sound");
  const music = document.getElementById("background-music");
  let muted = false;
  try {
    muted = localStorage.getItem("javasaurus-muted") === "true";
  } catch {
    // The toggle still works without storage.
  }

  let audio;
  let output;
  let dust;
  let musicStarted = false;
  const Audio = window.AudioContext || window.webkitAudioContext;
  const effectsVolume = .82;
  const effects = {
    jump: { tones: [[225, 510, 0, .14, .12]] },
    somersault: { tones: [[340, 890, 0, .17, .12], [520, 1080, .07, .15, .06]] },
    fern: { tones: [[620, 850, 0, .075, .1]], noise: [.003, .05, .075, 1500] },
    land: { tones: [[125, 65, 0, .095, .09]], noise: [0, .10, .09, 420] },
    power: { tones: [[392, 392, 0, .12, .1], [523, 523, .07, .14, .1], [784, 784, .14, .22, .1]] },
    shield: { tones: [[760, 265, 0, .18, .12]], noise: [0, .15, .11, 1400] },
    crash: { tones: [[370, 80, 0, .31, .14], [170, 45, .05, .38, .11]], noise: [0, .34, .19, 720] },
  };

  function renderToggle() {
    button.setAttribute("aria-pressed", String(muted));
    button.textContent = muted ? "Sound muted" : "Mute sound";
  }

  function syncMusic() {
    if (!musicStarted || muted || document.hidden) {
      music.pause();
      return;
    }
    music.play().catch(() => {});
  }

  function unlockEffects() {
    if (!Audio || muted) return;
    try {
      if (!audio) {
        audio = new Audio();
        output = audio.createGain();
        output.gain.value = effectsVolume;
        output.connect(audio.destination);
        dust = audio.createBuffer(1, Math.ceil(audio.sampleRate * .4), audio.sampleRate);
        const samples = dust.getChannelData(0);
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (audio.state !== "running") audio.resume().catch(() => {});
    } catch {
      // Audio availability must not interrupt the game.
    }
  }

  function unlock() {
    musicStarted = true;
    syncMusic();
    unlockEffects();
  }

  function envelope(source, when, duration, volume) {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(.001, when);
    gain.gain.exponentialRampToValueAtTime(volume, when + .009);
    gain.gain.exponentialRampToValueAtTime(.001, when + duration);
    source.connect(gain);
    gain.connect(output);
  }

  function play(name) {
    if (muted || !output || !dust || audio.state === "closed") return;
    const effect = effects[name];
    const now = audio.currentTime;
    for (const [start, end, delay, duration, volume] of effect.tones) {
      const tone = audio.createOscillator();
      const when = now + delay;
      tone.type = "triangle";
      tone.frequency.setValueAtTime(start, when);
      tone.frequency.exponentialRampToValueAtTime(end, when + duration);
      envelope(tone, when, duration, volume);
      tone.start(when);
      tone.stop(when + duration + .01);
    }
    if (effect.noise) {
      const [delay, duration, volume, cutoff] = effect.noise;
      const when = now + delay;
      const sound = audio.createBufferSource();
      const filter = audio.createBiquadFilter();
      sound.buffer = dust;
      filter.frequency.value = cutoff;
      sound.connect(filter);
      envelope(filter, when, duration, volume);
      sound.start(when);
      sound.stop(when + duration);
    }
  }

  renderToggle();
  document.addEventListener("visibilitychange", syncMusic);
  button.addEventListener("click", () => {
    muted = !muted;
    try {
      localStorage.setItem("javasaurus-muted", String(muted));
    } catch {
      // The toggle still works without storage.
    }
    renderToggle();
    syncMusic();
    if (!muted) unlockEffects();
    if (output) output.gain.setTargetAtTime(muted ? 0 : effectsVolume, audio.currentTime, .012);
  });

  return { unlock, play };
})();
