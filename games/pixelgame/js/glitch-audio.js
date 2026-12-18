// Шумовые импульсы и непрерывные звуки глюк-болов используют общий AudioContext игры.
const GlitchAudio = (() => {
  const voices = new Map();
  let noise, bursts = 0;

  function noiseSource(ac) {
    if (!noise) {
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const source = ac.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    return source;
  }

  function position(voice, point, initial = false) {
    const dx = (point.x - state.player.x - TILE / 2) / TILE;
    const dy = (point.y - state.player.y - TILE / 2) / TILE;
    const now = voice.gain.context.currentTime;
    voice.pan?.pan.setTargetAtTime(Math.max(-0.85, Math.min(0.85, dx / 6)), now, 0.03);
    const volume = 1 / (1 + 0.09 * (dx * dx + dy * dy));
    if (initial) voice.gain.gain.value = volume;
    else voice.gain.gain.setTargetAtTime(volume, now, 0.012);
  }

  function output(ac, point) {
    const gain = ac.createGain();
    const pan = ac.createStereoPanner?.();
    gain.connect(pan || ac.destination);
    pan?.connect(ac.destination);
    const voice = { gain, pan };
    position(voice, point, true);
    return voice;
  }

  function burst(kind, point) {
    const ac = Audio.context();
    if (!ac || document.hidden || (bursts >= 5 && kind !== 'hit')) return;
    const voice = output(ac, point);
    const now = ac.currentTime;
    let last = now;
    // Отдельные огибающие для щелчка, частотного срыва и шумового хвоста.
    function layer(type, from, to, duration, level, delay = 0) {
      const start = now + delay, end = start + duration;
      const source = type === 'noise' ? noiseSource(ac) : ac.createOscillator();
      const envelope = ac.createGain();
      let pitch;
      if (type === 'noise') {
        const filter = ac.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.value = 1.3;
        source.connect(filter).connect(envelope);
        pitch = filter.frequency;
      } else {
        source.type = type;
        pitch = source.frequency;
        source.connect(envelope);
      }
      pitch.setValueAtTime(from, start);
      pitch.exponentialRampToValueAtTime(to, end);
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(level, start + 0.003);
      envelope.gain.exponentialRampToValueAtTime(0.0001, end);
      envelope.connect(voice.gain);
      source.start(start);
      source.stop(end);
      if (end > last) {
        last = end;
        voice.last = source;
      }
    }

    if (kind === 'fire') {
      layer('noise', 7600, 980, 0.14, 0.32);
      layer('triangle', 1370, 74, 0.24, 0.22);
      layer('sawtooth', 880, 190, 0.09, 0.055, 0.018);
      layer('noise', 4200, 560, 0.15, 0.12, 0.076);
    } else if (kind === 'hit') {
      layer('sine', 195, 38, 0.34, 0.28);
      layer('noise', 3900, 120, 0.32, 0.46);
      for (let i = 0; i < 4; i++) {
        layer('sawtooth', 340 - i * 57, 48, 0.067, 0.092 - i * 0.014, i * 0.052);
      }
    } else if (kind === 'bomb') {
      layer('sine', 195, 40, 0.42, 0.25);
      layer('triangle', 470, 110, 0.23, 0.16);
      layer('noise', 5400, 360, 0.52, 0.38);
      layer('sawtooth', 180, 680, 0.18, 0.06, 0.08);
      for (let i = 1; i <= 5; i++) {
        layer('noise', 2800 + i * 620, 480, 0.09, 0.12 / i, i * 0.08);
      }
    } else if (kind === 'bounce') {
      layer('triangle', 440, 1450, 0.12, 0.21);
      layer('noise', 7200, 2800, 0.095, 0.19);
      layer('sine', 1550, 690, 0.11, 0.12, 0.035);
    } else if (kind === 'wall') {
      layer('triangle', 310, 62, 0.096, 0.16);
      layer('noise', 6200, 890, 0.17, 0.38);
      for (let i = 1; i <= 5; i++) {
        layer('noise', 2600 + Math.random() * 5100, 1250, 0.043, 0.22 / i, i * i * 0.009);
      }
    } else {
      layer('noise', 2800, 230, 0.29, 0.13);
    }
    bursts++;
    voice.last.onended = () => { bursts--; voice.gain.disconnect(); };
  }

  // Звук привязан к живому объекту. При паузе или столкновении он быстро затухает.
  function track(owner, point, charge) {
    let voice = voices.get(owner);
    if (!voice) {
      if (voices.size >= 6) return;
      const ac = Audio.context();
      if (!ac) return;
      voice = output(ac, point);
      voice.source = noiseSource(ac);
      voice.filter = ac.createBiquadFilter();
      voice.filter.type = 'bandpass';
      voice.filter.Q.value = charge === undefined ? 6 : 9;
      voice.level = ac.createGain();
      voice.level.gain.value = 0;
      voice.source.connect(voice.filter).connect(voice.level).connect(voice.gain);
      voice.source.start();
      voices.set(owner, voice);
    }
    const now = voice.gain.context.currentTime;
    const charging = charge !== undefined;
    const flutter = Math.sin(now * (charging ? 43 : 93));
    const dropout = charging && Math.sin(now * 71) > 0.7 ? 0.32 : 1;
    const inZone = point.kind === 'zone';
    let frequency = charging ? 520 + 3600 * charge ** 2 : 960 + 170 * Math.sin(now * 37);
    let level = charging ? 0.12 + 0.32 * charge : 0.085;
    if (inZone) {
      // Тихий электрический треск поля, который затухает перед исчезновением.
      frequency = 620 + 180 * Math.sin(now * 8) + 60 * Math.sin(now * 49);
      level = 0.075 * Math.min(1, (point.duration - point.age) / 650);
    }
    voice.filter.frequency.setTargetAtTime(frequency, now, 0.015);
    voice.level.gain.setTargetAtTime(level * dropout * (0.72 + 0.28 * flutter), now, 0.008);
    position(voice, point);
    voice.live = true;
  }

  function sync(enemies = [], shots = [], zones = []) {
    for (const voice of voices.values()) voice.live = false;
    for (const enemy of enemies) {
      if (enemy.charge && !enemy.defeated) track(enemy, enemy.charge, enemy.charge.progress);
    }
    for (const shot of shots) track(shot, shot);
    for (const zone of zones) track(zone, zone);
    for (const [owner, voice] of voices) {
      if (voice.live) continue;
      const now = voice.gain.context.currentTime;
      voice.level.gain.setTargetAtTime(0, now, 0.006);
      voice.source.stop(now + 0.04);
      voices.delete(owner);
    }
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) sync(); });
  return { burst, sync };
})();
