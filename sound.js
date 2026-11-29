const runnerSound = (() => {
  const musicButton = document.getElementById("mute-music");
  const effectsButton = document.getElementById("mute-effects");
  const music = document.getElementById("background-music");
  function savedMute(channel) {
    try {
      const value = localStorage.getItem("javasaurus-muted-" + channel);
      return (value ?? localStorage.getItem("javasaurus-muted")) === "true";
    } catch {
      return false;
    }
  }
  let musicMuted = savedMute("music");
  let effectsMuted = savedMute("effects");

  let audio;
  let output;
  let dust;
  let musicStarted = false;
  const Audio = window.AudioContext || window.webkitAudioContext;
  const effectsVolume = .82;
  const fernNotes = [0, 2, 4, 7, 9, 12, 14, 16];
  let lastFernTime = -Infinity;
  let fernNote = 0;
  const effects = {
    jump: { tones: [[225, 510, 0, .14, .12]] },
    somersault: { tones: [[340, 890, 0, .17, .12], [520, 1080, .07, .15, .06]] },
    fern: { tones: [[620, 850, 0, .075, .1]], noise: [.003, .05, .075, 1500] },
    land: { tones: [[125, 65, 0, .095, .09]], noise: [0, .10, .09, 420] },
    power: { tones: [[392, 392, 0, .12, .1], [523, 523, .07, .14, .1], [784, 784, .14, .22, .1]] },
    shield: { tones: [[760, 265, 0, .18, .12]], noise: [0, .15, .11, 1400] },
    crash: { tones: [[370, 80, 0, .31, .14], [170, 45, .05, .38, .11]], noise: [0, .34, .19, 720] },
    beetle: { tones: [[740, 480, 0, .034, .039], [650, 450, .055, .035, .034]] },
    boulder: { tones: [[100, 63, 0, .21, .082]], noise: [0, .24, .105, 310] },
    brush: { tones: [], noise: [0, .15, .065, 1400] },
    arrow: { tones: [[870, 380, 0, .13, .083]], noise: [0, .16, .09, 2450] },
    fire: { tones: [[290, 145, .012, .051, .05], [480, 230, .095, .064, .048]], noise: [0, .22, .12, 1250] },
  };

  function renderToggle(button, muted) {
    button.setAttribute("aria-pressed", String(muted));
  }

  function saveMute(channel, value) {
    try {
      localStorage.setItem("javasaurus-muted-" + channel, String(value));
    } catch {
      // The controls still work without storage.
    }
  }

  function syncMusic() {
    if (!musicStarted || musicMuted || document.hidden) {
      music.pause();
      return;
    }
    music.play().catch(() => {});
  }

  function unlockEffects() {
    if (!Audio || effectsMuted) return;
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
    if (effectsMuted || !output || !dust || audio.state === "closed") return;
    const effect = effects[name];
    const now = audio.currentTime;
    let pitch = 1;
    if (name === "fern") {
      fernNote = now - lastFernTime >= 1 ? 0 : Math.min(fernNote + 1, fernNotes.length - 1);
      lastFernTime = now;
      pitch = 2 ** (fernNotes[fernNote] / 12);
    }
    for (const [start, end, delay, duration, volume] of effect.tones) {
      const tone = audio.createOscillator();
      const when = now + delay;
      tone.type = "triangle";
      tone.frequency.setValueAtTime(start * pitch, when);
      tone.frequency.exponentialRampToValueAtTime(end * pitch, when + duration);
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

  renderToggle(musicButton, musicMuted);
  renderToggle(effectsButton, effectsMuted);
  effectsButton.hidden = !Audio;
  document.addEventListener("visibilitychange", syncMusic);
  musicButton.addEventListener("click", () => {
    musicMuted = !musicMuted;
    saveMute("music", musicMuted);
    renderToggle(musicButton, musicMuted);
    syncMusic();
  });
  effectsButton.addEventListener("click", () => {
    effectsMuted = !effectsMuted;
    saveMute("effects", effectsMuted);
    renderToggle(effectsButton, effectsMuted);
    if (!effectsMuted) unlockEffects();
    if (output) output.gain.setTargetAtTime(effectsMuted ? 0 : effectsVolume, audio.currentTime, .012);
  });

  return { unlock, play };
})();
