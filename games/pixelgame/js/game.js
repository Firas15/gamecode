let equippedOutfit = null;

function loadOutfit(name) {
  import('./outfits.js').then(({outfit}) => {
    equippedOutfit = outfit(name);
  });
}

// В up.png исходной модели последние 26 пикселей занимает свисающий хвост.
// Масштабируем до лап, а сам хвост выводим ниже опорной точки.
function playerBodyHeight(height) {
  if (animState.lastDirection !== 'up') return height;
  return height === 221 ? 195 : height;
}
const playerSprites = {
  left: new Image(),
  right: new Image(),
  up: new Image(),
  down: new Image()
};

/**
 * Скин персонажа. Базовые спрайты лежат в assets/player/,
 * купленные — в подпапках assets/player/<скин>/ с теми же именами.
 * Поэтому смена скина — это смена одного префикса пути.
 */
function loadPlayerSprites(dir) {
  const base = 'assets/player/' + (dir ? dir + '/' : '');
  ['left', 'right', 'up', 'down'].forEach(side => {
    playerSprites[side].src = base + side + '.png';
  });
}

// Сначала базовый персонаж, чтобы игра не ждала сети.
loadPlayerSprites('');

// Затем спрашиваем сервер, что игрок купил и надел. Гость, ошибка
// сети или невошедший пользователь просто остаются с базовым скином.
(function applyEquippedSkin() {
  fetch('../../api/check-auth.php', { credentials: 'same-origin', cache: 'no-store' })
    .then(r => (r.ok ? r.json() : null))
    .then(data => {
      if (data && data.loggedIn === true && data.skinDir) {
        if (data.skinDir === 'galaxy' || data.skinDir === 'sweater') loadOutfit(data.skinDir);
        else loadPlayerSprites(String(data.skinDir));
      }
    })
    .catch(() => {});
})();

const finishIcon = new Image();
finishIcon.src = 'assets/icons/computer.png';

//   НАСТРОЙКИ АНИМАЦИИ ПЕРСОНАЖА
const animState = {
  currentFrame: 0,       // Текущий кадр (0, 1, 2 или 3)
  frameTimer: 0,         // Счётчик времени для смены кадров
  frameSpeed: 8,         // Скорость смены кадров (чем меньше, тем быстрее)
  frameCount: 4,         // Всего кадров в каждом направлении
  lastDirection: 'down'  // Направление по умолчанию (вниз)
};

function updatePlayerAnimation() {
  // 1. Берем направление напрямую из встроенной физики персонажа
  animState.lastDirection = state.player.dir || 'down';

  // 2. Проверяем, движется ли персонаж в этот самый момент.
  if (state.player.moving) {
    // Наращиваем таймер кадров
    animState.frameTimer++;

    if (animState.frameTimer >= animState.frameSpeed) {
      animState.frameTimer = 0;
      // Переключаем кадры по кругу
      animState.currentFrame = (animState.currentFrame + 1) % animState.frameCount;
    }
  } else {
    // Если остановился — первый кадр покоя
    animState.currentFrame = 0;
    animState.frameTimer = 0;
  }
}

const Audio = (() => {
  let ctx = null;
  function getCtx() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    return ctx;
  }
  function beep(freq, dur, type='square', vol=0.15, delay=0) {
    try {
      const ac = getCtx();
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.connect(g); g.connect(ac.destination);
      o.type = type; o.frequency.value = freq;
      const t = ac.currentTime + delay;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.start(t); o.stop(t + dur + 0.01);
    } catch(e) {}
  }
  function noise(dur=0.08, vol=0.08) {
    try {
      const ac = getCtx();
      const buf = ac.createBuffer(1, ac.sampleRate*dur, ac.sampleRate);
      const d = buf.getChannelData(0);
      for (let i=0;i<d.length;i++) d[i]=(Math.random()*2-1);
      const src = ac.createBufferSource();
      const g = ac.createGain(); const f = ac.createBiquadFilter();
      src.buffer=buf; f.type='bandpass'; f.frequency.value=300;
      src.connect(f); f.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(vol, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime+dur);
      src.start(); src.stop(ac.currentTime+dur+0.01);
    } catch(e) {}
  }

  return {
    context() {
      try { return getCtx(); } catch { return null; }
    },
    // Открытие сундука
    chest: () => { beep(440,0.08,'square',0.12); beep(660,0.12,'square',0.12,0.09); beep(880,0.2,'sine',0.1,0.2); },
    // Правильный ответ
    correct: () => { beep(523,0.07,'square',0.1); beep(659,0.07,'square',0.1,0.08); beep(784,0.15,'sine',0.12,0.16); beep(1047,0.25,'sine',0.1,0.31); },
    // Неверный ответ
    wrong: () => { beep(220,0.05,'sawtooth',0.12); beep(196,0.05,'sawtooth',0.12,0.06); beep(164,0.2,'sawtooth',0.1,0.12); },
    // Урон / ловушка
    damage: () => { noise(0.12,0.15); beep(150,0.15,'sawtooth',0.15,0.05); },
    // Агр врага
    aggro: () => { beep(300,0.04,'sawtooth',0.1); beep(250,0.04,'sawtooth',0.1,0.05); beep(200,0.1,'sawtooth',0.12,0.1); },
    // Победа над врагом
    kill: () => { beep(400,0.05,'square',0.1); beep(600,0.05,'square',0.1,0.06); beep(800,0.1,'sine',0.1,0.12); },
    // Подбор предмета
    pickup: () => { beep(660,0.06,'sine',0.1); beep(880,0.06,'sine',0.1,0.07); beep(1100,0.12,'sine',0.08,0.14); },
    // Шаги (тихий стук)
    step: () => { beep(60+Math.random()*20, 0.04, 'sine', 0.04); },
    // Финал / победа
    victory: () => {
      [0,0.15,0.3,0.45,0.6,0.8].forEach((d,i)=>{
        const notes=[523,659,784,1047,1319,1568];
        beep(notes[i],0.2,'sine',0.12,d);
      });
    },
    // Кнопка
    click: () => { beep(440,0.04,'square',0.08); },
    // Экран «перезагрузки» перед уровнем (js/boot.js)
    boot: (kind) => {
      if (kind === 'ok')     beep(1400,0.025,'square',0.04);
      if (kind === 'warn')   { beep(520,0.07,'square',0.07); beep(420,0.09,'square',0.07,0.08); }
      if (kind === 'glitch') { noise(0.4,0.16); beep(140,0.3,'sawtooth',0.09); beep(95,0.25,'sawtooth',0.08,0.15); }
      if (kind === 'err')    { beep(230,0.12,'square',0.1); beep(180,0.22,'square',0.1,0.14); }
      if (kind === 'fix')    { beep(660,0.05,'square',0.08); beep(990,0.09,'square',0.08,0.06); noise(0.12,0.05); }
      if (kind === 'on')     { beep(80,0.3,'sine',0.12); noise(0.14,0.05); }
    },
    // Game over
    gameover: () => {
      beep(400,0.1,'sawtooth',0.12); beep(300,0.1,'sawtooth',0.12,0.12);
      beep(200,0.2,'sawtooth',0.12,0.25); beep(100,0.4,'sawtooth',0.1,0.46);
    },
  };
})();

//   АНИМАЦИЯ МЕНЮ (пиксельная карта на фоне)
function initMenuAnimation() {
  const mc = document.getElementById('menu-canvas');
  if (!mc) return;
  mc.width  = window.innerWidth;
  mc.height = window.innerHeight;
  const mx = mc.getContext('2d');

  // мини-лабиринт на фоне
  const tsize = 24;
  const cols = Math.ceil(mc.width / tsize) + 1;
  const rows = Math.ceil(mc.height / tsize) + 1;
  
  let menuAnimFrame;
  function menuLoop() {
    drawMenuBg();
    menuAnimFrame = requestAnimationFrame(menuLoop);
  }
  menuLoop();

  // Герой из PNG-спрайта
  const villainCanvas = document.getElementById('menu-villain-canvas');
  let villainAnimFrame;

  // Глитч-призрак тип 0 (зелёный)
  setTimeout(function() {
    const vc = document.getElementById('menu-villain-canvas');
    if (!vc) return;
    const vCtx = vc.getContext('2d');
    vc.width = 72; vc.height = 72;
    let startTime = null;

    function villainLoop(ts) {
      if (!startTime) startTime = ts;
      const t = ts - startTime;
      vCtx.clearRect(0, 0, 72, 72);

      const bob = Math.sin(t / 320) * 4;
      const rotate = Math.sin(t / 640) * 0.06;

      // Тень
      vCtx.fillStyle = 'rgba(0,0,0,0.3)';
      vCtx.beginPath();
      vCtx.ellipse(36, 70, 12, 4, 0, 0, Math.PI * 2);
      vCtx.fill();

      // Спрайт 48x48 масштабируем в 72x72 (x1.5), центруем с бобом
      vCtx.save();
      vCtx.translate(36, 36 + bob);
      vCtx.rotate(rotate);
      vCtx.scale(1.5, 1.5);
      vCtx.translate(-24, -24);

      // Тело призрака (тёмный контур)
      vCtx.fillStyle = '#003a18';
      vCtx.fillRect(8, 6, 24, 26);
      // Тело (светлее)
      vCtx.fillStyle = '#005530';
      vCtx.fillRect(10, 4, 20, 24);
      // Волнистый низ — 3 зубца
      const gw = Math.sin(t / 200) > 0 ? 1 : -1;
      vCtx.fillStyle = '#005530';
      vCtx.fillRect(8,  28, 8, 6 + gw * 3);
      vCtx.fillRect(20, 28, 8, 6 - gw * 3);
      vCtx.fillRect(32, 28, 8, 6 + gw * 3);
      vCtx.fillStyle = '#003a18';
      vCtx.fillRect(16, 28, 4, 4);
      vCtx.fillRect(28, 28, 4, 4);
      // Глаза — крестики
      vCtx.fillStyle = '#00ff88';
      vCtx.fillRect(13, 10, 2, 6); vCtx.fillRect(11, 12, 6, 2);
      vCtx.fillRect(23, 10, 2, 6); vCtx.fillRect(21, 12, 6, 2);
      // Пиксельный распад
      vCtx.fillStyle = 'rgba(0,255,100,0.2)';
      const seed = Math.floor(t / 300);
      for (let i = 0; i < 6; i++) {
        vCtx.fillRect(4 + ((seed * 7 + i * 13) % 5) * 8,
                      2 + ((seed * 11 + i * 7) % 5) * 8, 6, 6);
      }
      // Мерцание
      if (Math.sin(t / 150) > 0.6) {
        vCtx.fillStyle = 'rgba(0,255,100,0.35)';
        vCtx.fillRect(8, 4, 24, 3);
      }
      // Полосы помех
      vCtx.fillStyle = 'rgba(0,220,100,0.15)';
      vCtx.fillRect(8, 14, 24, 2);
      vCtx.fillRect(8, 20, 24, 2);

      vCtx.restore();
      villainAnimFrame = requestAnimationFrame(villainLoop);
    }
    villainAnimFrame = requestAnimationFrame(villainLoop);
  }, 0);

  // Останавливаем при старте игры
  window._stopMenuAnim = () => {
    cancelAnimationFrame(menuAnimFrame);
    cancelAnimationFrame(villainAnimFrame);
  };
}



// КАРТА 33x23

