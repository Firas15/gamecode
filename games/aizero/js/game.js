/* ============================================================
   AI ZERO — игра про машинное обучение
   Игрок учит робота НУЛИКА готовить данные: 5 уровней по порядку.
   Партию ведёт сервер (api/aizero.php): уровень — это ран из
   api/ping-game.php, открыт ли уровень и пройден ли он, решает сервер.

   Здесь общее: экраны, звук, фон, меню, паспорт навыков, связь
   с сервером и «окружение» уровня. Уровень регистрируется в AIZ_LEVELS.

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
  // ДАННЫЕ — 5 уровней. Названия только для показа:
  // сколько уровней и какие открыты, знает сервер (includes/aizero.php)
  // ============================================================
  const PALETTE = ['#00e5ff', '#39ff14', '#f5d800', '#ff8c1a', '#ff4d6d', '#b24bff'];
  const LEVELS = [
    'ПЕРВЫЙ СЕЙВ', 'ПЕРЕХИТРИ НУЛИКА', 'СЛЕПАЯ ЗОНА', 'АКАДЕМИЯ РОБОТОВ', 'ФИНАЛЬНЫЙ МАТЧ',
  ].map((name, i) => ({ id: i + 1, name, color: PALETTE[i] }));
  const SKILLS = ['УЧУСЬ НА ПРИМЕРАХ', 'ИСПРАВЛЯЮ ОШИБКИ', 'ВИЖУ ДВИЖЕНИЕ', 'УЧУСЬ ИГРАТЬ ПО-РАЗНОМУ', 'ИГРАЮ В КОМАНДЕ'];
  const MEMORY = {
    1: {
      title: 'КАК Я НАУЧИЛСЯ ОТБИВАТЬ ШАЙБЫ',
      lines: [
        'Со снимка я беру <b>цвет шайбы</b>. Это признак.',
        'Куда прилетела шайба? Это <b>правильный ответ</b>. Вместе со снимком он образует пример.',
        'На тренировке синие летели <b>влево</b>, красные — <b>вправо</b>. Моя нейросеть научилась по цвету <b>предсказывать сторону</b> нового броска.',
      ],
    },
    2: {
      title: 'КАК Я ИСПРАВИЛ СВОЙ ПРОГНОЗ',
      lines: [
        'Я смотрел только на <b>цвет</b> и пропустил шайбу с молнией.',
        'Ты показал, куда она попала. Я сравнил <b>прогноз с ответом</b> и научился учитывать молнию.',
        'Без молнии действую как раньше. С молнией выбираю <b>другую сторону</b>.',
      ],
    },
    3: {
      title: 'КАК Я УВИДЕЛ ДВИЖЕНИЕ',
      lines: [
        'Один кадр показывает, <b>где</b> шайба. Два кадра по порядку показывают, <b>как она движется</b>.',
        'После отскока я сравниваю два положения и предсказываю, где шайба выйдет из тумана.',
        'Я научился этому на твоих примерах. На свободном льду мне по-прежнему помогают цвет и молния.',
      ],
    },
    4: {
      title: 'КАК Я УЧИЛСЯ ЗА НАГРАДЫ',
      lines: [
        'Цвет, молния и движение помогают понять, <b>куда</b> летит шайба. Дальше нужно выбрать <b>приём</b>.',
        'За сейв я получал звезду. После каждой попытки запоминал, насколько хорошо приём работает для такого броска.',
        'На экзамене я выбирал приём с лучшей оценкой. Это <b>обучение с подкреплением</b>.',
      ],
    },
    5: {
      title: 'КАК МЫ ВЫИГРАЛИ КУБОК',
      lines: [
        'По <b>цвету и молнии</b> я угадывал сторону. После отскока сравнивал <b>два кадра</b>.',
        'Для каждой шайбы я выбирал <b>приём</b>, который приносил звёзды. А ты забивал голы!',
        'В матче я справился с <b>новыми бросками</b>. Это называют обобщением. А «Буря» следила за твоими бросками, чтобы угадать следующий.',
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
    Object.entries(screens).forEach(([k, el]) => { el.inert = k !== name; });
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
  // масштабируется так же. Размер поля выбирается в hockey.js.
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
  // РОБОТ НУЛИК (js/robot.js)
  // ============================================================
  const voice = { beep, noise };
  const menuBot = ZeroBot.create($('zero-menu'), Object.assign({
    bubble: $('zero-menu-bubble'), sleepAfter: 20000,
    lines: ['БИП?', 'БИП-БУП!', 'НУЛИК. ЭТО Я?', 'УЧИ МЕНЯ!'],
  }, voice));
  function fitMenu() { const s = isPhone() ? 1 : artScale(2, UI); menuBot.fit(ZeroBot.W * s, ZeroBot.H * s, s, s); }
  fitMenu();

  addEventListener('resize', () => { applyUi(); fitMenu(); });

  // 3. МЕНЮ — карточки уровней; закрытые с замком
  // ============================================================
  let done = 0;   // сколько уровней пройдено (по ответу сервера)

  function renderLevels() {
    $('level-cards').innerHTML = LEVELS.map(l => {
      const locked = !window.AIZ_LEVELS[l.id] || l.id > done + 1;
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
      toast(!window.AIZ_LEVELS[id] ? 'Эта арена ещё строится' : 'Сначала пройди уровень ' + (id - 1), true);
      return;
    }
    sfx.click();
    startLevel(id);
  });

  // ============================================================
  // 4. КАК ИГРАТЬ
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

  function stopLevel() {
    token++;
    mod?.stop();
    mod = null;
  }

  async function startLevel(id) {
    if (busy || !window.AIZ_LEVELS[id]) return;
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
    level = LEVELS.find(l => l.id === id);
    document.documentElement.style.setProperty('--lvl', level.color);
    $('h-lnum').textContent = `УРОВЕНЬ ${id}/${LEVELS.length}`;
    $('h-lname').textContent = level.name;
    sfx.start();
    show('game');
    const my = token;
    mod = window.AIZ_LEVELS[id].start({
      work: $('work'), beep, noise, sfx, toast,
      alive: () => my === token && screen === 'game',
      act: body => api('act', body),
      finish: finishLevel,
      replay: () => startLevel(id),
    }, play);
  }

  async function finishLevel(btn, onSaved) {
    if (busy) return;
    busy = true;
    if (btn) btn.disabled = true;
    try {
      const r = await api('finish');
      done = Number(r.done) || done;
      if (screen === 'game') {
        if (onSaved) {
          run = null;
          onSaved(r, () => showResult(r));
        } else showResult(r);
      }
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
    const stats = r.summary;
    $('r-summary').classList.remove('hidden');
    $('r-summary').textContent = level.id === 5
      ? `МЫ ${stats.ours}:${stats.theirs} БУРЯ · СЕЙВЫ НУЛИКА ${stats.botSaves} · ТВОИ БЛОКИ ${stats.blocks}`
      : level.id === 4
      ? `ЗВЁЗДЫ ${stats.saves}/6 · ЭКЗАМЕН ${stats.botSaves}/3`
      : level.id === 3
      ? `ПРОГНОЗЫ · ТЫ ${stats.guesses}/4 · НУЛИК ${stats.botSaves}/4`
      : level.id === 2
      ? `ИСПРАВЛЕНО ОШИБОК 2/2 · ПРОВЕРКА ${stats.botSaves}/4`
      : `ТВОИ СЕЙВЫ ${stats.saves}/${stats.count} · ЛУЧШАЯ СЕРИЯ ${stats.best} · НУЛИК ${stats.botSaves}/3`;
    $('btn-replay').classList.remove('hidden');
    $('r-memory').innerHTML = memoryHtml(level.id);
    $('r-memory').classList.toggle('hidden', !MEMORY[level.id]);
    $('r-passport').innerHTML = passportHtml(Math.max(done, level.id), level.id);
    const st = r.streak;
    $('r-streak').textContent = st ? `СЕРИЯ ПРОДЛЕНА: ${st.days} ДН. ПОДРЯД` + (st.reward > 0 ? ` · +${st.reward} КОИНОВ` : '') : '';
    $('btn-nextlvl').classList.toggle('hidden', last || !window.AIZ_LEVELS[level.id + 1]);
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
  $('btn-replay').addEventListener('click', () => startLevel(level.id));
  $('btn-nextlvl').addEventListener('click', () => { if (level) startLevel(level.id + 1); });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (screen === 'menu') { location.href = '../../index.html'; return; }
    toMenu();
  });

  renderLevels();
  show('menu');
})();
