const SoundFX = (() => {
  let ctx = null;
  let enabled = true;
  let crowdNode = null;
  let crowdGain = null;
  let tickerInterval = null;
  let userInteracted = false;

  if (typeof window !== "undefined") {
    const unlock = () => {
      userInteracted = true;
      ensureCtx();
      if (
        enabled &&
        !crowdNode &&
        typeof engine !== "undefined" &&
        !engine.gameOver
      ) {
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

  function startFloorAmbience() {
    if (!enabled || !ensureCtx()) return;
    if (crowdNode) return;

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

    crowdNode = ctx.createBufferSource();
    crowdNode.buffer = buffer;
    crowdNode.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 360;
    filter.Q.value = 0.7;

    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.04;

    crowdNode.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(ctx.destination);
    crowdNode.start();

    tickerInterval = setInterval(() => {
      if (!enabled) return;
      if (Math.random() < 0.25) {
        tone(320 + Math.random() * 160, "triangle", 0.015, 0.009);
      }
    }, 1100);
  }

  function setPanicLevel(panicPct) {
    if (!crowdGain || !ctx) return;
    const targetVol = 0.035 + (panicPct / 100) * 0.095;
    crowdGain.gain.setTargetAtTime(
      enabled ? targetVol : 0,
      ctx.currentTime,
      0.3,
    );
  }

  function stopFloorAmbience() {
    if (crowdNode) {
      try {
        crowdNode.stop();
      } catch (_) {}
      crowdNode = null;
      crowdGain = null;
    }
    if (tickerInterval) {
      clearInterval(tickerInterval);
      tickerInterval = null;
    }
  }

  return {
    toggle() {
      enabled = !enabled;
      if (!enabled) stopFloorAmbience();
      return enabled;
    },
    isEnabled() {
      return enabled;
    },
    startAmbience: startFloorAmbience,
    stopAmbience: stopFloorAmbience,
    setPanicLevel,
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
    },
  };
})();