let MAP = [
  'WWWWWWWWWWWWWWWWWWWWW',
  'WP..W.......W.....W.W',
  'W.W.W.WWWWW.W.W.W.W.W',
  'W.W.W.W.E.W.C.W.W...W',
  'W.W...W.W.W.WWW.WWW.W',
  'W.WWWWW.W.W...W...W.W',
  'W.....W.W.WWW.W.W.W.W',
  'W.WWW.W.W...W.W.W.E.W',
  'W.W.C.W.W.E.W.W.WWWWW',
  'W.W.WWW.W...W.W.....W',
  'W.W.....WWWWW.WWWWW.W',
  'W.WWWWWWW...W.E...W.W',
  'W.......W.W.W.WWW.C.W',
  'W.WWWWW.W.W.W.W.W.W.W',
  'W.E.W.C.W.W.W...W.W.W',
  'W.W.W.WWW.W.WWWWW.W.W',
  'W.W.W.....W.....W.C.W',
  'W.W.WWWWWWW.W.W.W.W.W',
  'W.W.........W.E.W...W',
  'W.WWWWWWWWWWW.W.WWWFW',
  'WWWWWWWWWWWWWWWWWWWWW',
];

const MAP_DEFAULT = MAP.slice();

const TILE = 48;
const TOTAL_CHESTS = 5;

// ЯЗЫКИ ПРОГРАММИРОВАНИЯ. Язык выбирают после «Начать игру»: от него
// зависят уровни, вопросы сундуков и боёв и финальная сборка (всё это
// хранит сервер отдельно для каждого языка, см. includes/db.php).
// Цвета — как у языков в разделе «Теория».
const LANGS = {
  python: { name: 'Python', color: '#f5d800', tool: 'ИНТЕРПРЕТАТОР PYTHON' },
  cpp:    { name: 'C++',    color: '#4a7dff', tool: 'КОМПИЛЯТОР C++' },
  go:     { name: 'Go',     color: '#00e5ff', tool: 'КОМПИЛЯТОР GO' },
  cs:     { name: 'C#',     color: '#b24bff', tool: 'КОМПИЛЯТОР C#' },
};
function langInfo(code) { return LANGS[code] || LANGS.go; }

// Запасной список — только если сервер со списком уровней не ответил.
// Обычно уровни (номер и название) приходят из админки: api/pixelgame-levels.php
function defaultLevelCards(lang) {
  return [
    { level: 1, title: `Основы ${langInfo(lang).name} — вывод и структура программы` },
    { level: 2, title: 'Переменные и типы данных' },
    { level: 3, title: 'Операторы и ввод данных' },
    { level: 4, title: 'Условные конструкции' },
  ];
}
let levelList = defaultLevelCards('go');
let levelListLang = 'go';

// «Level 5: Циклы» → «Циклы»: номер и так на карточке, в названии он лишний
function levelTheme(title, number) {
  const t = String(title || '').trim()
    .replace(/^(level|уровень)\s*\d+\s*[:.\-—–]?\s*/i, '')
    .replace(/\s+-\s+/g, ' — ');
  return t || `Уровень ${number}`;
}

async function fetchLevelList() {
  const lang = state.lang;
  try {
    const r = await fetch(`../../api/pixelgame-levels.php?lang=${encodeURIComponent(lang)}`, { cache: 'no-store' });
    const data = r.ok ? await r.json() : null;
    const list = data && Array.isArray(data.levels)
      ? data.levels.filter(l => Number.isInteger(l.level) && l.level > 0)
      : [];
    // Пока шёл запрос, игрок мог вернуться и выбрать другой язык
    if (lang === state.lang && list.length) levelList = list.map(l => ({ level: l.level, title: levelTheme(l.title, l.level) }));
  } catch (e) {
    console.warn('Список уровней недоступен, показываю встроенный:', e);
  }
  return levelList;
}

function getLevelInfo(n) {
  return levelList.find(l => l.level === n) || null;
}

function hasNextLevel() {
  return levelList.some(l => l.level > state.currentLevel);
}

function nextLevelNumber() {
  const next = levelList.filter(l => l.level > state.currentLevel).sort((a, b) => a.level - b.level)[0];
  return next ? next.level : null;
}

// Сразу рисуем то, что уже знаем, и перерисовываем, когда придёт свежий список
async function renderLevelCards() {
  if (levelListLang !== state.lang) {      // другой язык — сначала его запасной список
    levelList = defaultLevelCards(state.lang);
    levelListLang = state.lang;
  }
  drawLevelChip();
  drawLevelCards(levelList);
  const before = JSON.stringify(levelList);
  await fetchLevelList();
  if (JSON.stringify(levelList) !== before) drawLevelCards(levelList);
}

// Под заголовком «ВЫБОР УРОВНЯ» — какой язык выбран
function drawLevelChip() {
  const chip = document.getElementById('levels-lang');
  if (!chip) return;
  const info = langInfo(state.lang);
  chip.textContent = info.name;
  chip.style.setProperty('--lang', info.color);
}

// Экран выбора языка: карточки уже в разметке (index.html)
function selectLang(code) {
  if (!LANGS[code]) return;
  if (state.lang !== code) state.levelData = null;
  state.lang = code;
  renderLevelCards();
  showScreen('levels');
}

function drawLevelCards(levels) {
  const grid = document.querySelector('.level-grid');
  if (!grid) return;
  grid.innerHTML = '';
  levels.forEach((lv, idx) => {
    const btn = document.createElement('button');
    const accent = `level-accent-${(idx % 4) + 1}`;
    btn.type = 'button';
    btn.className = `level-card level-available ${accent}`;
    btn.dataset.level = lv.level;

    const num = document.createElement('div');
    num.className = 'level-num pixel-text';
    num.textContent = String(lv.level).padStart(2, '0');

    const name = document.createElement('div');
    name.className = 'level-name pixel-text';
    name.textContent = `УРОВЕНЬ ${lv.level}`;

    const desc = document.createElement('div');
    desc.className = 'level-desc';
    desc.textContent = lv.title;

    const badge = document.createElement('div');
    badge.className = 'level-badge level-badge-open pixel-text';
    badge.textContent = 'ДОСТУПЕН';

    btn.append(num, name, desc, badge);
    btn.addEventListener('click', async () => {
      Audio.click();
      try {
        await startLevel(lv.level);
      } catch (error) {
        handleLevelLoadError(lv.level, error);
      }
    });
    grid.appendChild(btn);
  });
}

function handleLevelLoadError(levelNumber, error) {
  console.error(error);
  showLoadError('ОШИБКА ЗАГРУЗКИ', 'Не удалось начать уровень.',
    `<div style="text-align:left">Сервер игры не ответил (${String(error && error.message || error).replace(/[<>&]/g,'')}). Проверь интернет и попробуй ещё раз.</div>`
  );
  showScreen('levels');
}

// СОСТОЯНИЕ
const state = {
  hp:5, maxHp:5, mapDamage:0, score:0, totalChests:0,
  lang:'go', currentLevel:1, levelData:null, monsterQuestions:null,
  availableMonsterQuestionIds:[],
  inventory:[], keys:{},
  player:{ x:0, y:0, dir:'down', moving:false, slow:0 },
  enemies:[], chests:[], traps:[],
  finish:{x:0,y:0},
  gameActive:false,
  openedChests:new Set(), defeatedEnemies:new Set(),
  animFrame:null, lastTime:0, invincible:0,
  camX:0, camY:0,
  // Туман войны
  explored: new Set(),
  // Метрики для серверного подсчёта очков (api/score.php)
  pts:0,                    // накопленные очки (считаются в JS)
  monsterBattlesWon:0,      // выигранные бои с вирусами
  monsterBattlesTotal:0,    // всего начатых боёв
  startedAtMs:0,            // Date.now() на старте уровня
  scoreSubmitted:false,     // защита от повторной отправки
};

let noticeCallback = null;

/* ═══ СВЯЗЬ С СЕРВЕРОМ ═══
   Вопросы сундуков и боёв выдаёт и проверяет сервер (api/pixelgame.php):
   правильного ответа в браузере нет, очки и HP за ответы считает он же.
   Ходьба по лабиринту, ловушки и сборка программы — здесь, в браузере. */
const CQ_API = '../../api/pixelgame.php';
let cqRun = null;   // { run_id, run_token } — выдаёт api/ping-game.php

async function cqApi(action, extra) {
  if (!cqRun) throw new Error('Партия не начата');
  const res = await fetch(CQ_API, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ action, mapDamage: state.mapDamage, run_id: cqRun.run_id, run_token: cqRun.run_token }, extra || {})),
  });
  let data = null;
  try { data = await res.json(); } catch (e) { /* не JSON */ }
  if (!res.ok || !data || data.ok !== true) throw new Error((data && data.error) || ('HTTP ' + res.status));
  return data;
}

// Ответ слишком быстро после показа вопроса — сервер просит подождать
async function cqAnswer(action, extra) {
  try { return await cqApi(action, extra); }
  catch (e) {
    if (e.message !== 'Слишком рано') throw e;
    await new Promise(r => setTimeout(r, 500));
    return cqApi(action, extra);
  }
}

function cqServerError(e) {
  console.error(e);
  state.gameActive = false;
  GlitchBalls.reset();
  cancelAnimationFrame(state.animFrame);
  hideDialog('dialog-question');
  hideDialog('dialog-battle');
  showNotice('Нет связи с сервером, партия прервана. Попробуй ещё раз.', 'ОШИБКА', () => goToMainMenu());
}

function applyLevelMap(mapData) {
  try {
    if (Array.isArray(mapData) && mapData.length) {
      if (typeof mapData[0] === 'string') {
        MAP = mapData.slice();
        return;
      }
      const numToChar = { 0: '.', 1: 'W', 4: 'E', 5: 'C', 7: 'X' };
      let playerSeen = false, exitSeen = false;
      MAP = mapData.map(row => {
        return row.map(n => {
          if (n === 2) {
            if (playerSeen) return '.';
            playerSeen = true; return 'P';
          }
          if (n === 3) {
            if (exitSeen) return '.';
            exitSeen = true; return 'F';
          }
          return numToChar[n] || '.';
        }).join('');
      });
      return;
    }
  } catch (e) {
    console.warn('Failed to apply level map:', e);
  }
  MAP = MAP_DEFAULT.slice();
}

/** Загружает уровень через API сайта (Postgres + Redis-кэш), без ответов */
async function loadLevel(levelNumber) {
  let fileData = null;

  try {
    const response = await fetch(`../../api/pixelgame-level.php?level=${levelNumber}&lang=${encodeURIComponent(state.lang)}`, { cache: 'no-store' });
    if (response.ok) {
      const data = await response.json();
      if (data && Array.isArray(data.chests)) fileData = data;
    }
  } catch (e) {
    console.warn('Pixelgame level API unavailable, falling back to static JSON:', e);
  }

  // Статические JSON рядом с игрой больше не отдаются наружу: в них
  // правильные ответы. Уровень — только через API (без ответов).
  if (!fileData) throw new Error(`Failed to load level ${levelNumber}`);

  if (!fileData || !Array.isArray(fileData.chests)) {
    throw new Error(`Invalid level data for level ${levelNumber}`);
  }

  applyLevelMap(fileData.map);

  const levelData = {
    ...fileData,
    lang: state.lang,
    level: fileData.level || levelNumber,
    title: fileData.title || `Level ${levelNumber}`,
    name: fileData.name || fileData.title || `Level ${levelNumber}`,
    chests: fileData.chests,
    final: fileData.final || null,
  };

  state.currentLevel = levelNumber;
  state.levelData = levelData;
  state.totalChests = levelData.chests.length;
}


function getChestContent(index) {
  return state.levelData?.chests?.[index] || null;
}

function getChestRewardLabel(index) {
  return getChestContent(index)?.reward?.label || 'next block';
}

