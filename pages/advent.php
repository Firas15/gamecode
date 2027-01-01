<?php
require_once dirname(__DIR__) . '/includes/advent-access.php';
if (!GC_ADVENT_ENABLED) {
    header('Location: /', true, 302);
    exit;
}

require_once dirname(__DIR__) . '/includes/auth.php';
require_once dirname(__DIR__) . '/includes/advent.php';

if (isLoggedIn() && !gamecode_pg_connection()) {
    http_response_code(503);
    exit('Календарь временно недоступен. Попробуй ещё раз позже.');
}

$user = getCurrentUser();
if ($user === null) {
    unset($_SESSION['user_id'], $_SESSION['nickname']);
    $_SESSION['advent_return'] = true;
    header('Location: /pages/register.php?from=advent', true, 302);
    exit;
}

if (!empty($user['banned'])) {
    http_response_code(403);
    exit('Календарь недоступен для этого аккаунта.');
}

unset($_SESSION['advent_return']);
$claimToken = $_SESSION['advent_csrf'] ??= bin2hex(random_bytes(32));
session_write_close();
$firstDay = (int)substr(array_key_first(GC_ADVENT_SCHEDULE), -2);
$lastDay = (int)substr(array_key_last(GC_ADVENT_SCHEDULE), -2);
?>
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="advent-csrf" content="<?= htmlspecialchars($claimToken, ENT_QUOTES, 'UTF-8') ?>" />
  <title>Новогодний адвент-календарь — Game Code</title>
  <link rel="icon" href="../img/ICON.PNG" type="image/png">
  <link rel="stylesheet" href="../css/style.css" />
  <link rel="stylesheet" href="../css/auth.css">
  <link rel="stylesheet" href="../css/mobile.css" />
  <link rel="stylesheet" href="../css/advent.css" />
  <link rel="stylesheet" href="../css/fonts.css"/>
