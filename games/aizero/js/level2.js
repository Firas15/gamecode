/* AI ZERO, уровень 2 — «Охота за образцами». */
(function () {
  'use strict';

  const NAMES = { banana: 'БАНАН', lemon: 'ЛИМОН', apple: 'ЯБЛОКО', orange: 'АПЕЛЬСИН' };
  const SIZE = { 'b-long': 'ДЛИННЫЙ', 'b-short': 'КОРОТКИЙ', 'l-small': 'МАЛЕНЬКИЙ', 'l-large': 'КРУПНЫЙ' };
  const STEPS = ['ОШИБКА', 'ФРУКТЫ', 'ПРОВЕРКА'];
  const GOAL = 'ПОМОГИ НУЛИКУ РАЗЛИЧАТЬ БАНАНЫ И ЛИМОНЫ';

  function start(ctx, play) {
    const { bot, sfx, work, stage } = ctx;
    const lab = AIZHuntLab.create(ctx, NAMES);
    const panel = document.createElement('div');
    panel.className = 'l2-panel pixel-text';
    const skip = document.createElement('button');
    skip.className = 'hunt-skip btn-sec pixel-text hidden';
    skip.type = 'button';
    skip.textContent = '[ ПРОПУСТИТЬ АНИМАЦИЮ ]';
    work.replaceChildren(skip, panel);
    ctx.showScanner(true);

    let scene = 'INITIALIZATION';
    let selected = null;
    let tools = null;
    let editing = false;
    let hint = 0;
    let reportDirty = false;
    let delivery = false;
    const item = id => play.stock.find(sample => sample.id === id);
    const pic = kind => `<img class="l2-fruit" src="${ctx.fruitPic(kind)}" alt="" draggable="false">`;
    const fruitImage = fruit => pic(fruit.sprite || fruit.kind);
    const scanned = () => play.scan && item(play.scan.id);
    const interactive = () => ['FREE_EXPLORATION', 'SAMPLE_PREPARATION', 'ERROR_RECOVERY'].includes(scene);

    function enter(name, canSkip = false) {
      scene = name;
      lab.scene(name);
      skip.classList.toggle('hidden', !canSkip);
      lab.target.disabled = !interactive();
      if (name !== 'FIELD_TOOLS') {
        tools?.destroy();
        tools = null;
      }
      panel.setAttribute('aria-busy', String(canSkip));
      panel.inert = canSkip || name === 'SAMPLE_PREPARATION_BUSY';
      hint++;
    }

    function focus(selector) {
      panel.querySelector(selector)?.focus({ preventScroll: true });
    }

    function button(action, text, more = '') {
      return `<button class="btn-prim pixel-text" data-action="${action}" type="button" ${more}>[ ${text} ]</button>`;
    }

    function guide(selector) {
      panel.querySelector(selector)?.classList.add('hunt-guide');
    }

    function card(sample, role, tone) {
      const name = sample.sprite === 'banana-short' ? 'КОРОТКИЙ БАНАН' :
        sample.sprite === 'banana-long' ? 'ДЛИННЫЙ БАНАН' : NAMES[sample.kind];
      return `<div class="hunt-readout ${tone}">
        <div>${fruitImage(sample)}<span><small>${role}</small><b>${name}</b></span></div>
        ${AIZHuntTools.visualReadout(sample.m)}
        ${sample.label && sample.label !== sample.kind ? `<mark>МЕТКА: ${NAMES[sample.label]}</mark>` : ''}
      </div>`;
    }

    function comparison(result, example, role, step = 3) {
      return `<div class="hunt-analysis" aria-label="Сравнение фруктов" data-step="${step}">
        ${card(result, 'НА ЛЕНТЕ', 'query')}
        ${card(example, role, 'nearest')}
      </div>`;
    }

    function stockHtml() {
      return `<section class="l2-stock${delivery ? ' hunt-delivery' : ''}" aria-label="Стол с фруктами">
        <h3>ВЫБЕРИ ФРУКТ</h3>
        <div class="hunt-hatch" aria-hidden="true"></div>
        <div class="l2-stock-grid">${play.stock.map((fruit, i) => `<button class="l2-crate pixel-text"
          type="button" data-id="${fruit.id}" aria-pressed="${selected === fruit.id}" style="--arrival:${i * 90}ms">
          ${fruitImage(fruit)}<span><b>${NAMES[fruit.kind]}</b>${SIZE[fruit.id] ? `<small>${SIZE[fruit.id]}</small>` : ''}</span>
          ${play.scanned.includes(fruit.id) ? '<i class="hunt-scanned" aria-label="Измерен"></i>' : ''}
        </button>`).join('')}</div>
      </section>`;
    }

    function renderSample() {
      const fruit = scanned();
      enter('SAMPLE_PREPARATION');
      const saved = play.prepared[fruit.id];
      const ready = saved && !editing;
      const inTray = play.slots.includes(fruit.id);
      const empty = play.slots.indexOf(null);
      ctx.task(ready ? (inTray ? 'НУЛИК ПОЛУЧИЛ ФРУКТ' : empty >= 0 ? 'ПОКАЖИ ФРУКТ НУЛИКУ' : 'КАКОЙ ФРУКТ ЗАМЕНИМ?') : 'КАКОЙ ЭТО ФРУКТ?',
        ready ? '' : 'Нажми на картинку с таким же фруктом.');
      panel.innerHTML = `<section class="hunt-sample">
        <div class="hunt-sample-fruit"><span class="hunt-specimen" data-fruit="${fruit.id}">${fruitImage(fruit)}</span>
          ${AIZHuntTools.visualReadout(play.scan.m)}</div>
        ${ready ? `<div class="hunt-sample-choice"><div class="l2-ready" role="status">НУЛИК ВИДИТ МЕТКУ «<b>${NAMES[saved.label]}</b>»</div>
          ${inTray ? button('back', 'К ФРУКТАМ') : empty >= 0 ? button('slot', 'ДАТЬ НУЛИКУ', `data-slot="${empty}"`) : trayHtml(true)}
          <button type="button" class="hunt-back pixel-text" data-action="edit">НАЗВАТЬ ПО-ДРУГОМУ</button></div>` :
          `<div class="hunt-sample-choice"><div class="hunt-labels">${Object.entries(NAMES).map(([kind, name]) =>
            `<button type="button" class="l2-crate pixel-text" data-action="prepare" data-label="${kind}">${pic(kind)}<b>${name}</b></button>`).join('')}</div>
          </div>`}
        </section>${ready && inTray ? '' : '<button type="button" class="hunt-back pixel-text" data-action="back">К ФРУКТАМ</button>'}`;
      if (ready) guide('[data-action="slot"]:enabled, [data-action="back"]');
      else guide('.hunt-labels');
    }

    function trayHtml(placing = false) {
      const fruit = scanned();
      const canPlace = placing && fruit && play.prepared[fruit.id] && !editing && !play.slots.includes(fruit.id);
      const occupied = play.slots.filter(Boolean).length;
      return `<section class="l2-tray" aria-label="Учебный лоток">
        <h3>УЧЕБНЫЙ ЛОТОК</h3>
        <div class="l2-slots">${play.slots.map((id, i) => {
          const chosen = id && item(id);
          return `<div class="hunt-slot-wrap"><button class="l2-slot pixel-text ${chosen ? 'filled' : ''}" type="button"
              data-action="${canPlace ? 'slot' : 'view'}" data-id="${id || ''}" data-slot="${i}" ${canPlace || chosen ? '' : 'disabled'}>
              <span class="l2-slot-num">${i + 1}</span>${chosen ? fruitImage(chosen) : ''}
              <span><b>${chosen ? NAMES[play.prepared[id].label] : 'СВОБОДНО'}</b>
              ${canPlace ? `<small>${chosen ? 'ЗАМЕНИТЬ' : 'ПОЛОЖИТЬ'}</small>` : ''}</span>
            </button>
            </div>`;
        }).join('')}</div>
        <div class="hunt-charge" aria-hidden="true"></div>
        ${placing || occupied === 0 ? '' : button(occupied === 1 ? 'train' : 'check', 'ПРОВЕРИТЬ НУЛИКА')}
      </section>`;
    }

    function reportHtml() {
      return `<div class="hunt-log" aria-label="История распознавания">
        ${[...play.report, ...play.fresh].map((r, i) => `<button class="hunt-log-entry pixel-text ${r.correct ? 'right' : 'wrong'}"
          type="button" data-action="analysis" data-index="${i}" ${play.phase === 'done' ? 'disabled' : ''}>
          <span>${r.correct ? '✓' : '×'}</span>${fruitImage(r)}<b>${NAMES[r.kind]}</b><small>${r.correct ? 'УГАДАЛ' : 'ПОЧЕМУ?'}</small>
        </button>`).join('')}
      </div>`;
    }

    function taskForHunt() {
      const failed = [...play.report, ...play.fresh].find(result => !result.correct);
      ctx.pipe(STEPS, 1, GOAL);
      if (reportDirty && play.slots.some(Boolean)) {
        ctx.task('ПРОВЕРЬ НУЛИКА', 'Посмотрим, помог ли фрукт, который ты выбрал.');
      } else if (failed) {
        ctx.task(failed.kind === 'banana' ? 'НАЙДИ ПОХОЖИЙ БАНАН' : 'НАЙДИ ПОХОЖИЙ ЛИМОН',
          'Выбери на столе фрукт, похожий на тот, который НУЛИК перепутал.');
      } else {
        ctx.task('ПРОВЕРЬ НУЛИКА', 'Теперь пусть угадает новые фрукты.');
      }
    }

    function renderHunt(mode = 'FREE_EXPLORATION') {
      enter(mode);
      taskForHunt();
      panel.innerHTML = (reportDirty ? '' : reportHtml()) + `<div class="l2-workbench">${stockHtml()}${trayHtml()}</div><div class="hunt-hint" role="status"></div>`;
      guide(reportDirty ? '.l2-tray > .btn-prim' : '.l2-stock');
      delivery = false;
      const mark = hint;
      if (play.report[0].correct && play.report[1] && !play.report[1].correct) {
        ctx.later(() => {
          if (hint !== mark || !interactive()) return;
          const el = panel.querySelector('.hunt-hint');
          if (el) el.textContent = 'На столе два лимона. Какой из них больше похож на тот, что был на ленте?';
        }, 14000);
      }
    }

    async function openAnalysis(index) {
      const result = [...play.report, ...play.fresh][index];
      if (!result) return;
      lab.begin();
      enter(!play.attempts ? 'FIRST_ERROR_ANALYSIS' : index === 1 && !result.correct ? 'SECOND_ERROR_ANALYSIS' : 'ERROR_RECOVERY', true);
      ctx.pipe(STEPS, play.attempts ? 1 : 0, GOAL);
      ctx.task(result.correct ? 'НУЛИК УГАДАЛ' : 'ЧТО ПЕРЕПУТАЛ НУЛИК?', '');
      if (!play.attempts) {
        panel.innerHTML = comparison(result, play.base[0], 'ЗНАКОМЫЙ ФРУКТ');
        await lab.say('ИЗ БАНАНОВ Я ВИДЕЛ ТОЛЬКО ДЛИННЫЙ.', 'curious');
        if (!ctx.alive()) return;
      }
      panel.innerHTML = comparison(result, result.near, result.near.id ? 'ТВОЙ ПРИМЕР' : 'ЗНАКОМЫЙ ФРУКТ');
      const words = !play.attempts ? 'ОБА ЖЁЛТЫЕ. ПО ВЕСУ И РАЗМЕРУ БАНАН БЛИЖЕ К ЛИМОНУ.' :
        result.correct ? 'Я НАШЁЛ ПОХОЖИЙ ФРУКТ!' : 'ПОКАЖИ МНЕ ТАКОЙ ФРУКТ И НАЗОВИ ЕГО.';
      await lab.say(words, result.correct ? 'curious' : 'confused');
      if (!ctx.alive()) return;
      skip.classList.add('hidden');
      panel.setAttribute('aria-busy', 'false');
      panel.inert = false;
      panel.insertAdjacentHTML('beforeend', button('hunt', 'ВЫБРАТЬ ФРУКТ'));
      guide('[data-action="hunt"]');
      focus('[data-action="hunt"]');
    }

    async function request(action, more = {}, recover = true) {
      try {
        const response = await ctx.act({ do: action, rev: play.rev, ...more });
        if (!ctx.alive()) return false;
        play = response.play;
        return true;
      } catch (e) {
        if (!ctx.alive()) return false;
        sfx.bad();
        ctx.toast(e.message, true);
        if (recover) renderHunt();
        return false;
      }
    }

    function pick(fruit) {
      hint++;
      selected = fruit?.dataset.id || null;
      panel.querySelectorAll('.l2-crate').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.id === selected)));
      stage.classList.toggle('hunt-carry', !!selected);
      if (selected) {
        sfx.click();
        bot.set('curious', 650);
      }
    }

    async function inspect(id, edit = false) {
      if (!interactive() || !item(id)) return;
      drag.drop();
      pick(null);
      enter('SAMPLE_PREPARATION_BUSY');
      if (!await request('inspect', { id })) return;
      editing = edit || !play.prepared[id];
      openInstrument();
    }

    function openInstrument() {
      tools?.destroy();
      tools = null;
      const { id, next } = play.scan;
      if (!next) {
        renderSample();
        focus(editing ? '[data-action="prepare"]' : '[data-action="slot"]:enabled, [data-action="back"]');
        return;
      }

      enter('FIELD_TOOLS');
      stage.closest('.field').scrollTop = 0;
      tools = AIZHuntTools.setup(panel, item(id), pic, next, {
        async measure(field) {
          if (!await request('measure', { field }, false)) return null;
          sfx[field === 'color' ? 'scan' : 'ok']();
          return play.scan.m[field];
        },
        done: (title, text) => ctx.task(title, text),
        next: openInstrument,
        back: renderHunt,
      });
      ctx.task(tools.title, tools.prompt);
    }

    async function change(action, more, after) {
      if (!interactive()) return;
      enter('SAMPLE_PREPARATION_BUSY');
      if (!await request(action, more)) return;
      after();
    }

    async function openHunt() {
      delivery = !play.scanned.length && !play.attempts;
      const arriving = delivery;
      lab.begin();
      renderHunt();
      if (arriving) {
        enter('DELIVERY', true);
        await lab.say('ПОКАЖИ МНЕ КОРОТКИЙ БАНАН.', 'curious');
        if (!ctx.alive()) return;
        enter('FREE_EXPLORATION');
      }
      focus('.l2-crate');
    }

    async function run(final) {
      if (!interactive()) return;
      lab.begin();
      enter('MODEL_TRAINING', true);
      ctx.task('НУЛИК ПОЛУЧАЕТ ПРИМЕРЫ', '');
      ctx.pipe(STEPS, 2, GOAL);
      if (!await request(final ? 'check' : 'train')) return;
      await lab.train(panel);
      if (!ctx.alive()) return;
      reportDirty = false;
      enter(final ? 'FINAL_CHECK' : 'INTERMEDIATE_CHECK', true);
      const results = [...play.report, ...play.fresh];
      panel.innerHTML = '<div class="hunt-history" role="status" aria-label="Результаты сортировки"></div>';
      const history = panel.firstElementChild;
      const example = document.createElement('div');
      example.className = 'hunt-trial-example';
      panel.append(example);
      for (const [i, result] of results.entries()) {
        example.replaceChildren();
        ctx.task(`${final ? 'ФИНАЛ' : 'ПРОБНЫЙ ПРОГОН'} · ${i + 1}/${results.length}`, '');
        await lab.measure(result.sprite || result.kind, result.m);
        if (!ctx.alive()) return;
        if (!result.correct && i === 1 && play.report[0].correct && result.near.id) {
          enter('SECOND_ERROR', true);
        }
        await lab.sort(result, !final);
        if (!ctx.alive()) return;
        history.insertAdjacentHTML('beforeend', `<span class="${result.correct ? 'right' : 'wrong'}">${fruitImage(result)}${result.correct ? '✓' : '×'}</span>`);
        if (i < 2 && result.near.id) {
          example.innerHTML = comparison(result, result.near, 'ТВОЙ ПРИМЕР');
          const words = result.correct
            ? i === 0 ? 'УЗНАЛ КОРОТКИЙ БАНАН! ТЫ МНЕ УЖЕ ТАКОЙ ПОКАЗЫВАЛ.' : 'УЗНАЛ КРУПНЫЙ ЛИМОН! ОН ЕСТЬ В ЛОТКЕ.'
            : i === 1 && play.report[0].correct && result.near.label === 'banana'
              ? 'ЛИМОН ПОХОЖ НА ТВОЙ БАНАН. ПОКАЖИ МНЕ КРУПНЫЙ ЛИМОН.'
              : 'Я ВЫБРАЛ МЕТКУ С ПОХОЖЕГО ФРУКТА. ПРОВЕРЬ ЕЁ.';
          await lab.say(words, result.correct ? 'happy' : 'confused');
          if (!ctx.alive()) return;
        }
      }
      if (play.phase === 'done') {
        enter('LEVEL_COMPLETED', true);
        ctx.pipe(STEPS, STEPS.length, GOAL);
        ctx.task('ПОЛУЧИЛОСЬ!', 'Теперь у Нулика есть примеры и банана, и лимона.');
        if (!lab.fast) {
          bot.hearts();
          ctx.burst(stage.querySelector('.zero--level'), ['#39ff14', '#00e5ff', '#f5d800'], 18);
        }
        await Promise.all([
          lab.delay(2100),
          lab.say('ТВОИ ПРИМЕРЫ ПОМОГЛИ МНЕ УЗНАТЬ НОВЫЕ ФРУКТЫ!', 'happy'),
        ]);
        if (!ctx.alive()) return;
        skip.classList.add('hidden');
        panel.setAttribute('aria-busy', 'false');
        panel.inert = false;
        panel.innerHTML = reportHtml() + button('finish', 'ЗАВЕРШИТЬ УРОВЕНЬ');
        focus('[data-action="finish"]');
      } else {
        renderHunt(results.some(r => !r.correct) ? 'ERROR_RECOVERY' : 'FREE_EXPLORATION');
        focus('.hunt-log-entry.wrong, [data-action="check"]');
      }
    }

    const drag = AIZDrag.create({
      root: stage, item: '.l2-stock .l2-crate', target: '.hunt-station',
      onDrop(fruit) { inspect(fruit.dataset.id); },
      onMove(fruit) { if (interactive() && selected !== fruit.dataset.id) pick(fruit); },
      onEnd(fruit) {
        if (!interactive()) return;
        if (!lab.fast) fruit.animate([{ transform: 'translateY(-5px)' }, { transform: 'translateY(0)' }], 330);
        pick(null);
      },
    });

    panel.addEventListener('pointerover', event => {
      const fruit = event.target.closest('.l2-crate');
      if (interactive() && fruit && !fruit.contains(event.relatedTarget)) bot.set('curious', 650);
    });
    lab.target.addEventListener('click', () => { if (selected) inspect(selected); });
    skip.addEventListener('click', () => lab.skip());
    panel.addEventListener('click', event => {
      const btn = event.target.closest('button');
      if (!btn || btn.disabled) return;
      if (btn.matches('.l2-crate')) {
        if (btn.dataset.id) {
          if (interactive()) inspect(btn.dataset.id);
          return;
        }
      }
      const { action, slot, label, id, index } = btn.dataset;
      if (action === 'finish' && scene === 'LEVEL_COMPLETED') { ctx.finish(btn); return; }
      if (action === 'hunt') {
        openHunt();
        return;
      }
      if (action === 'analysis' && (interactive() || scene === 'FIRST_ERROR' || scene === 'LEVEL_COMPLETED')) {
        if (scene === 'LEVEL_COMPLETED') return;
        openAnalysis(Number(index));
        return;
      }
      if (!interactive()) return;
      sfx.click();
      switch (action) {
        case 'back': {
          renderHunt();
          focus('.l2-crate');
          break;
        }
        case 'edit':
          editing = true;
          renderSample();
          focus('[data-action="prepare"]');
          break;
        case 'view':
          inspect(id, true);
          break;
        case 'prepare': {
          const origin = btn.getBoundingClientRect();
          change(action, { label, keepLight: false }, () => {
            editing = false;
            reportDirty = reportDirty || play.slots.includes(play.scan.id);
            sfx.ok();
            renderSample();
            lab.transfer(origin, panel.querySelector('.l2-ready b'), NAMES[label]);
            focus('[data-action="slot"]:enabled, [data-action="back"]');
          });
          break;
        }
        case 'slot': {
          const first = !play.slots.some(Boolean);
          const origin = panel.querySelector('.l2-ready')?.getBoundingClientRect();
          const sample = scanned();
          change(action, { slot: Number(slot) }, async () => {
            reportDirty = true;
            sfx.plug();
            lab.pulse();
            renderHunt();
            if (sample && origin) lab.transfer(origin, panel.querySelector(`.l2-slot[data-slot="${slot}"]`), fruitImage(sample));
            if (first) {
              lab.begin();
              enter('MODEL_TRAINING', true);
              await lab.train(panel);
              if (!ctx.alive()) return;
              enter('FREE_EXPLORATION');
            }
            guide('.l2-tray > .btn-prim');
            focus('.l2-tray > .btn-prim');
          });
          break;
        }
        case 'train':
        case 'check':
          run(action === 'check');
          break;
      }
    });

    async function intro() {
      lab.begin();
      enter('INTRO', true);
      ctx.pipe(STEPS, 0, '');
      ctx.task('');
      await lab.delay(385);
      if (!ctx.alive()) return;
      await lab.wake();
      if (!ctx.alive()) return;
      await lab.say('СИСТЕМА ГОТОВА! КАЖЕТСЯ, ТЕПЕРЬ Я ОТЛИЧНО РАЗБИРАЮСЬ ВО ФРУКТАХ.', 'hello');
      if (!ctx.alive()) return;
      enter('FIRST_SCAN', true);
      const result = play.report[0];
      await lab.measure(result.sprite || result.kind, result.m);
      if (!ctx.alive()) return;
      await lab.sort(result, true);
      if (!ctx.alive()) return;
      enter('FIRST_ERROR', true);
      ctx.task('НУЛИК ПЕРЕПУТАЛ ФРУКТЫ');
      await lab.say('СТРАННО… ПОЧЕМУ Я ОШИБСЯ?', 'confused');
      if (!ctx.alive()) return;
      enter('FIRST_ERROR');
      panel.innerHTML = button('analysis', 'ПОСМОТРЕТЬ, ЧТО СЛУЧИЛОСЬ', 'data-index="0"');
      guide('[data-action="analysis"]');
      focus('[data-action="analysis"]');
    }

    intro();
    return { stop() { tools?.destroy(); drag.destroy(); stage.classList.remove('hunt-carry'); lab.destroy(); } };
  }

  window.AIZ_LEVELS = window.AIZ_LEVELS || {};
  window.AIZ_LEVELS[2] = { start };
})();