function getChestQuestionText(data) {
  return data?.question ?? data?.text ?? data?.q?.text ?? '';
}

// Вывод программы и разбор частей — из уровня (поле final в админке).
// Если их там нет — разбор хотя бы по названиям собранных частей.
function getLevelFinal() {
  const f = state.levelData?.final;
  if (f && typeof f === 'object') {
    return {
      output: String(f.output || ''),
      summary: String(f.summary || ''),
      explain: Array.isArray(f.explain) ? f.explain : [],
    };
  }
  return {
    output: 'Программа собрана и запущена без ошибок.',
    summary: `Все части собраны в одну программу на ${langInfo(state.lang).name}.`,
    explain: (state.levelData?.chests || []).map((c, i) => ({ title: `${i + 1}. ${escHtml(c?.reward?.label || '')}`, text: '' })),
  };
}

function escHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}


function shuffleArray(items) {
  const result=[...items];
  for (let i=result.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}




function showNotice(message, header='УВЕДОМЛЕНИЕ', onClose=null) {
  noticeCallback = onClose;
  document.getElementById('notice-header').textContent = header;
  document.getElementById('notice-text').textContent = message;
  document.getElementById('dialog-notice').classList.remove('hidden');
}

function hideNotice() {
  
  const actions = document.querySelector('#dialog-notice .dialog-actions');
  if (actions) {
    const dyn = actions.querySelectorAll('.dynamic-action');
    dyn.forEach(d=>d.remove());
  }
  document.getElementById('dialog-notice').classList.add('hidden');
  const callback = noticeCallback;
  noticeCallback = null;
  if (callback) callback();
}

// Показывает расширённый баннер ошибки загрузки уровня
function showLoadError(title, message, detailsHtml='') {
  noticeCallback = null;
  document.getElementById('notice-header').textContent = title || 'ОШИБКА ЗАГРУЗКИ';
  const text = document.getElementById('notice-text');
  text.innerHTML = `<div style="margin-bottom:8px;font-weight:700">${message}</div>${detailsHtml}`;
  const actions = document.querySelector('#dialog-notice .dialog-actions');
  // add Retry button
  const retry = document.createElement('button');
  retry.className = 'pixel-btn dynamic-action'; retry.id = 'notice-retry'; retry.textContent = 'ПОВТОРИТЬ';
  retry.addEventListener('click', ()=>{ Audio.click(); hideNotice(); location.reload(); });
  actions.appendChild(retry);

  document.getElementById('dialog-notice').classList.remove('hidden');
}

let confirmCallback = null;
let confirmPausedGame = false;

function showConfirm(message, header='ПОДТВЕРЖДЕНИЕ', onYes=null) {
  confirmCallback = onYes;
  confirmPausedGame = false;
  if (state.gameActive) {
    state.gameActive = false;
    confirmPausedGame = true;
  }
  document.getElementById('confirm-header').textContent = header;
  document.getElementById('confirm-text').textContent = message;
  document.getElementById('dialog-confirm').classList.remove('hidden');
}

function hideConfirm() {
  document.getElementById('dialog-confirm').classList.add('hidden');
  confirmCallback = null;
  if (confirmPausedGame) {
    state.gameActive = true;
    confirmPausedGame = false;
  }
}

function goToMainMenu() {
  GlitchBalls.reset();
  state.gameActive = false;
  cancelAnimationFrame(state.animFrame);
  hideDialog('dialog-question');
  hideDialog('dialog-battle');
  hideConfirm();
  showScreen('menu');
  initMenuAnimation();
}

const canvas = document.getElementById('game-canvas');
const ctx    = canvas.getContext('2d');
// Offscreen для тени (lighting)
const lightCanvas = document.createElement('canvas');
const lctx        = lightCanvas.getContext('2d');
const desktopPointer = window.matchMedia('(pointer: fine)');
const DESKTOP_MAP_ZOOM = 1.75;
const viewport = { width: 0, height: 0, scale: 1 };

function resizeCanvas() {
  const hudH = document.getElementById('hud').offsetHeight || 56;
  const width = window.innerWidth;
  const height = Math.max(1, window.innerHeight - hudH);
  const zoom = desktopPointer.matches ? DESKTOP_MAP_ZOOM : 1;

  canvas.style.top = hudH + 'px';
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  // Камера работает в координатах карты, спрайты рисуем сразу в пикселях экрана.
  const density = desktopPointer.matches ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  canvas.width = Math.max(1, Math.round(width * density));
  canvas.height = Math.max(1, Math.round(height * density));
  viewport.scale = zoom * density;
  viewport.width = canvas.width / viewport.scale;
  viewport.height = canvas.height / viewport.scale;
  ctx.setTransform(viewport.scale, 0, 0, viewport.scale, 0, 0);
  lightCanvas.width = Math.ceil(viewport.width);
  lightCanvas.height = Math.ceil(viewport.height);
}

// ЭКРАНЫ
const screens = {
  menu:document.getElementById('screen-menu'),
  lang:document.getElementById('screen-lang'),
  levels:document.getElementById('screen-levels'),
  how:document.getElementById('screen-how'),
  game:document.getElementById('screen-game'),
  final:document.getElementById('screen-final'),
  gameover:document.getElementById('screen-gameover'),
};
function showScreen(n) {
  Object.values(screens).forEach(s=>s.classList.remove('active'));
  if(screens[n]) screens[n].classList.add('active');
}

// INIT MAP 
function initMap() {
  GlitchBalls.reset();
  enemyRouteField = null;
  state.mapDamage = 0;
  state.enemies=[]; state.chests=[]; state.traps=[];
  state.openedChests.clear(); state.defeatedEnemies.clear();
  state.explored.clear();
  let ci=0, ei=0;
  for (let row=0;row<MAP.length;row++) {
    for (let col=0;col<MAP[row].length;col++) {
      const ch=MAP[row][col], px=col*TILE, py=row*TILE;
      if (ch==='P') { state.player.x=px; state.player.y=py; }
      else if (ch==='C' && ci<state.totalChests) {
        state.chests.push({x:px,y:py,id:`c${ci}`,qIdx:ci,open:false}); ci++;
      } else if (ch==='E') {
        const enemy = {
          x:px, y:py, id:`e${ei}`, type:ei%3,
          frame:0, frameTimer:0,
          dx:0, dy:0, waypoint:null, defeated:false, questionId:null,
          // Агрессия
          aggroed:false, aggroTimer:0
        };
        GlitchBalls.initEnemy(enemy, ei++);
        state.enemies.push(enemy);
      } else if (ch==='X') { state.traps.push({x:px,y:py}); }
      else if (ch==='F') { state.finish.x=px; state.finish.y=py; }
    }
  }
  state.camX = state.player.x - viewport.width/2 + TILE/2;
  state.camY = state.player.y - viewport.height/2 + TILE/2;
}

// КАМЕРА
function updateCamera() {
  const tx=state.player.x-viewport.width/2+TILE/2;
  const ty=state.player.y-viewport.height/2+TILE/2;
  state.camX += (tx-state.camX)*0.09;
  state.camY += (ty-state.camY)*0.09;
}

// ТЕКСТУРЫ 
let texWall=null, texFloor=null, texFloorB=null;

function buildTextures() {
  texWall  = buildWallTex();
  texFloor = buildFloorTex(false);
  texFloorB= buildFloorTex(true);
}

function buildWallTex() { return true; }
function buildFloorTex() { return true; }

// ТУМАН ВОЙНЫ 
const LIGHT_RADIUS = 5; // радиус в тайлах

function updateFog() {
  const pr = Math.floor((state.player.y+TILE/2)/TILE);
  const pc = Math.floor((state.player.x+TILE/2)/TILE);
  for (let dr=-LIGHT_RADIUS;dr<=LIGHT_RADIUS;dr++) {
    for (let dc=-LIGHT_RADIUS;dc<=LIGHT_RADIUS;dc++) {
      if (dr*dr+dc*dc <= LIGHT_RADIUS*LIGHT_RADIUS) {
        state.explored.add(`${pr+dr},${pc+dc}`);
      }
    }
  }
}

function drawLighting(cam) {
  lctx.clearRect(0,0,lightCanvas.width,lightCanvas.height);

  const px = state.player.x - cam.x + TILE/2;
  const py = state.player.y - cam.y + TILE/2;
  const lightPx = LIGHT_RADIUS * TILE;

  // Тёмный фон
  lctx.fillStyle = 'rgba(0,0,0,0.92)';
  lctx.fillRect(0,0,lightCanvas.width,lightCanvas.height);

  // Исследованные клетки — полутьма
  const pr=Math.floor((state.player.y+TILE/2)/TILE);
  const pc=Math.floor((state.player.x+TILE/2)/TILE);
  const explRadius=LIGHT_RADIUS+8;
  lctx.globalCompositeOperation='destination-out';
  state.explored.forEach(key=>{
    const [er,ec]=key.split(',').map(Number);
    const dx=ec-pc, dy=er-pr;
    const dist=Math.sqrt(dx*dx+dy*dy);
    if (dist>explRadius) return;
    const sx=ec*TILE-cam.x, sy=er*TILE-cam.y;
    if (sx<-TILE||sy<-TILE||sx>viewport.width+TILE||sy>viewport.height+TILE) return;
    // Полутьма для исследованного
    lctx.fillStyle='rgba(0,0,0,0.55)';
    lctx.fillRect(sx,sy,TILE+1,TILE+1);
  });

  // Яркий круг вокруг игрока
  const grad=lctx.createRadialGradient(px,py,0,px,py,lightPx);
  grad.addColorStop(0.0,'rgba(0,0,0,1.0)');
  grad.addColorStop(0.4,'rgba(0,0,0,0.95)');
  grad.addColorStop(0.7,'rgba(0,0,0,0.7)');
  grad.addColorStop(1.0,'rgba(0,0,0,0)');
  lctx.fillStyle=grad;
  lctx.fillRect(px-lightPx,py-lightPx,lightPx*2,lightPx*2);

  lctx.globalCompositeOperation='source-over';

  // Рисуем lighting-слой на основной канвас
  ctx.drawImage(lightCanvas,0,0);

  // Свечение вокруг игрока
  ctx.globalCompositeOperation='screen';
  const glow=ctx.createRadialGradient(px,py,0,px,py,lightPx*0.5);
  glow.addColorStop(0,'rgba(0,229,255,0.06)');
  glow.addColorStop(0.5,'rgba(0,100,180,0.03)');
  glow.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=glow;
  ctx.fillRect(px-lightPx,py-lightPx,lightPx*2,lightPx*2);
  ctx.globalCompositeOperation='source-over';
}

// ОТРИСОВКА КАРТЫ 
function _hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;
}
function _hash(r, c) { return ((r * 2371 + c * 1747 + r * c * 53) >>> 0) % 100; }

