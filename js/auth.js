// Тема оформления (оригинальная / новогодняя) — js/theme.js.
// Подгружаем её отсюда: auth.js есть на всех страницах сайта, кроме игр,
// а в играх тема и не нужна. Адрес берём от самого auth.js — вместе с ?v=.
(function () {
  var me = document.currentScript;
  if (!me || !me.src || document.getElementById('gc-theme-js')) return;
  var s = document.createElement('script');
  s.id = 'gc-theme-js';
  s.src = me.src.replace(/auth\.js(\?.*)?$/, 'theme.js$1');
  document.head.appendChild(s);
})();

(function() {
  const ROOT    = (window.AUTH_ROOT || '').replace(/\/$/, '');
  const API_URL = ROOT + '/api/check-auth.php';

  const container = document.getElementById('auth-widget');
  if (!container) return;

  // Картинки берём относительным путём, когда AUTH_ROOT пуст (главная),
  // и от корня — со вложенных страниц. Так же сделано у аватара.
  const IMG = ROOT ? ROOT + '/img/' : 'img/';

  // Пиксель коины в шапке больше не показываем — баланс виден в магазине
  // и в профиле. Освободившееся место занимает значок серии.

  function removeStreak() {
    const st = document.getElementById('gcStreak');
    if (st) st.remove();
  }

  /* ── СЕРИЯ ───────────────────────────────────────────────
     Пиксельный огонёк рисуется из той же сетки, что и в PHP
     (includes/streak.php, GC_STREAK_FLAME), — один вид везде. */
  const FLAME = ['...o...','..oo...','..ooo.o','.oooooo','.ooiioo','ooiiioo','ooicioo','oicccio','.oiiio.'];
  const SNOW  = ['...o...','.o.o.o.','..oio..','ooicioo','..oio..','.o.o.o.','...o...'];
  function pixelSvg(pattern, cls) {
    const p = { o: '', i: '', c: '' };
    pattern.forEach((row, y) => [...row].forEach((ch, x) => { if (ch in p) p[ch] += `M${x} ${y}h1v1h-1z`; }));
    return `<svg class="${cls}" viewBox="0 0 ${pattern[0].length} ${pattern.length}" aria-hidden="true" shape-rendering="crispEdges">` +
      `<path class="px-o" d="${p.o}"/><path class="px-i" d="${p.i}"/><path class="px-c" d="${p.c}"/></svg>`;
  }
  window.gcFlameSvg = (look, extra) => pixelSvg(FLAME, `gc-flame gc-flame--${look}${extra ? ' ' + extra : ''}`);
  window.gcSnowSvg  = (extra) => pixelSvg(SNOW, `gc-flame gc-flame--ice${extra ? ' ' + extra : ''}`);

  function daysWord(n) {
    const n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return 'день';
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return 'дня';
    return 'дней';
  }
  window.gcDaysWord = daysWord;

  // Тот же порог цвета, что gc_streak_tier() в PHP
  const tierOf = (n) => n >= 100 ? 'green' : n >= 30 ? 'purple' : n >= 7 ? 'cyan' : 'orange';
  window.gcStreakTier = tierOf;

  /**
   * Значок серии в шапке, слева от виджета пользователя.
   *
   * Рисуется здесь, а не в разметке страниц: шапка одинаковая на
   * трёх десятках файлов, и держать её в них синхронно вручную —
   * гарантированный источник расхождений. Здесь же уже есть ответ
   * check-auth.php, в котором серия и приходит.
   */
  function renderStreak(s) {
    const host = container.parentNode;
    if (!host || !s) return;
    let el = document.getElementById('gcStreak');
    if (!el) {
      el = document.createElement('a');
      el.id = 'gcStreak';
      el.href = ROOT + '/pages/profile.php#streak';
      host.insertBefore(el, container);
    }
    const tips = {
      active:  `Серия ${s.current} ${daysWord(s.current)} — сегодня засчитано`,
      pending: s.rescue > 0
        ? `Серия ${s.current} — сыграй сегодня, заморозка закроет пропуск`
        : `Серия ${s.current} — сыграй сегодня, чтобы не потерять`,
      lost:    `Серия сгорела. Рекорд: ${s.best}. Сыграй партию — начнётся новая`,
      none:    'Сыграй любую партию — начнётся серия',
    };
    el.className = `gc-streak gc-streak--${s.state} gc-look--${s.look}`;
    el.title = tips[s.state] || '';
    el.setAttribute('aria-label', el.title);
    el.innerHTML = window.gcFlameSvg(s.look) + `<span class="gc-streak-num">${Number(s.current) || 0}</span>`;
  }

  // «День засчитан» — после партии, когда игрок вернулся на сайт
  function streakToast(f) {
    if (!f || !f.streak) return;
    const t = document.createElement('div');
    t.className = 'gc-streak-toast';
    t.setAttribute('role', 'status');
    const n = Number(f.streak) || 0;
    let line = `СЕРИЯ: ${n} ${daysWord(n).toUpperCase()}`;
    let sub = 'ДЕНЬ ЗАСЧИТАН';
    if (f.reward > 0) {
      sub = `НАГРАДА +${f.reward} <img class="gc-coin gc-coin--sm" src="${IMG}pixel_coin.png" alt="пиксель коинов"/>`;
      t.classList.add('gc-streak-toast--reward');
    } else if (f.freezes_used > 0) {
      sub = 'ЗАМОРОЗКА СПАСЛА СЕРИЮ';
    }
    const look = tierOf(n);
    t.innerHTML = window.gcFlameSvg(look) + `<span><b>${line}</b><br>${sub}</span>`;
    document.body.appendChild(t);
    requestAnimationFrame(() => t.classList.add('gc-streak-toast--on'));
    setTimeout(() => { t.classList.remove('gc-streak-toast--on'); setTimeout(() => t.remove(), 400); }, 4800);
  }

  // Рендер виджета
  function render(data) {
    if (data.loggedIn && data.banned) {
      // У заблокированного значок серии убираем: играть ему всё равно нельзя.
      removeStreak();
      renderBanned();
    } else if (data.loggedIn) {
      renderStreak(data.streak);
      renderUser(data);
      streakToast(data.streakFlash);
    } else {
      removeStreak();
      renderGuest();
    }
  }

  function renderBanned() {
    // Блокируем весь сайт оверлеем
    const overlay = document.createElement('div');
    overlay.id = 'ban-overlay';
    overlay.innerHTML = `
      <div class="ban-box">
        <div class="ban-icon">
        <img src="img/zamok.png" alt="замок" style="width:100px; height:80px;">
        </div>
        <div class="ban-title pixel-text">АККАУНТ ЗАБЛОКИРОВАН</div>
        <p class="ban-msg pixel-text">Ваш аккаунт был заблокирован<br/>администрацией сайта.</p>
        <a href="${ROOT}/api/logout.php" class="ban-btn pixel-text">[ ВЫЙТИ ]</a>
      </div>
    `;
    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';

    // Показываем заглушку в шапке
    const container = document.getElementById('auth-widget');
    if (container) {
      container.innerHTML = `<span class="aw-banned pixel-text" style="color:var(--pink,#ff4d6d);font-size:9px;">[ ЗАБЛОКИРОВАН ]</span>`;
    }
  }

  function renderGuest() {
    container.innerHTML = `
      <div class="aw-guest">
        <a href="${ROOT}/pages/login.php" class="aw-btn-login pixel-text">
          <span class="aw-btn-full">[ ВОЙТИ ]</span><span class="aw-btn-compact">ВХОД</span>
        </a>
        <a href="${ROOT}/pages/register.php" class="aw-btn-register pixel-text">
          <span class="aw-btn-full">[ РЕГИСТРАЦИЯ ]</span><span class="aw-btn-compact">РЕГ</span>
        </a>
      </div>
    `;
  }

  function renderUser(data) {
    container.innerHTML = `
      <div class="aw-user" id="awUser">
        <button class="aw-username pixel-text" id="awToggle" type="button">
          <span class="aw-avatar"><img src="${ROOT ? ROOT + '/img/avatars/' : 'img/avatars/'}${data.avatarEmoji || 'avatar1'}.png" alt="аватар" class="avatar-img avatar-img--sm"/></span>
          <span class="aw-nick">${escHtml(data.nickname)}</span>
          <span class="aw-caret">▼</span>
        </button>
        <div class="aw-dropdown" id="awDropdown">
          <a href="${ROOT}/pages/profile.php" class="aw-dd-item pixel-text">
          МОЙ ПРОФИЛЬ
          </a>
          <div class="aw-dd-divider"></div>
          <a href="${ROOT}/api/logout.php" class="aw-dd-item aw-dd-logout pixel-text"
             onclick="return confirm('Выйти?')">
          ВЫЙТИ
          </a>
        </div>
      </div>
    `;

    const toggle   = document.getElementById('awToggle');
    const dropdown = document.getElementById('awDropdown');

    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.classList.toggle('open');
      toggle.classList.toggle('active');
    });

    // Закрыть при клике снаружи
    document.addEventListener('click', function closeDD(e) {
      if (!container.contains(e.target)) {
        dropdown.classList.remove('open');
        toggle.classList.remove('active');
      }
    });
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Скелетон пока грузится
  container.innerHTML = '<div class="aw-loading pixel-text">···</div>';

  fetch(API_URL, { credentials: 'same-origin', cache: 'no-store' })
    .then(r => r.json())
    .then(render)
    .catch(() => renderGuest());
})();
