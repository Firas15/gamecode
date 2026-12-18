<?php
/**
 * МАГАЗИН
 *
 * Всё, что можно купить, — косметика: рамка вокруг аватара,
 * подпись под ником, картинка аватара, цвет персонажа в CodeQuest.
 * На очки, сложность и результаты покупки не влияют.
 */
require_once dirname(__DIR__) . '/includes/auth.php';

if (!isLoggedIn()) {
    header('Location: login.php?redirect=shop.php');
    exit;
}

$user   = getCurrentUser();
$userId = (int)$user['id'];

$ready    = gc_shop_ready();
$wallet   = gc_shop_wallet($userId);
$owned    = gc_shop_purchased($userId);
$equipped = gc_shop_equipped($userId);
$streakRow = gc_streak_row($userId);   // null — серия ещё не подключена
$coupons = $ready ? gc_shop_active_coupons($userId) : [];
$checkoutToken = $_SESSION['shop_checkout_csrf'] ??= bin2hex(random_bytes(32));
$moscow = new DateTimeZone('Europe/Moscow');

$sections = [
    ['kind' => 'frame',  'title' => '[ РАМКИ ]',   'accent' => 'cyan',   'hint' => 'Обводка вокруг аватара. Видна в профиле и в таблице лидеров.'],
    ['kind' => 'title',  'title' => '[ ТИТУЛЫ ]',  'accent' => 'yellow', 'hint' => 'Подпись под ником.'],
    ['kind' => 'avatar', 'title' => '[ АВАТАРЫ ]', 'accent' => 'green',  'hint' => 'Первые пять доступны всем и всегда.'],
    ['kind' => 'skin',   'title' => '[ СКИНЫ CODEQUEST ]', 'accent' => 'pink', 'hint' => 'Цвет персонажа в игре «Внутри компьютера».'],
];

/** Владеет ли игрок предметом (бесплатное — у всех). */
function shop_page_owns(array $item, array $owned): bool {
    return gc_shop_is_free($item) || in_array($item['id'], $owned, true);
}

/** Надет ли предмет прямо сейчас. */
function shop_page_on(array $item, array $equipped): bool {
    $kind = $item['kind'];
    if ($kind === 'avatar') {
        return ($equipped['avatar'] ?? '') === (string)($item['file'] ?? '');
    }
    return ($equipped[$kind] ?? '') === $item['id'];
}
?>
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <meta name="shop-csrf" content="<?= htmlspecialchars($checkoutToken, ENT_QUOTES, 'UTF-8') ?>"/>
  <title>Магазин — Game Code</title>
  <link rel="icon" href="../img/ICON.PNG" type="image/png">
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url('../css/style.css', 'css/style.css'), ENT_QUOTES, 'UTF-8') ?>"/>
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url('../css/pages.css', 'css/pages.css'), ENT_QUOTES, 'UTF-8') ?>"/>
  <!-- auth.css держит виджет пользователя в шапке (.aw-user) — без него
       ник и меню «Мой профиль / Выйти» вываливаются нестилизованным текстом -->
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url('../css/auth.css', 'css/auth.css'), ENT_QUOTES, 'UTF-8') ?>"/>
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url('../css/shop.css', 'css/shop.css'), ENT_QUOTES, 'UTF-8') ?>"/>
  <link rel="stylesheet" href="../css/mobile.css"/>
  <link rel="stylesheet" href="../css/fonts.css"/>
  <script>window.AUTH_ROOT = '../';</script>
