<?php
require_once dirname(__DIR__) . '/includes/auth.php';
require_once dirname(__DIR__) . '/includes/advent-access.php';

$adventReturn = gc_advent_return_url($_POST['from'] ?? $_GET['from'] ?? null);
$loginReturn = gc_auth_return_path($_POST['redirect'] ?? $_GET['redirect'] ?? null);

if (isLoggedIn()) {
    header('Location: ' . ($adventReturn ?? 'profile.php'));
    exit;
}

$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $nick   = $_POST['nickname'] ?? '';
    $pass   = $_POST['password'] ?? '';
    $result = loginUser($nick, $pass);
    if (isset($result['ok'])) {
        $redirect = $adventReturn ?? $loginReturn;
        header('Location: ' . $redirect, true, 303);
        exit;
    }
    $error = $result['error'];
}
?>
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Вход — Game Code</title>
  <link rel="icon" href="../../img/ICON.PNG" type="image/png">
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url('../css/style.css', 'css/style.css'), ENT_QUOTES, 'UTF-8') ?>"/>
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url('../css/pages.css', 'css/pages.css'), ENT_QUOTES, 'UTF-8') ?>"/>
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url('../css/auth.css', 'css/auth.css'), ENT_QUOTES, 'UTF-8') ?>"/>
  <link rel="stylesheet" href="../css/mobile.css"/>
  <link rel="stylesheet" href="../css/fonts.css"/>
  <script>window.AUTH_ROOT = '../';</script>
</head>
<body>

  <div class="overlay" id="overlay"></div>

  <nav class="sidebar" id="sidebar">
    <button class="sidebar-close" id="sidebarClose">✕</button>
    <div class="sidebar-logo">
      <span class="pixel-text">GAME</span>
      <span class="pixel-text accent">CODE</span>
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
    <div class="sidebar-footer"><span>GameCode © 2026</span></div>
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
        <!-- Когда получите логотип от партнёров, положите файл в img/itgorky-logo.svg
             и раскомментируйте строку ниже, а <span class="partner-name"> удалите.
        <img class="partner-logo" src="../img/itgorky-logo.svg" alt="ITGorky" />
        -->
        <span class="partner-name">IT<em>GORKY</em></span>
      </a>
    </div>
    <div class="header-right">
      <div id="auth-widget"></div>
    </div>
  </header>

  <section class="page-hero">
    <div class="page-hero-inner">
      <p class="breadcrumb"><a href="../index.html">ГЛАВНАЯ</a> / <span class="cyan">ВХОД</span></p>
      <h1 class="page-title cyan">ВХОД</h1>
      <p class="page-subtitle pixel-text">Войди в свой аккаунт</p>
    </div>
  </section>

  <main class="page-content" style="max-width:520px;">

    <div class="auth-card">
      <div class="auth-card-header">
        <span class="pixel-text">[ ДОБРО ПОЖАЛОВАТЬ ]</span>
      </div>

      <div class="auth-error pixel-text" id="auth-error"<?= $error ? '' : ' style="display:none;"' ?>><?php if ($error): ?>⚠ <?= htmlspecialchars($error) ?><?php endif; ?></div>

      <form method="POST" class="auth-form" id="loginForm" autocomplete="off">
        <?php if ($adventReturn !== null): ?>
          <input type="hidden" name="from" value="advent"/>
        <?php endif; ?>
        <input type="hidden" name="redirect" value="<?= htmlspecialchars($loginReturn, ENT_QUOTES, 'UTF-8') ?>"/>

        <div class="auth-field">
          <label class="auth-label pixel-text" for="nickname">// НИКНЕЙМ (ЛОГИН)</label>
          <div class="auth-input-wrap">
            <input
              class="auth-input"
              type="text"
              id="nickname"
              name="nickname"
              placeholder="  твой никнейм"
              value="<?= htmlspecialchars($_POST['nickname'] ?? '') ?>"
              required
              autocomplete="off"
            />
          </div>
          <p class="auth-inline-error pixel-text" id="nickname-error" style="display:none;"></p>
        </div>

        <div class="auth-field">
          <label class="auth-label pixel-text" for="password">// ПАРОЛЬ</label>
          <div class="auth-input-wrap">
            <input
              class="auth-input"
              type="password"
              id="password"
              name="password"
              placeholder="  введи пароль"
              required
              autocomplete="current-password"
            />
            <button type="button" class="auth-eye" id="togglePass" title="Показать пароль"></button>
          </div>
        </div>

        <div class="auth-show-pass">
          <label class="auth-toggle-label pixel-text">
            <input type="checkbox" id="showPassword"/>
            <span class="auth-checkbox-custom"></span>
            Показывать пароль
          </label>
        </div>

        <button type="submit" class="auth-submit pixel-text">[ ВОЙТИ ]</button>

        <div class="auth-alt pixel-text">
          <a href="reset-password.php" class="auth-link" style="color:var(--text-dim); font-size:7px;">Забыли пароль?</a>
        </div>

        <div class="auth-alt pixel-text">
          Нет аккаунта? <a href="<?= $adventReturn !== null ? 'register.php?from=advent' : 'register.php' ?>" class="auth-link">[ РЕГИСТРАЦИЯ ]</a>
        </div>

      </form>
    </div>

  </main>

  <footer class="footer">
    <div class="gc-footer-pix" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <a class="gc-footer-logo" href="../index.html">GAME<span class="accent">CODE</span></a>
    <p class="gc-footer-tag">Изучай программирование в играх</p>
    <nav class="gc-footer-nav" aria-label="Разделы сайта">
      <a href="../pages/games.html">Игры</a>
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

  <script src="<?= htmlspecialchars(asset_url('../js/app.js', 'js/app.js'), ENT_QUOTES, 'UTF-8') ?>"></script>
  <script src="<?= htmlspecialchars(asset_url('../js/auth.js', 'js/auth.js'), ENT_QUOTES, 'UTF-8') ?>"></script>
  <script src="<?= htmlspecialchars(asset_url('../js/auth-forms.js', 'js/auth-forms.js'), ENT_QUOTES, 'UTF-8') ?>"></script>
  <script>
    const passEl = document.getElementById('password');
    document.getElementById('togglePass').addEventListener('click', function() {
      const shown = passEl.type === 'text';
      passEl.type = shown ? 'password' : 'text';
      this.style.opacity = shown ? '0.5' : '1';
    });
    document.getElementById('showPassword').addEventListener('change', function() {
      passEl.type = this.checked ? 'text' : 'password';
    });
  </script>
</body>
</html>
