/* ============================================================
   AI ZERO — сканер с лентой и пиксельные фрукты
   Маленький холст 44×34 «пикселя», растягивается без сглаживания
   в тот же целый масштаб, что и робот.

     const sc = AIZScanner.create(canvas);
     sc.fit(3)              — масштаб
     sc.show('apple', cb)   — фрукт приезжает по ленте
     sc.out(cb)             — уезжает
     sc.scan(ms)            — луч сканирует фрукт
     sc.show(null, cb, true)— приезжает закрытый ящик (фрукт скрыт)
     sc.reveal('kiwi')      — ящик открывается
   Фрукты: apple, banana, pear, orange, lemon, plum, kiwi.
   ============================================================ */
(function () {
  'use strict';

  const W = 44, H = 34;
  const FX = 14, FY = 10;          // где стоит фрукт 16×16

  // ---------- фрукты: рисуем на сетке 16×16 эллипсами, потом обводим ----------
  const FRUIT = {
    apple:  { c: '#e8344e', d: '#8a1630', h: '#ffb0bd' },
    banana: { c: '#f5d800', d: '#9a7a00', h: '#fff7a8' },
    pear:   { c: '#8fd61a', d: '#4a7a0a', h: '#e2ffa8' },
    orange: { c: '#ff8c1a', d: '#9a4a00', h: '#ffd2a0' },
    lemon:  { c: '#f5e600', d: '#8f8200', h: '#fffbc0' },
    plum:   { c: '#8a3cc0', d: '#45136e', h: '#d8a8ff' },
    kiwi:   { c: '#8a5a2a', d: '#4a2a10', h: '#c89a6a' },
  };
  const STEM = '#6b3a1a', LEAF = '#39c814';

  function ell(cx, cy, rx, ry) {
    return (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
  }
  const SHAPE = {
    apple:  (() => { const a = ell(5.6, 9.5, 4.6, 5), b = ell(10.4, 9.5, 4.6, 5); return (x, y) => a(x, y) || b(x, y); })(),
    banana: (x, y) => bananaAt(x, y) !== null,
    pear:   (() => { const a = ell(8, 11, 5, 4.5), b = ell(8, 6.5, 3.2, 3.6); return (x, y) => a(x, y) || b(x, y); })(),
    orange: ell(8, 9, 6, 6),
    lemon:  (() => { const a = ell(8, 9, 6, 4.5); return (x, y) => a(x, y) || (y === 8 && (x === 1 || x === 14)); })(),
    plum:   ell(8, 9.5, 4.5, 5),
    kiwi:   ell(8, 9.5, 6.5, 5),
  };

  // Банан — толстая дуга окружности: от хвостика справа сверху до кончика
  // слева снизу, выпуклой стороной вниз-вправо. Толще в середине, тоньше к концам.
  // Возвращает смещение от средней линии дуги (−1 — внутренний край, 1 — внешний) или null.
  const BAN = { cx: 1, cy: 0, R: 12.6, a0: 0.2, a1: 1.42 };
  function bananaAt(x, y) {
    const dx = x + 0.5 - BAN.cx, dy = y + 0.5 - BAN.cy;
    const t = (Math.atan2(dy, dx) - BAN.a0) / (BAN.a1 - BAN.a0);
    if (t < 0 || t > 1) return null;
    const half = 0.7 + 2.1 * Math.sin(Math.PI * Math.pow(t, 0.85));
    const off = Math.hypot(dx, dy) - BAN.R;
    return Math.abs(off) <= half ? off / half : null;
  }

  const cache = {};
  // Короткий банан: широкая дуга и два коричневых кончика.
  const SHORT_BANANA = [
    '........bb...',
    '........bbd..',
    '........oyd..',
    '........oygo.',
    '........oyhg.',
    '.......oyhhg.',
    '.......yhhgd.',
    '......yhhygd.',
    'bbooyyhhygod.',
    'bbyyyygggod..',
    '.ddggggooo...',
    '..ddoooo.....',
  ];
  const SHORT_COLORS = { b: '#9b6b3f', d: '#704b2b', o: '#bd861e', g: '#dca611', y: '#f5d529', h: '#fff168' };
  const LONG_BANANA = [
    '..............bd',
    '..............bd',
    '..............vo',
    '.............yvv',
    '............yhgo',
    '...........yhhgo',
    '..........yhhggo',
    '........yyhhggoo',
    'byyyyyyyhhhggooy',
    'dohhhhhhhhgggoy.',
    'dogggyyyygggoy..',
    'yogooooooooyy...',
    '.yyggggggyyy....',
    '..yyyyyyyyy.....',
  ];
  const LONG_COLORS = { b: '#96550b', d: '#6a3b09', v: '#9a9e25', o: '#ce9311', g: '#e9ad04', y: '#f7d20b', h: '#fff137' };
  /** Спрайт фрукта: массив 16×16 цветов (null — пусто) */
  function sprite(kind) {
    if (cache[kind]) return cache[kind];
    if (kind === 'banana-short' || kind === 'banana-long') {
      const short = kind === 'banana-short';
      const rows = short ? SHORT_BANANA : LONG_BANANA;
      const colors = short ? SHORT_COLORS : LONG_COLORS;
      const px = [];
      rows.forEach((row, y) => [...row].forEach((key, x) => {
        if (key !== '.') px.push([x + (short ? 2 : 0), y + (short ? 3 : 1), colors[key]]);
      }));
      return (cache[kind] = { px, extra: [] });
    }
    const f = FRUIT[kind] || FRUIT.apple, inside = SHAPE[kind] || SHAPE.apple;
    const px = [];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      // тень снизу-справа, блик сверху-слева
      let c = edge ? f.d : f.c;
      if (kind === 'banana') {
        // объём: светлый внутренний край, тёмная полоса по внешнему
        const o = bananaAt(x, y);
        if (!edge) c = o < -0.35 ? f.h : o > 0.3 ? '#d9a400' : f.c;
      } else if (!edge && inside(x + 1, y + 1) && !inside(x + 2, y + 2)) c = f.d;
      px.push([x, y, c]);
    }
    const out = { px, extra: [] };
    const add = (x, y, c) => out.extra.push([x, y, c]);
    // блик
    const hl = { apple: [4, 7], banana: [4, 9], pear: [6, 5], orange: [5, 6], lemon: [5, 7], plum: [6, 7], kiwi: [5, 7] }[kind] || [5, 7];
    if (kind !== 'banana') { add(hl[0], hl[1], f.h); add(hl[0] + 1, hl[1], f.h); add(hl[0], hl[1] + 1, f.h); }
    // хвостики, листики, крапинки
    if (kind === 'apple') { add(8, 3, STEM); add(8, 4, STEM); add(9, 3, LEAF); add(10, 2, LEAF); add(10, 3, LEAF); }
    if (kind === 'pear')  { add(8, 1, STEM); add(8, 2, STEM); add(9, 1, LEAF); add(10, 1, LEAF); }
    if (kind === 'plum')  { add(8, 3, STEM); add(8, 4, STEM); }
    if (kind === 'orange'){ add(8, 3, LEAF); add(9, 2, LEAF); [[4, 10], [10, 8], [7, 12], [11, 12]].forEach(([x, y]) => add(x, y, f.d)); }
    if (kind === 'banana') {
      // хвостик торчит из верхнего конца, тёмный кончик — на нижнем
      const tip = (a, r) => [Math.floor(BAN.cx + r * Math.cos(a)), Math.floor(BAN.cy + r * Math.sin(a))];
      const [sx, sy] = tip(BAN.a0, BAN.R);
      add(sx, sy - 1, STEM); add(sx + 1, sy - 1, STEM); add(sx + 1, sy - 2, STEM); add(sx, sy, '#8a6a1a');
      const [ex, ey] = tip(BAN.a1, BAN.R);
      add(ex - 1, ey, '#4a3a10'); add(ex, ey, '#6b5a1a');
    }
    if (kind === 'kiwi')  { [[4, 9], [7, 7], [10, 10], [12, 8], [6, 12], [9, 12], [3, 11], [11, 6]].forEach(([x, y]) => add(x, y, f.d)); }
    cache[kind] = out;
    return out;
  }

  function create(canvas) {
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d');
    const s = { kind: null, cover: false, x: W, tx: FX, cb: null, scanTill: 0, belt: 0, moving: false, flash: 0, lab: false, reduced: false };
    let now = performance.now(), raf = 0;

    function rect(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }

    function update(dt) {
      if (s.lab && !s.reduced && !s.kind && !s.cover) s.belt += dt * .008;
      if ((s.kind || s.cover) && s.x !== s.tx) {
        const step = dt * 0.05;
        s.x = s.x < s.tx ? Math.min(s.tx, s.x + step) : Math.max(s.tx, s.x - step);
        s.belt += step;
        s.moving = true;
        if (s.x === s.tx) {
          s.moving = false;
          if (s.tx < -16) { s.kind = null; s.cover = false; }
          const cb = s.cb; s.cb = null;
          if (cb) cb();
        }
      }
    }

    function render() {
      g.clearRect(0, 0, W, H);
      // корпус сканера: рамка как у карточек сайта
      rect(0, 0, W, H, '#2a5fbf');
      rect(1, 1, W - 2, H - 2, '#0b1730');
      for (let y = 3; y < 26; y += 4) rect(2, y, W - 4, 1, 'rgba(26,58,107,.45)');
      // излучатель луча сверху
      rect(4, 2, W - 8, 3, '#1f3d72');
      rect(5, 3, W - 10, 1, now < s.scanTill ? '#00e5ff' : '#13254a');
      // лента
      rect(1, 27, W - 2, 5, '#0a1220');
      rect(1, 27, W - 2, 1, '#24477f');
      const ph = Math.floor(s.belt) % 4;
      for (let x = 2; x < W - 2; x++) if ((x + ph) % 4 === 0) rect(x, 29, 2, 1, '#2a5fbf');
      rect(1, 31, W - 2, 1, '#24477f');

      // закрытый ящик вместо фрукта
      if (s.cover) {
        const ox = Math.round(s.x), oy = FY;
        rect(ox, oy, 16, 16, '#2a5fbf');
        rect(ox + 1, oy + 1, 14, 14, '#13254a');
        rect(ox + 1, oy + 5, 14, 1, '#0b1730');
        rect(ox + 1, oy + 10, 14, 1, '#0b1730');
        // «?» 3×5, увеличенный вдвое
        const q = ['xx.', '..x', '.x.', '...', '.x.'];
        const on = Math.floor(now / 400) % 2 ? '#00e5ff' : '#7af3ff';
        q.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'x') rect(ox + 5 + x * 2, oy + 3 + y * 2, 2, 2, on); }));
      } else if (s.kind) {
        const sp = sprite(s.kind), ox = Math.round(s.x), oy = FY + (s.moving && Math.floor(now / 120) % 2 ? -1 : 0);
        rect(ox + 3, 26, 10, 1, 'rgba(0,0,0,.5)');
        for (const [x, y, c] of sp.px) if (ox + x > 0 && ox + x < W - 1) rect(ox + x, oy + y, 1, 1, c);
        for (const [x, y, c] of sp.extra) if (ox + x > 0 && ox + x < W - 1) rect(ox + x, oy + y, 1, 1, c);
      }

      // вспышка, когда ящик открылся
      if (now < s.flash) {
        g.globalAlpha = (s.flash - now) / 400;
        rect(FX - 2, FY - 2, 20, 20, '#ffffff');
        g.globalAlpha = 1;
      }

      // луч ходит сверху вниз по фрукту
      if (now < s.scanTill) {
        const y = s.reduced ? 17 : 6 + Math.floor(now / 45) % 20;
        rect(2, y, W - 4, 1, 'rgba(0,229,255,.75)');
        rect(2, y - 1, W - 4, 1, 'rgba(0,229,255,.25)');
        rect(2, y + 1, W - 4, 1, 'rgba(0,229,255,.25)');
        if (s.lab && (s.kind || s.cover)) {
          rect(FX - 2, FY - 2, 20, 1, '#7af3ff');
          rect(FX - 2, FY - 4, 1, 5, '#7af3ff');
          rect(FX + 17, FY - 4, 1, 5, '#7af3ff');
          rect(FX - 3, FY + 2, 1, 14, '#7af3ff');
          rect(FX - 5, FY + 15, 5, 1, '#7af3ff');
        }
      }
    }

    function frame(t) {
      raf = requestAnimationFrame(frame);
      const dt = Math.max(0, Math.min(50, t - now));
      now = t;
      if (canvas.offsetParent === null) return;
      update(dt);
      render();
    }
    raf = requestAnimationFrame(frame);

    return {
      fit(sc) { canvas.style.width = W * sc + 'px'; canvas.style.height = H * sc + 'px'; },
      show(kind, cb, covered) { s.kind = kind; s.cover = !!covered; s.x = W; s.tx = FX; s.cb = cb || null; },
      snap(kind) { s.kind = kind; s.cover = false; s.x = s.tx = FX; s.cb = null; s.moving = false; },
      reveal(kind) { s.kind = kind; s.cover = false; s.flash = now + 400; },
      out(cb) { if (!s.kind && !s.cover) { if (cb) cb(); return; } s.tx = -18; s.cb = cb || null; },
      clear() { s.kind = null; s.cover = false; s.cb = null; s.scanTill = 0; },
      scan(ms) { s.scanTill = now + (ms || 1200); },
      lab(on, reduced = false) { s.lab = on; s.reduced = reduced; },
      /** Нарисовать кадр сразу (для проверок в фоновой вкладке) */
      draw(dt) { now = performance.now(); update(dt || 16); render(); },
      get state() { return { kind: s.kind, cover: s.cover, x: s.x, tx: s.tx }; },
      destroy() { cancelAnimationFrame(raf); },
    };
  }

  // все сканеры — для проверок из консоли
  const all = [];
  window.AIZScanner = { create: c => { const x = create(c); all.push(x); return x; }, all, sprite, FRUIT, W, H };
})();