function drawMap(cam) {
  const ROWS = MAP.length, COLS = MAP[0].length;
  const WALL_H = Math.max(2, Math.round(TILE * 5 / 16));
  const PURPLE = '#b24bff';
  ctx.imageSmoothingEnabled = false;

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (MAP[row][col] === 'W') continue;
      const sx = col*TILE - cam.x, sy = row*TILE - cam.y;
      if (sx < -TILE || sy < -TILE || sx > viewport.width+TILE || sy > viewport.height+TILE) continue;
      ctx.fillStyle = '#0a1119'; ctx.fillRect(sx, sy, TILE, TILE);
      const h = _hash(row, col);
      if (h < 50) {                               
        ctx.fillStyle = _hexA(PURPLE, 0.10);
        if (h < 25) ctx.fillRect(sx, sy + (TILE>>1), TILE, 1);
        else        ctx.fillRect(sx + (TILE>>1), sy, 1, TILE);
      }
      if (_hash(row+7, col+3) < 14) {             
        ctx.fillStyle = _hexA(PURPLE, 0.38);
        ctx.fillRect(sx + (TILE>>1) - 1, sy + (TILE>>1) - 1, 2, 2);
      }
    }
  }

  // СТЕНЫ 
  const inset = Math.max(2, Math.round(TILE * 4 / 16));
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (MAP[row][col] !== 'W') continue;
      const sx = col*TILE - cam.x, sy = row*TILE - cam.y;
      if (sx < -TILE || sy < -TILE - WALL_H || sx > viewport.width+TILE || sy > viewport.height+TILE+WALL_H) continue;
      const d = 0.30 + 0.70 * (row / (ROWS - 1));
      const up = row > 0       && MAP[row-1][col] !== 'W';
      const dn = row < ROWS-1  && MAP[row+1][col] !== 'W';
      const lf = col > 0       && MAP[row][col-1] !== 'W';
      const rt = col < COLS-1  && MAP[row][col+1] !== 'W';

      if (dn) {
        ctx.fillStyle = '#080e18';
        ctx.fillRect(sx, sy + TILE, TILE, WALL_H);
        ctx.fillStyle = _hexA(PURPLE, 0.10 * d);
        ctx.fillRect(sx + Math.round(TILE*3/16), sy+TILE+1, 1, WALL_H-1);
        ctx.fillRect(sx + Math.round(TILE*11/16), sy+TILE+1, 1, WALL_H-1);
      }
      ctx.fillStyle = '#0c1420'; ctx.fillRect(sx, sy, TILE, TILE);
      ctx.fillStyle = _hexA(PURPLE, 0.07 * d);
      ctx.fillRect(sx + inset, sy + inset, TILE - inset*2, TILE - inset*2);
      // Неоновые рёбра — только там где граничит с полом
      ctx.fillStyle = _hexA(PURPLE, 0.95 * d);
      if (up) ctx.fillRect(sx,        sy,          TILE, 1);
      if (dn) ctx.fillRect(sx,        sy+TILE-1,   TILE, 1);
      if (lf) ctx.fillRect(sx,        sy,           1, TILE);
      if (rt) ctx.fillRect(sx+TILE-1, sy,           1, TILE);
      if (dn) {
        ctx.fillStyle = _hexA(PURPLE, 0.55 * d);
        ctx.fillRect(sx, sy+TILE, TILE, 1);
      }
    }
  }
}

const _bloomCanvas = document.createElement('canvas');
function applyMapBloom() {
  const bw = viewport.width >> 1, bh = viewport.height >> 1;
  if (_bloomCanvas.width !== bw) _bloomCanvas.width = bw;
  if (_bloomCanvas.height !== bh) _bloomCanvas.height = bh;
  const bc = _bloomCanvas.getContext('2d');
  bc.imageSmoothingEnabled = true;
  bc.drawImage(canvas, 0, 0, bw, bh);
  ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.30;
  ctx.drawImage(_bloomCanvas, 0, 0, viewport.width, viewport.height);
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = false;
  ctx.globalCompositeOperation = 'source-over';
}

// СУНДУКИ
function drawChests(cam) {
  state.chests.forEach(ch=>{
    if (ch.open) return;
    const sx=ch.x-cam.x, sy=ch.y-cam.y;
    if (sx<-TILE*2||sy<-TILE*2||sx>viewport.width+TILE||sy>viewport.height+TILE) return;
    const t=Date.now(), glow=0.1+Math.sin(t/600)*0.07;
    // Ореол
    ctx.fillStyle=`rgba(255,214,0,${glow})`; ctx.beginPath(); ctx.arc(sx+TILE/2,sy+TILE/2,26,0,Math.PI*2); ctx.fill();
    // Тело
    ctx.fillStyle='#5c3d11'; ctx.fillRect(sx+5,sy+16,TILE-10,TILE-20);
    ctx.fillStyle='#c89a30'; ctx.fillRect(sx+5,sy+TILE-8,TILE-10,3);
    // Крышка
    ctx.fillStyle='#7a5219'; ctx.fillRect(sx+5,sy+10,TILE-10,9);
    ctx.fillStyle='#c89a30'; ctx.fillRect(sx+5,sy+10,TILE-10,2); ctx.fillRect(sx+5,sy+17,TILE-10,2);
    // Замок
    ctx.fillStyle='#ffd600'; ctx.fillRect(sx+TILE/2-5,sy+14,10,10);
    ctx.fillStyle='#fff176'; ctx.fillRect(sx+TILE/2-3,sy+15,4,4);
    // Знак ?
    const p=0.6+Math.sin(t/400)*0.4; ctx.globalAlpha=p;
    ctx.fillStyle='#ffd600'; ctx.font='bold 11px "Press Start 2P"'; ctx.textAlign='center';
    ctx.fillText('?',sx+TILE/2,sy-2); ctx.globalAlpha=1;
  });
}


// ВРАГИ
const AGGRO_RANGE   = TILE * 6;  // дистанция агра
const DEAGGRO_RANGE = TILE * 7;    // дистанция сброса агра
const ENEMY_SPEED   = 120;         // скорость при преследовании
const PATROL_SPEED  = 65;          // скорость патруля

// Проверка прямой видимости: нет ли стены на пути от (x1,y1) до (x2,y2)
function hasLineOfSight(x1, y1, x2, y2) {
  const steps = Math.ceil(Math.hypot(x2-x1, y2-y1) / (TILE * 0.4));
  if (steps === 0) return true;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const cx = x1 + (x2 - x1) * t;
    const cy = y1 + (y2 - y1) * t;
    const col = Math.floor(cx / TILE);
    const row = Math.floor(cy / TILE);
    if (row < 0 || row >= MAP.length || col < 0 || col >= MAP[0].length) return false;
    if (MAP[row][col] === 'W') return false;
  }
  return true;
}

// Глюки перемещаются от центра одной клетки к центру соседней.
// Поле расстояний строится от игрока и используется сразу всеми врагами.
const ENEMY_DIRECTIONS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
let enemyRouteField = null;

function enemyNeighbors(col, row) {
  return ENEMY_DIRECTIONS.map(([dx, dy]) => ({ col: col + dx, row: row + dy }))
    .filter(cell => !isWall(cell.col * TILE, cell.row * TILE));
}

function enemyDistancesToPlayer() {
  const col = Math.floor((state.player.x + TILE / 2) / TILE);
  const row = Math.floor((state.player.y + TILE / 2) / TILE);
  if (enemyRouteField?.map === MAP && enemyRouteField.col === col && enemyRouteField.row === row) {
    return enemyRouteField.distances;
  }

  const distances = MAP.map(line => Array(line.length).fill(Infinity));
  const queue = [{ col, row }];
  distances[row][col] = 0;
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    for (const neighbor of enemyNeighbors(cell.col, cell.row)) {
      if (distances[neighbor.row][neighbor.col] !== Infinity) continue;
      distances[neighbor.row][neighbor.col] = distances[cell.row][cell.col] + 1;
      queue.push(neighbor);
    }
  }

  enemyRouteField = { map: MAP, col, row, distances };
  return distances;
}

function nextEnemyCell(enemy) {
  // Выбор точки происходит только после завершения предыдущего шага.
  const col = Math.round(enemy.x / TILE);
  const row = Math.round(enemy.y / TILE);
  const neighbors = enemyNeighbors(col, row);
  if (enemy.aggroed) {
    const distances = enemyDistancesToPlayer();
    const distance = distances[row][col];
    if (distance === 0) return null;
    const closer = neighbors.filter(cell => distances[cell.row][cell.col] < distance);
    if (closer.length) {
      // При нескольких кратчайших путях предпочитаем продолжать по прямой.
      return closer.find(cell => cell.col - col === enemy.dx && cell.row - row === enemy.dy) || closer[0];
    }
    enemy.aggroed = false;
  }

  // На патруле разворачиваемся только в тупиках; на развилках иногда меняем направление.
  const forward = neighbors.filter(cell => cell.col !== col - enemy.dx || cell.row !== row - enemy.dy);
  const choices = forward.length ? forward : neighbors;
  if (!choices.length) return null;
  const straight = choices.find(cell => cell.col - col === enemy.dx && cell.row - row === enemy.dy);
  if (straight && Math.random() < 0.65) return straight;
  return choices[Math.floor(Math.random() * choices.length)];
}

function moveEnemy(enemy, distance) {
  while (distance > 0) {
    if (!enemy.waypoint) {
      const next = nextEnemyCell(enemy);
      if (!next) return;
      enemy.dx = next.col - Math.round(enemy.x / TILE);
      enemy.dy = next.row - Math.round(enemy.y / TILE);
      enemy.waypoint = { x: next.col * TILE, y: next.row * TILE };
    }

    const waypoint = enemy.waypoint;
    const remaining = Math.hypot(waypoint.x - enemy.x, waypoint.y - enemy.y);
    if (distance >= remaining) {
      enemy.x = waypoint.x;
      enemy.y = waypoint.y;
      enemy.waypoint = null;
      distance -= remaining;
    } else {
      enemy.x += (waypoint.x - enemy.x) / remaining * distance;
      enemy.y += (waypoint.y - enemy.y) / remaining * distance;
      return;
    }
  }
}

function updateEnemyAI(e, dt) {
  if (e.defeated) return;
  const px = state.player.x + TILE / 2, py = state.player.y + TILE / 2;
  const ex = e.x + TILE / 2, ey = e.y + TILE / 2;
  const dist = Math.hypot(px - ex, py - ey);
  const visible = dist <= DEAGGRO_RANGE && hasLineOfSight(ex, ey, px, py);

  if (!e.aggroed && dist < AGGRO_RANGE && visible) {
    e.aggroed = true;
    Audio.aggro();
    e.showAlert = true;
    setTimeout(() => e.showAlert = false, 800);
  }

  if (e.aggroed) {
    // Короткое укрытие за углом не сбрасывает преследование.
    e.aggroTimer = visible ? 5000 : e.aggroTimer - dt;
    if (e.aggroTimer <= 0) e.aggroed = false;
  }

  if (e.charge) return;
  moveEnemy(e, (e.aggroed ? ENEMY_SPEED : PATROL_SPEED) * dt / 1000);

  // Анимация движения.
  e.frameTimer += dt;
  if (e.frameTimer > 280) {
    e.frame = (e.frame + 1) % 2;
    e.frameTimer = 0;
  }
}

