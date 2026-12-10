/* AI ZERO: конвейер, сортировка и световые сигналы лаборатории. */
(function () {
  'use strict';

  function create(ctx, names) {
    const { stage, scan: station, scanner, bot, sfx } = ctx;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const equipment = document.createElement('div');
    equipment.className = 'hunt-equipment pixel-text';
    equipment.innerHTML = `
      <button class="hunt-scan-target pixel-text" type="button" aria-label="Поместить выбранный фрукт на сканер">СКАНЕР</button>
      <div class="hunt-sort">
        <div class="hunt-track" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        <div class="hunt-bins" aria-label="Контейнеры сортировки">
          <span data-bin="banana">БАНАНЫ</span><span data-bin="lemon">ЛИМОНЫ</span><span data-bin="other">ДРУГИЕ</span>
        </div>
      </div>`;
    station.append(equipment);
    const target = equipment.querySelector('button');
    const bins = [...equipment.querySelectorAll('[data-bin]')];
    const wire = document.createElement('div');
    wire.className = 'hunt-wire';
    wire.setAttribute('aria-hidden', 'true');
    stage.prepend(wire);

    let waiting = null;
    let story = null;
    let skipping = false;
    let stopped = false;
    const transfers = new Set();
    station.classList.add('hunt-station');
    scanner.lab(true, reduced.matches);
    const reduceMotion = event => scanner.lab(true, event.matches);
    reduced.addEventListener('change', reduceMotion);

    function scene(name) {
      stage.dataset.huntScene = name;
    }

    function delay(ms) {
      if (stopped || skipping) return Promise.resolve();
      return new Promise(resolve => {
        const finish = () => {
          clearTimeout(timer);
          waiting = null;
          resolve();
        };
        const timer = setTimeout(finish, reduced.matches ? Math.min(ms, 70) : ms);
        waiting = finish;
      });
    }

    function skip() {
      skipping = true;
      stage.classList.add('hunt-skipping');
      bot.hush();
      story?.();
      waiting?.();
    }

    function finishWith(start) {
      if (stopped || skipping) return Promise.resolve();
      return new Promise(resolve => {
        const done = () => {
          if (story === done) story = null;
          resolve();
        };
        story = done;
        start(done);
      });
    }

    function wake() {
      if (skipping) bot.wake();
      return finishWith(done => bot.wake(done));
    }

    function say(text, emotion) {
      return finishWith(done => bot.say(text, {
        emotion, instant: reduced.matches,
        hold: Math.max(1000, text.length * 38),
        then: done,
      }));
    }

    function begin() {
      skipping = false;
      stage.classList.remove('hunt-skipping');
    }

    async function measure(kind, values) {
      if (stopped) return;
      station.dataset.equipment = 'intake';
      bot.set('curious');
      equipment.querySelector('.hunt-sort').removeAttribute('data-result');
      if (scanner.state.kind || scanner.state.cover) {
        scanner.out();
        await delay(650);
      }
      if (stopped) return;
      ctx.eye('<div class="eye-off">ЖДУ СИГНАЛ</div>');
      scanner.show(kind);
      await delay(610);
      if (stopped) return;
      if (skipping || reduced.matches) scanner.snap(kind);
      station.dataset.equipment = 'scan';
      scanner.scan(1100);
      sfx.scan();
      await delay(625);
      if (stopped) return;
      wire.dataset.signal = 'scan';
      ctx.eye(AIZHuntTools.visualReadout(values));
      await delay(310);
      delete wire.dataset.signal;
      if (!stopped) station.dataset.equipment = 'ready';
    }

    async function sort(result, announce) {
      if (stopped) return;
      const label = result.near.label;
      const bin = bins.find(el => el.dataset.bin === label) || bins[2];
      if (announce) await say('ЭТО ' + names[label] + '!', 'hello');
      if (stopped) return;
      const sorter = equipment.querySelector('.hunt-sort');
      sorter.dataset.result = result.correct ? 'right' : 'wrong';
      sorter.style.setProperty('--bin', bins.indexOf(bin));
      bins.forEach(el => el.classList.toggle('on', el === bin));
      if (!skipping && !reduced.matches) {
        const fruit = document.createElement('img');
        fruit.src = ctx.fruitPic(result.sprite || result.kind);
        fruit.alt = '';
        fruit.className = 'hunt-parcel';
        sorter.append(fruit);
        scanner.out();
        await delay(520);
        fruit.remove();
      }
      if (stopped) return;
      sfx[result.correct ? 'ok' : 'bad']();
      bot.set(result.correct ? 'happy' : 'scared', 600);
      station.dataset.equipment = result.correct ? 'ready' : 'fault';
    }

    async function train(workbench) {
      if (stopped) return;
      station.dataset.equipment = 'ready';
      wire.dataset.signal = 'train';
      bot.set('sleep', 1550);
      bot.brain(.35);
      workbench.classList.add('training');
      if (!skipping && !reduced.matches) {
        workbench.querySelectorAll('.l2-slot.filled').forEach(slot => ctx.flyToDome(slot, ['#00e5ff', '#39ff14'], 8));
      }
      for (const charge of [.5, .65, .8, 1]) {
        await delay(460);
        if (stopped) return;
        bot.brain(charge);
      }
      workbench.classList.remove('training');
      delete wire.dataset.signal;
      bot.set('happy', 600);
      sfx.row();
    }

    function pulse() {
      if (reduced.matches) return;
      wire.dataset.signal = 'scan';
      const animation = wire.animate([{ opacity: 1 }, { opacity: .5 }], 500);
      animation.onfinish = () => { if (!stopped && wire.dataset.signal === 'scan') delete wire.dataset.signal; };
    }

    function transfer(from, target, content) {
      if (!from || !target || skipping || reduced.matches || stopped) return;
      const bounds = target.getBoundingClientRect();
      const node = document.createElement('span');
      node.className = 'hunt-transfer pixel-text';
      node.setAttribute('aria-hidden', 'true');
      node.innerHTML = content;
      node.style.left = from.x + from.width / 2 + 'px';
      node.style.top = from.y + from.height / 2 + 'px';
      document.body.append(node);
      transfers.add(node);
      const x = bounds.x + bounds.width / 2 - parseFloat(node.style.left);
      const y = bounds.y + bounds.height / 2 - parseFloat(node.style.top);
      const effect = node.animate([
        { transform: 'translate(-50%, -50%)' },
        { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(.55)`, opacity: .25 },
      ], { duration: 360, easing: 'cubic-bezier(.22,.7,.2,1)' });
      effect.onfinish = () => {
        node.remove();
        transfers.delete(node);
      };
    }

    function destroy() {
      stopped = true;
      story?.();
      waiting?.();
      station.classList.remove('hunt-station');
      delete station.dataset.equipment;
      delete stage.dataset.huntScene;
      stage.classList.remove('hunt-skipping');
      reduced.removeEventListener('change', reduceMotion);
      scanner.lab(false);
      equipment.remove();
      wire.remove();
      transfers.forEach(node => node.remove());
      transfers.clear();
    }

    return { target, scene, begin, skip, delay, wake, say, measure, sort, train, pulse, transfer, destroy, get fast() { return skipping || reduced.matches; } };
  }

  window.AIZHuntLab = { create };
})();