</head>
<body class="advent">


  <div class="overlay" id="overlay"></div>


  <nav class="sidebar" id="sidebar">
    <button class="sidebar-close" id="sidebarClose">х</button>
    <div class="sidebar-logo">
      <span class="pixel-text">GAME</span><span class="pixel-text accent">CODE</span>
    </div>
    <ul class="sidebar-nav">
      <li><a href="../index.html" class="sidebar-link sidebar-link--games">Главная</a></li>
      <li><a href="games.html" class="sidebar-link sidebar-link--allgames">Все игры</a></li>
      <li><a href="leaderboard.html" class="sidebar-link sidebar-link--leaders">Лидеры</a></li>
      <li><a href="theory.html" class="sidebar-link sidebar-link--theory">Теория</a></li>
      <li><a href="shop.php" class="sidebar-link sidebar-link--shop">Магазин</a></li>
      <li><a href="how-to-play.html" class="sidebar-link sidebar-link--howto">Как играть</a></li>
      <li><a href="about.html" class="sidebar-link sidebar-link--about">О нас</a></li>
    </ul>
    <a class="sidebar-partner" href="https://itgorky.ru/" target="_blank" rel="noopener">
      <img class="sidebar-partner-img" src="../img/itgorky-mascot.png" alt="ITGorky" />
      <span class="partner-name">IT<em>GORKY</em></span>
    </a>
    <div class="sidebar-footer">
      <span>GameCode © 2026</span>
    </div>
  </nav>


  <header class="header">
    <div class="header-left">
      <button class="menu-btn" id="menuBtn" aria-label="Открыть меню">
        <span></span><span></span><span></span>
      </button>
      <div class="site-title">
        <a href="../index.html" class="logo pixel-text" style="text-decoration:none;">GAME<span class="accent">CODE</span></a>
        <p class="tagline pixel-text">Изучай программирование в играх</p>

        <a class="partner-mark" href="https://itgorky.ru/" target="_blank" rel="noopener">
          <span class="partner-x">×</span>
          <span class="partner-name">IT<em>GORKY</em></span>
        </a>
      </div>
      <a class="partner-mark" href="https://itgorky.ru/" target="_blank" rel="noopener"
         title="ITGorky — ИТ-карта Нижнего Новгорода. Партнёр проекта">
        <span class="partner-x">×</span>
        <span class="partner-name">IT<em>GORKY</em></span>
      </a>
    </div>
    <div class="header-right"><div id="auth-widget"></div></div>
  </header>

  <main class="winter">
    <section class="village" aria-labelledby="advent-title">
      <div class="snow" aria-hidden="true"></div>
      <p class="season"><?= $firstDay ?>–<?= $lastDay ?> ДЕКАБРЯ</p>
      <h1 id="advent-title">Адвент-<span>календарь</span></h1>
      <p class="invitation">Заходи каждый день за новым подарком!</p>
    </section>

    <section class="calendar" aria-label="Подарки декабря">
      <div class="calendar-bar">
        <p id="status" role="timer">Загружаем календарь…</p>
      </div>
      <div id="days"></div>
      <button type="button" id="advent-retry" hidden>Повторить загрузку</button>
      <p class="schedule">Каждый подарок доступен только в свой день до 00:00 по Москве.</p>
    </section>
  </main>

  <dialog id="surprise" aria-labelledby="gift-title" aria-describedby="gift-info gift-feedback">
    <button class="dismiss" aria-label="Закрыть" type="button">×</button>
    <p class="season" id="gift-date"></p>
    <div id="unbox" aria-hidden="true"></div>
    <p id="rarity"></p>
    <h2 id="gift-title"></h2>
    <p id="gift-info"></p>
    <p id="gift-feedback" role="status"></p>
    <a class="gift-link" id="gift-shop" href="shop.php" hidden>Перейти в магазин</a>
    <button id="action" type="button"></button>
  </dialog>

  <footer class="footer">
    <div class="gc-footer-pix" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <a class="gc-footer-logo" href="../index.html">GAME<span class="accent">CODE</span></a>
    <p class="gc-footer-tag">Изучай программирование в играх</p>
    <nav class="gc-footer-nav" aria-label="Разделы сайта">
      <a href="../pages/games.html" aria-current="page">Игры</a>
      <a href="../pages/leaderboard.html">Рейтинг</a>
      <a href="../pages/theory.html">Теория</a>
      <a href="../pages/how-to-play.html">Как играть</a>
      <a href="../pages/shop.php">Магазин</a>
      <a href="../pages/about.html">О проекте</a>
    </nav>
    <div class="gc-footer-row">
      <a class="gc-footer-soc gc-footer-soc--tg" href="https://t.me/gamecodeproject" target="_blank" rel="noopener">Telegram</a>
      <a class="gc-footer-soc gc-footer-soc--vk" href="https://vk.ru/club238066032" target="_blank" rel="noopener">ВКонтакте</a>
      <details class="gc-footer-mail">
        <summary class="gc-footer-soc gc-footer-soc--mail">Почта</summary>
        <div class="gc-footer-mail-pop" role="dialog" aria-label="Почта для связи">
          <p class="gc-footer-mail-title">Есть вопрос или идея? Напиши нам:</p>
          <p class="gc-footer-mail-addr">gamecodepixel@mail.ru</p>
          <div class="gc-footer-mail-actions">
            <button type="button" class="gc-footer-mail-btn" onclick="gcCopyMail(this)">Копировать</button>
            <a class="gc-footer-mail-btn gc-footer-mail-btn--go" href="mailto:gamecodepixel@mail.ru">Написать</a>
          </div>
        </div>
      </details>
      <span class="gc-footer-sep" aria-hidden="true"></span>
      <a class="gc-footer-partner" href="https://itgorky.ru/" target="_blank" rel="noopener" title="ITGorky — ИТ-карта Нижнего Новгорода. Партнёр проекта">
        <img src="../img/itgorky-mascot.png" alt="" width="70" height="36" loading="lazy"/>
        <span class="gc-footer-partner-name"><span class="x">×</span>IT<em>GORKY</em></span>
      </a>
    </div>
    <div class="gc-footer-legal">
      <span>© 2026 GAMECODE</span>
      <a class="gc-footer-doc" href="../pages/privacy.html">Политика конфиденциальности</a>
      <a class="gc-footer-doc" href="../pages/consent.html">Согласие на обработку данных</a>
    </div>
    <script>
      /* подсказка с почтой в подвале: копирование адреса и закрытие по клику мимо */
      window.gcCopyMail = window.gcCopyMail || function (btn) {
        var mail = 'gamecodepixel@mail.ru';
        var done = function () { btn.textContent = 'Скопировано'; setTimeout(function () { btn.textContent = 'Копировать'; }, 1600); };
        if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(mail).then(done, function () {}); return; }
        var t = document.createElement('textarea'); t.value = mail; t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (e) {} t.remove();
      };
      document.addEventListener('click', function (e) {
        document.querySelectorAll('details.gc-footer-mail[open]').forEach(function (d) { if (!d.contains(e.target)) d.removeAttribute('open'); });
      });
    </script>
  </footer>

  <script src="../js/app.js"></script>
  <script>window.AUTH_ROOT = "..";</script>
  <script src="../js/auth.js"></script>
  <script type="module" src="../games/pixelgame/js/outfit-preview.js"></script>
  <script src="../js/advent-art.js"></script>
  <script src="../js/advent.js"></script>
</body>
</html>