// Рисует одного монстра-вируса
function drawMonster(ctx, sx, sy, type, walk, aggroed, showAlert, t) {
  if (type === 0) {

    // Пиксельный распад 
    ctx.fillStyle='rgba(0,255,100,0.15)';
    const seed=Math.floor(t/300);
    for(let i=0;i<6;i++){
      const rx=sx+4+(((seed*7+i*13)%5)*8);
      const ry=sy+2+(((seed*11+i*7)%5)*8);
      ctx.fillRect(rx,ry,6,6);
    }

    // Тело-призрак
    ctx.fillStyle='#003a18';
    ctx.fillRect(sx+8,sy+6,24,26);
    ctx.fillStyle='#005530';
    ctx.fillRect(sx+10,sy+4,20,24);
    // Волнистый низ 
    const ghostWobble0 = walk*3;
    ctx.fillStyle='#005530';
    ctx.fillRect(sx+8, sy+28, 8, 6+ghostWobble0);
    ctx.fillRect(sx+20,sy+28, 8, 6-ghostWobble0);
    ctx.fillRect(sx+32,sy+28, 8, 6+ghostWobble0);
    ctx.fillStyle='#003a18';
    ctx.fillRect(sx+16,sy+28,4,4);
    ctx.fillRect(sx+28,sy+28,4,4);

    // Глаза
    ctx.fillStyle='#00ff88';
    [[sx+13,sy+10],[sx+23,sy+10]].forEach(([ex,ey])=>{
      ctx.fillRect(ex,ey,2,6); ctx.fillRect(ex-2,ey+2,6,2);
    });
    // Мерцание
    const glitch0 = Math.sin(t/150)>0.6;
    if(glitch0){
      ctx.fillStyle='rgba(0,255,100,0.3)';
      ctx.fillRect(sx+8,sy+4+walk*2,24,3);
    }
    // Полосы помех
    ctx.fillStyle='rgba(0,229,100,0.12)';
    ctx.fillRect(sx+8,sy+14,24,2);
    ctx.fillRect(sx+8,sy+20,24,2);

  } else if (type === 1) {
    // ГЛИТЧ-ПРИЗРАК (розовый)

    // Пиксельный распад 
    ctx.fillStyle='rgba(255,100,180,0.15)';
    const seed1=Math.floor(t/300);
    for(let i=0;i<6;i++){
      const rx=sx+4+(((seed1*7+i*13)%5)*8);
      const ry=sy+2+(((seed1*11+i*7)%5)*8);
      ctx.fillRect(rx,ry,6,6);
    }

    // Тело-призрак
    ctx.fillStyle='#44002a';
    ctx.fillRect(sx+8,sy+6,24,26);
    ctx.fillStyle='#660040';
    ctx.fillRect(sx+10,sy+4,20,24);
    // Волнистый низ 
    const ghostWobble1 = walk*3;
    ctx.fillStyle='#660040';
    ctx.fillRect(sx+8, sy+28, 8, 6+ghostWobble1);
    ctx.fillRect(sx+20,sy+28, 8, 6-ghostWobble1);
    ctx.fillRect(sx+32,sy+28, 8, 6+ghostWobble1);
    ctx.fillStyle='#44002a';
    ctx.fillRect(sx+16,sy+28,4,4);
    ctx.fillRect(sx+28,sy+28,4,4);

    // Глаза
    ctx.fillStyle='#ff69b4';
    [[sx+13,sy+10],[sx+23,sy+10]].forEach(([ex,ey])=>{
      ctx.fillRect(ex,ey,2,6); ctx.fillRect(ex-2,ey+2,6,2);
    });
    // Мерцание
    const glitch1 = Math.sin(t/150)>0.6;
    if(glitch1){
      ctx.fillStyle='rgba(255,100,180,0.3)';
      ctx.fillRect(sx+8,sy+4+walk*2,24,3);
    }
    // Полосы помех
    ctx.fillStyle='rgba(255,100,180,0.12)';
    ctx.fillRect(sx+8,sy+14,24,2);
    ctx.fillRect(sx+8,sy+20,24,2);

  } else {
    // ГЛИТЧ-ПРИЗРАК (голубой)

    // Пиксельный распад 
    ctx.fillStyle='rgba(0,229,255,0.15)';
    const seed=Math.floor(t/300);
    for(let i=0;i<6;i++){
      const rx=sx+4+(((seed*7+i*13)%5)*8);
      const ry=sy+2+(((seed*11+i*7)%5)*8);
      ctx.fillRect(rx,ry,6,6);
    }

    // Тело-призрак
    ctx.fillStyle='#003a44';
    ctx.fillRect(sx+8,sy+6,24,26);
    ctx.fillStyle='#005566';
    ctx.fillRect(sx+10,sy+4,20,24);
    // Волнистый низ 
    const ghostWobble = walk*3;
    ctx.fillStyle='#005566';
    ctx.fillRect(sx+8, sy+28, 8, 6+ghostWobble);
    ctx.fillRect(sx+20,sy+28, 8, 6-ghostWobble);
    ctx.fillRect(sx+32,sy+28, 8, 6+ghostWobble);
    ctx.fillStyle='#003a44';
    ctx.fillRect(sx+16,sy+28,4,4);
    ctx.fillRect(sx+28,sy+28,4,4);

    // Глаза
    ctx.fillStyle='#00ffff';
    [[sx+13,sy+10],[sx+23,sy+10]].forEach(([ex,ey])=>{
      ctx.fillRect(ex,ey,2,6); ctx.fillRect(ex-2,ey+2,6,2); // крест
    });
    // Мерцание
    const glitch = Math.sin(t/150)>0.6;
    if(glitch){
      ctx.fillStyle='rgba(0,255,255,0.3)';
      ctx.fillRect(sx+8,sy+4+walk*2,24,3);
    }
    // Полосы помех
    ctx.fillStyle='rgba(0,229,255,0.12)';
    ctx.fillRect(sx+8,sy+14,24,2);
    ctx.fillRect(sx+8,sy+20,24,2);
  }
}

function drawEnemies(cam) {
  const t=Date.now();
  state.enemies.forEach(e=>{
    if (e.defeated) return;
    const sx=e.x-cam.x, sy=e.y-cam.y;
    if (sx<-TILE*2||sy<-TILE*2||sx>viewport.width+TILE||sy>viewport.height+TILE) return;

    // Тень
    ctx.fillStyle='rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(sx+TILE/2,sy+TILE-3,11,4,0,0,Math.PI*2); ctx.fill();

    const kick = 5 * Math.sin(e.recoil / 180 * Math.PI);
    drawMonster(ctx, sx + (e.kickX || 0) * kick, sy + (e.kickY || 0) * kick,
      e.type, e.frame, e.aggroed, e.showAlert, t);

    // Знак ! при обнаружении
    if (e.showAlert) {
      ctx.fillStyle='#ffff00'; ctx.font='bold 14px "Press Start 2P"'; ctx.textAlign='center';
      ctx.fillText('!',sx+TILE/2,sy-14);
    }
    // Знак ! при агре (постоянный)
    if (e.aggroed && !e.showAlert) {
      const blink=Math.sin(t/200)>0;
      if(blink){
        ctx.fillStyle='#ff4444'; ctx.font='bold 10px "Press Start 2P"'; ctx.textAlign='center';
        ctx.fillText('!',sx+TILE/2,sy-6);
      }
    }
  });
}

// ЛОВУШКИ
function drawTraps(cam) {
  state.traps.forEach(t=>{
    const sx=t.x-cam.x,sy=t.y-cam.y;
    if(sx<-TILE*2||sy<-TILE*2||sx>viewport.width+TILE||sy>viewport.height+TILE) return;
    const p=0.4+Math.sin(Date.now()/350)*0.35;
    ctx.fillStyle='rgba(0,0,0,0.75)'; ctx.fillRect(sx+4,sy+4,TILE-8,TILE-8);
    ctx.fillStyle=`rgba(255,77,109,${p*0.3})`; ctx.fillRect(sx+4,sy+4,TILE-8,TILE-8);
    ctx.strokeStyle=`rgba(255,77,109,${p})`; ctx.lineWidth=2; ctx.setLineDash([4,4]);
    ctx.strokeRect(sx+4,sy+4,TILE-8,TILE-8); ctx.setLineDash([]);
    ctx.fillStyle=`rgba(255,77,109,${p})`; ctx.font='14px serif'; ctx.textAlign='center';
    ctx.fillText('⚠',sx+TILE/2,sy+TILE/2+5);
  });
}

// ФИНИШ 
function drawFinish(cam) {
  const sx=state.finish.x-cam.x,sy=state.finish.y-cam.y;
  const iconSize=TILE+7;
  if(finishIcon.complete && finishIcon.naturalWidth){
    ctx.drawImage(finishIcon, sx+TILE/2-iconSize/2, sy+TILE/2-iconSize/2, iconSize, iconSize);
  }
  const ready=state.score>=state.totalChests;
  ctx.fillStyle=ready?'#39ff14':'rgba(57,255,20,0.4)'; ctx.font='7px "Press Start 2P"';
  ctx.textAlign='center';
  ctx.fillText(ready?'ФИНАЛ!':`${state.score}/${state.totalChests}`,sx+TILE/2,sy-8);
}

