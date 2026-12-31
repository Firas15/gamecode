/* ============================================================
   AI ZERO — робот НУЛИК
   Пиксельный робот на гусеницах: голова-монитор с лицом на экране,
   стеклянный купол-«мозг», антенна, руки-манипуляторы, «0» на груди.

   Рисуется на маленьком холсте 88×96 «пикселей» и растягивается
   CSS без сглаживания (image-rendering: pixelated) в целое число раз.

   Использование:
     const bot = ZeroBot.create(canvas, { bubble, beep, noise, lines });
     bot.fit(maxW, maxH)          — подобрать целый масштаб
     bot.set('happy', 2000)       — эмоция на время (0 — до следующей)
     bot.say('БИП?', { emotion, hold, then }) — реплика в облачке, голос бипами;
                                  клик по облачку/роботу листает, then — после реплики
     bot.skip()                   — дописать / закрыть реплику
     bot.powerOff() / bot.wake()  — выключить / включить с загрузкой
     bot.sleep()                  — уснуть
     bot.brain(0.5)               — сколько нейронов горит в куполе

   Эмоции: idle, happy, hello, curious, confused, shy, scared, sleep.
   ============================================================ */
(function () {
  'use strict';

  const W = 88, H = 96;      // размер холста в пикселях арта
  const OX = 12, OY = 18;    // где стоит робот (сверху — место для частиц)

  const C = {
    line:     '#2a5fbf',     // контур — как рамки карточек сайта
    body:     '#13254a',
    bodyHi:   '#1f3d72',
    bodyLo:   '#0b1730',
    metal:    '#2a3f66',
    metalHi:  '#4a6ea8',
    track:    '#0a1220',
    trackHi:  '#24477f',
    screen:   '#03111d',
    scan:     '#061b2c',
    cyan:     '#00e5ff',
    cyanDim:  'rgba(0,229,255,.22)',
    cyanHi:   '#c4faff',
    pink:     '#ff4d6d',
    pinkSoft: '#ff8fa6',
    purple:   '#b24bff',
    domeLine: '#7a3cc0',
    domeIn:   '#170f36',
    yellow:   '#f5d800',
    green:    '#39ff14',
    orange:   '#ff8c1a',
  };

  // ---------- пиксельные узоры: 'x' — закрашено, '.' — пусто ----------
  const P = {
    eye:      ['.xxx.', 'xxxxx', 'xxxxx', 'xxxxx', 'xxxxx', '.xxx.'],
    eyeBig:   ['.xxx.', 'xxxxx', 'xxxxx', 'xxxxx', 'xxxxx', 'xxxxx', '.xxx.'],
    eyeBlink: ['xxxxx'],
    eyeHappy: ['.xxx.', 'x...x', 'x...x'],
    eyeSleep: ['x...x', '.xxx.'],
    eyeSquint:['xxxxx', '.xxx.'],
    eyeRing:  ['.xxx.', 'x...x', 'x.x.x', 'x...x', '.xxx.'],
    eyeGtL:   ['x....', '.xx..', '...xx', '.xx..', 'x....'],
    eyeGtR:   ['....x', '..xx.', 'xx...', '..xx.', '....x'],

    mSmile:   ['x...x', '.xxx.'],
    mBig:     ['xxxxxxx', '.xpppx.', '..xxx..'],
    mO:       ['.xxx.', 'x...x', '.xxx.'],
    mOBig:    ['.xxx.', 'x...x', 'x...x', '.xxx.'],
    mWavy:    ['.x...x.', 'x.x.x.x'],
    mFlat:    ['xxx'],
    mTiny:    ['.x.x.', '..x..'],

    // 6×8: ровно по центру панели на груди (внутри 14×10 — по 4 и по 1 пикселю с краёв)
    zero:     ['.xxxx.', 'xx..xx', 'xx..xx', 'xx.xxx', 'xxx.xx', 'xx..xx', 'xx..xx', '.xxxx.'],
    heart:    ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'],
    zed:      ['xxx', '..x', '.x.', 'x..', 'xxx'],
    quest:    ['xx.', '..x', '.x.', '...', '.x.'],
    bang:     ['x', 'x', 'x', '.', 'x'],
    drop:     ['.x', 'xx', 'xx'],
  };

  // ---------- лица: глаза, рот, румянец ----------
  //  look — глаза следят за курсором, blink — моргает
  const FACES = {
    idle:     { l: 'eye',      r: 'eye',      ey: 4, m: 'mSmile', my: 12, look: 1, blink: true },
    hello:    { l: 'eye',      r: 'eye',      ey: 4, m: 'mBig',   my: 11, look: 1, blink: true, cheeks: true },
    happy:    { l: 'eyeHappy', r: 'eyeHappy', ey: 5, m: 'mBig',   my: 11, cheeks: true },
    curious:  { l: 'eyeBig',   r: 'eyeBig',   ey: 3, m: 'mO',     my: 11, look: 2, blink: true },
    confused: { l: 'eye',      r: 'eyeSquint',ey: 4, ry: 7, m: 'mWavy', my: 12, look: 1, blink: true },
    shy:      { l: 'eyeGtL',   r: 'eyeGtR',   ey: 4, m: 'mTiny',  my: 11, cheeks: true },
    scared:   { l: 'eyeRing',  r: 'eyeRing',  ey: 4, m: 'mOBig',  my: 10 },
    sleep:    { l: 'eyeSleep', r: 'eyeSleep', ey: 7, m: 'mFlat',  my: 12, dim: true },
  };

  // Куда тянется кисть от плеча (для левой руки; правая — зеркально)
  //  front — руки перед корпусом (рисуются поверх)
  function armPose(emo, t) {
    const ph = Math.floor(t / 260) % 2;
    switch (emo) {
      case 'happy':    return ph ? [[-12, -8], [-3, 11]] : [[-3, 11], [-12, -8]];
      case 'hello':    return [[-3, 11], ph ? [-11, -11] : [-13, -7]];
      case 'confused': return [[-9, 1], [-9, 1]];
      case 'scared':   return [[-7, -11], [-7, -11]];
      case 'shy':      return { front: true, hands: [[7, 9], [7, 9]] };
      case 'sleep':    return [[-2, 12], [-2, 12]];
      case 'curious':  return [[-6, 9], [-8, 6]];
      default:         return [[-6, 9], [-6, 9]];
    }
  }

  // ---------- купол: полуэллипс 24×10, считаем один раз ----------
  const DOME = (() => {
    const w = 24, h = 10;
    const inside = (i, j) => i >= 0 && i < w && j >= 0 && j < h &&
      ((i - 11.5) / 12) ** 2 + ((9.5 - j) / 10) ** 2 <= 1;
    const px = [], neurons = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (!inside(i, j)) continue;
      const edge = !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1);
      px.push({ i, j, edge });
      if (!edge && j >= 2 && j <= 7 && i % 3 === 1 && j % 2 === 1) neurons.push({ i, j, seed: (i * 7 + j * 13) % 10 });
    }
    return { px, neurons };
  })();

  // ---------- рисование ----------
  function rect(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }

  function pat(g, x, y, rows, c, map) {
    for (let j = 0; j < rows.length; j++) {
      const r = rows[j];
      for (let i = 0; i < r.length; i++) {
        const ch = r[i];
        if (ch === '.') continue;
        g.fillStyle = map && map[ch] ? map[ch] : c;
        g.fillRect(x + i, y + j, 1, 1);
      }
    }
  }
  // узор со «свечением»: сначала тусклый ореол на 1 пиксель вокруг
  function glow(g, x, y, rows, c, halo, map) {
    pat(g, x - 1, y, rows, halo); pat(g, x + 1, y, rows, halo);
    pat(g, x, y - 1, rows, halo); pat(g, x, y + 1, rows, halo);
    pat(g, x, y, rows, c, map);
  }
  // прямоугольник со срезанными углами (r = 1 или 2) и контуром
  function box(g, x, y, w, h, fill, line, r) {
    g.fillStyle = line;
    g.fillRect(x + r, y, w - 2 * r, h);
    g.fillRect(x, y + r, w, h - 2 * r);
    if (r === 2) g.fillRect(x + 1, y + 1, w - 2, h - 2);
    g.fillStyle = fill;
    g.fillRect(x + r, y + 1, w - 2 * r, h - 2);
    g.fillRect(x + 1, y + r, w - 2, h - 2 * r);
  }
  // толстая пиксельная линия (рука)
  function line(g, x0, y0, x1, y1, w, c) {
    g.fillStyle = c;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    const o = Math.floor(w / 2);
    for (let i = 0; i <= n; i++) {
      g.fillRect(Math.round(x0 + (x1 - x0) * i / n) - o, Math.round(y0 + (y1 - y0) * i / n) - o, w, w);
    }
  }

  function create(canvas, opts) {
    opts = opts || {};
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d');
    const beep = opts.beep || function () {};
    const noise = opts.noise || function () {};
    const lines = opts.lines || ['БИП?', 'БИП-БУП!', 'БИП.'];
    const sleepAfter = opts.sleepAfter == null ? 25000 : opts.sleepAfter;

    const s = {
      mode: 'on',            // on | off | boot
      base: 'idle',          // к какой эмоции возвращаться
      emo: 'idle',
      until: 0,              // когда эмоция «на время» закончится
      bootAt: 0,
      look: { x: 0, y: 0 }, target: { x: 0, y: 0 },
      blinkAt: 0, blinkTill: 0,
      lastAct: performance.now(),
      parts: [],
      emitAt: 0,
      pokes: [],
      track: 0,
      onBoot: null,
    };
    let now = performance.now();
    let raf = 0;

    // ---------- частицы ----------
    function emit(type, x, y, vx, vy, life) {
      s.parts.push({ type, x, y, vx, vy, life, max: life });
      if (s.parts.length > 40) s.parts.shift();
    }
    function hearts(n) {
      for (let i = 0; i < n; i++) emit('heart', OX + 24 + Math.random() * 16, OY + 2, (Math.random() - 0.5) * 0.02, -0.018 - Math.random() * 0.01, 1200 + i * 150);
    }

    // ---------- состояние ----------
    function set(emo, ms) {
      if (s.mode !== 'on') return;
      if (!FACES[emo]) emo = 'idle';
      s.emo = emo;
      s.until = ms ? now + ms : 0;
      if (!ms) s.base = emo === 'sleep' ? s.base : emo;
      s.emitAt = 0;
    }
    function activity() {
      s.lastAct = performance.now();
      if (s.mode === 'on' && s.emo === 'sleep') {
        s.emo = 'scared'; s.until = now + 600;
        emit('bang', OX + 50, OY - 1, 0, -0.01, 700);
        sfxWake();
      }
    }

    // ---------- звуки ----------
    const VOICE = [523, 587, 659, 784, 880, 988];
    function blip(ch, i, n) {
      if (/[\s.,]/.test(ch)) return;
      let f = VOICE[(ch.charCodeAt(0) * 7 + i) % VOICE.length];
      if (i === n - 1 && /[?]/.test(ch)) f *= 1.35;
      if (/[!]/.test(ch)) f *= 1.2;
      beep(f, 0.045, 'square', 0.05);
    }
    function sfxWake() { beep(330, 0.05, 'square', 0.06); beep(660, 0.08, 'square', 0.06, 0.06); }
    function sfxPet() { [660, 784, 988].forEach((f, i) => beep(f, 0.07, 'triangle', 0.08, i * 0.08)); }
    function sfxPoke() { beep(880, 0.04, 'square', 0.06); beep(440, 0.06, 'square', 0.05, 0.05); }
    function sfxBoot() {
      noise(0.45, { freq: 400, to: 3500, vol: 0.08 });
      [262, 330, 392, 523].forEach((f, i) => beep(f, 0.08, 'square', 0.06, 0.5 + i * 0.09));
      beep(1047, 0.12, 'square', 0.06, 0.95);
    }
    function sfxOff() { [523, 392, 262, 131].forEach((f, i) => beep(f, 0.07, 'square', 0.05, i * 0.07)); }
    function sfxGlitch() { noise(0.25, { freq: 3000, to: 300, vol: 0.12 }); beep(110, 0.15, 'sawtooth', 0.06); }

    // ---------- облачко с репликой ----------
    // Реплика печатается по букве (TYPE мс), потом висит, пока её можно прочитать.
    // Клик по облачку или по роботу: печатается — показать целиком; напечатана — закрыть.
    // o.then — что сделать, когда реплика закрылась (сама или кликом); если её перебила
    // новая реплика, then переходит к новой — цепочка не рвётся.
    const TYPE = 75;
    let sayTimer = 0, typeTimer = 0, talk = null;   // talk: { text, hold, then, typed }
    function readMs(text) { return 1800 + text.length * 45; }
    function say(text, o) {
      o = o || {};
      if (o.emotion) set(o.emotion, Math.max(o.ms || 0, text.length * TYPE + 700));
      const el = opts.bubble;
      if (!el) { if (o.then) o.then(); return; }
      clearTimeout(sayTimer); clearInterval(typeTimer);
      const prevThen = talk && talk.then;
      const then = prevThen && o.then ? () => { o.then(); prevThen(); } : (o.then || prevThen || null);
      talk = { text, hold: o.hold != null ? o.hold : readMs(text), then, typed: false };
      // в облачке сразу весь текст, ненапечатанная часть невидима: размер и
      // переносы строк известны с первой буквы — облачко не растёт и не скачет у края
      const shown = document.createElement('span'), rest = document.createElement('span');
      rest.className = 'zb-rest';
      rest.textContent = text;
      el.textContent = '';
      el.append(shown, rest);
      el.classList.remove('typed');
      el.classList.add('show');
      place(el);
      if (o.instant) {
        typedAll();
        return;
      }
      let i = 0;
      typeTimer = setInterval(() => {
        if (i >= text.length) { typedAll(); return; }
        shown.textContent = text.slice(0, i + 1);
        rest.textContent = text.slice(i + 1);
        blip(text[i], i, text.length);
        i++;
      }, TYPE);
    }
    function typedAll() {
      const el = opts.bubble;
      clearInterval(typeTimer);
      if (!talk || talk.typed) return;
      talk.typed = true;
      el.textContent = talk.text;
      // мигающий уголок «нажми — дальше»
      const nx = document.createElement('i');
      nx.className = 'zb-next';
      el.appendChild(nx);
      el.classList.add('typed');
      place(el);
      clearTimeout(sayTimer);
      sayTimer = setTimeout(closeLine, talk.hold);
    }
    function closeLine() {
      clearTimeout(sayTimer); clearInterval(typeTimer);
      if (opts.bubble) opts.bubble.classList.remove('show', 'typed');
      const then = talk && talk.then;
      talk = null;
      if (then) then();
    }
    /** Клик «дальше»: дописать реплику или закрыть её */
    function skip() {
      if (!talk) return false;
      if (!talk.typed) typedAll(); else closeLine();
      return true;
    }
    if (opts.bubble) opts.bubble.addEventListener('pointerdown', e => { e.stopPropagation(); activity(); skip(); });
    // Облачко стоит по центру над роботом; если так оно вылезает за край экрана,
    // сдвигаем его внутрь (--bx), а хвостик CSS оставляет над роботом.
    // Считаем по раскладке, без transform — анимация появления не мешает.
    function place(el) {
      const p = el.offsetParent;
      if (!p) return;
      // считаем в пикселях экрана, сдвиг (--bx) — в пикселях облачка (учёт CSS zoom)
      const z = el.currentCSSZoom || 1;
      const pr = p.getBoundingClientRect(), w = el.offsetWidth * z, pad = 10;
      const vw = document.documentElement.clientWidth;
      const left = pr.left + pr.width / 2 - w / 2;
      let bx = 0;
      if (left < pad) bx = pad - left;
      else if (left + w > vw - pad) bx = vw - pad - (left + w);
      const lim = Math.max(0, w / 2 - 14);
      bx = Math.max(-lim, Math.min(lim, bx));
      el.style.setProperty('--bx', Math.round(bx / z) + 'px');
    }
    function hush() {
      clearTimeout(sayTimer); clearInterval(typeTimer);
      talk = null;
      if (opts.bubble) opts.bubble.classList.remove('show', 'typed');
    }

    // ---------- включение / выключение / сон ----------
    function powerOff(silent) {
      hush();
      s.mode = 'off'; s.emo = 'idle'; s.until = 0; s.parts = [];
      if (!silent) sfxOff();
    }
    function wake(cb) {
      s.mode = 'boot'; s.bootAt = now; s.onBoot = cb || null; s.parts = [];
      s.lastAct = performance.now();
      sfxBoot();
    }
    function sleep() { if (s.mode === 'on') { s.emo = 'sleep'; s.until = 0; } }

    // ---------- касания ----------
    function toArt(e) {
      const r = canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
    }
    function onTap(e) {
      if (s.mode !== 'on') return;
      const wasAsleep = s.emo === 'sleep';
      activity();
      if (wasAsleep) { say('БИП?!'); return; }
      // говорит — нажатие по роботу листает реплику, а не тыкает его
      if (skip()) return;
      const p = toArt(e);
      // по куполу — погладили
      if (p.y < OY + 15 && p.x > OX + 18 && p.x < OX + 46) {
        hearts(3); sfxPet();
        set('happy', 1600);
        return;
      }
      if (p.x < OX + 2 || p.x > OX + 62 || p.y < OY || p.y > OY + 74) return;
      // тыкают слишком часто — запутался
      s.pokes = s.pokes.filter(ts => now - ts < 2500);
      s.pokes.push(now);
      if (s.pokes.length >= 5) {
        s.pokes = [];
        sfxGlitch();
        say('БИП?! БИП?!', { emotion: 'confused', ms: 2200 });
        return;
      }
      sfxPoke();
      set('scared', 350);
      setTimeout(() => { if (s.mode === 'on' && s.emo !== 'sleep' && !talk) say(lines[Math.floor(Math.random() * lines.length)], { emotion: 'hello', ms: 1800 }); }, 380);
    }
    canvas.addEventListener('pointerdown', onTap);

    // глаза следят за курсором или пальцем
    function onPoint(e) {
      const r = canvas.getBoundingClientRect();
      if (!r.width) return;
      const fx = r.left + (OX + 32) / W * r.width;
      const fy = r.top + (OY + 26) / H * r.height;
      s.target.x = Math.max(-1, Math.min(1, (e.clientX - fx) / 180));
      s.target.y = Math.max(-1, Math.min(1, (e.clientY - fy) / 180));
      activity();
    }
    addEventListener('pointermove', onPoint, { passive: true });
    addEventListener('pointerdown', onPoint, { passive: true });
    addEventListener('keydown', activity);

    // ---------- обновление ----------
    function update(dt) {
      if (s.until && now > s.until) { s.until = 0; s.emo = s.base; }

      if (s.mode === 'boot' && now - s.bootAt > 1350) {
        s.mode = 'on'; s.emo = s.base; s.lastAct = performance.now();
        const cb = s.onBoot; s.onBoot = null;
        if (cb) cb();
      }
      if (s.mode === 'on' && sleepAfter && s.emo !== 'sleep' && !s.until &&
          performance.now() - s.lastAct > sleepAfter) s.emo = 'sleep';

      // моргание раз в 2.5–5 с
      if (now > s.blinkAt) { s.blinkTill = now + 130; s.blinkAt = now + 2500 + Math.random() * 2500; }

      s.look.x += (s.target.x - s.look.x) * 0.15;
      s.look.y += (s.target.y - s.look.y) * 0.15;

      // частицы эмоций
      if (s.mode === 'on' && now > s.emitAt) {
        if (s.emo === 'sleep') { emit('zed', OX + 48, OY + 6, 0.006, -0.012, 2200); s.emitAt = now + 1100; }
        else if (s.emo === 'confused') { emit('quest', OX + 50 + Math.random() * 6, OY + 2, 0.004, -0.012, 1000); s.emitAt = now + 600; }
        else if (s.emo === 'shy') { emit('drop', OX + 55, OY + 17, 0, 0.008, 900); s.emitAt = now + 1200; }
        else if (s.emo === 'happy') { emit('spark', OX + 6 + Math.random() * 52, OY + 10 + Math.random() * 40, 0, -0.01, 500); s.emitAt = now + 140; }
      }
      for (const p of s.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
      s.parts = s.parts.filter(p => p.life > 0);

      if (s.mode === 'on' && s.emo === 'happy') s.track += dt * 0.012;
    }

    // ---------- кадр ----------
    function render() {
      g.clearRect(0, 0, W, H);
      const on = s.mode === 'on', boot = s.mode === 'boot';
      const emo = on ? s.emo : 'idle';
      const k = now - s.bootAt;

      // покачивание: верх робота «дышит», во сне медленнее; в радости подпрыгивает
      let b = 0, dx = 0;
      if (on) {
        if (emo === 'happy') { b = Math.floor(now / 260) % 2 ? -2 : 0; dx = Math.floor(now / 520) % 2 ? 1 : -1; }
        else if (emo === 'sleep') b = Math.floor(now / 1300) % 2 ? 1 : 0;
        else b = Math.floor(now / 700) % 2 ? -1 : 0;
        if (emo === 'scared' || (emo === 'confused' && Math.random() < 0.12)) dx = Math.random() < 0.5 ? -1 : 1;
      } else if (boot && k < 450) dx = Math.random() < 0.3 ? (Math.random() < 0.5 ? -1 : 1) : 0;

      const X = OX + dx, Y = OY;

      // тень
      rect(g, X + 10, Y + 73, 44, 1, 'rgba(0,0,0,.5)');
      rect(g, X + 14, Y + 74, 36, 1, 'rgba(0,0,0,.3)');
      if (on) rect(g, X + 12, Y + 73, 40, 1, 'rgba(0,229,255,.06)');

      drawTracks(X, Y);

      const pose = on ? armPose(emo, now) : [[-2, 12], [-2, 12]];
      const front = pose.front;
      const hands = front ? pose.hands : pose;
      if (!front) drawArms(X, Y + b, hands);

      // шея
      rect(g, X + 27, Y + 37 + b, 10, 5, C.line);
      rect(g, X + 28, Y + 37 + b, 8, 5, C.metal);
      rect(g, X + 28, Y + 39 + b, 8, 1, C.bodyLo);

      drawBody(X, Y + b, on, boot, k);
      if (front) drawArms(X, Y + b, hands);
      drawHead(X, Y + b, on, boot, k, emo);
      drawDome(X, Y + b, on, boot, k, emo);

      // частицы
      for (const p of s.parts) {
        const a = Math.min(1, p.life / (p.max * 0.4));
        g.globalAlpha = a;
        const x = Math.round(p.x), y = Math.round(p.y);
        if (p.type === 'heart') glow(g, x, y, P.heart, C.pink, 'rgba(255,77,109,.25)', null);
        else if (p.type === 'zed') pat(g, x, y, P.zed, C.cyan);
        else if (p.type === 'quest') pat(g, x, y, P.quest, C.yellow);
        else if (p.type === 'bang') pat(g, x, y, P.bang, C.yellow);
        else if (p.type === 'drop') pat(g, x, y, P.drop, C.cyanHi);
        else if (p.type === 'spark') rect(g, x, y, 1, 1, [C.yellow, C.cyan, C.pink, C.green][(x + y) % 4]);
        g.globalAlpha = 1;
      }
    }

    function drawTracks(X, Y) {
      box(g, X + 8, Y + 59, 48, 13, C.track, C.line, 2);
      // звенья гусеницы сверху и снизу — бегут, когда робот едет
      const ph = Math.floor(s.track) % 4;
      for (let i = 0; i < 42; i++) {
        if ((i + ph) % 4 < 2) rect(g, X + 11 + i, Y + 60, 1, 1, C.trackHi);
        if ((i - ph + 400) % 4 < 2) rect(g, X + 11 + i, Y + 70, 1, 1, C.trackHi);
      }
      // колёса
      [16, 26, 37, 47].forEach((cx, n) => {
        const x = X + cx - 2, y = Y + 63;
        pat(g, x, y, ['.ooo.', 'ommmo', 'ommmo', 'ommmo', '.ooo.'], C.metalHi, { o: C.metalHi, m: C.metal });
        // спица крутится вместе с гусеницей
        const sp = [[2, 1], [3, 2], [2, 3], [1, 2]][(ph + n) % 4];
        rect(g, x + sp[0], y + sp[1], 1, 1, C.bodyLo);
        rect(g, x + 2, y + 2, 1, 1, s.mode === 'on' ? C.cyan : C.bodyLo);
      });
    }

    function drawArms(X, Y, hands) {
      const sh = [[X + 15, Y + 45], [X + 48, Y + 45]];
      hands.forEach((h, n) => {
        const dir = n === 0 ? 1 : -1;            // правая рука — зеркально
        const [sx, sy] = sh[n];
        const hx = sx + h[0] * dir, hy = sy + h[1];
        line(g, sx, sy, hx, hy, 4, C.line);
        line(g, sx, sy, hx, hy, 2, C.metalHi);
        box(g, hx - 2, hy - 2, 5, 5, C.metal, C.line, 1);
        rect(g, hx, hy, 1, 1, s.mode === 'on' ? C.cyan : C.bodyLo);
      });
    }

    function drawBody(X, Y, on, boot, k) {
      box(g, X + 14, Y + 41, 36, 18, C.body, C.line, 2);
      rect(g, X + 16, Y + 42, 32, 1, C.bodyHi);
      rect(g, X + 15, Y + 43, 1, 13, C.bodyHi);
      rect(g, X + 16, Y + 57, 32, 1, C.bodyLo);
      // панель на груди с «0»
      box(g, X + 24, Y + 44, 16, 12, C.screen, C.metalHi, 1);
      const lit = on || (boot && k > 600);
      if (lit) glow(g, X + 29, Y + 46, P.zero, C.cyan, C.cyanDim);
      else pat(g, X + 29, Y + 46, P.zero, '#0f2a40');
      // индикаторы слева
      const t = Math.floor(now / 400);
      const leds = on ? [C.green, C.yellow, C.pink] : ['#0e1d2c', '#0e1d2c', s.mode === 'off' && t % 4 === 0 ? C.pink : '#2a0f18'];
      leds.forEach((c, i) => {
        const blink = on && (t + i) % 3 === 0;
        rect(g, X + 18, Y + 46 + i * 3, 2, 1, blink ? C.bodyLo : c);
      });
      // решётка справа
      for (let i = 0; i < 4; i++) rect(g, X + 43, Y + 46 + i * 2, 4, 1, C.bodyLo);
      // пояс и болты на плечах
      rect(g, X + 16, Y + 56, 32, 1, 'rgba(0,229,255,.35)');
      rect(g, X + 16, Y + 43, 1, 1, C.metalHi); rect(g, X + 47, Y + 43, 1, 1, C.metalHi);
    }

    function drawHead(X, Y, on, boot, k, emo) {
      // «уши»-динамики
      box(g, X + 6, Y + 21, 5, 10, C.metal, C.line, 1);
      box(g, X + 53, Y + 21, 5, 10, C.metal, C.line, 1);
      const ear = on ? (Math.floor(now / 900) % 2 ? C.cyan : C.cyanDim) : '#0e1d2c';
      rect(g, X + 7, Y + 24, 2, 4, ear);
      rect(g, X + 55, Y + 24, 2, 4, ear);

      box(g, X + 10, Y + 14, 44, 24, C.body, C.line, 2);
      rect(g, X + 12, Y + 15, 40, 1, C.bodyHi);
      rect(g, X + 11, Y + 16, 1, 20, C.bodyHi);
      rect(g, X + 12, Y + 36, 40, 1, C.bodyLo);
      // болты по углам лицевой панели
      [[12, 16], [51, 16], [12, 35], [51, 35]].forEach(([bx, by]) => rect(g, X + bx, Y + by, 1, 1, C.metalHi));

      // экран
      const sx = X + 14, sy = Y + 18, sw = 36, sh = 16;
      box(g, sx - 1, sy - 1, sw + 2, sh + 2, C.screen, C.bodyLo, 1);
      for (let j = 1; j < sh; j += 2) rect(g, sx, sy + j, sw, 1, C.scan);

      if (s.mode === 'off') {
        rect(g, sx + 2, sy + 1, 4, 1, 'rgba(255,255,255,.08)');
        rect(g, sx + 1, sy + 2, 1, 3, 'rgba(255,255,255,.08)');
        return;
      }
      if (boot) { drawBoot(sx, sy, sw, sh, k); return; }

      const f = FACES[emo];
      if (f.dim) g.globalAlpha = 0.55;
      // бегущая полоса развёртки
      rect(g, sx, sy + Math.floor(now / 70) % sh, sw, 1, 'rgba(0,229,255,.07)');

      const blink = f.blink && now < s.blinkTill;
      const lx = f.look ? Math.round(s.look.x * 2 * f.look / (f.look > 1 ? 1.4 : 1)) : 0;
      const ly = f.look ? Math.round(s.look.y * 1.2) : 0;
      const L = blink ? P.eyeBlink : P[f.l];
      const R = blink ? P.eyeBlink : P[f.r];
      const ey = blink ? 8 : f.ey;
      const ry = blink ? 8 : (f.ry || f.ey);
      glow(g, sx + 9 + lx, sy + ey + ly, L, C.cyan, C.cyanDim);
      glow(g, sx + 23 + lx, sy + ry + ly, R, C.cyan, C.cyanDim);
      // блик в открытых глазах
      if (!blink && (f.l === 'eye' || f.l === 'eyeBig')) {
        rect(g, sx + 10 + lx, sy + ey + 1 + ly, 1, 1, C.cyanHi);
        if (f.r === f.l) rect(g, sx + 24 + lx, sy + ry + 1 + ly, 1, 1, C.cyanHi);
      }
      const m = P[f.m];
      glow(g, sx + 18 - Math.floor(m[0].length / 2) + Math.round(lx / 2), sy + f.my, m, C.cyan, C.cyanDim, { p: C.pink });
      if (f.cheeks) {
        rect(g, sx + 5, sy + 11, 3, 1, C.pinkSoft);
        rect(g, sx + 28, sy + 11, 3, 1, C.pinkSoft);
      }
      g.globalAlpha = 1;
      // блик стекла
      rect(g, sx + 1, sy, 3, 1, 'rgba(255,255,255,.12)');
    }

    // загрузка: помехи → линия → глаза открываются
    function drawBoot(sx, sy, sw, sh, k) {
      if (k < 450) {
        for (let i = 0; i < 45; i++) {
          rect(g, sx + Math.floor(Math.random() * sw), sy + Math.floor(Math.random() * sh), 1 + (Math.random() < 0.2), 1,
            Math.random() < 0.3 ? C.cyanHi : C.cyanDim);
        }
      } else if (k < 800) {
        const w = Math.max(2, Math.round(sw * (k - 450) / 350));
        rect(g, sx + Math.round((sw - w) / 2), sy + 8, w, 1, C.cyan);
        rect(g, sx + Math.round((sw - w) / 2), sy + 7, w, 1, C.cyanDim);
        rect(g, sx + Math.round((sw - w) / 2), sy + 9, w, 1, C.cyanDim);
      } else {
        const open = (k > 950 && k < 1100) || k > 1200;
        const E = open ? P.eye : P.eyeBlink;
        const ey = open ? 4 : 8;
        glow(g, sx + 9, sy + ey, E, C.cyan, C.cyanDim);
        glow(g, sx + 23, sy + ey, E, C.cyan, C.cyanDim);
      }
    }

    function drawDome(X, Y, on, boot, k, emo) {
      const dx = X + 20, dy = Y + 5;
      for (const p of DOME.px) {
        rect(g, dx + p.i, dy + p.j, 1, 1, p.edge ? C.domeLine : C.domeIn);
      }
      // нейроны «мозга»: пока мозг почти пустой — горят редкие огоньки
      const brain = opts.brain == null ? 0.25 : opts.brain;
      const awake = on || (boot && k > 800);
      DOME.neurons.forEach((n, i) => {
        let c = '#2a1650';
        if (awake) {
          const tw = (Math.floor(now / 350) + n.seed) % 10;
          if (n.seed / 10 < brain || tw === 0) c = emo === 'sleep' ? '#3a1f6e' : (tw < 3 ? C.pink : C.purple);
        }
        rect(g, dx + n.i, dy + n.j, 1, 1, c);
      });
      // блик на стекле
      rect(g, dx + 6, dy + 2, 3, 1, 'rgba(255,255,255,.35)');
      rect(g, dx + 4, dy + 3, 2, 1, 'rgba(255,255,255,.25)');
      rect(g, dx + 3, dy + 4, 1, 2, 'rgba(255,255,255,.18)');

      // антенна
      rect(g, X + 31, Y - 1, 2, 6, C.line);
      rect(g, X + 31, Y, 2, 5, C.metalHi);
      let ball = '#1a2a40';
      if (on) {
        const fast = emo === 'curious' || emo === 'scared' ? 150 : 600;
        const blinkOn = Math.floor(now / fast) % 2 === 0;
        if (emo === 'happy') ball = [C.yellow, C.pink, C.cyan, C.green][Math.floor(now / 150) % 4];
        else if (emo === 'sleep') ball = '#4a4000';
        else ball = blinkOn ? C.yellow : C.orange;
      } else if (boot && k > 800) ball = C.yellow;
      box(g, X + 30, Y - 5, 4, 4, ball, C.line, 1);
      if (on && emo !== 'sleep') rect(g, X + 31, Y - 4, 1, 1, '#fffbe0');
    }

    function frame(t) {
      raf = requestAnimationFrame(frame);
      const dt = Math.max(0, Math.min(50, t - now));
      now = t;
      if (canvas.offsetParent === null) return;   // экран скрыт — не рисуем
      update(dt);
      render();
    }
    raf = requestAnimationFrame(frame);

    return {
      set, say, hush, skip, sleep, powerOff, wake,
      get speaking() { return !!talk; },
      /** Нарисовать кадр сразу (для проверок: в фоновой вкладке кадры не идут) */
      draw() { now = performance.now(); update(16); render(); },
      hearts,
      /** Сколько «мозга» горит в куполе: 0…1 — растёт, пока НУЛИК учится */
      brain(v) { opts.brain = Math.max(0, Math.min(1, v)); },
      get brainLevel() { return opts.brain == null ? 0.25 : opts.brain; },
      get emotion() { return s.mode === 'on' ? s.emo : s.mode; },
      /** Целый масштаб, чтобы робот влез в maxW×maxH */
      fit(maxW, maxH, min, max) {
        const sc = Math.max(min || 1, Math.min(max || 6, Math.floor(Math.min(maxW / W, maxH / H))));
        canvas.style.width = W * sc + 'px';
        canvas.style.height = H * sc + 'px';
        return sc;
      },
      destroy() {
        const index = all.findIndex(bot => bot.destroy === this.destroy);
        if (index >= 0) all.splice(index, 1);
        cancelAnimationFrame(raf);
        canvas.removeEventListener('pointerdown', onTap);
        removeEventListener('pointermove', onPoint);
        removeEventListener('pointerdown', onPoint);
        removeEventListener('keydown', activity);
      },
    };
  }

  // все созданные роботы — для проверок из консоли
  const all = [];
  window.ZeroBot = { create: (c, o) => { const b = create(c, o); all.push(b); return b; }, all, W, H };
})();