</head>
<body>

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
      <li><a href="shop.php" class="sidebar-link sidebar-link--shop active">Магазин</a></li>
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
    <div class="header-right">
      <div id="auth-widget"></div>
    </div>
  </header>

  <section class="page-hero">
    <div class="page-hero-inner">
      <p class="breadcrumb"><a href="../index.html">ГЛАВНАЯ</a> / <span class="accent">МАГАЗИН</span></p>
      <h1 class="page-title accent">МАГАЗИН</h1>
      <p class="page-subtitle pixel-text">Трать пиксель коины на внешний вид</p>
    </div>
  </section>

  <main class="page-content" style="max-width:900px;">

    <?php if (!$ready): ?>
      <div class="auth-error pixel-text" style="margin-bottom:24px;">
        ⚠ Магазин ещё не подключён к базе. Нужно применить миграцию db/migrations/002-shop.sql.
      </div>
    <?php else: ?>

    <div class="gc-wallet">
      <div>
        <div class="gc-wallet-coins">
          <img class="gc-coin gc-coin--lg" src="../img/pixel_coin.png" alt=""/>
          <span id="walletCoins"><?= (int)$wallet['coins'] ?></span>
        </div>
        <div class="gc-wallet-label"><?= GC_COIN_NAME ?></div>
      </div>
      <div class="gc-wallet-sub">
        заработано за всё время: <?= (int)$wallet['earned'] ?><br>
        потрачено: <?= (int)$wallet['spent'] ?>
      </div>
    </div>

    <?php if ($coupons): ?>
      <div class="gc-shop-coupons">
        <label for="shopCoupon">Купон адвента</label>
        <select id="shopCoupon" aria-describedby="shopCouponHint">
          <option value="">Без купона</option>
          <?php foreach ($coupons as $coupon):
            $expires = (new DateTimeImmutable($coupon['expires_at']))->setTimezone($moscow); ?>
            <option value="<?= htmlspecialchars($coupon['id'], ENT_QUOTES, 'UTF-8') ?>" data-discount="<?= (int)$coupon['discount_percent'] ?>">
              −<?= (int)$coupon['discount_percent'] ?>% · до <?= $expires->format('d.m H:i') ?> МСК
            </option>
          <?php endforeach; ?>
        </select>
        <p id="shopCouponHint">Каждый купон действует 24 часа после получения и применяется к одной покупке.</p>
      </div>
    <?php endif; ?>

    <p class="gc-shop-note">
      Пиксель коины капают сами: <?= GC_COIN_RATE ?>% от очков за каждую сыгранную партию.
      Очки при покупке НЕ тратятся — место в таблице лидеров остаётся на месте.
      Купленное остаётся навсегда, переключать между своими вещами можно сколько угодно.
    </p>

    <?php foreach ($sections as $section):
        $items = gc_shop_player_items($section['kind'], $owned, true);
        if (empty($items)) continue; ?>
      <div class="content-block <?= $section['accent'] ?>-accent" style="animation-delay:0s">
        <h2 class="block-title <?= $section['accent'] ?>"><?= $section['title'] ?></h2>
        <p class="gc-shop-note"><?= htmlspecialchars($section['hint']) ?></p>

        <div class="gc-shop-grid">
        <?php foreach ($items as $item):
            $has = shop_page_owns($item, $owned);
            $on  = shop_page_on($item, $equipped);
            $cls = 'gc-shop-card' . ($on ? ' gc-shop-card--on' : ($has ? ' gc-shop-card--owned' : ''));
        ?>
          <div class="<?= $cls ?>" data-item="<?= htmlspecialchars($item['id']) ?>" data-kind="<?= $item['kind'] ?>">

            <div class="gc-shop-preview">
              <?php if ($item['kind'] === 'frame'): ?>
                <span class="gc-frame <?= htmlspecialchars((string)($item['css'] ?? '')) ?>">
                  <img src="../img/avatars/<?= htmlspecialchars($equipped['avatar']) ?>.png" alt=""/>
                </span>
              <?php elseif ($item['kind'] === 'title'): ?>
                <?php if (($item['text'] ?? '') === ''): ?>
                  <span class="gc-shop-name" style="color:#5f7590">— пусто —</span>
                <?php else: ?>
                  <span class="gc-title-tag"><?= htmlspecialchars($item['text']) ?></span>
                <?php endif; ?>
              <?php elseif ($item['kind'] === 'avatar'): ?>
                <img src="../img/avatars/<?= htmlspecialchars((string)$item['file']) ?>.png" alt=""/>
              <?php elseif (in_array($item['dir'] ?? '', ['galaxy', 'sweater'], true)): ?>
                <pixel-outfit-preview data-skin="<?= htmlspecialchars($item['dir']) ?>"></pixel-outfit-preview>
                <script type="module" src="../games/pixelgame/js/outfit-preview.js"></script>
              <?php else: ?>
                <?php $dir = (string)($item['dir'] ?? ''); ?>
                <img src="../games/pixelgame/assets/player/<?= $dir !== '' ? htmlspecialchars($dir) . '/' : '' ?>preview.png"
                     alt="" onerror="this.style.visibility='hidden'"/>
              <?php endif; ?>
            </div>

            <div class="gc-shop-name"><?= htmlspecialchars($item['name']) ?></div>

            <?php
              $free = gc_shop_is_free($item);
            ?>
            <div class="gc-shop-price <?= $has ? 'gc-shop-price--owned' : '' ?>">
              <?php if ($on): ?>НАДЕТО
              <?php elseif (!empty($item['reward'])): ?>ПОДАРОК АДВЕНТА
              <?php elseif ($has): ?><?= $free ? 'БЕСПЛАТНО' : 'КУПЛЕНО' ?>
              <?php else: ?>
                <img class="gc-coin gc-coin--sm" src="../img/pixel_coin.png" alt=""/>
                <del class="gc-price-base" hidden><?= (int)$item['price'] ?></del>
                <span class="gc-price-now" data-base-price="<?= (int)$item['price'] ?>"><?= (int)$item['price'] ?></span>
              <?php endif; ?>
            </div>

            <?php if ($on): ?>
              <button class="gc-shop-btn" disabled>[ УЖЕ НА ВАС ]</button>
            <?php elseif ($has): ?>
              <button class="gc-shop-btn gc-shop-btn--equip" data-action="equip">[ НАДЕТЬ ]</button>
            <?php else: ?>
              <button class="gc-shop-btn" data-action="buy">[ КУПИТЬ ]</button>
            <?php endif; ?>

          </div>
        <?php endforeach; ?>
        </div>
      </div>
    <?php endforeach; ?>

    <?php if ($streakRow !== null):
        $frz     = (int)$streakRow['streak_freezes'];
        $frzFull = $frz >= GC_STREAK_FREEZE_MAX; ?>
      <!-- id="freeze" — сюда ведёт плитка «Заморозки» из профиля -->
      <div class="content-block cyan-accent gc-shop-anchor" id="freeze" style="animation-delay:0s">
        <h2 class="block-title cyan">[ СЕРИЯ ]</h2>
        <p class="gc-shop-note">
          Заморозка спасает серию, если пропустил день: срабатывает сама, на следующей партии.
          Один пропущенный день — одна заморозка. Купить можно до <?= GC_STREAK_FREEZE_MAX ?> в запасе, подарочные добавляются сверх лимита.
        </p>
        <div class="gc-shop-grid">
          <div class="gc-shop-card gc-shop-card--freeze<?= $frz > 0 ? ' gc-shop-card--owned' : '' ?>" data-item="streak_freeze">
            <div class="gc-shop-preview"><?= gc_streak_snow_svg('gc-flame--shop') ?></div>
            <div class="gc-shop-name">Заморозка серии</div>
            <div class="gc-freeze-stock">
              <?php for ($i = 0; $i < GC_STREAK_FREEZE_MAX; $i++): ?>
                <span class="gc-freeze-slot<?= $i < $frz ? ' gc-freeze-slot--on' : '' ?>"></span>
              <?php endfor; ?>
              <span>В ЗАПАСЕ <?= gc_streak_freeze_stock_label($frz) ?></span>
            </div>
            <div class="gc-shop-price">
              <img class="gc-coin gc-coin--sm" src="../img/pixel_coin.png" alt=""/>
              <?php if ($frzFull): ?>
                <?= GC_STREAK_FREEZE_PRICE ?>
              <?php else: ?>
                <del class="gc-price-base" hidden><?= GC_STREAK_FREEZE_PRICE ?></del>
                <span class="gc-price-now" data-base-price="<?= GC_STREAK_FREEZE_PRICE ?>"><?= GC_STREAK_FREEZE_PRICE ?></span>
              <?php endif; ?>
            </div>
            <?php if ($frzFull): ?>
              <button class="gc-shop-btn" disabled>[ ЗАПАС ПОЛОН ]</button>
            <?php else: ?>
              <button class="gc-shop-btn" data-action="buy_freeze">[ КУПИТЬ ]</button>
            <?php endif; ?>
          </div>
        </div>
      </div>
    <?php endif; ?>

    <?php endif; ?>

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
      <a href="../pages/shop.php" aria-current="page">Магазин</a>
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

  <div class="gc-shop-toast" id="shopToast"></div>

  <dialog class="gc-shop-confirm" id="shopConfirm" aria-labelledby="shopConfirmTitle" aria-describedby="shopConfirmDetails">
    <form method="dialog">
      <h2 class="gc-shop-confirm-title" id="shopConfirmTitle">ПОДТВЕРЖДЕНИЕ ПОКУПКИ</h2>
      <div id="shopConfirmDetails">
        <p class="gc-shop-confirm-name" id="shopConfirmName"></p>
        <div class="gc-shop-confirm-cost">
          <p>Пиксель коины к оплате</p>
          <div class="gc-shop-confirm-sum">
            <img class="gc-coin" src="../img/pixel_coin.png" alt=""/>
            <span id="shopConfirmPrice"></span>
          </div>
          <p class="gc-shop-confirm-coupon" id="shopConfirmCoupon" hidden></p>
        </div>
        <p class="gc-shop-confirm-balance">Баланс после покупки <span id="shopConfirmBalance"></span></p>
      </div>
      <div class="gc-shop-confirm-actions">
        <button type="submit" value="cancel" class="gc-shop-btn" autofocus>[ ОТМЕНА ]</button>
        <button type="submit" value="buy" class="gc-shop-btn gc-shop-confirm-buy">[ КУПИТЬ ]</button>
      </div>
    </form>
  </dialog>

  <script src="<?= htmlspecialchars(asset_url('../js/app.js', 'js/app.js'), ENT_QUOTES, 'UTF-8') ?>"></script>
  <script src="<?= htmlspecialchars(asset_url('../js/auth.js', 'js/auth.js'), ENT_QUOTES, 'UTF-8') ?>"></script>
  <script>
  // Переход из профиля на shop.php#freeze. Браузер прыгает к якорю
  // раньше, чем догрузятся картинки товаров, и раздел уезжает вниз —
  // доводим прокрутку, когда страница загружена целиком.
  if (location.hash === '#freeze') {
    const toFreeze = () => {
      const el = document.getElementById('freeze');
      // instant: на сайте html { scroll-behavior: smooth }, а плавная
      // прокрутка на всю длину магазина обрывается, пока грузятся картинки
      if (el) el.scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    toFreeze();                                   // скрипт внизу страницы — разметка уже есть
    window.addEventListener('load', toFreeze);    // и ещё раз, когда догрузятся картинки
  }

  (() => {
    const toastEl = document.getElementById('shopToast');
    const couponSelect = document.getElementById('shopCoupon');
    const checkoutToken = document.querySelector('meta[name="shop-csrf"]').content;
    const wallet = document.getElementById('walletCoins');
    const confirmEl = document.getElementById('shopConfirm');
    let paying = false;
    let toastTimer = null;
    function toast(text, isError) {
      toastEl.textContent = text;
      toastEl.classList.toggle('gc-shop-toast--err', !!isError);
      toastEl.classList.add('gc-shop-toast--on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove('gc-shop-toast--on'), 2600);
    }

    function confirmPurchase(name, price, balance, discount) {
      document.getElementById('shopConfirmName').textContent = name;
      document.getElementById('shopConfirmPrice').textContent = price;
      document.getElementById('shopConfirmBalance').textContent = balance - price;
      const coupon = document.getElementById('shopConfirmCoupon');
      coupon.textContent = discount ? `Будет использован купон −${discount}%` : '';
      coupon.hidden = !discount;

      return new Promise(resolve => {
        confirmEl.returnValue = '';
        confirmEl.addEventListener('close', () => resolve(confirmEl.returnValue === 'buy'), { once: true });
        confirmEl.showModal();
      });
    }

    confirmEl.addEventListener('click', e => {
      if (e.target !== confirmEl) return;
      const rect = confirmEl.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
        confirmEl.close('cancel');
      }
    });

    function selectedDiscount() {
      return Number(couponSelect?.selectedOptions[0]?.dataset.discount ?? 0);
    }

    function updatePrices() {
      const discount = selectedDiscount();
      document.querySelectorAll('.gc-price-now').forEach(amount => {
        const price = Number(amount.dataset.basePrice);
        const finalPrice = Math.ceil(price * (100 - discount) / 100);
        amount.textContent = finalPrice;
        amount.previousElementSibling.hidden = finalPrice === price;
      });
    }

    couponSelect?.addEventListener('change', updatePrices);
    updatePrices();
    document.querySelectorAll('.gc-shop-btn[data-action]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const card   = btn.closest('.gc-shop-card');
        const action = btn.dataset.action;
        const itemId = card.dataset.item;
        const purchase = action === 'buy' || action === 'buy_freeze';
        const body = {action, item_id: itemId};

        if (purchase) {
          if (paying) return;
          const name  = card.querySelector('.gc-shop-name').textContent.trim();
          const amount = card.querySelector('.gc-price-now');
          const price = Number(amount.textContent);
          const balance = Number(wallet.textContent);
          if (balance < price) {
            toast('Не хватает пиксель коинов — сыграй ещё', true);
            return;
          }
          const discount = selectedDiscount();
          if (discount && price === Number(amount.dataset.basePrice)) {
            toast('Скидка меньше одного коина. Выбери покупку без купона.', true);
            return;
          }
          body.expected_price = price;
          body.coupon_id = couponSelect?.value || null;
          paying = true;
          if (couponSelect) couponSelect.disabled = true;
          if (!await confirmPurchase(name, price, balance, discount)) {
            paying = false;
            if (couponSelect) couponSelect.disabled = false;
            return;
          }
        }

        btn.disabled = true;
        try {
          const res = await fetch('../api/shop.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Shop-CSRF': checkoutToken },
            credentials: 'same-origin',
            body: JSON.stringify(body),
          });
          const data = await res.json();
          if (!data.ok) {
            toast(data.error || 'Не получилось', true);
            if (data.code === 'coupon_unavailable' && couponSelect) {
              couponSelect.selectedOptions[0]?.remove();
              updatePrices();
            }
            if (purchase) paying = false;
            if (couponSelect) couponSelect.disabled = false;
            btn.disabled = false;
            return;
          }

          toast(action === 'equip' ? 'Надето!' : data.coupon_used ? `Куплено за ${data.price} коинов. Купон использован.` : 'Куплено!');
          // Перерисовываем страницу целиком: надетый предмет меняет вид
          // сразу нескольких карточек, и собирать это руками дороже,
          // чем один запрос к серверу.
          setTimeout(() => window.location.reload(), 700);
        } catch (e) {
          toast(purchase ? 'Нет подтверждения покупки. Обнови магазин и проверь баланс.' : 'Нет связи с сервером', true);
          if (purchase) return;
          btn.disabled = false;
        }
      });
    });
  })();
  </script>
</body>
</html>