// ИГРОК
function drawPlayer(cam) {
  const currentImg = playerSprites[animState.lastDirection];
  if (!currentImg?.complete || !currentImg.naturalWidth) return;

  const sx = state.player.x - cam.x;
  const sy = state.player.y - cam.y;

  if (sx < -TILE || sy < -TILE || sx > viewport.width + TILE || sy > viewport.height + TILE) return;

  // Эффект мерцания при уроне
  if (!GlitchBalls.flashing && state.invincible > 0 && Math.floor(state.invincible / 100) % 2 === 0) return;

  const frameWidth = currentImg.naturalWidth / animState.frameCount;
  const frameHeight = currentImg.naturalHeight;
  const bodyHeight = playerBodyHeight(frameHeight);
  const scale = TILE / Math.max(frameWidth, bodyHeight);
  // Округляем в физических пикселях, чтобы при движении не дрожали детали спрайта.
  const pixels = viewport.scale;
  const width = Math.round(frameWidth * scale * pixels) / pixels;
  const height = Math.round(frameHeight * scale * pixels) / pixels;
  // Общая точка опоры для всех ракурсов и кадров шага.
  const centerX = sx + TILE / 2;
  const feetY = sy + TILE;

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(centerX, feetY - 2, 11, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  const x = Math.round((centerX - width / 2) * pixels) / pixels;
  const y = Math.round((feetY - bodyHeight * scale) * pixels) / pixels;
  const sourceX = animState.currentFrame * frameWidth;
  const sprite = equippedOutfit ? equippedOutfit(currentImg, animState.lastDirection, performance.now()) : currentImg;
  ctx.drawImage(sprite, sourceX, 0, frameWidth, frameHeight, x, y, width, height);
  GlitchBalls.distort(sprite, sourceX, frameWidth, frameHeight, x, y, width, height);
}

// МИНИ-КАРТА
function drawMinimap() {
  const mw=130,mh=80,mx=viewport.width-mw-10,my=10;
  const scX=mw/(MAP[0].length*TILE), scY=mh/(MAP.length*TILE);
  ctx.fillStyle='rgba(6,10,20,0.88)'; ctx.fillRect(mx-2,my-2,mw+4,mh+4);
  ctx.strokeStyle='rgba(0,229,255,0.3)'; ctx.lineWidth=1; ctx.strokeRect(mx-2,my-2,mw+4,mh+4);
  // Туман на мини-карте
  ctx.fillStyle='rgba(0,0,0,0.7)'; ctx.fillRect(mx,my,mw,mh);
  // Только исследованные
  for (let row=0;row<MAP.length;row++) {
    for (let col=0;col<MAP[row].length;col++) {
      if (!state.explored.has(`${row},${col}`)) continue;
      const ch=MAP[row][col], tx=mx+col*TILE*scX, ty=my+row*TILE*scY, tw=TILE*scX+0.5, th=TILE*scY+0.5;
      if(ch==='W')      ctx.fillStyle='#1a2a4a';
      else if(ch==='C') ctx.fillStyle='#ffd600';
      else if(ch==='X') ctx.fillStyle='#ff4d6d';
      else if(ch==='E') ctx.fillStyle='#cc0000';
      else if(ch==='F') ctx.fillStyle='#39ff14';
      else              ctx.fillStyle='#0a1422';
      ctx.fillRect(tx,ty,tw,th);
    }
  }
  // Открытые сундуки — серые
  state.chests.forEach(c=>{
    if(!c.open) return;
    ctx.fillStyle='#2a2a2a';
    ctx.fillRect(mx+(c.x/TILE)*TILE*scX,my+(c.y/TILE)*TILE*scY,TILE*scX+1,TILE*scY+1);
  });
  // Игрок
  const ppx=mx+(state.player.x/TILE)*TILE*scX+TILE*scX/2;
  const ppy=my+(state.player.y/TILE)*TILE*scY+TILE*scY/2;
  ctx.fillStyle='#00e5ff'; ctx.beginPath(); ctx.arc(ppx,ppy,3,0,Math.PI*2); ctx.fill();
}

// КОЛЛИЗИИ
function isWall(px,py) {
  const col=Math.floor(px/TILE), row=Math.floor(py/TILE);
  if(row<0||row>=MAP.length||col<0||col>=MAP[0].length) return true;
  return MAP[row][col]==='W';
}
function collides(nx,ny) {
  const m=7;
  return isWall(nx+m,ny+m)||isWall(nx+TILE-m,ny+m)||isWall(nx+m,ny+TILE-m)||isWall(nx+TILE-m,ny+TILE-m);
}

// ДВИЖЕНИЕ ИГРОКА
function movePlayer(dt) {
  const p=state.player;
  const speed = p.slow > 0 || GlitchBalls.slowsPlayer() ? 100 : 210;
  const dist = speed * dt / 1000;
  let dx=0,dy=0;
  if(state.keys['ArrowUp']   ||state.keys['KeyW']){dy=-1;p.dir='up';}
  if(state.keys['ArrowDown'] ||state.keys['KeyS']){dy= 1;p.dir='down';}
  if(state.keys['ArrowLeft'] ||state.keys['KeyA']){dx=-1;p.dir='left';}
  if(state.keys['ArrowRight']||state.keys['KeyD']){dx= 1;p.dir='right';}
  if(dx&&dy){dx*=0.707;dy*=0.707;}
  p.moving=dx!==0||dy!==0;
  if(p.moving && Math.floor(Date.now()/220)!==p._lastStep){ p._lastStep=Math.floor(Date.now()/220); Audio.step(); }
  if(p.moving){
    const nx=p.x+dx*dist,ny=p.y+dy*dist;
    if(!collides(nx,p.y)) p.x=nx;
    if(!collides(p.x,ny)) p.y=ny;
  }
  if(p.slow>0) p.slow-=dt;
}

// ВЗАИМОДЕЙСТВИЯ
function checkInteractions() {
  const p=state.player,cx=p.x+TILE/2,cy=p.y+TILE/2;
  state.chests.forEach(ch=>{
    if(!state.gameActive || ch.open) return;
    if(Math.hypot(cx-(ch.x+TILE/2),cy-(ch.y+TILE/2))<TILE*1.1) openChest(ch);
  });
  if(state.gameActive && state.invincible<=0){
    state.enemies.forEach(e=>{
      if(!state.gameActive || e.defeated) return;
      if(Math.hypot(cx-(e.x+TILE/2),cy-(e.y+TILE/2))<TILE*0.8) startBattle(e);
    });
    state.traps.forEach(t=>{
      if(!state.gameActive || state.invincible > 0) return;
      if(Math.hypot(cx-(t.x+TILE/2),cy-(t.y+TILE/2))<TILE*0.6) triggerTrap();
    });
  }
  if(state.gameActive&&state.score>=state.totalChests&&Math.hypot(cx-(state.finish.x+TILE/2),cy-(state.finish.y+TILE/2))<TILE) triggerFinish();
}

// СУНДУК — вопрос выдаёт сервер, он же проверяет ответ и начисляет очки
async function openChest(chest) {
  if(state.openedChests.has(chest.id) || chest.busy) return;
  state.gameActive=false;
  chest.busy=true;
  const data=getChestContent(chest.qIdx);
  let q;
  try { q = await cqApi('chest', { chest: chest.qIdx }); }
  catch (e) { chest.busy=false; cqServerError(e); return; }

  document.getElementById('q-header').textContent='СУНДУК НАЙДЕН!';
  document.getElementById('q-text').textContent=q.text;
  document.getElementById('q-code').textContent=q.code || '';
  document.getElementById('q-hint').textContent='Ответь правильно — получишь часть кода!';
  const opts=document.getElementById('q-options'); opts.innerHTML='';
  const removed=new Set(q.removed || []);
  q.options.forEach((opt,i)=>{
    const btn=document.createElement('button'); btn.className='q-opt'; btn.textContent=opt;
    if (removed.has(i)) btn.classList.add('wrong','gone');
    btn.addEventListener('click', async ()=>{
      opts.querySelectorAll('.q-opt').forEach(b=>b.style.pointerEvents='none');
      let r;
      try { r = await cqAnswer('chest_answer', { chest: chest.qIdx, choice: i }); }
      catch (e) { chest.busy=false; cqServerError(e); return; }
      if(r.correct){
        Audio.correct();
        btn.classList.add('correct');
        state.pts=r.pts;
        document.getElementById('q-hint').textContent=r.points>0?`Верно! +${r.points} очков`:'Верно!';
        setTimeout(()=>{
          chest.open=true; chest.busy=false; state.openedChests.add(chest.id); state.score++;
          state.inventory.push({...data.reward,idx:chest.qIdx});
          Audio.pickup();
          updateHUD(); updateInventory(); hideDialog('dialog-question'); state.gameActive=true;
        },700);
      } else {
        Audio.wrong();
        loseHP(1);
        btn.classList.add('wrong');
        if(state.hp<=0){
          hideDialog('dialog-question');
          return;
        }
        document.getElementById('q-hint').textContent='Неверно. −1 HP. Попробуй ещё раз.';
        setTimeout(()=>{
          btn.classList.add('gone');
          opts.querySelectorAll('.q-opt').forEach(b=>{ if(!b.classList.contains('gone')) b.style.pointerEvents='auto'; });
        },500);
      }
    }); opts.appendChild(btn);
  });
  Audio.chest(); document.getElementById('dialog-question').classList.remove('hidden');
}

// БИТВА — вопрос выдаёт сервер, он же проверяет ответ и начисляет очки
async function startBattle(enemy) {
  if(state.defeatedEnemies.has(enemy.id) || enemy.busy) return;
  state.gameActive=false;
  state.invincible=1000;
  enemy.busy=true;
  const enemyNo=parseInt(String(enemy.id).replace(/\D/g,''),10);

  let q;
  try { q = await cqApi('battle', { enemy: enemyNo }); }
  catch (e) { enemy.busy=false; cqServerError(e); return; }
  state.monsterBattlesTotal++;

  const names=['ГЛИТЧ','ГЛИТЧ','ГЛИТЧ'];
  document.getElementById('battle-enemy-sprite').textContent='';
  document.getElementById('b-text').textContent=`${names[enemy.type]} атакует! ${q.text}`;
  document.getElementById('b-code').textContent=q.code || '';
  document.getElementById('b-hint').textContent='Ответь правильно, чтобы победить врага.';

  const opts=document.getElementById('b-options');
  opts.innerHTML='';
  const removed=new Set(q.removed || []);

  q.options.forEach((opt,i)=>{
    const btn=document.createElement('button');
    btn.className='q-opt';
    btn.textContent=opt;
    if (removed.has(i)) btn.classList.add('wrong','gone');

    btn.addEventListener('click', async ()=>{
      opts.querySelectorAll('.q-opt').forEach(b=>b.style.pointerEvents='none');
      let r;
      try { r = await cqAnswer('battle_answer', { enemy: enemyNo, choice: i }); }
      catch (e) { enemy.busy=false; cqServerError(e); return; }

      if(r.correct){
        btn.classList.add('correct');
        Audio.correct();
        state.monsterBattlesWon++;
        state.pts=r.pts;
        updateHUD();
        document.getElementById('b-hint').textContent=r.points>0?`Победа! +${r.points} очков`:'Победа!';

        setTimeout(()=>{
          enemy.defeated=true;
          enemy.busy=false;
          state.defeatedEnemies.add(enemy.id);
          Audio.kill();
          hideDialog('dialog-battle');
          state.gameActive=true;
          state.invincible=2000;
          setStatus(`${names[enemy.type]} уничтожен!`);
        },700);
        return;
      }

      Audio.wrong();
      loseHP(1);
      btn.classList.add('wrong');
      document.getElementById('b-hint').textContent='Неверно. −1 HP. Попробуй ещё раз.';

      if(state.hp<=0){
        hideDialog('dialog-battle');
        return;
      }

      setTimeout(()=>{
        btn.classList.add('gone');
        opts.querySelectorAll('.q-opt').forEach(b=>{ if(!b.classList.contains('gone')) b.style.pointerEvents='auto'; });
      },500);
    });

    opts.appendChild(btn);
  });

  document.getElementById('dialog-battle').classList.remove('hidden');
}

// ЛОВУШКА
function triggerTrap() {
  state.invincible=2500;
  Audio.damage(); const ov=document.createElement('div'); ov.className='trap-overlay'; document.body.appendChild(ov); setTimeout(()=>ov.remove(),400);
  const eff=Math.floor(Math.random()*3);
  if(eff===0){loseHP(1, 'trap');setStatus('БАГ! −1 HP!');}
  else if(eff===1){state.player.slow=3000;setStatus('БАГ! Замедление 3 сек!');}
  else{state.player.x=TILE;state.player.y=TILE;setStatus('ГЛИТЧ! Телепорт к старту!');}
}

function loseHP(n, source = 'answer') {
  if (source !== 'answer') state.mapDamage += n;
  state.hp = Math.max(0, state.hp - n);
  if (source === 'answer') Audio.damage();
  updateHUD();
  const heart = document.getElementById('hp-hearts').children[state.hp];
  if (heart) {
    heart.classList.add('do-heart-pop');
    heart.onanimationend = () => heart.classList.remove('do-heart-pop');
  }
  if(state.hp<=0){
    state.gameActive=false;
    cancelAnimationFrame(state.animFrame);
    Audio.gameover();
    // Проигрыш тоже уходит на сервер: попытка должна попасть в историю
    // с нулём очков, как в «Сортировщике».
    submitPixelgameScore(false);
    setTimeout(()=>showScreen('gameover'),400);
  }
}

function triggerFinish() {
  GlitchBalls.reset();
  state.gameActive=false; cancelAnimationFrame(state.animFrame); Audio.victory(); setTimeout(()=>showFinalScreen(),300);
}

// ═══ HUD ═══
const HEART_GRID = [
  [0,1,1,0,0,0,1,1,0],
  [1,1,1,1,0,1,1,1,1],
  [1,1,1,1,1,1,1,1,1],
  [1,1,1,1,1,1,1,1,1],
  [0,1,1,1,1,1,1,1,0],
  [0,0,1,1,1,1,1,0,0],
  [0,0,0,1,1,1,0,0,0],
  [0,0,0,0,1,0,0,0,0],
];
function drawPixelHeart(canvas, isEmpty) {
  const PS=3, COLS=HEART_GRID[0].length, ROWS=HEART_GRID.length;
  canvas.width=COLS*PS; canvas.height=ROWS*PS;
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  for(let r=0;r<ROWS;r++){
    for(let c=0;c<COLS;c++){
      if(!HEART_GRID[r][c]) continue;
      ctx.fillStyle=isEmpty?'#2a3a5c':'#ff3366';
      ctx.fillRect(c*PS,r*PS,PS,PS);
      if(!isEmpty&&r===0&&(c===1||c===6)){
        ctx.fillStyle='rgba(255,255,255,0.5)';
        ctx.fillRect(c*PS,r*PS,PS,PS);
      }
    }
  }
}
function updateHUD() {
  const h=document.getElementById('hp-hearts');
  while(h.children.length<state.maxHp){const cv=document.createElement('canvas');cv.className='px-heart-canvas';h.appendChild(cv);}
  while(h.children.length>state.maxHp){h.removeChild(h.lastChild);}
  Array.from(h.children).forEach((cv,i)=>{
    const lost=i>=state.hp;
    drawPixelHeart(cv,lost);
    cv.style.opacity=lost?'0.3':'1';
  });
  document.getElementById('score-count').textContent=`${state.score}/${state.totalChests}`;
  const hudLevel=document.getElementById('hud-level');
  const li=langInfo(state.lang);
  hudLevel.innerHTML=`<span class="hud-lang" style="color:${li.color}">${escHtml(li.name)}</span> УРОВЕНЬ ${state.currentLevel}`;
  document.getElementById('pts-count').textContent=state.pts;
}
const SCROLL_ICON_SVG = `
<svg viewBox="0 0 32 24" xmlns="http://www.w3.org/2000/svg">
  <rect x="6" y="3" width="20" height="18" fill="#e8dcc4"/>
  <rect x="4" y="2" width="24" height="3" fill="#cdbb96"/>
  <rect x="4" y="19" width="24" height="3" fill="#cdbb96"/>
  <rect x="4" y="2" width="3" height="20" fill="#a89873"/>
  <rect x="25" y="2" width="3" height="20" fill="#a89873"/>
  <rect x="10" y="6" width="12" height="1.6" fill="#00e5ff"/>
  <rect x="10" y="9" width="8" height="1.6" fill="#00e5ff"/>
  <rect x="14" y="9" width="1.6" height="4" fill="#00e5ff"/>
  <rect x="10" y="12" width="10" height="1.6" fill="#00e5ff"/>
  <rect x="10" y="15" width="6" height="1.6" fill="#00e5ff"/>
  <rect x="10" y="15" width="1.6" height="3" fill="#00e5ff"/>
  <rect x="9" y="18" width="9" height="1.6" fill="#00e5ff"/>
  <rect x="25" y="8" width="6" height="4" fill="#2a3f8f"/>
  <rect x="25" y="12" width="4" height="2" fill="#1c2c66"/>
</svg>`.trim();
function updateInventory() {
  const inv=document.getElementById('inv-items'); inv.innerHTML='';
  const totalSlots = state.totalChests || 5;
  for (let i=0;i<totalSlots;i++){
    const slot=document.createElement('div');
    slot.className='inv-slot';
    const item=state.inventory[i];
    if(item){
      slot.classList.add('filled');
      slot.title=item.label||'';
      slot.innerHTML=SCROLL_ICON_SVG;
    }
    inv.appendChild(slot);
  }
}
function setStatus(msg) {
  const el=document.getElementById('hud-status'); el.textContent=msg;
  setTimeout(()=>{if(el.textContent===msg)el.textContent='';},3000);
}
function hideDialog(id){document.getElementById(id).classList.add('hidden');}

// ФИНАЛ
function ensureFinalAssemblyLayout() {
  const finalAssembly=document.querySelector('.final-assembly');
  const title=finalAssembly?.querySelector('.assembly-title');
  const slots=document.getElementById('assembly-slots');
  const runBtn=document.getElementById('btn-run');
  if (!finalAssembly || !title || !slots || !runBtn) return;
  if (document.getElementById('assembly-preview')) return;

  const workbench=document.createElement('div');
  workbench.className='assembly-workbench';

  const partsPanel=document.createElement('div');
  partsPanel.className='assembly-panel';
  partsPanel.innerHTML='<div class="assembly-panel-title">[ БЛОКИ КОДА ]</div>';
  partsPanel.appendChild(slots);

  const previewPanel=document.createElement('div');
  previewPanel.className='assembly-panel preview-panel';
  previewPanel.innerHTML='<div class="assembly-panel-title">[ ПРОГРАММА ]</div><pre id="assembly-preview" class="assembly-preview"></pre>';

  const error=document.createElement('div');
  error.id='assembly-error';
  error.className='hidden';

  workbench.append(partsPanel, previewPanel);
  title.after(workbench);
  workbench.after(error);
}

function getAssemblySlots() {
  return [...document.querySelectorAll('#assembly-slots .assembly-slot')];
}

function getAssemblyOrder() {
  return getAssemblySlots().map(slot=>parseInt(slot.dataset.idx,10));
}

function getCorrectAssemblyOrder() {
  return Array.from({length: state.inventory.length}, (_, idx) => idx);
}

function hideAssemblyError() {
  const error=document.getElementById('assembly-error');
  if (!error) return;
  error.classList.add('hidden');
  error.innerHTML='';
}

function formatProgramBlock(code, indent='        ') {
  return code.split('\n').map(line=>`${indent}${line}`).join('\n');
}

function buildAssemblyPreview(items) {
  return items.map(item=>formatProgramBlock(item.code)).join('\n\n');
}

function renderFinalExplanation() {
  const finalData=getLevelFinal();
  const explain=document.getElementById('result-explain');
  explain.innerHTML=`
    <div class="explain-summary">${finalData.summary}</div>
    <div class="explain-grid">
      ${finalData.explain.map(block=>`
        <div class="explain-card">
          <div class="explain-card-title">${block.title}</div>
          <div class="explain-card-text">${block.text}</div>
        </div>
      `).join('')}
    </div>
  `;
}

function updateAssemblyState() {
  const slots=getAssemblySlots();
  const correctOrder=getCorrectAssemblyOrder();
  const preview=document.getElementById('assembly-preview');
  const status=document.getElementById('assembly-status');
  const progress=document.getElementById('assembly-progress-text');
  const currentItems=slots.map(slot=>({
    idx: parseInt(slot.dataset.idx,10),
    code: slot.dataset.code,
    label: slot.dataset.label
  }));

  let correctCount=0;
  slots.forEach((slot,index)=>{
    const isCorrect=parseInt(slot.dataset.idx,10)===correctOrder[index];
    slot.classList.toggle('is-correct', isCorrect);
    slot.classList.toggle('is-wrong', !isCorrect);
    slot.querySelector('.slot-num').textContent=index+1;
    if (isCorrect) correctCount++;
  });

  if (status) status.textContent=`${correctCount}/${correctOrder.length}`;
  if (preview) preview.textContent=buildAssemblyPreview(currentItems);

  if (progress) {
    if (correctCount===correctOrder.length) {
      progress.textContent='Все элементы найдены. Теперь программу можно запускать.';
    } else {
      const firstMismatchIndex=slots.findIndex((slot,index)=>parseInt(slot.dataset.idx,10)!==correctOrder[index]);
      const expectedIdx=correctOrder[firstMismatchIndex];
      const expectedLabel=getChestRewardLabel(expectedIdx);
      progress.textContent=`Position ${firstMismatchIndex+1} should contain: ${expectedLabel}.`;
    }
  }
}

function showFinalScreen() {
  showScreen('final');
  ensureFinalAssemblyLayout();
  const slots=document.getElementById('assembly-slots');
  slots.innerHTML='';
  hideAssemblyError();
  document.getElementById('final-result').classList.add('hidden');

  const shuffled=[...state.inventory].sort(()=>Math.random()-0.5);
  shuffled.forEach((item,i)=>{
    const slot=document.createElement('div');
    slot.className='assembly-slot';
    slot.draggable=true;
    slot.dataset.code=item.code;
    slot.dataset.label=item.label;
    slot.dataset.idx=item.idx;
    // код — как текст: в C++ есть #include <iostream>, его нельзя отдавать в innerHTML
    slot.innerHTML=`<span class="slot-num">${i+1}</span><div class="slot-content">
      <div class="slot-label">${escHtml(item.label)}</div>
      <div class="slot-code">${escHtml(item.code).replace(/\n/g,'<br>')}</div></div>`;
    slot.addEventListener('dragstart',()=>slot.classList.add('dragging'));
    slot.addEventListener('dragend',()=>{
      slot.classList.remove('dragging');
      hideAssemblyError();
      updateAssemblyState();
    });

    // Touch drag support for mobile
    let touchDragging = null;
    let touchClone = null;
    slot.addEventListener('touchstart', () => {
      touchDragging = slot;
      slot.classList.add('dragging');
      touchClone = slot.cloneNode(true);
      const rect = slot.getBoundingClientRect();
      touchClone.style.cssText = `
        position:fixed; z-index:9999; pointer-events:none; opacity:0.85;
        width:${rect.width}px; left:${rect.left}px; top:${rect.top}px;
        margin:0; transform:scale(1.04); box-shadow:0 8px 32px rgba(0,229,255,0.3);
        transition:none;
      `;
      document.body.appendChild(touchClone);
    }, { passive: true });

    slot.addEventListener('touchmove', e => {
      if (!touchDragging || !touchClone) return;
      e.preventDefault();
      const t = e.touches[0];
      const rect = touchClone.getBoundingClientRect();
      touchClone.style.left = (t.clientX - rect.width / 2) + 'px';
      touchClone.style.top  = (t.clientY - rect.height / 2) + 'px';
      touchClone.style.display = 'none';
      const el = document.elementFromPoint(t.clientX, t.clientY);
      touchClone.style.display = '';
      const tgt = el && el.closest('.assembly-slot');
      slots.querySelectorAll('.assembly-slot').forEach(s => s.classList.remove('touch-over'));
      if (tgt && tgt !== touchDragging) tgt.classList.add('touch-over');
    }, { passive: false });

    slot.addEventListener('touchend', e => {
      if (!touchDragging || !touchClone) return;
      const t = e.changedTouches[0];
      touchClone.style.display = 'none';
      const el = document.elementFromPoint(t.clientX, t.clientY);
      touchClone.style.display = '';
      const tgt = el && el.closest('.assembly-slot');
      if (tgt && tgt !== touchDragging) {
        const rect = tgt.getBoundingClientRect();
        const after = t.clientY > rect.top + rect.height / 2;
        slots.insertBefore(touchDragging, after ? tgt.nextSibling : tgt);
      }
      slots.querySelectorAll('.assembly-slot').forEach(s => s.classList.remove('touch-over'));
      touchDragging.classList.remove('dragging');
      touchClone.remove();
      touchClone = null;
      touchDragging = null;
      hideAssemblyError();
      updateAssemblyState();
    });

    slots.appendChild(slot);
  });

  if (!slots.dataset.bound) {
    slots.addEventListener('dragover',e=>{
      e.preventDefault();
      const drag=slots.querySelector('.dragging');
      const tgt=e.target.closest('.assembly-slot');
      if (drag && tgt && tgt!==drag) {
        const rect=tgt.getBoundingClientRect();
        const shouldInsertAfter=e.clientY > rect.top + rect.height / 2;
        slots.insertBefore(drag, shouldInsertAfter ? tgt.nextSibling : tgt);
      }
    });
    slots.dataset.bound='true';
  }

  updateAssemblyState();
  document.getElementById('btn-run').onclick=runProgram;
}

function runProgram(){
  const order=getAssemblyOrder();
  const correct=getCorrectAssemblyOrder();
  const isCorrect=order.length===correct.length && order.every((value,index)=>value===correct[index]);
  const btn=document.getElementById('btn-run');

  hideAssemblyError();

  if (!isCorrect) {
    Audio.wrong();
    const error = document.getElementById('assembly-error');
    error.classList.remove('hidden');
    error.innerHTML = `<strong>Ошибка!</strong> Один из кусков кода стоит не на своем месте.`;
    error.scrollIntoView({behavior: 'smooth', block: 'center'});
    btn.style.borderColor = 'var(--pink)';
    btn.style.color = 'var(--pink)';
    setTimeout(() => { btn.style.borderColor = ''; btn.style.color = ''; }, 1500);
    return;
}

  Audio.correct();
  document.getElementById('result-output').textContent=getLevelFinal().output;
  renderFinalExplanation();
  document.getElementById('final-result').classList.remove('hidden');
  // Показываем кнопку следующего уровня только если есть следующий
  const nextBtn=document.getElementById('btn-next-level');
  if(nextBtn) nextBtn.style.display=hasNextLevel()?'':'none';
  setTimeout(()=>document.getElementById('final-result').scrollIntoView({behavior:'smooth'}),100);
  submitPixelgameScore();
}

/**
 * Отправка результата на сервер (очки считает api/score.php)
 */
async function submitPixelgameScore(completed = true) {
  if (state.scoreSubmitted) return;
  if (typeof submitScore !== 'function') return; // игра запущена вне сайта
  state.scoreSubmitted = true;

  // Сначала сервер закрывает партию (победу он засчитает, только если
  // сам видел все сундуки открытыми), потом записываем итог.
  // «Партия уже окончена» — сервер уже закрыл её сам (HP кончились).
  try { await cqApi('finish', { completed: !!completed }); }
  catch (e) { if (e.message !== 'Партия уже окончена') { console.error(e); return; } }

  submitScore('pixelgame', {}).then(res => {
    if (!res) return;
    refreshPixelgameLeaderboard();
    // Проигрыш пишется в историю с нулём очков — плашку «очки сохранены»
    // на экране поражения показывать незачем.
    if (!completed) return;
    const resultBox = document.getElementById('final-result');
    if (resultBox && !document.getElementById('score-saved-note')) {
      const note = document.createElement('div');
      note.id = 'score-saved-note';
      note.className = 'result-title';
      note.style.marginTop = '18px';
      note.textContent = typeof res.total_game_score === 'number'
        ? `[ ОЧКИ СОХРАНЕНЫ: +${res.score} — ВСЕГО В ИГРЕ: ${res.total_game_score} ]`
        : '[ ОЧКИ СОХРАНЕНЫ ]';
      resultBox.appendChild(note);
    }
  });
}

/** Виджет топа игроков в главном меню (общий js/leaderboard.js) */
function refreshPixelgameLeaderboard() {
  const lbEl = document.getElementById('lb-pixelgame');
  if (lbEl && typeof renderLeaderboard === 'function') renderLeaderboard(lbEl, 'pixelgame', 5);
}

// ИГРОВОЙ ЦИКЛ
function gameLoop(ts) {
  const dt=Math.min(ts-state.lastTime,50); state.lastTime=ts;
  if(state.gameActive && !document.hidden){
    if(state.invincible>0) state.invincible-=dt;
    movePlayer(dt);
    updatePlayerAnimation();
    state.enemies.forEach(e=>updateEnemyAI(e,dt));
    checkInteractions();
    if (state.gameActive) GlitchBalls.tick(dt);
    updateCamera();
    updateFog();
  } else if (state.hp === 0) {
    GlitchBalls.tick(dt);
  }
  GlitchBalls.sound();

  ctx.clearRect(0,0,viewport.width,viewport.height);
  const cam={x:state.camX,y:state.camY};
  GlitchBalls.shake(cam);
  drawMap(cam);
  applyMapBloom();
  drawTraps(cam);
  GlitchBalls.drawZones(cam);
  drawChests(cam);
  drawFinish(cam);
  drawEnemies(cam);
  drawPlayer(cam);
  drawLighting(cam);  // Туман войны поверх всего
  GlitchBalls.draw(cam);
  drawMinimap();

  if (screens.game.classList.contains('active')) state.animFrame=requestAnimationFrame(gameLoop);
}

// СТАРТ
async function startLevel(levelNumber) {
  state.currentLevel = levelNumber;
  state.levelData = null;
  await startGame();
}

async function startGame(opts = {}) {
  // Пока уровень грузится — экран «перезагружается» как старый компьютер (js/boot.js)
  // Номер и название уровня — из админки. Название интро спрашивает в момент,
  // когда печатает строку уровня: к этому времени уровень обычно уже загружен.
  const levelNo = state.currentLevel;
  const levelTitle = () => {
    const d = state.levelData;
    if (d && d.level === levelNo && d.title) return levelTheme(d.title, levelNo);
    const info = getLevelInfo(levelNo);
    return info ? info.title : '';
  };
  const boot = typeof Boot !== 'undefined'
    ? Boot.start({ level: levelNo, title: levelTitle, short: !!opts.short, tool: langInfo(state.lang).tool, toolColor: langInfo(state.lang).color })
    : null;
  try {
    if (!state.levelData || state.levelData.level !== state.currentLevel || state.levelData.lang !== state.lang) {
      await loadLevel(state.currentLevel);
    }
    // Подписанный ран (античит, общий js/leaderboard.js) и партия на сервере
    if (typeof pingGame !== 'function') throw new Error('Не загрузился модуль сайта');
    await pingGame('pixelgame');
    cqRun = JSON.parse(sessionStorage.getItem('gc_run_pixelgame') || 'null');
    if (!cqRun || !cqRun.run_id) throw new Error('Сервер не выдал партию');
    await cqApi('start', { level: state.currentLevel, lang: state.lang });
    if (boot) await boot.finished;   // загрузка доиграна (или промотана тапом)
    state.hp=state.maxHp; state.score=0; state.inventory=[];
    state.keys={}; state.invincible=0; state.player.slow=0;
    // Сброс метрик
    state.pts=0;
    state.monsterBattlesWon=0;
    state.monsterBattlesTotal=0;
    state.startedAtMs=Date.now();
    state.scoreSubmitted=false;
    state.gameActive = true;
    cancelAnimationFrame(state.animFrame);
    resizeCanvas(); initMap(); buildTextures();
    updateHUD(); updateInventory();
    showScreen('game');
    if (boot) boot.close();          // гаснет поверх уже готового уровня
    state.lastTime=performance.now();
    state.animFrame=requestAnimationFrame(gameLoop);
    setTimeout(()=>setStatus('WASD — движение  |  Исследуй лабиринт, ищи сундуки'),600);
  } catch (e) {
    state.gameActive = false;
    cancelAnimationFrame(state.animFrame);
    if (boot) boot.abort();
    throw e;
  }
}

document.addEventListener('keydown', e => {
  if (screens.how.classList.contains('active')) {
    if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      document.getElementById('btn-back').click();
    }
    return;
  }
  state.keys[e.code] = true;
  e.preventDefault();
});
document.addEventListener('keyup',  e=>{state.keys[e.code]=false;});
window.addEventListener('resize',()=>{if(screens.game.classList.contains('active')){resizeCanvas();buildTextures();}});

