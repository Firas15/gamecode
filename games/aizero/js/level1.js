/* ============================================================
   AI ZERO — уровень 1 «Пробуждение»: первая модель
   Чему учит: модель не видит картинку — только числа с датчиков.
   Признаки + метка = обучающий пример; обученная модель узнаёт
   новый объект по самым похожим примерам и знает только то,
   что было в данных.

   1. Датчики   — подключить камеру, весы и линейку к портам НУЛИКА
   2. Сигналы   — НУЛИК включился, но получает только кашу чисел
   3. Очистка   — разложить показания по признакам, мусор — в шум
   4. Разметка  — назвать фрукт: это метка, правильный ответ
   5. Обучение  — 5 строк выборки уходят в «мозг»
   6. Проверка  — 3 скрытых фрукта: видны только числа; сначала
                  угадывает игрок, потом НУЛИК (ближайшая строка)

   Справа от робота всё время два экрана: «что видишь ты»
   (сканер с фруктом) и «что видит НУЛИК» (только числа).

   Что верно, а что нет, решает сервер (includes/aizero_l1.php):
   браузер отправляет каждое действие и показывает ответ.
   ============================================================ */
(function () {
  'use strict';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- пиксельные значки: строки 'x' / буквы цветов ----------
  function icon(rows, map, cls) {
    map = map || {};
    const h = rows.length, w = rows[0].length;
    let r = '';
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${map[ch] || 'currentColor'}"/>`;
    }));
    return `<svg class="${cls || 'pxi'}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
  }
  const ICON = {
    camera: icon(['..xxx....', 'xxxxxxxxx', 'x.......x', 'x..ooo..x', 'x.o.h.o.x', 'x.o...o.x', 'x..ooo..x', 'x.......x', 'xxxxxxxxx'], { h: '#ffffff' }),
    scale:  icon(['.xxxxxxx.', '....x....', '....x....', '.xxxxxxx.', 'x.......x', 'x..ooo..x', 'x.......x', 'xxxxxxxxx']),
    ruler:  icon(['.........', '.........', 'xxxxxxxxx', 'x.x.x.x.x', 'x.x...x.x', 'x.......x', 'xxxxxxxxx', '.........', '.........']),
    color:  icon(['rrrr.gggg', 'rrrr.gggg', 'rrrr.gggg', 'rrrr.gggg', '.........', 'bbbb.yyyy', 'bbbb.yyyy', 'bbbb.yyyy', 'bbbb.yyyy'],
                 { r: '#ff4d6d', g: '#39ff14', b: '#00e5ff', y: '#f5d800' }),
    weight: icon(['...xxx...', '...x.x...', '..xxxxx..', '.xxxxxxx.', 'xxxxxxxxx', 'xx.x.x.xx', 'xx..x..xx', 'xx.x.x.xx', 'xxxxxxxxx']),
    size:   icon(['.........', '.x.....x.', 'xx.....xx', 'xxxxxxxxx', 'xx.....xx', '.x.....x.', '.........', 'x.......x', 'x.......x']),
    noise:  icon(['..xxxxx..', 'xxxxxxxxx', '.x.....x.', '.x.x.x.x.', '.x.x.x.x.', '.x.x.x.x.', '.x.x.x.x.', '.x.....x.', '..xxxxx..']),
  };

  const DEV = {
    camera: { name: 'КАМЕРА',  color: '#00e5ff', hint: 'КАМЕРА СМОТРИТ. ЧТО ОНА МОЖЕТ УЗНАТЬ О ФРУКТЕ?' },
    scale:  { name: 'ВЕСЫ',    color: '#f5d800', hint: 'ВЕСЫ ВЗВЕШИВАЮТ. КАКОЙ ПОРТ ПРО ЭТО?' },
    ruler:  { name: 'ЛИНЕЙКА', color: '#39ff14', hint: 'ЛИНЕЙКА МЕРЯЕТ ДЛИНУ. КАКОЙ ПОРТ ПРО ЭТО?' },
  };
  const FEAT = { weight: 'ВЕС', size: 'РАЗМЕР', color: 'ЦВЕТ' };
  const SWATCH = {
    'красный': '#e8344e', 'жёлтый': '#f5d800', 'зелёный': '#8fd61a', 'оранжевый': '#ff8c1a',
    'фиолетовый': '#8a3cc0', 'коричневый': '#8a5a2a',
  };
  // что сказать, если фишка не туда
  const WHY = {
    bare:  t => `${t}... ЧЕГО? ГРАММОВ? САНТИМЕТРОВ? БЕЗ ПОДПИСИ — ЭТО ШУМ!`,
    noise: () => 'ЭТО НЕ ИЗМЕРЕНИЕ, А ПОМЕХА. ЕЁ — В ШУМ!',
    real:  () => 'ЭЙ! ЭТО НАСТОЯЩЕЕ ИЗМЕРЕНИЕ, НЕ ВЫБРАСЫВАЙ!',
    weight:() => 'ГРАММЫ — ЭТО ВЕС!',
    size:  () => 'САНТИМЕТРЫ — ЭТО РАЗМЕР!',
    color: () => 'ЭТО ЦВЕТ. ЕГО ВИДИТ КАМЕРА!',
  };
  const NAME = {
    apple: 'ЯБЛОКО', banana: 'БАНАН', pear: 'ГРУША', orange: 'АПЕЛЬСИН',
    lemon: 'ЛИМОН', plum: 'СЛИВА', kiwi: 'КИВИ', other: 'НЕТ В ВЫБОРКЕ',
  };
  const STEPS = ['ДАТЧИКИ', 'ОЧИСТКА', 'РАЗМЕТКА', 'ОБУЧЕНИЕ', 'ПРОВЕРКА'];
  const GOAL = 'ЦЕЛЬ: НУЛИК ДОЛЖЕН САМ ОПРЕДЕЛЯТЬ ФРУКТ — ПО ДАННЫМ, А НЕ ПО КАРТИНКЕ';
  // встряхнуть элемент (класс снимается сам, чтобы рамка не оставалась красной)
  function shake(el) {
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    el.addEventListener('animationend', () => el.classList.remove('shake'), { once: true });
  }
  // каша, которую НУЛИК получает без расшифровки
  const GARBAGE = ['0110', '7F', '152', '#', '8', 'R:232', '00', '1011', 'G:40', '???', '3E', '0x9', '17', '%'];
  const rnd = a => a[Math.floor(Math.random() * a.length)];

  function start(ctx, play) {
    const { bot, scanner } = ctx;
    let drag = null;
    let busy = false;
    let obj = null;           // текущий фрукт { n, of, fruit, chips }
    let rows = 0;
    let saidBin = false;
    let eyeTimer = 0;
    // для цепочек реплик: выполнить, только если уровень ещё идёт
    const go = fn => () => { if (ctx.alive()) fn(); };
    // выполнить, когда прошло ms И реплика закончилась (что наступит позже)
    const both = (ms, fn) => { let n = 2; const go = () => { if (--n === 0 && ctx.alive()) fn(); }; ctx.later(go, ms); return go; };

    bot.powerOff(true);
    bot.brain(0.08);
    scanner.clear();
    ctx.showScanner(true);
    ctx.pipe(STEPS, 0, GOAL);
    ctx.table([
      { t: 'ОБЪЕКТ', kind: 'obj' },
      { t: FEAT.weight, kind: 'feat' },
      { t: FEAT.size, kind: 'feat' },
      { t: FEAT.color, kind: 'feat' },
      { t: 'МЕТКА', kind: 'label' },
    ], 5);
    ctx.showTable(false);

    // ---------- «что видит НУЛИК» ----------
    function eyeOff() { ctx.eye('<div class="eye-off">НЕТ СИГНАЛА</div>'); }
    function eyeRaw() {
      const line = () => Array.from({ length: 3 }, () => rnd(GARBAGE)).join(' ');
      ctx.eye(`<div class="eye-raw">${[line(), line(), line(), line()].map(esc).join('<br>')}</div>`);
    }
    // признаки: { weight, size, color } (что известно), label — метка или '?'
    function eyeData(f, label, note) {
      const row = (k, v) => `<div class="eye-row"><span>${k}</span><b class="${v ? '' : 'nil'}">${esc(v || '—')}</b></div>`;
      ctx.eye(row('ВЕС', f.weight) + row('РАЗМЕР', f.size) + row('ЦВЕТ', f.color) +
        `<div class="eye-row eye-label"><span>МЕТКА</span><b class="${!label || label === '?' ? 'nil' : ''}">${esc(label || '—')}</b></div>` +
        `<div class="eye-note">${esc(note || 'картинки нет — только числа')}</div>`);
    }
    eyeOff();
    let feat = {};            // что уже разложено у текущего фрукта

    // ============================================================
    // 1. ДАТЧИКИ
    // ============================================================
    ctx.task('ПОДКЛЮЧИ ДАТЧИКИ К ПОРТАМ НУЛИКА', 'Каждый датчик измеряет свой признак. Тяни штекер к порту или нажми на штекер, потом на порт');
    ctx.work.innerHTML = `
      <div class="l1-wire" id="l1-wire">
        <svg class="cables" id="l1-cables" shape-rendering="crispEdges"></svg>
        <div class="ports">
          <div class="ports-lbl pixel-text">// ПОРТЫ НУЛИКА — ПРИЗНАКИ</div>
          <div class="ports-row">${play.sockets.map((f, i) => `
            <div class="port" data-sock="${i}">
              <span class="port-hole"></span>
              <span class="port-ico">${ICON[f]}</span>
              <span class="port-name pixel-text">${FEAT[f]}</span>
            </div>`).join('')}
          </div>
        </div>
        <div class="devices">${play.plugs.map(p => `
          <div class="dev" data-dev="${p}" style="--dc:${DEV[p].color}">
            <button class="plug" type="button" data-plug="${p}" aria-label="Штекер: ${DEV[p].name}"><span></span></button>
            <span class="dev-ico">${ICON[p]}</span>
            <span class="dev-name pixel-text">${DEV[p].name}</span>
          </div>`).join('')}
        </div>
      </div>`;
    const wire = document.getElementById('l1-wire');
    const svg = document.getElementById('l1-cables');
    const wired = {};          // plug → номер порта
    let live = null;           // тянем провод: { plug, x, y }

    function anchor(el, top) {
      // точка в пикселях самой схемы — по раскладке (offset*), а не по экрану:
      // не зависит от CSS zoom и от анимаций (тряска, «подпрыгивание»), которые сдвигают картинку
      let x = el.offsetWidth / 2, y = top ? 0 : el.offsetHeight;
      for (let e = el; e && e !== wire; e = e.offsetParent) {
        x += e.offsetLeft; y += e.offsetTop;
        const p = e.offsetParent;   // отступ считается от внутреннего края родителя — добавить его рамку
        if (p && p !== wire) { x += p.clientLeft; y += p.clientTop; }
      }
      return { x: Math.round(x), y: Math.round(y) };
    }
    function cablePath(a, b, i) {
      const ym = Math.round(b.y + (a.y - b.y) * (0.3 + 0.2 * i));
      return `M${a.x} ${a.y}V${ym}H${b.x}V${b.y}`;
    }
    function drawCables() {
      if (!wire.isConnected) return;
      let out = '';
      play.plugs.forEach((p, i) => {
        const dev = wire.querySelector(`[data-dev="${p}"]`);
        const a = anchor(dev, true);
        let b = null;
        if (wired[p] != null) b = anchor(wire.querySelector(`[data-sock="${wired[p]}"] .port-hole`), false);
        else if (live && live.plug === p) {
          const w = wire.getBoundingClientRect(), z = wire.currentCSSZoom || 1;
          b = { x: Math.round((live.x - w.left) / z), y: Math.round((live.y - w.top) / z) };
        }
        if (!b) return;
        const d = cablePath(a, b, i);
        out += `<path d="${d}" stroke="#080c14" stroke-width="8" fill="none"/><path d="${d}" stroke="${DEV[p].color}" stroke-width="4" fill="none"/>`;
      });
      svg.innerHTML = out;
    }
    ctx.onResize(drawCables);
    // провода следуют за схемой: любое изменение её размеров (масштаб, шрифт, панели) — перерисовать
    const cableRO = new ResizeObserver(() => drawCables());
    [wire, wire.querySelector('.ports'), wire.querySelector('.devices')].forEach(el => cableRO.observe(el));
    if (document.fonts) document.fonts.ready.then(() => { if (ctx.alive()) drawCables(); });

    drag = AIZDrag.create({
      root: wire, item: '.plug', target: '.port', ghost: true,
      onMove(item, x, y) { live = { plug: item.dataset.plug, x, y }; drawCables(); },
      onEnd() { live = null; drawCables(); },
      onDrop(item, port) { plugIn(item.dataset.plug, Number(port.dataset.sock), port); },
    });

    async function plugIn(plug, sock, port) {
      if (busy || wired[plug] != null) return;
      busy = true;
      let r;
      try { r = await ctx.act({ do: 'wire', plug, socket: sock }); }
      catch (e) { busy = false; ctx.toast(e.message, true); return; }
      busy = false;
      if (!ctx.alive()) return;
      if (!r.right) {
        ctx.sfx.spark();
        ctx.burst(port.querySelector('.port-hole'), ['#ff4d6d', '#f5d800', '#ffffff'], 14);
        shake(port);
        ctx.task(DEV[plug].hint, null, true);
        return;
      }
      wired[plug] = sock;
      ctx.sfx.plug();
      port.classList.add('on', 'busy');
      port.style.setProperty('--dc', DEV[plug].color);
      wire.querySelector(`[data-dev="${plug}"]`).classList.add('on');
      drawCables();
      ctx.burst(port.querySelector('.port-hole'), [DEV[plug].color, '#ffffff'], 8);
      const left = play.plugs.length - Object.keys(wired).length;
      ctx.task(left ? `ПОДКЛЮЧЕНО. ОСТАЛОСЬ: ${left}` : 'ВСЕ ДАТЧИКИ НА МЕСТЕ. ВКЛЮЧЕНИЕ...', left ? null : '');
      if (r.phase === 'decode') {
        drag.destroy(); drag = null;
        obj = r.obj;
        ctx.later(boot, 700);
      }
    }

    // ============================================================
    // 2. ВКЛЮЧЕНИЕ И СЫРЫЕ СИГНАЛЫ
    // ============================================================
    function boot() {
      wire.classList.add('powered');
      bot.wake(() => {
        bot.say('БИП? СИСТЕМА ВКЛЮЧЕНА.', { emotion: 'curious', ms: 2000 });
        ctx.later(rawSignals, 1800);
      });
    }

    function rawSignals() {
      ctx.task('ПОКАЖЕМ НУЛИКУ ПЕРВЫЙ ФРУКТ', 'Ты видишь фрукт. НУЛИК получает только сигналы датчиков — сравни два экрана');
      scanner.show(obj.fruit, () => {
        if (!ctx.alive()) return;
        scanner.scan(2200);
        ctx.sfx.scan();
        eyeRaw();
        eyeTimer = setInterval(() => { if (ctx.alive()) eyeRaw(); else clearInterval(eyeTimer); }, 180);
        // из сканера в голову летит каша чисел
        for (let i = 0; i < 14; i++) ctx.later(() => ctx.garbage(GARBAGE[i % GARBAGE.length]), 120 + i * 120);
        // реплики идут цепочкой: следующая — когда прочитана (или пролистана) прошлая
        ctx.later(() => bot.say('ЭТО... 42?', { emotion: 'confused', hold: 900, then: go(() =>
          bot.say('Я НЕ ВИЖУ КАРТИНОК. ТОЛЬКО ЧИСЛА — И ОНИ БЕЗ ПОДПИСЕЙ.', { emotion: 'shy', then: go(() => {
            bot.say('СНАЧАЛА ДАННЫЕ НАДО ОЧИСТИТЬ.', { emotion: 'curious' });
            clearInterval(eyeTimer);
            decodeUI();
          }) })) }), 1300);
      });
    }

    // ============================================================
    // 3. ОЧИСТКА И 4. РАЗМЕТКА
    // ============================================================
    let tray = null, card = null, dec = null;

    function decodeUI() {
      ctx.pipe(STEPS, 1);
      ctx.task('РАЗЛОЖИ ПОКАЗАНИЯ ПО ПРИЗНАКАМ', 'Мусор и числа без единиц измерения — в «ШУМ»: модели они только мешают');
      ctx.showTable(true);
      ctx.work.innerHTML = `
        <div class="l1-dec" id="l1-dec">
          <div class="card" id="l1-card">
            <div class="card-h pixel-text"><span>СТРОКА <b id="l1-n"></b></span><span class="card-of" id="l1-of"></span></div>
            <div class="slots">${['weight', 'size', 'color'].map(f => `
              <div class="slot" data-slot="${f}">
                <span class="slot-name pixel-text">${ICON[f]}${FEAT[f]}</span>
                <span class="slot-val pixel-text"></span>
              </div>`).join('')}
            </div>
          </div>
          <div class="dec-bottom" id="l1-bottom">
            <div class="tray" id="l1-tray"></div>
            <div class="slot bin" data-slot="noise">
              <span class="slot-name pixel-text">${ICON.noise}ШУМ</span>
            </div>
          </div>
          <div class="labeler hidden" id="l1-lab">
            <div class="lab-q pixel-text">Признаки есть, но НУЛИК не знает, что это за фрукт. Дай правильный ответ — <b>метку</b>. Ты ведь видишь сканер.</div>
            <div class="opts" id="l1-opts"></div>
          </div>
        </div>`;
      dec = document.getElementById('l1-dec');
      tray = document.getElementById('l1-tray');
      card = document.getElementById('l1-card');
      drag = AIZDrag.create({
        root: dec, item: '.chip', target: '.slot', ghost: true,
        onDrop(item, slot) { place(item, slot); },
      });
      document.getElementById('l1-opts').addEventListener('click', e => {
        const b = e.target.closest('[data-name]');
        if (b) label(b);
      });
      fillCard();
    }

    function chipHtml(c) {
      const sw = SWATCH[c.t];
      return `<button class="chip pixel-text" type="button" data-id="${esc(c.id)}">${sw ? `<i style="background:${sw}"></i>` : ''}${esc(c.t)}</button>`;
    }

    function fillCard() {
      feat = {};
      eyeData(feat);
      ctx.pipe(STEPS, 1);
      document.getElementById('l1-n').textContent = '№' + obj.n;
      document.getElementById('l1-of').textContent = obj.n + '/' + obj.of;
      card.querySelectorAll('.slot').forEach(s => { s.classList.remove('busy', 'filled'); s.querySelector('.slot-val').innerHTML = ''; });
      card.classList.remove('done');
      document.getElementById('l1-bottom').classList.remove('hidden');
      document.getElementById('l1-lab').classList.add('hidden');
      tray.innerHTML = obj.chips.map(chipHtml).join('');
      tray.querySelectorAll('.chip').forEach((c, i) => { c.style.animationDelay = i * 60 + 'ms'; c.classList.add('drop-in'); });
    }

    async function place(chip, slot) {
      if (busy || !chip.isConnected) return;
      busy = true;
      chip.classList.add('wait');
      let r;
      try { r = await ctx.act({ do: 'place', chip: chip.dataset.id, slot: slot.dataset.slot }); }
      catch (e) { busy = false; chip.classList.remove('wait'); ctx.toast(e.message, true); return; }
      busy = false;
      chip.classList.remove('wait');
      if (!ctx.alive()) return;

      if (!r.right) {
        ctx.sfx.bad();
        ctx.burst(chip, ['#ff4d6d', '#8a1630'], 10);
        shake(chip);
        const say = r.why === 'slot' ? WHY[r.want]() : WHY[r.why](chip.textContent);
        bot.say(say, { emotion: r.why === 'real' ? 'scared' : 'shy', ms: 2600, hold: 2600 });
        return;
      }

      if (slot.dataset.slot === 'noise') {
        ctx.sfx.crunch();
        ctx.burst(slot, ['#5a7a9a', '#2a3f66', '#c8d8f0'], 12);
        slot.classList.remove('gulp'); void slot.offsetWidth; slot.classList.add('gulp');
        if (!saidBin) { saidBin = true; bot.say('ШУМ ОТБРОШЕН. В ДАННЫЕ ОН НЕ ПОПАДЁТ.', { emotion: 'happy', ms: 1800 }); }
      } else {
        ctx.sfx.ok();
        slot.classList.add('busy', 'filled');
        slot.querySelector('.slot-val').innerHTML = chip.innerHTML;
        feat[slot.dataset.slot] = chip.textContent;
        eyeData(feat);
      }
      chip.remove();
      if (r.obj_done) cardDone(r);
    }

    // признаки собраны: строка уходит в таблицу, метки пока нет
    function cardDone(r) {
      rows++;
      card.classList.add('done');
      ctx.sfx.row();
      ctx.addRow([rows, r.row.weight, r.row.size, { t: r.row.color, sw: SWATCH[r.row.color] }, '?'], obj.fruit);
      eyeData(r.row, '?');
      ctx.pipe(STEPS, 2);
      ctx.later(() => {
        if (rows === 1) bot.say('ПРИЗНАКИ ЕСТЬ. А ЧТО ЭТО ЗА ФРУКТ — НЕ ЗНАЮ.', { emotion: 'confused', ms: 2600, hold: 2200 });
        ctx.task('РАЗМЕТКА: ЧТО ЭТО ЗА ФРУКТ?', 'Без правильных ответов модели не на чем учиться');
        document.getElementById('l1-bottom').classList.add('hidden');
        document.getElementById('l1-lab').classList.remove('hidden');
        document.getElementById('l1-opts').innerHTML = r.options.map(n =>
          `<button class="opt pixel-text" type="button" data-name="${esc(n)}">${esc(NAME[n] || n)}</button>`).join('');
      }, 600);
    }

    async function label(btn) {
      if (busy) return;
      busy = true;
      let r;
      try { r = await ctx.act({ do: 'label', name: btn.dataset.name }); }
      catch (e) { busy = false; ctx.toast(e.message, true); return; }
      busy = false;
      if (!ctx.alive()) return;
      if (!r.right) {
        ctx.sfx.bad();
        shake(btn);
        btn.disabled = true;
        bot.say('ТОЧНО? С НЕВЕРНОЙ МЕТКОЙ Я ВЫУЧУ ОШИБКУ. ПОСМОТРИ НА СКАНЕР.', { emotion: 'scared', ms: 3000, hold: 2800 });
        return;
      }
      ctx.sfx.ok();
      btn.classList.add('right');
      document.querySelectorAll('#l1-opts .opt').forEach(b => { b.disabled = true; });
      ctx.setCell(rows - 1, 4, NAME[r.label]);
      ctx.rowClass(rows - 1, 'labeled', true);
      const f = {};
      const tr = ctx.rowEl(rows - 1);
      f.weight = tr.children[1].textContent; f.size = tr.children[2].textContent; f.color = tr.children[3].textContent;
      eyeData(f, NAME[r.label], 'пример для обучения готов');
      bot.say(rows === 1 ? 'ПРИЗНАКИ + МЕТКА = ПРИМЕР. ИЗ ТАКИХ Я И УЧУСЬ.' : rnd(['ПРИМЕР ЗАПИСАН.', 'ЕЩЁ ОДИН ПРИМЕР.', 'ПРИНЯТО.']),
        { emotion: 'happy', ms: rows === 1 ? 3000 : 1400, hold: rows === 1 ? 2600 : 1400 });

      if (r.phase === 'exam') { ctx.later(() => train(r.exam), 1400); return; }
      obj = r.obj;
      ctx.later(() => {
        ctx.task('РАЗЛОЖИ ПОКАЗАНИЯ ПО ПРИЗНАКАМ', 'Мусор и числа без единиц измерения — в «ШУМ»: модели они только мешают');
        scanner.out(() => {
          if (!ctx.alive()) return;
          scanner.show(obj.fruit, () => { scanner.scan(900); ctx.sfx.scan(); });
          fillCard();
        });
      }, 1200);
    }

    // ============================================================
    // 5. ОБУЧЕНИЕ
    // ============================================================
    function train(firstExam) {
      if (drag) { drag.destroy(); drag = null; }
      ctx.pipe(STEPS, 3);
      scanner.out();
      ctx.eye('<div class="eye-off">ОБУЧЕНИЕ...</div>');
      ctx.task('ОБУЧЕНИЕ МОДЕЛИ', 'Пять строк с признаками и метками — обучающая выборка. НУЛИК запоминает, какие числа у какого фрукта');
      ctx.work.innerHTML = `<div class="train"><div class="train-bar"><i id="l1-bar"></i></div><div class="train-pct pixel-text" id="l1-pct">0%</div></div>`;
      bot.say('ОБУЧАЮЩАЯ ВЫБОРКА: 5 ПРИМЕРОВ. ЗАПОМИНАЮ...', { emotion: 'curious', ms: 4200, hold: 2600 });
      for (let i = 0; i < rows; i++) {
        ctx.later(() => {
          ctx.rowClass(i, 'learn', true);
          ctx.flyToDome(ctx.rowEl(i), ['#00e5ff', '#b24bff', '#39ff14'], 12);
          ctx.sfx.ok();
          const pct = Math.round((i + 1) / rows * 100);
          document.getElementById('l1-bar').style.width = pct + '%';
          document.getElementById('l1-pct').textContent = pct + '%';
          ctx.later(() => bot.brain(0.08 + (i + 1) * 0.13), 600);
        }, 600 + i * 650);
      }
      ctx.later(() => {
        for (let i = 0; i < rows; i++) ctx.rowClass(i, 'learn', false);
        bot.hearts(3);
        ctx.sfx.row();
        bot.say('ГОТОВО. ТЕПЕРЬ ПРОВЕРЬ МЕНЯ НА ФРУКТАХ, КОТОРЫХ Я НЕ ВИДЕЛ.', { emotion: 'happy', hold: 500, then: go(() => exam(firstExam)) });
      }, 600 + rows * 650 + 300);
    }

    // ============================================================
    // 6. ПРОВЕРКА
    // ============================================================
    let ex = null;            // текущий скрытый фрукт
    let score = 0, total = 0;

    function exam(item) {
      ex = item;
      ctx.pipe(STEPS, 4);
      ctx.task(`ПРОВЕРКА ${item.n}/${item.of}: ФРУКТ СКРЫТ`, 'Видны только признаки — ровно то, что получает НУЛИК. Узнаешь по ним сам?');
      eyeData(item.f, '?', 'модель видит только это');
      scanner.show(null, () => { scanner.scan(900); ctx.sfx.scan(); }, true);
      ctx.work.innerHTML = `
        <div class="exam">
          <div class="opts" id="l1-ex-opts">${item.options.map(n =>
            `<button class="opt${n === 'other' ? ' opt--other' : ''} pixel-text" type="button" data-name="${esc(n)}">${esc(NAME[n] || n)}</button>`).join('')}</div>
          <button class="btn-sec ex-act pixel-text" id="l1-ex-act" type="button">[ ПУСТЬ ОТВЕЧАЕТ НУЛИК ]</button>
          <div class="ex-res" id="l1-ex-res"><p class="ex-wait pixel-text">Можешь сначала угадать сам — это необязательно. Потом здесь появится разбор: ответ НУЛИКА, правда и почему так вышло.</p></div>
        </div>`;
      document.getElementById('l1-ex-opts').addEventListener('click', e => {
        const b = e.target.closest('[data-name]');
        if (b && !b.disabled) answer(b.dataset.name, b);
      });
      // одна кнопка на одном месте: «пусть отвечает НУЛИК» → «думает…» → «дальше»
      actBtn = document.getElementById('l1-ex-act');
      actBtn.onclick = () => answer('', null);
    }
    let actBtn = null;

    async function answer(guess, btn) {
      if (busy) return;
      busy = true;
      let r;
      try { r = await ctx.act({ do: 'exam', guess }); }
      catch (e) { busy = false; ctx.toast(e.message, true); return; }
      busy = false;
      if (!ctx.alive()) return;
      ctx.sfx.click();
      document.querySelectorAll('#l1-ex-opts .opt').forEach(b => { b.disabled = true; });
      actBtn.onclick = null;
      actBtn.disabled = true;
      actBtn.textContent = '[ НУЛИК ДУМАЕТ... ]';
      if (btn) btn.classList.add('chosen');

      // НУЛИК перебирает строки выборки и находит самую похожую
      const t1 = 200 + rows * 230 + 150;
      // дальше — когда и перебор строк прошёл, и реплика дочитана
      bot.say('ИЩУ САМЫЙ ПОХОЖИЙ ПРИМЕР...', { emotion: 'curious', hold: 300, then: both(t1, () => {
        ctx.rowClass(best, 'match', true);
        bot.say(robotLine(r), { emotion: r.known ? 'happy' : 'confused', hold: 1000, then: go(() => {
          // открываем ящик
          scanner.reveal(r.truth);
          ctx.sfx[r.robot.right ? 'row' : 'bad']();
          total++;
          if (r.robot.right) score++;
          eyeData(item2f(), NAME[r.robot.name], r.robot.right ? 'предсказание верное' : 'предсказание неверное');
          showResult(r);
        }) });
      }) });
      const best = r.robot.row - 1;
      for (let i = 0; i < rows; i++) {
        ctx.later(() => { ctx.rowClass(i, 'probe', true); beepScan(); }, 200 + i * 230);
        ctx.later(() => ctx.rowClass(i, 'probe', false), 200 + i * 230 + 220);
      }
    }
    function item2f() { return ex.f; }
    function beepScan() { ctx.beep(700 + Math.random() * 300, 0.03, 'square', 0.04); }

    function robotLine(r) {
      const row = r.robot.row, name = NAME[r.robot.name];
      const same = r.robot.same.map(k => FEAT[k]);
      if (!r.robot.same.includes('color')) return `ТАКОГО ЦВЕТА В ВЫБОРКЕ НЕТ... БЛИЖЕ ВСЕГО СТРОКА ${row}. ${name}?`;
      const list = same.length > 1 ? same.slice(0, -1).join(', ') + ' И ' + same[same.length - 1] : same[0];
      if (same.length) return `${list} — КАК В СТРОКЕ ${row}. ЭТО ${name}!`;
      return `БЛИЖЕ ВСЕГО СТРОКА ${row}. ЭТО ${name}!`;
    }

    function showResult(r) {
      const truth = NAME[r.truth], robot = NAME[r.robot.name];
      let lesson;
      if (!r.known) {
        lesson = `В обучающей выборке не было ни одного примера «${truth}». Модель выбирает только из меток, которые видела, поэтому ошибка была неизбежна. Лечится одним: больше разных данных.`;
        ctx.later(() => bot.say(`${truth}? ЕГО НЕ БЫЛО В ДАННЫХ. Я ВЫБИРАЮ ТОЛЬКО ИЗ ТОГО, ЧТО ВИДЕЛ.`, { emotion: 'shy' }), 400);
      } else if (r.truth === 'banana' || r.truth === 'lemon') {
        lesson = 'Банан и лимон оба жёлтые: по одному цвету модель бы их спутала. Различил второй признак — размер. Чем больше полезных признаков, тем точнее модель.';
        ctx.later(() => bot.say('ЦВЕТ ОДИНАКОВЫЙ, НО РАЗМЕР ВЫДАЛ!', { emotion: 'happy' }), 400);
      } else {
        lesson = `НУЛИК ни разу не видел картинку, но признаки почти совпали со строкой ${r.robot.row}. Новый объект узнан по похожему примеру — это и есть предсказание модели.`;
        ctx.later(() => bot.say('УЗНАЛ ПО ЧИСЛАМ!', { emotion: 'happy' }), 400);
      }
      const you = r.player == null ? '<div class="ex-line">ТЫ: <b>НЕ ОТВЕЧАЛ</b></div>' :
        `<div class="ex-line">ТЫ: ${esc(NAME[r.player])} — <b class="${r.player_right ? 'ok' : 'bad'}">${r.player_right ? 'ВЕРНО' : 'МИМО'}</b></div>`;
      // ближайший пример из выборки — на телефоне таблица ниже, поэтому повторяем его здесь
      const tr = ctx.rowEl(r.robot.row - 1);
      const near = tr ? [1, 2, 3].map(i => tr.children[i].textContent).join(' · ') + ' — ' + tr.children[4].textContent : '';
      const res = document.getElementById('l1-ex-res');
      res.innerHTML = `
        <div class="ex-line ex-near">БЛИЖАЙШИЙ ПРИМЕР — СТРОКА ${r.robot.row}: <b>${esc(near)}</b></div>
        <div class="ex-line">НА САМОМ ДЕЛЕ: <b>${esc(truth)}</b></div>
        <div class="ex-line">НУЛИК: ${esc(robot)} — <b class="${r.robot.right ? 'ok' : 'bad'}">${r.robot.right ? 'ВЕРНО' : 'ОШИБКА'}</b></div>
        ${you}
        <p class="ex-lesson">${esc(lesson)}</p>`;
      actBtn.disabled = false;
      actBtn.classList.add('btn-prim');
      actBtn.classList.remove('btn-sec');
      actBtn.textContent = r.next ? '[ СЛЕДУЮЩИЙ ФРУКТ ]' : '[ ИТОГ ПРОВЕРКИ ]';
      actBtn.onclick = () => {
        actBtn.onclick = null;
        ctx.sfx.click();
        for (let i = 0; i < rows; i++) ctx.rowClass(i, 'match', false);
        if (r.next) scanner.out(() => { if (ctx.alive()) exam(r.next); });
        else finale();
      };
    }

    // ============================================================
    // ФИНАЛ
    // ============================================================
    function finale() {
      scanner.out();
      ctx.pipe(STEPS, 5);
      ctx.eye('<div class="eye-off">МОДЕЛЬ ОБУЧЕНА</div>');
      ctx.task(`МОДЕЛЬ НУЛИКА: ${score} ИЗ ${total} ВЕРНО`, 'Данные > очистка > метки > обучение > предсказание. Так устроено любое обучение с учителем');
      ctx.work.innerHTML = `<div class="l1-final"><button class="btn-prim btn-prim--green pixel-text hidden" id="l1-done" type="button">[ ЗАВЕРШИТЬ УРОВЕНЬ ]</button></div>`;
      bot.hearts(3);
      bot.say(`${score} ИЗ ${total}. ДЛЯ ПЕРВОЙ МОДЕЛИ — НЕПЛОХО.`, { emotion: 'happy', hold: 1200, then: go(() =>
        bot.say('НО КАКИЕ ПРИЗНАКИ ВАЖНЕЕ ВСЕГО? ВОТ ЭТО ВОПРОС.', { emotion: 'curious' })) });
      ctx.later(() => {
        const b = document.getElementById('l1-done');
        b.classList.remove('hidden');
        b.addEventListener('click', () => ctx.finish(b));
      }, 3600);
    }

    return {
      stop() { if (drag) drag.destroy(); drag = null; clearInterval(eyeTimer); },
    };
  }

  window.AIZ_LEVELS = window.AIZ_LEVELS || {};
  window.AIZ_LEVELS[1] = { start };
})();
