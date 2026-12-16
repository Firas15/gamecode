(() => {
  'use strict';

  const rewardDetails = {
    pup: ['Пёсик', 'Аватарка', 'Щенок в новогодней шапке подмигивает тебе.', 'rare'],
    coins_50: ['50 Pixel Coins', 'Монеты', 'Первая горсть монет для покупок в магазине.', 'common'],
    coupon_10: ['Скидка 10%', 'Купон', 'На одну покупку в магазине GameCode в течение 24 часов после получения.', 'unusual'],
    sweater: ['Новогодний свитер', 'Скин Пикселя', 'Красный вязаный свитер со снежинкой для Code Quest.', 'rare'],
    coins_75: ['75 Pixel Coins', 'Монеты', 'Ещё немного золота в зимнюю копилку.', 'common'],
    ice: ['Ледяные кристаллы', 'Рамка', 'Узор из мерцающих льдинок вокруг аватарки.', 'rare'],
    freeze: ['Заморозка серии', 'Бонус', 'Сохранит серию, если пропустишь один день.', 'unusual'],
    lights: ['Гирлянда', 'Рамка', 'Разноцветные огоньки вокруг аватарки.', 'epic'],
    coins_100: ['100 Pixel Coins', 'Монеты', 'Целая сотня монет для покупок в магазине.', 'common'],
    coupon_20: ['Скидка 20%', 'Купон', 'На одну покупку в магазине GameCode в течение 24 часов после получения.', 'unusual'],
    deer: ['Оленёнок', 'Аватарка', 'Олень с красным носом и золотым бубенчиком.', 'epic'],
    coins_500: ['500 Pixel Coins', 'Монеты', 'Самая большая стопка монет в календаре!', 'epic'],
    candy: ['Леденцовая рамка', 'Рамка', 'Полосатая карамель с алым бантом и веточками остролиста.', 'epic'],
    cat: ['Новогодний Барсик', 'Анимированная аватарка', 'Гирлянда переливается, а над ушками мерцает звезда.', 'epic'],
    galaxy: ['Галактика', 'Скин Пикселя', 'Худи с мерцающими звёздами и космический визор для Code Quest.', 'legend']
  };
  const tiers = {
    common: ['Обычный', '#bfdbff'], unusual: ['Необычный', '#50ffd3'],
    rare: ['Редкий', '#58eaff'], epic: ['Эпический', '#de96ff'], legend: ['Легендарный', '#ffdf64']
  };
  const byId = id => document.getElementById(id);
  const dialog = byId('surprise');
  const action = byId('action');
  const grid = byId('days');
  const retry = byId('advent-retry');
  const claimToken = document.querySelector('meta[name="advent-csrf"]').content;

  let schedule, days, rewards, first, last;
  let synchronizedAt, refreshDeadline, pendingLoad, loadFailed, claiming;
  let claimRevision = 0;
  const dayNumber = date => Number(date.slice(-2));
  const received = day => state(day) === 'opened';

  const colors = ['ruby','ice','violet','mint','rose','mint','rose','ruby',
                  'ice','violet','ice','violet','mint','rose','gold'];
  const shapes = ['square','tall','wide','square','tall','wide','square','tall',
                  'wide','square','tall','wide','square','tall','royal'];
  const icons = {
    locked: 'M3 0h5v1h1v4h2v8H0V5h2V1h1zM4 2v3h3V2zM5 8v3h1V8z',
    opened: 'M0 6h2v2h2V6h2V4h2V2h2V0h2v5h-2v2H8v2H6v2H3V9H1V8H0z',
    missed: 'M1 1h10v2H9v2H7v3h2v2h2v2H1v-2h2V8h2V5H3V3H1z',
    ready: 'M5 0h2v3h2v2h3v2H9v2H7v3H5V9H3V7H0V5h3V3h2z'
  };
  function icon(state) {
    return `<svg class="state" viewBox="0 0 12 13" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="${icons[state]}"/></svg>`;
  }

  // Крышка и бант отделены от коробки для анимации открытия.
  function present(i) {
    const royal = shapes[i] === 'royal';
    return `<svg class="parcel ${colors[i]} ${shapes[i]}" viewBox="0 0 32 32" shape-rendering="crispEdges" aria-hidden="true">
      <path fill="#060d2a" d="M4 14h24v16H4z"/>
      <path fill="var(--dark)" d="M5 15h22v14H5z"/>
      <path fill="var(--box)" d="M5 18h20v9H5z"/>
      <path fill="var(--hi)" d="M5 18h2v8H5zM8 26h3v1H8zM21 19h2v2h-2z"/>
      <path fill="var(--rim)" d="M13 16h6v13h-6z"/>
      <path fill="var(--tie)" d="M13 18h4v9h-4z"/>
      <path fill="#fff" opacity=".65" d="M13 18h1v9h-1z"/>
      ${royal ? '<path fill="#fff9af" d="M6 22h2v2h2v-2h2v4H6zM20 22h2v2h2v-2h2v4h-6z"/><path fill="#ff4267" d="M14 21h4v4h-4z"/>' : ''}
      <g class="lid">
        <path fill="#090e2b" d="M2 10h6V8H6V4h2V2h6v2h4V2h6v2h2v4h-2v2h6v7H2z"/>
        <path fill="var(--rim)" d="M7 4h6v1h2v2h2V5h2V4h6v4h-2v2H9V8H7z"/>
        <path fill="var(--tie)" d="M8 3h5v2h2v2h2V5h2V3h5v2h-4v2h-2v2h-4V7h-2V5H8zM7 5h2v3H7zM23 5h2v3h-2z"/>
        <path fill="var(--dark)" d="M3 11h26v5H3z"/>
        <path fill="var(--box)" d="M3 11h24v4H3z"/>
        <path fill="var(--hi)" d="M3 11h23v1H3zM4 12h2v2H4z"/>
        <path fill="var(--rim)" d="M12 10h8v6h-8z"/>
        <path fill="var(--tie)" d="M12 10h6v5h-6z"/>
        <path fill="#fffbd2" d="M12 10h5v1h-5zM12 11h1v3h-1zM8 3h3v1H8zM20 3h3v1h-3z"/>
      </g>
    </svg>`;
  }

  let audio;
  function enableSound() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      audio ??= new Audio();
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    } catch { /* Открытие подарка доступно и без Web Audio. */ }
  }

  function chime(notes) {
    if (!audio || audio.state === 'closed') return;
    notes.forEach((hz, i) => {
      const t = audio.currentTime + i * .092;
      const wave = audio.createOscillator();
      const gain = audio.createGain();
      wave.type = 'triangle';
      wave.frequency.value = hz;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(.065, t + .008);
      gain.gain.exponentialRampToValueAtTime(.0001, t + .58);
      wave.connect(gain).connect(audio.destination);
      wave.start(t);
      wave.stop(t + .6);
    });
  }

  function state(day) {
    const status = days[day - first].status;
    return status === 'received' ? 'opened' : status;
  }

  function tick() {
    if (!schedule || loadFailed) return;
    let status;
    if (schedule.phase === 'finished') {
      status = 'Адвент завершён';
    } else if (schedule.phase === 'before') {
      status = countdown('До старта ', schedule.startsAt);
    } else if (received(dayNumber(schedule.today)) && dayNumber(schedule.today) < last) {
      status = countdown('До подарка ', schedule.nextMidnight);
    } else {
      status = 'Сегодня, ' + dayNumber(schedule.today) + ' декабря';
    }
    if (byId('status').textContent !== status) byId('status').textContent = status;
  }

  function countdown(prefix, deadline) {
    const serverTime = schedule.now + (performance.now() - synchronizedAt);
    const sec = Math.max(0, Math.ceil((deadline - serverTime) / 1000));
    const clock = [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60];
    return prefix + clock.map(n => String(n).padStart(2, '0')).join(':');
  }

  function render() {
    tick();
    const count = days.filter(({date}) => received(dayNumber(date))).length;
    byId('count').textContent = count + ' / ' + days.length;
    byId('progress').innerHTML = days.map(({date}) =>
      received(dayNumber(date)) ? '<i class="lit"></i>' : '<i></i>').join('');
    const labels = {ready:'Доступно', locked:'Закрыто', missed:'Пропущено', opened:'Получено'};
    grid.innerHTML = rewards.map(([name, , , tier], i) => {
      const day = first + i;
      const s = state(day);
      const highlight = s === 'locked' && day === first;
      const caption = s !== 'locked' ? labels[s] : highlight ? 'Скоро' : day === last ? 'Главный приз' : '';
      return `<button type="button" class="day ${s}${highlight ? ' upcoming' : ''}" data-day="${day}" style="--rare:${tiers[tier][1]}" aria-label="${day} декабря. ${s === 'opened' ? labels.opened + '. ' + name : labels[s]}">
        <span class="date">${day}<small> ДЕК</small></span>${icon(s)}
        <span class="stage">${s === 'opened' ? adventArt(i) : present(i)}</span>
        ${caption ? '<span class="tag">' + caption + '</span>' : ''}
      </button>`;
    }).join('');
  }

  const stage = byId('unbox');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const title = byId('gift-title');
  const info = byId('gift-info');
  const rarity = byId('rarity');
  let selected, timer;
  const close = () => dialog.close();

  function particles(legend) {
    if (reduced.matches || !stage.animate) return;
    const count = legend ? 74 : 32;
    for (let n = 0; n < count; n++) {
      const bit = document.createElement('i');
      bit.className = 'confetti';
      bit.style.background = ['var(--rare)', '#ffdc6b', '#fff', legend ? '#ffa237' : '#f778be'][n%4];
      stage.append(bit);
      const angle = n * 2.4;
      const x = Math.cos(angle) * (75 + Math.random() * 120);
      const y = Math.sin(angle) * 90 - 60;
      bit.animate([{transform:'translate(0,0)'}, {transform:`translate(${x}px,${y}px) rotate(90deg)`,offset:.5},
        {transform:`translate(${x*1.25}px,${y+150}px) rotate(270deg)`,opacity:0}],
        {delay:legend ? (n%3)*310 : 0, fill:'backwards', duration:900+Math.random()*600, easing:'ease-out'}).onfinish = () => bit.remove();
    }
  }

  function reveal(i, celebrate) {
    clearTimeout(timer);
    const [name, kind, description, tier] = rewards[i];
    dialog.className = 'revealed ' + tier;
    stage.innerHTML = '<div class="rays"></div>' + adventArt(i);
    rarity.textContent = tiers[tier][0] + ' предмет';
    title.textContent = name;
    info.textContent = kind + ' · ' + description;
    if (days[i].reward.startsWith('coupon_')) {
      const shop = document.createElement('a');
      shop.href = 'shop.php';
      shop.className = 'gift-link';
      shop.textContent = 'Перейти в магазин';
      info.append(shop);
    }
    action.textContent = 'К календарю';
    action.onclick = close;
    if (celebrate) {
      particles(tier === 'legend');
      chime(tier === 'legend' ? [523,659,784,1047,1319,1568,2093] : [659,988,1319]);
    }
    if (dialog.open) action.focus({preventScroll:true});
  }

  function start(i) {
    if (!received(selected)) return;
    if (reduced.matches) return reveal(i,true);
    const legend = i === rewards.length - 1;
    const duration = legend ? 3200 : 1150;
    dialog.className = 'charging' + (legend ? ' legend' : '');
    stage.innerHTML = '<div class="rays"></div>' + present(i);
    title.textContent = legend ? 'Новогоднее чудо' : 'Что внутри?';
    info.textContent = legend ? 'Снег заискрился золотом…' : 'Лента развязалась…';
    rarity.textContent = '';
    action.textContent = 'Пропустить';
    action.onclick = () => reveal(i,false);
    action.focus({preventScroll:true});
    chime(legend ? [262,330,392,523,659,784,988] : [392,523]);
    timer = setTimeout(() => reveal(i,true), duration);
  }

  async function claim(i) {
    if (claiming) return;
    enableSound();
    const day = selected;
    claiming = true;
    action.disabled = true;
    action.textContent = 'Получаем…';
    try {
      const response = await fetch('../api/advent-claim.php', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-Advent-CSRF': claimToken},
        body: JSON.stringify({day: days[i].date}),
        signal: AbortSignal.timeout(10_000)
      });
      const data = await response.json();
      if (response.status === 401 || data.error === 'invalid_token') {
        location.reload();
        return;
      }
      if (response.status === 409) {
        if (dialog.open && selected === day) {
          title.textContent = data.error === 'expired' ? 'День пропущен' : 'Пока закрыто';
          info.textContent = 'Подарок можно получить только в его день по Москве.';
          action.textContent = 'К календарю';
          action.onclick = close;
        }
        refreshDeadline = performance.now();
        return;
      }
      if (!response.ok || data.status !== 'received') throw new Error('Gift claim failed');

      claimRevision++;
      days[i].status = 'received';
      render();
      if (dialog.open && selected === day) {
        action.disabled = false;
        if (data.alreadyReceived) reveal(i, false);
        else start(i);
      }
    } catch {
      if (dialog.open && selected === day) {
        info.textContent = 'Не удалось подтвердить получение. Попробуй ещё раз.';
        action.textContent = 'Повторить';
      }
    } finally {
      claiming = false;
      action.disabled = false;
    }
  }

  function show(day) {
    const i = day - first;
    const s = state(day);
    const ready = s === 'ready';
    action.disabled = ready && claiming;
    byId('gift-date').textContent = day + ' ДЕКАБРЯ';
    dialog.style.setProperty('--rare', ready || s === 'opened' ? tiers[rewards[i][3]][1] : '#89caff');
    if (s === 'opened') reveal(i,false);
    else {
      dialog.className = '';
      rarity.textContent = '';
      stage.innerHTML = present(i);
      title.textContent = ready ? (day === last ? 'Главный подарок' : 'Подарок дня')
        : s === 'locked' ? 'Пока закрыто' : 'День пропущен';
      info.textContent = ready ? 'Забери подарок до полуночи по Москве.'
        : s === 'locked' ? 'Загляни сюда ' + day + ' декабря с 00:00 по Москве.'
        : 'Этот подарок можно было открыть ' + day + ' декабря.';
      action.textContent = ready ? 'Открыть подарок' : 'Понятно';
      action.onclick = ready ? () => claim(i) : close;
    }
    dialog.showModal();
    action.focus();
  }

  grid.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    selected = Number(button.dataset.day);
    show(selected);
  });
  dialog.querySelector('.dismiss').onclick = close;
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close();
  });
  dialog.addEventListener('close', () => {
    clearTimeout(timer);
    stage.replaceChildren();
    grid.querySelector(`[data-day="${selected}"]`)?.focus({preventScroll:true});
  });

  async function refresh() {
    if (pendingLoad || claiming) return;
    pendingLoad = true;
    const revision = claimRevision;
    retry.disabled = true;
    try {
      const response = await fetch('../api/advent-status.php', {
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000)
      });
      if (claiming || claimRevision !== revision) return;
      if (response.status === 401) {
        location.reload();
        return;
      }
      if (!response.ok) throw new Error('Не удалось загрузить календарь');
      const data = await response.json();
      if (claiming || claimRevision !== revision) return;
      const changed = !schedule || loadFailed || data.today !== schedule.today ||
        data.days.some((day, i) => day.status !== days[i]?.status);
      first = dayNumber(data.days[0].date);
      last = dayNumber(data.days.at(-1).date);
      schedule = data;
      days = data.days;
      rewards = days.map(day => rewardDetails[day.reward]);
      synchronizedAt = performance.now();
      const untilMidnight = Math.max(100, data.nextMidnight - data.now);
      refreshDeadline = synchronizedAt + Math.min(60_000, untilMidnight);
      retry.hidden = true;
      loadFailed = false;
      if (changed) {
        const focusDay = document.activeElement?.dataset.day;
        if (dialog.open) close();
        render();
        const focus = focusDay || selected;
        if (focus) grid.querySelector(`[data-day="${focus}"]`)?.focus({preventScroll:true});
      } else {
        tick();
      }
    } catch {
      if (claiming || claimRevision !== revision) return;
      loadFailed = true;
      refreshDeadline = performance.now() + 15_000;
      if (dialog.open) close();
      grid.replaceChildren();
      byId('progress').replaceChildren();
      byId('count').textContent = '—';
      byId('status').textContent = 'Не удалось загрузить календарь';
      retry.hidden = false;
    } finally {
      pendingLoad = false;
      retry.disabled = false;
    }
  }

  retry.onclick = refresh;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  setInterval(() => {
    if (document.hidden) return;
    if (performance.now() >= refreshDeadline) refresh();
    else tick();
  }, 250);
  refresh();
})();