// HUD TOGGLE (мобильный)
document.getElementById('hud-toggle')?.addEventListener('click', () => {
  const hud = document.getElementById('hud');
  hud.classList.toggle('hud-open');
  resizeCanvas();
});

// ПЛАВАЮЩИЙ ДЖОЙСТИК (мобильные устройства)
(function(){
  const zone  = document.getElementById('joystick-zone');
  const base  = document.getElementById('joystick-base');
  const knob  = document.getElementById('joystick-knob');
  if (!zone) return;

  const RADIUS = 55;  
  const DEAD   = 0.25; 
  let active = false;
  let originX = 0, originY = 0;

  function clearKeys() {
    ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].forEach(k => state.keys[k] = false);
  }

  function applyDir(dx, dy) {
    const dist = Math.hypot(dx, dy);
    if (dist < RADIUS * DEAD) { clearKeys(); return; }
    const nx = dx / dist, ny = dy / dist;
    state.keys['ArrowLeft']  = nx < -0.4;
    state.keys['ArrowRight'] = nx >  0.4;
    state.keys['ArrowUp']    = ny < -0.4;
    state.keys['ArrowDown']  = ny >  0.4;
  }

  zone.addEventListener('touchstart', e => {
    e.preventDefault();
    active = true;
    const t = e.touches[0];
    const rect = base.getBoundingClientRect();
    originX = rect.left + rect.width  / 2;
    originY = rect.top  + rect.height / 2;
    const dx = Math.max(-RADIUS, Math.min(RADIUS, t.clientX - originX));
    const dy = Math.max(-RADIUS, Math.min(RADIUS, t.clientY - originY));
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    applyDir(dx, dy);
  }, { passive: false });

  zone.addEventListener('touchmove', e => {
    if (!active) return;
    e.preventDefault();
    const t = e.touches[0];
    const dx = Math.max(-RADIUS, Math.min(RADIUS, t.clientX - originX));
    const dy = Math.max(-RADIUS, Math.min(RADIUS, t.clientY - originY));
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    applyDir(dx, dy);
  }, { passive: false });

  function onEnd() {
    active = false;
    knob.style.transform = 'translate(-50%, -50%)';
    clearKeys();
  }

  zone.addEventListener('touchend',    onEnd);
  zone.addEventListener('touchcancel', onEnd);
})();
document.getElementById('notice-ok').addEventListener('click',()=>{ Audio.click(); hideNotice(); });
document.getElementById('btn-start').addEventListener('click',()=>{
  Audio.click();
  if(window._stopMenuAnim) window._stopMenuAnim();
  showScreen('lang');
});
document.querySelectorAll('#screen-lang .lang-card').forEach(card => {
  card.addEventListener('click', () => { Audio.click(); selectLang(card.dataset.lang); });
});
document.getElementById('btn-lang-back').addEventListener('click',()=>{
  Audio.click();
  showScreen('menu');
  initMenuAnimation();
});
document.getElementById('btn-to-menu').addEventListener('click', () => {
  Audio.click();
  showConfirm(
    'Выйти в главное меню? Текущий прогресс уровня будет потерян.',
    'ВЫХОД В МЕНЮ',
    goToMainMenu
  );
});
document.getElementById('confirm-yes').addEventListener('click', () => {
  Audio.click();
  const callback = confirmCallback;
  confirmCallback = null;
  confirmPausedGame = false;
  document.getElementById('dialog-confirm').classList.add('hidden');
  if (callback) callback();
});
document.getElementById('confirm-no').addEventListener('click', () => {
  Audio.click();
  hideConfirm();
});
document.getElementById('btn-levels-back').addEventListener('click',()=>{
  Audio.click();
  showScreen('lang');
});
document.getElementById('btn-how').addEventListener('click',()=>{ Audio.click(); window._stopMenuAnim?.(); showScreen('how'); });
document.getElementById('btn-back').addEventListener('click', () => {
  Audio.click();
  showScreen('menu');
  document.getElementById('btn-how').focus({ preventScroll: true });
});
document.getElementById('btn-gameover-restart').addEventListener('click',async ()=>{
  Audio.click();
  try {
    await startGame({ short: true });   // повтор того же уровня — короткая перезагрузка
  } catch (error) {
    handleLevelLoadError(state.currentLevel, error);
  }
});
document.getElementById('btn-restart').addEventListener('click',()=>{cancelAnimationFrame(state.animFrame);showScreen('menu');
initMenuAnimation();});
document.getElementById('btn-next-level').addEventListener('click',async()=>{
  Audio.click();
  // следующий по списку из админки (номера могут идти с пропусками)
  const next = nextLevelNumber() || state.currentLevel+1;
  try {
    await startLevel(next);
  } catch(error) {
    handleLevelLoadError(next, error);
  }
});

renderLevelCards();
showScreen('menu');
refreshPixelgameLeaderboard();
