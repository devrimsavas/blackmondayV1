const SoundFX = (() => {
  let ctx = null;
  let enabled = true;
  let userInteracted = false;

  // --- Trading floor ambience ---
  // Two recorded loops crossfaded by market panic: a calm floor murmur and a
  // panicked buy/sell crowd. If the recordings cannot load (e.g. the game is
  // opened via file://), a procedural noise bed is used instead.
  const AMBIENCE_FILES = {
    calm: "public/audio/floor_calm.mp3",
    panic: "public/audio/floor_panic.mp3",
  };
  let ambience = null; // active ambience graph
  let wantAmbience = false; // start requested and not stopped since
  let rawFiles = null; // Promise<{calm, panic} ArrayBuffers | null>
  let decoded = null; // Promise<{calm, panic} AudioBuffers | null>
  let panicLevel = 0;
  let surgeTimer = null;
  let surging = false;

  if (typeof window !== "undefined") {
    const unlock = () => {
      userInteracted = true;
      ensureCtx();
      if (enabled && typeof engine !== "undefined" && !engine.gameOver) {
        startFloorAmbience();
      }
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
  }

  function ensureCtx() {
    if (!userInteracted) return false;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") ctx.resume();
    return true;
  }

  function tone(freq, type, duration, vol = 0.12, delay = 0) {
    if (!enabled || !ensureCtx()) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  // Download the recordings early (no AudioContext needed yet).
  function fetchRecordings() {
    if (!rawFiles) {
      rawFiles = Promise.all(
        Object.entries(AMBIENCE_FILES).map(async ([key, url]) => {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
          return [key, await res.arrayBuffer()];
        }),
      )
        .then(Object.fromEntries)
        .catch(() => null);
    }
    return rawFiles;
  }

  function decode(arrayBuffer) {
    // Promise form, with a callback fallback for older Safari.
    return new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(arrayBuffer, resolve, reject);
      if (p && typeof p.then === "function") p.then(resolve, reject);
    });
  }

  // MP3 encoders pad the start and end with near-silence; trim it so the loop
  // point has no audible gap.
  function trimEdges(buffer) {
    const data = buffer.getChannelData(0);
    const threshold = 0.01;
    let start = 0;
    let end = data.length - 1;
    while (start < end && Math.abs(data[start]) < threshold) start++;
    while (end > start && Math.abs(data[end]) < threshold) end--;
    const length = end - start + 1;
    const out = ctx.createBuffer(
      buffer.numberOfChannels,
      length,
      buffer.sampleRate,
    );
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      out.copyToChannel(
        buffer.getChannelData(ch).subarray(start, end + 1),
        ch,
        0,
      );
    }
    return out;
  }

  function loadRecordings() {
    if (!decoded) {
      decoded = fetchRecordings().then(async (files) => {
        if (!files) return null;
        try {
          const calm = trimEdges(await decode(files.calm));
          const panic = trimEdges(await decode(files.panic));
          return { calm, panic };
        } catch (_) {
          return null;
        }
      });
    }
    return decoded;
  }

  function startLoop(buffer, destination) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(destination);
    // Random start point so every session sounds different.
    src.start(0, Math.random() * buffer.duration);
    return src;
  }

  function buildRecordedAmbience(rec) {
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    const calmGain = ctx.createGain();
    calmGain.gain.value = 0;
    calmGain.connect(master);

    // The panic crowd opens up (brighter) as panic rises.
    const panicFilter = ctx.createBiquadFilter();
    panicFilter.type = "lowpass";
    panicFilter.frequency.value = 1800;
    const panicGain = ctx.createGain();
    panicGain.gain.value = 0;
    panicFilter.connect(panicGain);
    panicGain.connect(master);

    const sources = [
      startLoop(rec.calm, calmGain),
      startLoop(rec.panic, panicFilter),
    ];
    return { kind: "recorded", master, calmGain, panicGain, panicFilter, sources };
  }

  function buildProceduralAmbience() {
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.8;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 360;
    filter.Q.value = 0.7;

    const master = ctx.createGain();
    master.gain.value = 0;
    filter.connect(master);
    master.connect(ctx.destination);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(filter);
    src.start();

    const tickerInterval = setInterval(() => {
      if (!enabled) return;
      if (Math.random() < 0.25) {
        tone(320 + Math.random() * 160, "triangle", 0.015, 0.009);
      }
    }, 1100);

    return { kind: "procedural", master, sources: [src], tickerInterval };
  }

  // Crowd mix from 0 (calm floor) to 1 (full panic): the crossover runs from
  // 35% to 85% panic, and a surge forces full panic for a few seconds.
  function applyMix(timeConstant = 0.8) {
    if (!ambience || !ctx) return;
    const now = ctx.currentTime;
    const mix = surging
      ? 1
      : Math.max(0, Math.min(1, (panicLevel - 35) / 50));

    if (ambience.kind === "recorded") {
      // Equal-power crossfade keeps the overall loudness steady.
      ambience.calmGain.gain.setTargetAtTime(
        Math.cos((mix * Math.PI) / 2),
        now,
        timeConstant,
      );
      ambience.panicGain.gain.setTargetAtTime(
        Math.sin((mix * Math.PI) / 2),
        now,
        timeConstant,
      );
      ambience.panicFilter.frequency.setTargetAtTime(
        1800 + mix * 6000,
        now,
        timeConstant,
      );
      ambience.master.gain.setTargetAtTime(
        0.35 + mix * 0.25,
        now,
        timeConstant,
      );
    } else {
      ambience.master.gain.setTargetAtTime(
        0.035 + (panicLevel / 100) * 0.095,
        now,
        0.3,
      );
    }
  }

  function startFloorAmbience() {
    if (!enabled || !ensureCtx()) return;
    wantAmbience = true;
    if (ambience) return;
    loadRecordings().then((rec) => {
      // Stopped, muted or already started while the files were loading
      if (!wantAmbience || !enabled || ambience) return;
      ambience = rec ? buildRecordedAmbience(rec) : buildProceduralAmbience();
      applyMix(rec ? 1.2 : 0.3); // gentle fade-in
    });
  }

  // fadeSeconds: time constant of the fade-out (short for pause/mute,
  // longer for the closing bell so the floor dies down naturally).
  function stopFloorAmbience(fadeSeconds = 0.08) {
    wantAmbience = false;
    if (!ambience) return;
    const { master, sources, tickerInterval } = ambience;
    ambience = null;
    if (tickerInterval) clearInterval(tickerInterval);
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(0, now, fadeSeconds);
    for (const src of sources) {
      try {
        src.stop(now + fadeSeconds * 6 + 0.1);
      } catch (_) {}
    }
  }

  function setPanicLevel(panicPct) {
    panicLevel = panicPct;
    applyMix();
  }

  // Push the floor to full panic for a few seconds (crash moments).
  function surge(seconds = 6) {
    surging = true;
    applyMix(0.25);
    clearTimeout(surgeTimer);
    surgeTimer = setTimeout(() => {
      surging = false;
      applyMix(1.5);
    }, seconds * 1000);
  }

  if (typeof window !== "undefined") fetchRecordings();

  return {
    toggle() {
      enabled = !enabled;
      if (!enabled) stopFloorAmbience();
      return enabled;
    },
    isEnabled() {
      return enabled;
    },
    // "recorded", "procedural" or null; handy for debugging in the console
    ambienceKind() {
      return ambience ? ambience.kind : null;
    },
    startAmbience: startFloorAmbience,
    stopAmbience: stopFloorAmbience,
    setPanicLevel,
    surge,
    click() {
      tone(880, "square", 0.04, 0.06);
    },
    trade() {
      tone(587.33, "triangle", 0.08, 0.14, 0);
      tone(880, "triangle", 0.12, 0.14, 0.06);
    },
    bigBlock() {
      tone(440, "sawtooth", 0.09, 0.14, 0);
      tone(660, "sawtooth", 0.09, 0.14, 0.08);
      tone(880, "triangle", 0.16, 0.16, 0.16);
    },
    pressPrint() {
      for (let i = 0; i < 6; i++) {
        tone(320 + (i % 2) * 140, "square", 0.03, 0.07, i * 0.045);
      }
    },
    error() {
      tone(160, "sawtooth", 0.22, 0.15);
    },
    bell() {
      tone(1046.5, "sine", 0.55, 0.18, 0);
      tone(1318.5, "sine", 0.65, 0.14, 0.08);
    },
    phoneRing() {
      for (let i = 0; i < 4; i++) {
        tone(740, "square", 0.07, 0.1, i * 0.12);
        tone(920, "square", 0.07, 0.1, i * 0.12 + 0.05);
      }
    },
    crashAlarm() {
      tone(240, "sawtooth", 0.35, 0.18, 0);
      tone(180, "sawtooth", 0.45, 0.2, 0.28);
      if (enabled) surge(6);
    },
  };
})();
