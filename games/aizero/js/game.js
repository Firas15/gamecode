/* ============================================================
   AI ZERO — игра про машинное обучение
   Игрок учит робота НУЛИКА готовить данные: 10 уровней по порядку.
   Партию ведёт сервер (api/aizero.php): уровень — это ран из
   api/ping-game.php, открыт ли уровень и пройден ли он, решает сервер.

   Здесь общее: экраны, звук, фон, меню, паспорт навыков, связь
   с сервером и «окружение» уровня. Механика каждого уровня — в своём
   файле (js/level1.js …), уровни без файла пока заглушки.

   1. Звук             4. Как играть, паспорт навыков
   2. Звёздный фон     5. Сервер
   3. Меню             6. Уровень и итог
   ============================================================ */
(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ============================================================
  // 1. ЗВУК — 8-битные «пики» без файлов
  // ============================================================
  let audioCtx = null;
  let soundOn = true;
  try { soundOn = localStorage.getItem('gc_aizero_sound') !== '0'; } catch (e) { /* приватный режим */ }

  function beep(freq, dur, shape = 'square', vol = 0.12, delay = 0) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const t = audioCtx.currentTime + delay;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = shape; osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(t); osc.stop(t + dur);
    } catch (e) { /* без звука */ }
  }
  // Белый шум через фильтр — помехи при включении робота и «глюки»
  let noiseBuf = null;
  function noise(dur, opts = {}) {
    if (!soundOn) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      if (!noiseBuf) {
        noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const t = audioCtx.currentTime + (opts.delay || 0);
      const src = audioCtx.createBufferSource(), f = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
      src.buffer = noiseBuf;
      f.type = opts.filter || 'bandpass';
      f.frequency.setValueAtTime(opts.freq || 1500, t);
      if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
      g.gain.setValueAtTime(opts.vol || 0.15, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(f); f.connect(g); g.connect(audioCtx.destination);
      src.start(t); src.stop(t + dur);
    } catch (e) { /* без звука */ }
  }
  const sfx = {
    click:  () => beep(440, 0.04, 'square', 0.07),
    locked: () => { beep(200, 0.06, 'square', 0.08); beep(150, 0.1, 'square', 0.08, 0.06); },
    start:  () => { beep(392, 0.06); beep(523, 0.1, 'square', 0.12, 0.07); },
    win:    () => [523, 659, 784, 1047].forEach((n, i) => beep(n, 0.12, 'square', 0.12, i * 0.09)),
  };
  function renderSoundBtn() { $('btn-sound').textContent = soundOn ? 'ЗВУК: ВКЛ' : 'ЗВУК: ВЫКЛ'; }
  $('btn-sound').addEventListener('click', () => {
    soundOn = !soundOn;
    try { localStorage.setItem('gc_aizero_sound', soundOn ? '1' : '0'); } catch (e) { /* ок */ }
    renderSoundBtn(); sfx.click();
  });
  renderSoundBtn();

  // ============================================================
  // 2. ЗВЁЗДНЫЙ ФОН — тот же, что в остальных играх
  // ============================================================
  (function stars() {
    const canvas = $('stars-canvas');
    const ctx = canvas.getContext('2d');
    let list = [];
    function resize() {
      canvas.width = innerWidth; canvas.height = innerHeight;
      list = Array.from({ length: 110 }, () => ({
        x: Math.random() * canvas.width, y: Math.random() * canvas.height,
        r: Math.random() * 1.4 + 0.3, a: Math.random(), s: Math.random() * 0.008 + 0.003,
      }));
    }
    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const s of list) {
        s.a += s.s; if (s.a > 1 || s.a < 0) s.s *= -1;
        ctx.fillStyle = `rgba(200,216,240,${s.a * 0.45})`;
        ctx.fillRect(s.x, s.y, s.r * 1.4, s.r * 1.4);
      }
      requestAnimationFrame(draw);
    }
    addEventListener('resize', resize);
    resize(); draw();
  })();

  // ============================================================
  // ДАННЫЕ — 10 уровней. Названия только для показа:
  // сколько уровней и какие открыты, знает сервер (includes/aizero.php)
  // ============================================================
  const PALETTE = ['#00e5ff', '#39ff14', '#f5d800', '#ff8c1a', '#ff4d6d', '#b24bff'];
  const LEVELS = [
    'ПРОБУЖДЕНИЕ',
    'ОХОТА ЗА ОБРАЗЦАМИ',
    'СЛОМАННЫЙ МОСТ',
    'ВЫБРОСЫ',
    'ДУБЛИ',
    'БАЛАНС',
    'МАСШТАБ',
    'TRAIN / TEST',
    'ГРАНИЦА',
    'ЭКЗАМЕН',
  ].map((name, i) => ({ id: i + 1, name, color: PALETTE[i % PALETTE.length] }));

  // Паспорт навыков: за каждый пройденный уровень НУЛИК получает навык
  const SKILLS = [
    'УЧУСЬ НА ДАННЫХ', 'ПОДБОР ОБУЧАЮЩИХ ПРИМЕРОВ', 'ЧИНЮ ПРОПУСКИ', 'ЛОВЛЮ ВЫБРОСЫ', 'УБИРАЮ ДУБЛИ',
    'ДЕРЖУ БАЛАНС', 'ВЫРАВНИВАЮ МАСШТАБ', 'ПРОВЕРЯЮСЬ ЧЕСТНО', 'ПРОВОЖУ ГРАНИЦУ', 'СДАЛ ЭКЗАМЕН',
  ];
  // «Память НУЛИКА» — короткая теория уровня (HTML: тексты наши, не от игрока)
  const MEMORY = {
    1: {
      title: 'ДАННЫЕ > ОБУЧЕНИЕ > ПРЕДСКАЗАНИЕ',
      lines: [
        'Модель не видит мир. На вход ей приходят только числа с датчиков — <b>признаки</b>.',
        'Один объект — одна <b>строка</b> таблицы, один признак — один <b>столбец</b>. Число без единиц измерения — <b>шум</b>: его отбрасывают.',
        '<b>Метка</b> — правильный ответ, который дал человек. Строки с признаками и метками — <b>обучающая выборка</b>.',
        'Обученная модель получает признаки нового объекта и ищет самые похожие примеры. Так работает <b>метод ближайших соседей</b> (kNN).',
        'Банан и лимон оба жёлтые: по одному признаку их не различить. Нужно <b>несколько признаков</b>.',
        'Модель знает только то, что было в данных. Объект, которого не было в выборке, она <b>не узнает</b>.',
      ],
    },
    2: {
      title: 'ПРИМЕРЫ, КОТОРЫХ НЕ ХВАТАЛО',
      lines: [
        'По ошибке можно понять, <b>какого примера не хватает</b> в учебной выборке.',
        'Короткий банан помог узнать похожие бананы. Понадобился и крупный лимон, чтобы НУЛИК снова различал оба фрукта.',
        'После обучения проверь и старые ошибки, и <b>новые примеры</b>.',
      ],
    },
    3: {
      title: 'КАК ЗАПОЛНИТЬ ПРОПУСК',
      lines: [
        'Если весы молчат, вес <b>неизвестен</b>. Это не ноль.',
        'Чтобы заполнить пропуск, найди <b>похожий пример</b>. Для двух близких по размеру фруктов мы взяли средний вес.',
        'Знак ≈ означает «примерно». Когда сможешь, <b>проверь догадку</b> настоящим измерением.',
      ],
    },
  };

  // Пиксельный замок (SVG, без эмодзи)
  const LOCK = '<svg class="lc-lock" viewBox="0 0 7 8" shape-rendering="crispEdges" aria-hidden="true">' +
    '<path fill="#5a7a9a" d="M2 0h3v1h1v3H5V1H2v3H1V1h1z"/><path fill="#5a7a9a" d="M0 4h7v4H0z"/><path fill="#080c14" d="M3 5h1v2H3z"/></svg>';

  // ============================================================
  // ЭКРАНЫ И ВСПЛЫВАШКИ
  // ============================================================
  const screens = { menu: $('s-menu'), howto: $('s-howto'), passport: $('s-passport'), game: $('s-game'), result: $('s-result') };
  let screen = 'menu';
  function show(name) {
    screen = name;
    Object.entries(screens).forEach(([k, el]) => el.classList.toggle('active', k === name));
    document.body.classList.toggle('in-game', name === 'game');
    if (name === 'menu') loadProgress();
  }
  function toast(text, bad) {
    const t = document.createElement('div');
    t.className = 'toast' + (bad ? ' bad' : '');
    t.textContent = text;
    $('toasts').appendChild(t);
    setTimeout(() => t.remove(), 3100);
  }

  // ============================================================
  // МАСШТАБ ИНТЕРФЕЙСА НА ПК
  // На большом мониторе интерфейс увеличивается одним множителем
  // (CSS zoom) шагом 1/8 — ровно настолько, чтобы всё помещалось в окно
  // без прокрутки. MENU_H — высота меню при масштабе 1; шапка уровня
  // масштабируется так же. Сцену уровня подгоняет fitStage(): один масштаб
  // на весь уровень — по STAGE_H, высоте самого высокого этапа.
  // Пиксель-арт (робот, сканер, плитки таблицы) — целое число экранных
  // пикселей на пиксель рисунка.
  // ============================================================
  // Телефон (до 760px) — без прокрутки: меню и сцена уровня свёрстаны под
  // экран 375×667; на экране ниже zoom чуть уменьшается (до 0.75).
  const BASE_W = 1280, MENU_H = 780, PHONE_MENU_H = 645;
  const isPhone = () => innerWidth <= 760;
  let UI = 1, UI_GAME = 1;
  function zoomFor(h) {
    if (isPhone()) return Math.max(0.75, Math.min(1, Math.floor(innerHeight / PHONE_MENU_H * 16 + 1e-6) / 16));
    const z = Math.min(innerWidth / BASE_W, innerHeight / h);
    return Math.max(1, Math.min(2, Math.floor(z * 8) / 8));
  }
  /** Масштаб рисунка в CSS-пикселях для zoom z: около base, но целое число экранных пикселей.
      up = false — не крупнее base (чтобы не выросла высота уровня) */
  function artScale(base, z, up) {
    const d = base * z;
    return Math.max(1, up === false ? Math.floor(d + 1e-6) : Math.round(d)) / z;
  }
  function applyUi() {
    UI = zoomFor(MENU_H);
    UI_GAME = UI;
    const st = document.documentElement.style;
    st.setProperty('--ui', UI);
    st.setProperty('--ui-game', UI_GAME);
    st.setProperty('--art16', 16 * artScale(2, UI_GAME) + 'px');
  }
  applyUi();

  // ============================================================
  // РОБОТ НУЛИК (js/robot.js) и СКАНЕР (js/scanner.js)
  // ============================================================
  const voice = { beep, noise };
  const menuBot = ZeroBot.create($('zero-menu'), Object.assign({
    bubble: $('zero-menu-bubble'), sleepAfter: 20000,
    lines: ['БИП?', 'БИП-БУП!', 'НУЛИК. ЭТО Я?', 'УЧИ МЕНЯ!'],
  }, voice));
  function fitMenu() { const s = isPhone() ? 1 : artScale(2, UI); menuBot.fit(ZeroBot.W * s, ZeroBot.H * s, s, s); }
  fitMenu();

  const levelBot = ZeroBot.create($('zero-level'), Object.assign({
    bubble: $('zero-level-bubble'), sleepAfter: 45000,
  }, voice));
  const scanner = AIZScanner.create($('scan-cv'));

  // Робот и сканер на уровне — ×2 (крупнее их делает zoom сцены), целое число
  // экранных пикселей и не больше задуманного: тогда сцена, подогнанная по
  // высоте с роботом ×2, влезает всегда. Телефон: робот ×1.5, сканер ×1.
  function artFit(rs, ss) { levelBot.fit(ZeroBot.W * rs, ZeroBot.H * rs, rs, rs); scanner.fit(ss); }
  function artDesign() { if (isPhone()) artFit(1.5, 1); else artFit(2, 2); }
  function fitLevel() {
    if (isPhone()) artFit(1.5, 1);
    // меньше 1 целые пиксели дали бы робота в 1 экранный пиксель — слишком мелко: тогда ровно ×2
    else { const s = FIT >= 1 ? artScale(2, FIT, false) : 2; artFit(s, s); }
    stageEl.style.setProperty('--art16', 16 * artScale(2, FIT) + 'px');
  }

  // МАСШТАБ СЦЕНЫ (только ПК): FIT — итоговый zoom сцены на экране, шаг 1/16.
  // Вёрстка статична весь уровень: масштаб выбирается при старте (и при смене
  // размера окна) так, чтобы без прокрутки влез любой этап. STAGE_H — высота
  // самого высокого этапа при zoom 1 (робот ×2, место под таблицу занято с
  // начала уровня). Новый уровень обязан влезать в STAGE_H; если вдруг не влез —
  // сцена уменьшится, а не уедет под прокрутку.
  const stageEl = $('stage');
  const STEP = 1 / 16, MIN_FIT = 0.75, STAGE_H = 720, PHONE_STAGE_H = 566;
  let FIT = 1, growUntil = 0;
  function setFit(t) { FIT = t; stageEl.style.zoom = t / UI_GAME; fitLevel(); }
  function fitStage(free) {
    if (free) growUntil = performance.now() + 1500;
    if (screen !== 'game' || stageEl.classList.contains('bridge-stage')) return;
    const was = FIT, phone = isPhone();
    const avail = $('field').clientHeight * UI_GAME;   // высота поля на экране
    artDesign();
    const nat = Math.max(phone ? PHONE_STAGE_H : STAGE_H, stageEl.offsetHeight); // высота сцены без zoom
    fitLevel();
    if (!avail || !nat) return;
    const maxT = phone ? 1 : Math.min(innerWidth / BASE_W, 2);
    const t = Math.max(MIN_FIT, Math.floor(Math.min(maxT, avail / nat) / STEP + 1e-6) * STEP);
    if (t > FIT && performance.now() > growUntil) return;
    if (t !== FIT) setFit(t);
    // на всякий случай: если всё же не влезла — ещё на шаг меньше
    while (FIT > MIN_FIT && stageEl.offsetHeight * FIT > avail + 1) setFit(FIT - STEP);
    if (FIT !== was) resizeHooks.forEach(fn => fn());
  }
  const stageRO = new ResizeObserver(() => fitStage(false));
  stageRO.observe(stageEl);
  stageRO.observe($('field'));
  // и на любое изменение содержимого уровня (одна проверка на пачку изменений)
  let fitQueued = false;
  new MutationObserver(() => {
    if (fitQueued) return;
    fitQueued = true;
    queueMicrotask(() => { fitQueued = false; fitStage(false); });
  }).observe($('s-game'), { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });

  let resizeHooks = [];
  addEventListener('resize', () => {
    applyUi();
    fitMenu();
    if (screen !== 'game') return;
    fitLevel();
    resizeHooks.forEach(fn => fn());
    fitStage(true);
  });

  // ============================================================
  // 3. МЕНЮ — карточки уровней; закрытые с замком
  // ============================================================
  let done = 0;   // сколько уровней пройдено (по ответу сервера)

  function renderLevels() {
    $('level-cards').innerHTML = LEVELS.map(l => {
      const locked = l.id > done + 1;
      return `<button class="level-card${locked ? ' locked' : ''}${l.id <= done ? ' done' : ''}" type="button" data-level="${l.id}"
        style="--c:${l.color}" aria-label="Уровень ${l.id}: ${esc(l.name)}${locked ? ' (закрыт)' : ''}">
        ${locked ? LOCK : ''}
        <span class="lc-num pixel-text">${String(l.id).padStart(2, '0')}</span>
        <span class="lc-name pixel-text">${esc(l.name)}</span>
      </button>`;
    }).join('');
  }

  async function loadProgress() {
    try {
      const res = await fetch(API, { credentials: 'same-origin', cache: 'no-store' });
      const data = await res.json();
      if (data && data.ok) {
        done = Number(data.done) || 0;
        // гостю — подсказка, что прогресс живёт только в этом браузере
        $('guest-note').classList.toggle('hidden', data.saved !== false);
      }
    } catch (e) { /* покажем по последнему известному */ }
    renderLevels();
  }

  $('level-cards').addEventListener('click', e => {
    const b = e.target.closest('[data-level]');
    if (!b) return;
    const id = Number(b.dataset.level);
    if (b.classList.contains('locked')) {
      sfx.locked();
      b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
      toast('Сначала пройди уровень ' + (id - 1), true);
      return;
    }
    sfx.click();
    startLevel(id);
  });

  // ============================================================
  // 4. КАК ИГРАТЬ — текст появится вместе с уровнями
  // ============================================================
  $('btn-howto').addEventListener('click', () => { sfx.click(); show('howto'); });
  $('btn-howto-back').addEventListener('click', () => { sfx.click(); show('menu'); });

  // ============================================================
  // ПАСПОРТ НАВЫКОВ И «ПАМЯТЬ НУЛИКА»
  // ============================================================
  function passportHtml(n, fresh) {
    return LEVELS.map((l, i) => {
      const got = l.id <= n;
      return `<button class="skill${got ? ' got' : ''}${fresh === l.id ? ' fresh' : ''}" type="button" data-skill="${l.id}"
        style="--c:${l.color}" ${got ? '' : 'disabled'} aria-label="${got ? esc(SKILLS[i]) : 'Навык закрыт'}">
        <span class="sk-num pixel-text">${String(l.id).padStart(2, '0')}</span>
        <span class="sk-name pixel-text">${got ? esc(SKILLS[i]) : '???'}</span>
      </button>`;
    }).join('');
  }
  function memoryHtml(id) {
    const m = MEMORY[id];
    if (!m) return `<div class="mem-h pixel-text">// ПАМЯТЬ НУЛИКА #${id}</div><p class="mem-empty pixel-text">Эта карточка появится вместе с уровнем.</p>`;
    return `<div class="mem-h pixel-text">// ПАМЯТЬ НУЛИКА #${id}</div>
      <div class="mem-title pixel-text">${m.title}</div>
      <ul class="mem-list">${m.lines.map(t => `<li>${t}</li>`).join('')}</ul>`;
  }
  function openPassport() {
    $('passport').innerHTML = passportHtml(done);
    $('p-memory').classList.add('hidden');
    show('passport');
  }
  $('btn-passport').addEventListener('click', () => { sfx.click(); openPassport(); });
  $('btn-pass-back').addEventListener('click', () => { sfx.click(); show('menu'); });
  $('passport').addEventListener('click', e => {
    const b = e.target.closest('.skill.got');
    if (!b) return;
    sfx.click();
    $('passport').querySelectorAll('.skill').forEach(s => s.classList.toggle('on', s === b));
    $('p-memory').innerHTML = memoryHtml(Number(b.dataset.skill));
    $('p-memory').classList.remove('hidden');
  });

  // ============================================================
  // 5. СЕРВЕР
  // ============================================================
  const API = '../../api/aizero.php';
  let run = null;   // { run_id, run_token } — выдаёт api/ping-game.php

  async function api(action, extra) {
    if (!run) throw new Error('Уровень не начат');
    const res = await fetch(API, {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.assign({ action, run_id: run.run_id, run_token: run.run_token }, extra || {})),
    });
    let data = null;
    try { data = await res.json(); } catch (e) { /* не JSON */ }
    if (!res.ok || !data || data.ok !== true) throw new Error((data && data.error) || ('HTTP ' + res.status));
    return data;
  }

  // ============================================================
  // 6. УРОВЕНЬ: общее «окружение», которое получает модуль уровня
  //    (js/level1.js и следующие)
  // ============================================================
  let level = null;
  let busy = false;
  let token = 0;          // номер запуска: старые таймеры уровня не трогают новый
  let mod = null;         // запущенный модуль уровня

  // звуки уровня
  Object.assign(sfx, {
    plug:   () => { beep(180, 0.05, 'square', 0.1); beep(900, 0.05, 'square', 0.08, 0.05); },
    spark:  () => { noise(0.2, { freq: 4000, to: 800, vol: 0.14 }); beep(90, 0.12, 'sawtooth', 0.07); },
    ok:     () => { beep(660, 0.05, 'square', 0.08); beep(990, 0.07, 'square', 0.08, 0.05); },
    bad:    () => { beep(220, 0.08, 'square', 0.09); beep(160, 0.12, 'square', 0.09, 0.08); },
    crunch: () => { noise(0.16, { freq: 900, to: 200, vol: 0.16, filter: 'lowpass' }); },
    row:    () => [523, 784, 1047].forEach((n, i) => beep(n, 0.08, 'square', 0.09, i * 0.07)),
    scan:   () => noise(0.9, { freq: 600, to: 2400, vol: 0.05 }),
  });

  function setTask(main, sub, bad) {
    const m = $('task-main');
    m.textContent = main;
    m.classList.toggle('bad', !!bad);
    m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop');
    if (sub != null) $('task-sub').textContent = sub;
  }

  // пиксельные частицы: разлетаются из центра элемента
  function burst(el, colors, n) {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('div');
      p.className = 'px-particle';
      const a = Math.random() * Math.PI * 2, d = 24 + Math.random() * 46;
      p.style.left = cx + 'px'; p.style.top = cy + 'px';
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--dx', Math.round(Math.cos(a) * d / 4) * 4 + 'px');
      p.style.setProperty('--dy', Math.round(Math.sin(a) * d / 4) * 4 + 'px');
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 950);
    }
  }
  // где на экране купол робота
  function domePoint() {
    const r = $('zero-level').getBoundingClientRect();
    return { x: r.left + r.width * 44 / ZeroBot.W, y: r.top + r.height * 27 / ZeroBot.H };
  }
  // пиксели из элемента улетают в купол — «запомнил»
  function flyToDome(el, colors, n) {
    const r = el.getBoundingClientRect(), d = domePoint();
    for (let i = 0; i < n; i++) {
      const p = document.createElement('div');
      p.className = 'px-dot';
      const x = r.left + Math.random() * r.width, y = r.top + Math.random() * r.height;
      p.style.left = x + 'px'; p.style.top = y + 'px';
      p.style.background = colors[i % colors.length];
      document.body.appendChild(p);
      const a = p.animate([
        { transform: 'translate(0,0)', opacity: 1 },
        { transform: `translate(${d.x - x}px, ${d.y - y}px)`, opacity: 0.9 },
      ], { duration: 500 + Math.random() * 250, delay: i * 18, easing: 'steps(10)', fill: 'forwards' });
      a.onfinish = () => p.remove();
    }
  }
  // «каша» из чисел летит из сканера в голову робота
  function garbage(text) {
    const s = $('scan-cv').getBoundingClientRect(), d = domePoint();
    const p = document.createElement('div');
    p.className = 'garb pixel-text';
    p.textContent = text;
    const x = s.left + s.width * (0.3 + Math.random() * 0.4), y = s.top + s.height * 0.4;
    p.style.left = x + 'px'; p.style.top = y + 'px';
    p.style.color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
    document.body.appendChild(p);
    const a = p.animate([
      { transform: 'translate(-50%,-50%)', opacity: 0 },
      { transform: `translate(calc(-50% + ${(d.x - x) / 2}px), calc(-50% + ${(d.y - y) / 2 - 40}px))`, opacity: 1, offset: 0.45 },
      { transform: `translate(calc(-50% + ${d.x - x}px), calc(-50% + ${d.y - y + 20}px))`, opacity: 0 },
    ], { duration: 1100, easing: 'steps(12)', fill: 'forwards' });
    a.onfinish = () => p.remove();
    beep(400 + Math.random() * 900, 0.03, 'square', 0.04);
  }

  // ============================================================
  // ТАБЛИЦА ДАННЫХ (справа, на телефоне — под полем)
  // cols: [{ t, kind: 'obj' | 'feat' | 'label', icon }] — признаки подряд
  // объединяются шапкой «ПРИЗНАКИ», метка отделена как ответ.
  // Значение ячейки: строка или { t, sw } (sw — цвет квадратика).
  // ============================================================
  let tCols = [], tRows = 0, tFilled = 0;
  function buildTable(cols, n) {
    tCols = cols.map(c => typeof c === 'string' ? { t: c, kind: 'feat' } : c);
    tRows = n; tFilled = 0;
    const nFeat = tCols.filter(c => c.kind === 'feat').length;
    let top = '', sub = '', featDone = false;
    for (const c of tCols) {
      const ic = c.icon ? c.icon : '';
      if (c.kind === 'feat') {
        if (!featDone) { featDone = true; top += `<th class="th-group" colspan="${nFeat}">ПРИЗНАКИ</th>`; }
        sub += `<th class="th-feat">${ic}${esc(c.t)}</th>`;
      } else {
        top += `<th class="th-${c.kind}" rowspan="2">${ic}${esc(c.t)}</th>`;
      }
    }
    $('dt').innerHTML = `<thead><tr>${top}</tr><tr>${sub}</tr></thead>
      <tbody>${Array.from({ length: n }, (_, i) =>
        `<tr class="empty">${tCols.map(c => cellHtml(c, c.kind === 'obj' ? i + 1 : null)).join('')}</tr>`).join('')}</tbody>`;
    tableCount();
  }
  let shownFilled = 0, peekTimer = 0;
  function tableCount() {
    const txt = tRows ? `${tFilled}/${tRows}` : '';
    $('dt-count').textContent = txt;
    $('dt-btn-n').textContent = txt;
    // новая строка — кнопка «ТАБЛИЦА» мигает (на телефоне саму таблицу не видно)
    if (tFilled > shownFilled) { const b = $('btn-table'); b.classList.remove('ping'); void b.offsetWidth; b.classList.add('ping'); }
    shownFilled = tFilled;
  }
  // телефон: таблица — панель снизу
  function openTable(on) { clearTimeout(peekTimer); $('dtable').classList.toggle('open', on); }
  $('btn-table').addEventListener('click', () => { sfx.click(); openTable(!$('dtable').classList.contains('open')); });
  $('dtable').addEventListener('click', () => { if (isPhone()) openTable(false); });
  function cellInner(c, v, pic) {
    const t = v != null && typeof v === 'object' ? v.t : v;
    if (c.kind === 'obj') {
      return `<span class="dt-tile${pic ? '' : ' empty'}">${pic ? `<img src="${fruitPic(pic)}" alt="">` : ''}<b class="dt-num">${esc(t)}</b></span>`;
    }
    if (t == null || t === '') return '<span class="dt-none">—</span>';
    if (c.kind === 'label') return `<span class="dt-tag${t === '?' ? ' q' : ''}">${esc(t)}</span>`;
    const sw = v && typeof v === 'object' && v.sw ? `<i class="dt-sw" style="background:${esc(v.sw)}"></i>` : '';
    return sw + esc(t);
  }
  function cellHtml(c, v, pic) { return `<td class="c-${c.kind}">${cellInner(c, v, pic)}</td>`; }

  // картинка фрукта для строки таблицы: тот же пиксельный спрайт, что в сканере
  const picCache = {};
  function fruitPic(kind) {
    if (picCache[kind]) return picCache[kind];
    const c = document.createElement('canvas');
    c.width = c.height = 16;
    const g = c.getContext('2d'), sp = AIZScanner.sprite(kind);
    for (const [x, y, col] of sp.px.concat(sp.extra)) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    return (picCache[kind] = c.toDataURL());
  }
  // vals — значения по столбцам; pic — фрукт для плитки объекта (для человека, не для модели)
  function addRow(vals, pic) {
    const tr = $('dt').querySelector('tbody tr.empty');
    if (!tr) return;
    tr.classList.remove('empty');
    tr.innerHTML = tCols.map((c, i) => cellHtml(c, vals[i], c.kind === 'obj' ? pic : null)).join('');
    tr.classList.add('new');
    setTimeout(() => tr.classList.remove('new'), 800);
    tFilled++; tableCount();
  }
  function flashColumn(i) {
    $('dt').querySelectorAll(`tr > :nth-child(${i + 1})`).forEach(c => c.classList.add('flash'));
  }

  // ячейки таблицы и подсветка строк (строки и столбцы — с нуля)
  function rowEl(i) { return $('dt').querySelectorAll('tbody tr')[i] || null; }
  function setCell(i, col, text) {
    const tr = rowEl(i);
    const td = tr && tr.children[col];
    if (!td) return;
    td.innerHTML = cellInner(tCols[col] || { kind: 'feat' }, text);
    td.classList.remove('pop'); void td.offsetWidth; td.classList.add('pop');
  }
  function rowClass(i, cls, on) { const tr = rowEl(i); if (tr) tr.classList.toggle(cls, on); }

  // цель уровня и этапы пути данных: ctx.pipe(['ДАТЧИКИ', …], 0, 'ЦЕЛЬ: …')
  function setPipe(steps, active, goal) {
    $('pipe').classList.remove('hidden');
    if (goal != null) $('pipe-goal').textContent = goal;
    $('pipe-steps').innerHTML = steps.map((t, i) =>
      `<li class="${i < active ? 'done' : i === active ? 'on' : ''}">${esc(t)}</li>`).join('');
  }
  // «что видит НУЛИК»: null — спрятать
  function setEye(html) {
    $('eye').classList.toggle('hidden', html == null);
    if (html != null) $('eye-body').innerHTML = html;
  }

  function makeCtx(my) {
    const alive = () => my === token && screen === 'game';
    return {
      bot: levelBot, scanner, sfx, beep, noise, toast,
      fruitPic,
      stage: stageEl,
      scan: $('scan'),
      work: $('work'),
      alive,
      later(fn, ms) { setTimeout(() => { if (alive()) fn(); }, ms); },
      task: setTask,
      act: body => api('act', body),
      finish: finishLevel,
      onResize(fn) { resizeHooks.push(fn); },
      showScanner(on) { $('scan').classList.toggle('hidden', !on); },
      showTable(on) {
        const t = $('dtable'), first = on && t.classList.contains('hidden');
        if (first) { t.classList.remove('dt-in'); void t.offsetWidth; t.classList.add('dt-in'); }
        if (!on) { t.classList.remove('dt-in'); openTable(false); }
        t.classList.toggle('hidden', !on); $('stage').classList.toggle('with-table', on);
        $('btn-table').classList.toggle('hidden', !on);
        // телефон: таблица выезжает сама на пару секунд — показать, где она живёт
        if (first && isPhone()) peekTimer = setTimeout(() => { openTable(true); peekTimer = setTimeout(() => openTable(false), 2800); }, 400);
      },
      table: buildTable, addRow, flashColumn, setCell, rowClass, rowEl,
      pipe: setPipe, eye: setEye,
      burst, flyToDome, garbage,
    };
  }

  function stopLevel() {
    token++;
    if (mod && mod.stop) mod.stop();
    mod = null;
    resizeHooks = [];
    levelBot.hush();
    scanner.clear();
    // полосу этапов и «что видит НУЛИК» не прячем: экран уровня ещё гаснет,
    // и сцена не должна дёрнуться у игрока на глазах — их сбросит startLevel
    document.querySelectorAll('.garb, .px-dot, .drag-ghost').forEach(el => el.remove());
  }

  async function startLevel(id) {
    if (busy) return;
    busy = true;
    let play = null;
    try {
      if (typeof pingGame !== 'function') throw new Error('не загрузился модуль сайта');
      sessionStorage.removeItem('gc_run_aizero');
      await pingGame('aizero');
      run = JSON.parse(sessionStorage.getItem('gc_run_aizero') || 'null');
      if (!run || !run.run_id) throw new Error('сервер не выдал партию');
      play = (await api('start', { level: id })).play;
    } catch (e) {
      run = null;
      toast('Не получилось начать уровень: ' + e.message, true);
      return;
    } finally {
      busy = false;
    }
    stopLevel();
    $('pipe').classList.add('hidden');
    $('eye').classList.add('hidden');
    level = LEVELS.find(l => l.id === id);
    document.documentElement.style.setProperty('--lvl', level.color);
    $('h-lnum').textContent = `УРОВЕНЬ ${level.id}/${LEVELS.length}`;
    $('h-lname').textContent = level.name;
    $('work').innerHTML = '';
    $('dtable').classList.add('hidden'); $('dtable').classList.remove('dt-in', 'open');
    $('btn-table').classList.add('hidden'); shownFilled = 0;
    $('stage').classList.remove('with-table');
    $('scan').classList.add('hidden');
    $('task-main').textContent = ''; $('task-sub').textContent = '';
    levelBot.brain(0.25);
    sfx.start();
    levelBot.powerOff(true);
    show('game');
    $('field').scrollTop = 0;
    fitLevel();
    fitStage(true);

    const ctx = makeCtx(token);
    const L = window.AIZ_LEVELS && window.AIZ_LEVELS[id];
    if (L && play) { mod = L.start(ctx, play); return; }

    // уровень ещё не готов — заглушка: робот и кнопка «завершить»
    setTask('УРОВЕНЬ ЕЩЁ СТРОИТСЯ', 'Пока его можно просто завершить');
    $('work').innerHTML = '<div class="l1-final"><button class="btn-prim btn-prim--green pixel-text" id="btn-finish" type="button">[ ЗАВЕРШИТЬ УРОВЕНЬ ]</button></div>';
    $('btn-finish').addEventListener('click', () => finishLevel($('btn-finish')));
    ctx.later(() => levelBot.wake(() => levelBot.say('БИП?', { emotion: 'curious', ms: 2000 })), 500);
  }

  async function finishLevel(btn) {
    if (busy) return;
    busy = true;
    if (btn) btn.disabled = true;
    try {
      const r = await api('finish');
      done = Number(r.done) || done;
      showResult(r);
    } catch (e) {
      toast('Не получилось завершить уровень: ' + e.message, true);
    } finally {
      busy = false;
      if (btn) btn.disabled = false;
    }
  }

  function showResult(r) {
    run = null;
    stopLevel();
    const last = level.id >= LEVELS.length;
    $('r-title').textContent = r.completed && last ? 'ИГРА ПРОЙДЕНА!' : 'УРОВЕНЬ ПРОЙДЕН';
    $('r-sub').textContent = `${level.id}. ${level.name}`;
    $('r-skill').innerHTML = `${r.first_win === false ? 'НАВЫК' : 'НОВЫЙ НАВЫК'}: <b style="color:${level.color}">${esc(SKILLS[level.id - 1])}</b>`;
    const showSummary = level.id === 2 && Array.isArray(r.summary?.samples);
    $('r-summary').classList.toggle('hidden', !showSummary && level.id !== 3);
    $('btn-replay-bridge').classList.toggle('hidden', level.id !== 3);
    if (level.id === 3) {
      $('r-summary').textContent = 'МОСТ ВОССТАНОВЛЕН · ПРОВЕРОК ' + r.summary.checked + '/3';
    }
    if (showSummary) {
      $('r-summary').textContent = `ВЕРНО: ${r.summary.correct}/6 · УЧЕБНЫЕ МЕСТА: ${r.summary.samples.length}/2`;
    }
    $('r-memory').innerHTML = memoryHtml(level.id);
    $('r-memory').classList.toggle('hidden', !MEMORY[level.id]);
    $('r-passport').innerHTML = passportHtml(Math.max(done, level.id), level.id);
    const st = r.streak;
    $('r-streak').textContent = st ? `СЕРИЯ ПРОДЛЕНА: ${st.days} ДН. ПОДРЯД` + (st.reward > 0 ? ` · +${st.reward} КОИНОВ` : '') : '';
    $('btn-nextlvl').classList.toggle('hidden', last);
    sfx.win();
    show('result');
    $('s-result').scrollTop = 0;
    confetti();
  }

  // Пиксельное конфетти из центра экрана
  function confetti() {
    const cx = innerWidth / 2, cy = innerHeight / 3;
    for (let i = 0; i < 36; i++) {
      const p = document.createElement('div');
      p.className = 'px-particle';
      const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * 160;
      p.style.left = cx + 'px'; p.style.top = cy + 'px';
      p.style.background = PALETTE[i % PALETTE.length];
      p.style.setProperty('--dx', Math.round(Math.cos(a) * d / 6) * 6 + 'px');
      p.style.setProperty('--dy', Math.round(Math.sin(a) * d / 6) * 6 + 'px');
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 950);
    }
  }

  // ============================================================
  // КНОПКИ И КЛАВИШИ
  // ============================================================
  // Ушёл с уровня — сервер закрывает попытку как «quit». Ответ не ждём:
  // keepalive доставит запрос, даже если страницу закрывают.
  function quitLevel() {
    if (!run || screen !== 'game') return;
    const body = JSON.stringify({ action: 'quit', run_id: run.run_id, run_token: run.run_token });
    run = null;
    try {
      fetch(API, { method: 'POST', credentials: 'same-origin', keepalive: true,
        headers: { 'Content-Type': 'application/json' }, body }).catch(() => {});
    } catch (e) { /* не важно */ }
  }
  addEventListener('pagehide', quitLevel);

  function toMenu() { quitLevel(); run = null; stopLevel(); sfx.click(); show('menu'); }
  $('btn-esc').addEventListener('click', toMenu);
  $('btn-menu').addEventListener('click', toMenu);
  $('btn-replay-bridge').addEventListener('click', () => startLevel(3));
  $('btn-nextlvl').addEventListener('click', () => { if (level) startLevel(level.id + 1); });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (screen === 'menu') { location.href = '../../index.html'; return; }
    toMenu();
  });

  renderLevels();
  show('menu');
})();
