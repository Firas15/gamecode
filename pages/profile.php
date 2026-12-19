<?php
/**
 * ПРОФИЛЬ
 *
 * Одна страница на два режима:
 *   profile.php          — свой профиль, со всей кухней и настройками
 *   profile.php?id=<N>   — чужой, только витрина
 *
 * Чужому не показываем ничего личного: ни кошелёк, ни историю партий
 * (по ней видно, когда человек сидел за компьютером), ни настройки.
 * Остаётся то, ради чего в профиль и заходят, — достижения в играх.
 *
 * Витрина открыта и гостям: таблица лидеров публична, и профиль
 * чемпиона из неё — повод зарегистрироваться, а не запертая дверь.
 */
require_once dirname(__DIR__) . '/includes/auth.php';

$viewerId    = isLoggedIn() ? (int)$_SESSION['user_id'] : 0;
$requestedId = isset($_GET['id']) ? (int)$_GET['id'] : 0;

// Свой профиль — это и profile.php без параметров, и profile.php?id=<свой>:
// ссылка из таблицы лидеров на самого себя должна вести в полноценный
// профиль, а не в урезанную витрину.
$isOwn = ($requestedId === 0 || $requestedId === $viewerId);

$notFound = false;
if ($isOwn) {
    if (!isLoggedIn()) {
        header('Location: login.php?redirect=profile.php');
        exit;
    }
    $user = getCurrentUser();
} else {
    $user = findUserById($requestedId);
    if (!$user) {
        $notFound = true;
        $user = ['id' => 0, 'nickname' => '', 'created_at' => date('Y-m-d H:i:s'),
                 'avatar_emoji' => 'avatar1', 'bio' => '', 'favorite_lang' => '',
                 'favorite_game' => '', 'games_played' => 0, 'best_score' => 0];
    }
}

$isNew   = $isOwn && isset($_GET['new']);
$saved   = false;
$saveErr = '';

// Сохранение — только для своего профиля. Даже если кто-то подставит
// чужой id в форму, updateProfile получит id из сессии, а не из запроса.
if ($isOwn && $_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['action']) && $_POST['action'] === 'update') {
    $result = updateProfile((int)$user['id'], [
        'bio'           => $_POST['bio']           ?? '',
        'favorite_lang' => $_POST['favorite_lang'] ?? '',
        'favorite_game' => $_POST['favorite_game'] ?? '',
        'avatar_emoji'  => $_POST['avatar_emoji']  ?? 'avatar1',
    ]);
    if (isset($result['ok'])) {
        $saved = true;
        $user  = getCurrentUser(); // обновляем
    } else {
        $saveErr = $result['error'];
    }
}

// Считаем статистику из Postgres — только записи показываемого пользователя
$userId      = (int)$user['id'];
$gamesPlayed = (int)($user['games_played'] ?? 0);

$gameLabels = [
    'sorter'      => 'Сортировщик',
    'network'     => 'Сетевой маршрут',
    'millionaire' => 'Кто хочет стать программистом',
    'pixelgame'   => 'Внутри компьютера',
    'glitch'      => 'Глюк-атака',
];
$gameColors = [
    'total'       => '#00e5ff',
    'sorter'      => '#39ff14',
    'network'     => '#f5d800',
    'millionaire' => '#ff4d6d',
    'pixelgame'   => '#bf5af2',
    'glitch'      => '#ff8c1a',
];

$userScoreRows = gamecode_pg_query_all(
    // Поправки из админки (meta.admin) — не партии: в попытки, лучший
    // результат и историю не попадают. В суммах и рангах они учтены.
    "SELECT game_id, score, created_at, updated_at FROM scores
     WHERE user_id = $1 AND game_id = ANY($2)
       AND (meta->>'admin') IS DISTINCT FROM 'true'
     ORDER BY id ASC",
    [$userId, '{' . implode(',', array_keys($gameLabels)) . '}']
);
if (!is_array($userScoreRows)) $userScoreRows = [];

$bestPerGame = [];
foreach ($userScoreRows as $entry) {
    $gid = (string)($entry['game_id'] ?? '');
    $sc  = (int)($entry['score'] ?? 0);
    if (!isset($bestPerGame[$gid]) || $sc > $bestPerGame[$gid]) {
        $bestPerGame[$gid] = $sc;
    }
}
$bestScore = array_sum($bestPerGame);

$userScoreEntries = $userScoreRows;

function gc_sample_progress_series(array $series, int $maxPoints = 28): array {
    $count = count($series);
    if ($count <= $maxPoints) return $series;
    $sampled = [];
    for ($i = 0; $i < $maxPoints; $i++) {
        $index = (int) round(($i * ($count - 1)) / ($maxPoints - 1));
        $sampled[] = $series[$index];
    }
    return $sampled;
}

$progressAttempts = 0;
$progressSeriesFull = ['total' => []];
$progressBestByGame = array_fill_keys(array_keys($gameLabels), 0);
$progressAttemptsByGame = array_fill_keys(array_keys($gameLabels), 0);
$progressAttemptedGames = array_fill_keys(array_keys($gameLabels), false);
foreach (array_keys($gameLabels) as $gid) {
    $progressSeriesFull[$gid] = [];
}

foreach ($userScoreEntries as $entry) {
    $gameId = (string)$entry['game_id'];
    $score  = max(0, (int)($entry['score'] ?? 0));

    $progressAttempts++;
    $progressAttemptsByGame[$gameId]++;
    $progressAttemptedGames[$gameId] = true;

    if ($score > $progressBestByGame[$gameId]) {
        $progressBestByGame[$gameId] = $score;
    }

    $totalBest = array_sum($progressBestByGame);
    $progressSeriesFull['total'][] = ['x' => $progressAttempts, 'y' => $totalBest];

    foreach ($progressBestByGame as $gid => $bestValue) {
        $progressSeriesFull[$gid][] = ['x' => $progressAttempts, 'y' => $bestValue];
    }
}

$progressChartSeries = [];
if ($progressAttempts > 0) {
    $progressChartSeries[] = [
        'id'       => 'total',
        'name'     => 'Общий счёт',
        'color'    => $gameColors['total'],
        'current'  => $bestScore,
        'attempts' => $progressAttempts,
        'points'   => gc_sample_progress_series($progressSeriesFull['total']),
    ];

    foreach ($gameLabels as $gid => $label) {
        if (!$progressAttemptedGames[$gid]) continue;
        $progressChartSeries[] = [
            'id'       => $gid,
            'name'     => $label,
            'color'    => $gameColors[$gid],
            'current'  => $progressBestByGame[$gid],
            'attempts' => $progressAttemptsByGame[$gid],
            'points'   => gc_sample_progress_series($progressSeriesFull[$gid]),
        ];
    }
}

$progressChartData = [
    'attempts' => $progressAttempts,
    'series'   => $progressChartSeries,
];

// ── Ранги в лидерборде ──
function gc_rank_color(int $rank): string {
    if ($rank === 1) return '#ffd700';
    if ($rank === 2) return '#c0c0c0';
    if ($rank === 3) return '#cd7f32';
    return 'var(--cyan, #00e5ff)';
}

$ranksByGame = [];
foreach (array_keys($gameLabels) as $gid) {
    $rows = gamecode_pg_query_all(
        'SELECT rnk FROM (
            SELECT s.user_id, ROW_NUMBER() OVER (ORDER BY SUM(s.score) DESC) AS rnk
            FROM scores s
            JOIN users u ON u.id = s.user_id
            WHERE s.game_id = $1
            GROUP BY s.user_id
         ) t WHERE user_id = $2',
        [$gid, $userId]
    );
    if (!empty($rows[0]['rnk'])) {
        $ranksByGame[$gid] = (int)$rows[0]['rnk'];
    }
}

$rows = gamecode_pg_query_all(
    'SELECT rnk FROM (
        SELECT s.user_id, ROW_NUMBER() OVER (ORDER BY SUM(s.score) DESC) AS rnk
        FROM scores s
        JOIN users u ON u.id = s.user_id
        WHERE s.user_id IS NOT NULL
        GROUP BY s.user_id
     ) t WHERE user_id = $1',
    [$userId]
);
$overallRank = !empty($rows[0]['rnk']) ? (int)$rows[0]['rnk'] : null;

// История последних 10 попыток 
$recentRows = gamecode_pg_query_all(
    "SELECT game_id, score, meta, created_at FROM scores
     WHERE user_id = $1 AND game_id = ANY($2)
       AND (meta->>'admin') IS DISTINCT FROM 'true'
     ORDER BY id DESC LIMIT 10",
    [$userId, '{' . implode(',', array_keys($gameLabels)) . '}']
);
$recentAttempts = is_array($recentRows) ? $recentRows : [];

// Рамка и титул нужны в шапке обоих режимов — их видно и со стороны.
$equipped  = gc_shop_equipped($userId);
$frameCss  = gc_shop_frame_css($equipped['frame']);
$titleText = gc_shop_title_text($equipped['title']);

// Всё, что ниже, — кухня своего профиля. Для чужого не считаем вовсе:
// это и лишние запросы, и лишний повод случайно вывести чужой кошелёк.
$ownedItems = $avatars = $ownedFrames = $ownedTitles = $ownedSkins = [];
$wallet = ['coins' => 0, 'earned' => 0, 'spent' => 0];

if ($isOwn) {
    // Список аватаров ведёт каталог магазина, а не константа:
    // показываем только те, которыми игрок владеет — за остальными
    // отправляем в магазин, чтобы выбор не дразнил недоступным.
    $ownedItems = gc_shop_purchased($userId);
    $avatars = array_column(gc_shop_player_items('avatar', $ownedItems), 'file');
    if (empty($avatars)) $avatars = ['avatar1'];

    $wallet = gc_shop_wallet($userId);
    $ownedFrames = gc_shop_player_items('frame', $ownedItems);
    $ownedTitles = array_values(array_filter(gc_shop_by_kind('title'), fn($i) => !empty($i['free']) || in_array($i['id'], $ownedItems, true)));
    $ownedSkins = gc_shop_player_items('skin', $ownedItems);
}

// Серия. Чужим — только число и рекорд: календарь и «сегодня уже
// играл» выдают, когда человек сидел за компьютером.
$streakRow = $notFound ? null : gc_streak_row($userId);
$streak    = $streakRow !== null ? gc_streak_state($streakRow) : null;
$streakCal = [];
if ($streak !== null) {
    $streakAlive = in_array($streak['state'], ['active', 'pending'], true);
    if (!$isOwn) {
        $streak['look'] = $streakAlive ? $streak['tier'] : 'ash';
    }
    if ($isOwn) {
        $streakCal = gc_streak_calendar($userId, $streakRow, gc_streak_shift($streak['today'], -29), $streak['today']);
    }
}

// Те же списки проверяет сервер (includes/auth.php)
$langs    = array_merge([''], GC_PROFILE_LANGS);
$games    = array_merge([''], GC_PROFILE_GAMES);
$regDate  = date('d.m.Y', strtotime($user['created_at']));
?>
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title><?= $notFound ? 'Профиль не найден' : htmlspecialchars($user['nickname']) . ' — Профиль' ?> — Game Code</title>
  <link rel="icon" href="../../img/ICON.PNG" type="image/png">
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url('../css/style.css', 'css/style.css'), ENT_QUOTES, 'UTF-8') ?>"/>
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url('../css/pages.css', 'css/pages.css'), ENT_QUOTES, 'UTF-8') ?>"/>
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
      <p class="breadcrumb">
        <a href="../index.html">ГЛАВНАЯ</a> /
        <?php if ($isOwn): ?>
          <span class="accent">ПРОФИЛЬ</span>
        <?php else: ?>
          <a href="leaderboard.html">ЛИДЕРЫ</a> / <span class="accent">ПРОФИЛЬ ИГРОКА</span>
        <?php endif; ?>
      </p>
      <div class="profile-hero-avatar">
        <?php if ($frameCss !== ''): ?>
          <span class="gc-frame <?= htmlspecialchars($frameCss) ?>" id="heroFrame">
            <img src="../img/avatars/<?= htmlspecialchars($user['avatar_emoji']) ?>.png" alt="аватар" class="avatar-img avatar-img--hero"/>
          </span>
        <?php else: ?>
          <span class="gc-frame" id="heroFrame" style="border-color:transparent;background:none;padding:0">
            <img src="../img/avatars/<?= htmlspecialchars($user['avatar_emoji']) ?>.png" alt="аватар" class="avatar-img avatar-img--hero"/>
          </span>
        <?php endif; ?>
      </div>
      <h1 class="page-title accent"><?= htmlspecialchars($user['nickname']) ?></h1>
      <?php if ($titleText !== ''): ?>
        <p style="margin:2px 0 10px"><span class="gc-title-tag"><?= htmlspecialchars($titleText) ?></span></p>
      <?php endif; ?>
      <p class="page-subtitle pixel-text">ИГРОК С <?= $regDate ?></p>
    </div>
  </section>

  <main class="page-content profile-page-content" style="max-width:780px;">

    <?php if ($notFound): ?>
    <div class="content-block" style="border-color:rgba(255,77,109,0.3)">
      <h2 class="block-title pink">[ ПРОФИЛЬ НЕ НАЙДЕН ]</h2>
      <p class="block-text pixel-text">
        Такого игрока нет — возможно, аккаунт удалён.
      </p>
      <p style="margin-top:16px">
        <a href="leaderboard.html" class="auth-submit pixel-text" style="display:inline-block;width:auto;padding:12px 18px;text-decoration:none">
          [ К ТАБЛИЦЕ ЛИДЕРОВ ]
        </a>
      </p>
    </div>
    <?php else: ?>

    <?php if ($isNew): ?>
    <div class="auth-success pixel-text" style="margin-bottom:24px;">
       Добро пожаловать! Твой аккаунт создан. Заполни профиль!
    </div>
    <?php endif; ?>

    <?php if ($saved): ?>
    <div class="auth-success pixel-text" style="margin-bottom:24px;">
       Профиль сохранён!
    </div>
    <?php endif; ?>

    <?php if ($saveErr): ?>
    <div class="auth-error pixel-text" style="margin-bottom:24px;">
      ⚠ <?= htmlspecialchars($saveErr) ?>
    </div>
    <?php endif; ?>

    <!-- Статистика -->
    <div class="content-block pf-line" style="--pf:var(--cyan);animation-delay:0s">
      <h2 class="block-title cyan">[ СТАТИСТИКА ]</h2>
      <div class="profile-stats">
        <div class="profile-stat">
          <div class="pstat-val pixel-text yellow"><?= $gamesPlayed ?></div>
          <div class="pstat-label pixel-text">Игр сыграно</div>
        </div>
        <div class="profile-stat">
          <div class="pstat-val pixel-text green"><?= $bestScore ?></div>
          <div class="pstat-label pixel-text">Лучший счёт</div>
        </div>
        <div class="profile-stat">
          <div class="pstat-val pixel-text cyan"><?= $regDate ?></div>
          <div class="pstat-label pixel-text">Дата регистрации</div>
        </div>
        <?php if ($overallRank !== null): ?>
        <div class="profile-stat">
          <div class="pstat-val pixel-text" style="color:<?= gc_rank_color($overallRank) ?>">#<?= $overallRank ?></div>
          <div class="pstat-label pixel-text">Место в рейтинге</div>
        </div>
        <?php endif; ?>
      </div>
    </div>

    <!-- Серия -->
    <?php if ($streak !== null):
        $sLook = $streak['look'];
        $sWord = gc_streak_days_word($streak['current']); ?>
    <div class="content-block gc-look--<?= htmlspecialchars($sLook) ?>" id="streak" style="animation-delay:0.02s">
      <h2 class="block-title" style="color:var(--sc)">[ СЕРИЯ ]</h2>

      <!-- Слева — огонь и текущая серия, справа — рекорд и заморозки -->
      <div class="pstreak">
        <div class="pstreak-main">
          <?= gc_streak_flame_svg($sLook) ?>
          <div>
            <div class="pstreak-num pixel-text"><?= $streak['current'] ?><small><?= mb_strtoupper($sWord) ?></small></div>
            <div class="pstreak-cap pixel-text">СЕРИЯ СЕЙЧАС</div>
          </div>
        </div>
        <div class="pstreak-side">
          <div class="pstreak-chip">
            <span class="pstreak-chip-lbl pixel-text">РЕКОРД</span>
            <span class="pstreak-chip-val pixel-text yellow"><?= $streak['best'] ?></span>
          </div>
          <?php if ($isOwn): ?>
          <a class="pstreak-chip pstreak-chip--freeze" href="shop.php#freeze" title="Купить заморозку. Число после плюса — подарки сверх лимита">
            <span class="pstreak-chip-lbl pixel-text">ЗАМОРОЗКИ ›</span>
            <span class="pstreak-chip-val pixel-text"><?= gc_streak_snow_svg() ?><?= gc_streak_freeze_stock_label($streak['freezes']) ?></span>
          </a>
          <?php endif; ?>
        </div>
      </div>

      <?php if ($isOwn): ?>
      <div class="pstreak-cal-box gc-look--<?= htmlspecialchars($streak['tier']) ?>">
        <div class="pstreak-cal-head pixel-text">
          <span>ПОСЛЕДНИЕ 30 ДНЕЙ</span>
          <span class="pstreak-legend">
            <span><i class="played"></i>играл</span>
            <span><i class="frozen"></i>заморозка</span>
            <span><i></i>пропуск</span>
          </span>
        </div>
        <div class="pstreak-cal">
          <?php foreach ($streakCal as $d): ?>
            <span class="<?= $d['status'] ?>" title="<?= htmlspecialchars(date('d.m', strtotime($d['day']))) ?>"></span>
          <?php endforeach; ?>
        </div>
        <div class="pstreak-cal-ends pixel-text">
          <span><?= htmlspecialchars(date('d.m', strtotime($streakCal[0]['day']))) ?></span>
          <span>СЕГОДНЯ</span>
        </div>
      </div>
      <?php endif; ?>
    </div>
    <?php endif; ?>

    <!-- Очки по играм -->
    <?php if (!empty($bestPerGame)): ?>
    <div class="content-block pf-line" style="--pf:var(--yellow);animation-delay:0.03s">
      <h2 class="block-title yellow">[ ОЧКИ ПО ИГРАМ ]</h2>
      <div class="profile-game-cards">
        <?php foreach ($gameLabels as $gid => $glabel): ?>
        <?php $hasStat = isset($bestPerGame[$gid]) && $bestPerGame[$gid] > 0; ?>
        <div class="profile-game-card <?= $hasStat ? '' : 'profile-game-card--empty' ?>">
          <div class="pgc-top">
            <span class="pgc-swatch" style="background:<?= $gameColors[$gid] ?>"></span>
            <span class="pgc-name pixel-text"><?= htmlspecialchars($glabel) ?></span>
          </div>
          <?php if ($hasStat): ?>
            <div class="pgc-score pixel-text" style="color:<?= $gameColors[$gid] ?>"><?= number_format($bestPerGame[$gid], 0, '.', ' ') ?></div>
            <div class="pgc-meta pixel-text">
              <?php if (isset($ranksByGame[$gid])): ?>
              <span style="color:<?= gc_rank_color($ranksByGame[$gid]) ?>">#<?= $ranksByGame[$gid] ?> в рейтинге</span>
              <?php endif; ?>
              <?php if (!empty($progressAttemptsByGame[$gid])): ?>
              &nbsp;·&nbsp;<?= $progressAttemptsByGame[$gid] ?> попыт.
              <?php endif; ?>
            </div>
          <?php else: ?>
            <div class="pgc-score pixel-text pgc-score--none">—</div>
            <div class="pgc-meta pixel-text">ещё не играл</div>
          <?php endif; ?>
        </div>
        <?php endforeach; ?>
      </div>
    </div>
    <?php endif; ?>

    <div class="content-block pf-line" style="--pf:var(--green);animation-delay:0.05s">
      <h2 class="block-title green">[ ПРОГРЕСС ПО ОЧКАМ ]</h2>

      <?php if ($progressAttempts > 0): ?>
      <div
        class="profile-progress"
        data-profile-chart='<?= htmlspecialchars(json_encode($progressChartData, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), ENT_QUOTES, 'UTF-8') ?>'
      >
        <div class="profile-progress-head">
          <p class="profile-progress-text pixel-text">Лучший результат растёт по мере прохождения игр</p>
          <div class="profile-progress-controls">
            <div class="profile-progress-chip pixel-text">ПОПЫТОК: <?= $progressAttempts ?></div>
            <div class="profile-progress-toggle" role="tablist" aria-label="Режим графика">
              <button type="button" class="profile-progress-toggle-btn pixel-text is-active" data-chart-mode="total">ОБЩИЙ</button>
              <button type="button" class="profile-progress-toggle-btn pixel-text" data-chart-mode="games">ПО ИГРАМ</button>
            </div>
          </div>
        </div>

        <div class="profile-progress-legend">
          <?php foreach ($progressChartSeries as $series): ?>
          <div class="profile-progress-legend-item pixel-text" data-series-id="<?= htmlspecialchars($series['id'], ENT_QUOTES, 'UTF-8') ?>">
            <span class="profile-progress-swatch" style="--swatch: <?= htmlspecialchars($series['color'], ENT_QUOTES, 'UTF-8') ?>"></span>
            <span><?= htmlspecialchars($series['name']) ?></span>
          </div>
          <?php endforeach; ?>
        </div>

        <div class="profile-progress-stage">
          <svg class="profile-progress-svg" viewBox="0 0 760 320" aria-label="График прогресса по очкам"></svg>
          <div class="profile-progress-tooltip pixel-text" hidden></div>
        </div>

        <div class="profile-progress-axis pixel-text">
          <span>СТАРТ</span>
          <span>ЛУЧШИЙ РЕЗУЛЬТАТ СЕЙЧАС</span>
        </div>

        <div class="profile-progress-cards">
          <?php foreach ($progressChartSeries as $series): ?>
          <div class="profile-progress-card" data-series-id="<?= htmlspecialchars($series['id'], ENT_QUOTES, 'UTF-8') ?>">
            <div class="profile-progress-card-top">
              <span class="profile-progress-swatch" style="--swatch: <?= htmlspecialchars($series['color'], ENT_QUOTES, 'UTF-8') ?>"></span>
              <span class="profile-progress-card-name pixel-text"><?= htmlspecialchars($series['name']) ?></span>
            </div>
            <div class="profile-progress-card-value pixel-text"><?= (int)$series['current'] ?></div>
            <div class="profile-progress-card-meta pixel-text">попыток: <?= (int)$series['attempts'] ?></div>
          </div>
          <?php endforeach; ?>
        </div>
      </div>
      <?php else: ?>
      <div class="profile-progress-empty pixel-text">
        Пока нет очков для графика. Сыграй в любую игру и здесь появится пиксельный прогресс.
      </div>
      <?php endif; ?>
    </div>

    <!-- Последние игры. Только свой профиль: по датам и времени видно,
         когда человек сидел за компьютером, — чужим это знать незачем. -->
    <?php if ($isOwn && !empty($recentAttempts)): ?>
    <div class="content-block pf-line" style="--pf:var(--cyan);animation-delay:0.08s">
      <h2 class="block-title cyan">[ ПОСЛЕДНИЕ ИГРЫ ]</h2>
      <div class="profile-history">
        <?php foreach ($recentAttempts as $attempt): ?>
        <?php
            $hgid  = (string)($attempt['game_id'] ?? '');
            $hname = $gameLabels[$hgid] ?? $hgid;
            $hcol  = $gameColors[$hgid] ?? '#00e5ff';
            $hsc   = (int)($attempt['score'] ?? 0);
            $hdate = !empty($attempt['created_at']) ? date('d.m.Y  H:i', strtotime($attempt['created_at'])) : '—';

            // Коины берём из меты попытки, а не пересчитываем из очков:
            // у партий, сыгранных до появления валюты, их нет, и показывать
            // им придуманный заработок было бы враньём. Такие строки просто
            // остаются без колонки.
            $hmeta  = [];
            if (!empty($attempt['meta'])) {
                $decoded = json_decode((string)$attempt['meta'], true);
                if (is_array($decoded)) $hmeta = $decoded;
            }
            $hcoins = array_key_exists('coins', $hmeta) ? (int)$hmeta['coins'] : null;
        ?>
        <div class="profile-history-row">
          <span class="ph-dot" style="background:<?= $hcol ?>"></span>
          <span class="ph-game pixel-text" style="color:<?= $hcol ?>"><?= htmlspecialchars($hname) ?></span>
          <span class="ph-score pixel-text"><?= number_format($hsc, 0, '.', ' ') ?></span>
          <span class="ph-coins pixel-text">
            <?php if ($hcoins !== null && $hcoins > 0): ?>
              <img class="gc-coin gc-coin--sm" src="../img/pixel_coin.png" alt="пиксель коины"/>+<?= $hcoins ?>
            <?php endif; ?>
          </span>
          <span class="ph-date pixel-text"><?= $hdate ?></span>
        </div>
        <?php endforeach; ?>
      </div>
    </div>
    <?php endif; ?>

    <!-- О себе (только чтение если пусто, иначе показываем) -->
    <?php if (!empty($user['bio']) || !empty($user['favorite_lang'])): ?>
    <div class="content-block pf-line" style="animation-delay:0.1s">
      <h2 class="block-title">[ О СЕБЕ ]</h2>
      <?php if (!empty($user['bio'])): ?>
        <p class="block-text pixel-text profile-bio"><?= nl2br(htmlspecialchars($user['bio'])) ?></p>
      <?php endif; ?>
      <?php if (!empty($user['favorite_lang'])): ?>
        <div class="profile-tags" style="margin-top:12px;">
          <span class="profile-tag cyan"> <?= htmlspecialchars($user['favorite_lang']) ?></span>
          <?php if (!empty($user['favorite_game'])): ?>
          <span class="profile-tag yellow"> <?= htmlspecialchars($user['favorite_game']) ?></span>
          <?php endif; ?>
        </div>
      <?php endif; ?>
    </div>
    <?php endif; ?>

    <?php if ($isOwn): ?>
    <!-- Внешний вид: то, что куплено в магазине -->
    <div class="content-block pf-line profile-appearance" style="--pf:var(--yellow);animation-delay:0.15s">
      <h2 class="block-title yellow">[ ВНЕШНИЙ ВИД ]</h2>

      <div class="gc-wallet">
        <div>
          <div class="gc-wallet-coins">
            <img class="gc-coin gc-coin--lg" src="../img/pixel_coin.png" alt=""/>
            <span><?= (int)$wallet['coins'] ?></span>
          </div>
          <div class="gc-wallet-label"><?= GC_COIN_NAME ?></div>
        </div>
        <div class="gc-wallet-sub">
          <?= GC_COIN_RATE ?>% от очков за каждую партию<br>
          <a href="shop.php" style="color:#00e5ff">открыть магазин →</a>
        </div>
      </div>

      <?php if (count($ownedFrames) > 1 || count($ownedTitles) > 1): ?>
        <?php if (count($ownedFrames) > 1): ?>
        <div class="auth-field profile-carousel">
          <div class="profile-carousel-header">
            <h3 class="auth-label pixel-text" id="profileFramesLabel">// РАМКА</h3>
            <div class="profile-carousel-controls" hidden>
              <button type="button" class="profile-carousel-prev" aria-label="Предыдущие рамки" aria-controls="profileFrames"><span aria-hidden="true"></span></button>
              <span class="profile-carousel-range" aria-live="polite"></span>
              <button type="button" class="profile-carousel-next" aria-label="Следующие рамки" aria-controls="profileFrames"><span aria-hidden="true"></span></button>
            </div>
          </div>
          <div class="gc-shop-grid profile-carousel-track" id="profileFrames" role="region" aria-labelledby="profileFramesLabel" tabindex="0">
            <?php foreach ($ownedFrames as $f): $on = $equipped['frame'] === $f['id']; ?>
              <div class="gc-shop-card <?= $on ? 'gc-shop-card--on' : '' ?>" data-item="<?= htmlspecialchars($f['id']) ?>">
                <div class="gc-shop-preview">
                  <span class="gc-frame <?= htmlspecialchars((string)($f['css'] ?? '')) ?>">
                    <img src="../img/avatars/<?= htmlspecialchars($user['avatar_emoji']) ?>.png" alt=""/>
                  </span>
                </div>
                <div class="gc-shop-name"><?= htmlspecialchars($f['name']) ?></div>
                <button type="button" class="gc-shop-btn gc-shop-btn--equip" data-equip <?= $on ? 'disabled' : '' ?>>
                  <?= $on ? '[ НАДЕТО ]' : '[ НАДЕТЬ ]' ?>
                </button>
              </div>
            <?php endforeach; ?>
          </div>
        </div>
        <?php endif; ?>

        <?php if (count($ownedTitles) > 1): ?>
        <div class="auth-field profile-carousel">
          <div class="profile-carousel-header">
            <h3 class="auth-label pixel-text" id="profileTitlesLabel">// ТИТУЛ</h3>
            <div class="profile-carousel-controls" hidden>
              <button type="button" class="profile-carousel-prev" aria-label="Предыдущие титулы" aria-controls="profileTitles"><span aria-hidden="true"></span></button>
              <span class="profile-carousel-range" aria-live="polite"></span>
              <button type="button" class="profile-carousel-next" aria-label="Следующие титулы" aria-controls="profileTitles"><span aria-hidden="true"></span></button>
            </div>
          </div>
          <div class="gc-shop-grid profile-carousel-track" id="profileTitles" role="region" aria-labelledby="profileTitlesLabel" tabindex="0">
            <?php foreach ($ownedTitles as $t): $on = $equipped['title'] === $t['id']; ?>
              <div class="gc-shop-card <?= $on ? 'gc-shop-card--on' : '' ?>" data-item="<?= htmlspecialchars($t['id']) ?>">
                <div class="gc-shop-preview">
                  <?php if (($t['text'] ?? '') === ''): ?>
                    <span class="gc-shop-name" style="color:#5f7590">— пусто —</span>
                  <?php else: ?>
                    <span class="gc-title-tag"><?= htmlspecialchars($t['text']) ?></span>
                  <?php endif; ?>
                </div>
                <div class="gc-shop-name"><?= htmlspecialchars($t['name']) ?></div>
                <button type="button" class="gc-shop-btn gc-shop-btn--equip" data-equip <?= $on ? 'disabled' : '' ?>>
                  <?= $on ? '[ НАДЕТО ]' : '[ НАДЕТЬ ]' ?>
                </button>
              </div>
            <?php endforeach; ?>
          </div>
        </div>
        <?php endif; ?>
      <?php else: ?>
        <p class="gc-shop-note">
          Рамок и титулов пока нет. Загляни в <a href="shop.php" style="color:#00e5ff">магазин</a> —
          самая дешёвая рамка стоит 50 пиксель коинов, а приветственных как раз <?= GC_WELCOME_COINS ?>.
        </p>
      <?php endif; ?>

      <?php if (!empty($ownedSkins)): ?>
        <div class="auth-field profile-carousel">
          <div class="profile-carousel-header">
            <h3 class="auth-label pixel-text" id="profileSkinsLabel">// СКИНЫ ГЕКОНА (CODEQUEST)</h3>
            <div class="profile-carousel-controls" hidden>
              <button type="button" class="profile-carousel-prev" aria-label="Предыдущие скины" aria-controls="profileSkins"><span aria-hidden="true"></span></button>
              <span class="profile-carousel-range" aria-live="polite"></span>
              <button type="button" class="profile-carousel-next" aria-label="Следующие скины" aria-controls="profileSkins"><span aria-hidden="true"></span></button>
            </div>
          </div>
          <div class="gc-shop-grid profile-carousel-track" id="profileSkins" role="region" aria-labelledby="profileSkinsLabel" tabindex="0">
            <?php foreach ($ownedSkins as $skin): $on = $equipped['skin'] === $skin['id']; ?>
              <div class="gc-shop-card <?= $on ? 'gc-shop-card--on' : '' ?>" data-item="<?= htmlspecialchars($skin['id']) ?>">
                <div class="gc-shop-preview">
                  <?php $dir = (string)($skin['dir'] ?? ''); ?>
                  <?php if (in_array($dir, ['galaxy', 'sweater'], true)): ?>
                    <pixel-outfit-preview data-skin="<?= htmlspecialchars($dir) ?>"></pixel-outfit-preview>
                    <script type="module" src="../games/pixelgame/js/outfit-preview.js"></script>
                  <?php else: ?>
                    <img src="../games/pixelgame/assets/player/<?= $dir !== '' ? htmlspecialchars($dir) . '/' : '' ?>preview.png"
                         alt="" onerror="this.style.visibility='hidden'"/>
                  <?php endif; ?>
                </div>
                <div class="gc-shop-name"><?= htmlspecialchars($skin['name']) ?></div>
                <button type="button" class="gc-shop-btn gc-shop-btn--equip" data-equip <?= $on ? 'disabled' : '' ?>>
                  <?= $on ? '[ НАДЕТО ]' : '[ НАДЕТЬ ]' ?>
                </button>
              </div>
            <?php endforeach; ?>
          </div>
        </div>
      <?php endif; ?>
    </div>

    <!-- Редактирование профиля -->
    <div class="content-block pf-line" style="--pf:var(--accent);animation-delay:0.2s">
      <h2 class="block-title accent">[ РЕДАКТИРОВАТЬ ПРОФИЛЬ ]</h2>

      <form method="POST" class="auth-form profile-form">
        <input type="hidden" name="action" value="update"/>

        <div class="auth-field">
          <label class="auth-label pixel-text">// АВАТАР (выбери картинку)</label>
          <div class="avatar-picker" id="avatarPicker">
            <?php foreach ($avatars as $av): ?>
            <button
              type="button"
              class="avatar-opt <?= $user['avatar_emoji'] === $av ? 'selected' : '' ?>"
              data-emoji="<?= $av ?>"
            ><img src="../img/avatars/<?= $av ?>.png" alt="<?= $av ?>" class="avatar-img avatar-img--opt"/></button>
            <?php endforeach; ?>
          </div>
          <input type="hidden" name="avatar_emoji" id="avatarInput" value="<?= htmlspecialchars($user['avatar_emoji']) ?>"/>
          <p class="auth-hint pixel-text">
            Ещё аватары — в <a href="shop.php" style="color:#00e5ff">магазине</a>.
          </p>
        </div>

        <div class="auth-field">
          <label class="auth-label pixel-text" for="bio">// О СЕБЕ</label>
          <textarea
            class="auth-input auth-textarea"
            id="bio"
            name="bio"
            placeholder="Расскажи пару слов о себе..."
            maxlength="<?= GC_BIO_MAX_CHARS ?>"
            rows="4"
          ><?= htmlspecialchars($user['bio']) ?></textarea>
          <p class="auth-hint pixel-text"><span id="bioCount"><?= mb_strlen($user['bio']) ?></span>/<?= GC_BIO_MAX_CHARS ?> · не больше <?= GC_BIO_MAX_LINES ?> строк</p>
        </div>

        <div class="profile-form-row">
          <div class="auth-field">
            <label class="auth-label pixel-text" for="fav_lang">// ЛЮБИМЫЙ ЯЗЫК</label>
            <div class="auth-input-wrap">
              <select class="auth-input auth-select" id="fav_lang" name="favorite_lang">
                <?php foreach ($langs as $l): ?>
                <option value="<?= $l ?>" <?= $user['favorite_lang'] === $l ? 'selected' : '' ?>>
                  <?= $l ?: '— не выбрано —' ?>
                </option>
                <?php endforeach; ?>
              </select>
            </div>
          </div>

          <div class="auth-field">
            <label class="auth-label pixel-text" for="fav_game">// ЛЮБИМАЯ ИГРА</label>
            <div class="auth-input-wrap">
              <select class="auth-input auth-select" id="fav_game" name="favorite_game">
                <?php foreach ($games as $g): ?>
                <option value="<?= $g ?>" <?= $user['favorite_game'] === $g ? 'selected' : '' ?>>
                  <?= $g ?: '— не выбрано —' ?>
                </option>
                <?php endforeach; ?>
              </select>
            </div>
          </div>
        </div>

        <button type="submit" class="auth-submit pixel-text">[ СОХРАНИТЬ ИЗМЕНЕНИЯ ]</button>
      </form>
    </div>

    <div class="content-block" style="animation-delay:0.3s; border-color: rgba(255,77,109,0.3);">
      <h2 class="block-title pink">[ АККАУНТ ]</h2>
      <div class="profile-actions">
        <a href="../api/logout.php" class="auth-danger-btn pixel-text"
           onclick="return confirm('Выйти из аккаунта?')">
          [ ВЫЙТИ ]
        </a>
      </div>
    </div>
    <?php endif; /* $isOwn: внешний вид, редактирование, аккаунт */ ?>

    <?php if (!$isOwn): ?>
    <div class="content-block" style="animation-delay:0.3s">
      <div class="profile-actions">
        <a href="leaderboard.html" class="auth-submit pixel-text"
           style="display:inline-block;width:auto;padding:12px 18px;text-decoration:none">
          [ К ТАБЛИЦЕ ЛИДЕРОВ ]
        </a>
      </div>
    </div>
    <?php endif; ?>

    <?php endif; /* $notFound */ ?>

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
  <?php if ($isOwn): ?>
  <script src="<?= htmlspecialchars(asset_url('../js/profile-carousel.js', 'js/profile-carousel.js'), ENT_QUOTES, 'UTF-8') ?>"></script>
  <?php endif; ?>
  <script>
    // Надеть рамку, титул или скин. Покупка тут невозможна — только выбор
    // из уже своего, поэтому подтверждения не спрашиваем.
    document.querySelectorAll('.gc-shop-btn[data-equip]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const itemId = btn.closest('.gc-shop-card').dataset.item;
        btn.disabled = true;
        try {
          const res = await fetch('../api/shop.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ action: 'equip', item_id: itemId }),
          });
          const data = await res.json();
          if (!data.ok) { alert(data.error || 'Не получилось'); btn.disabled = false; return; }
          window.location.reload();
        } catch (e) {
          alert('Нет связи с сервером');
          btn.disabled = false;
        }
      });
    });

    // Пикер аватара
    document.querySelectorAll('.avatar-opt').forEach(btn => {
      btn.addEventListener('click', function() {
        document.querySelectorAll('.avatar-opt').forEach(b => b.classList.remove('selected'));
        this.classList.add('selected');
        const av = this.dataset.emoji;
        document.getElementById('avatarInput').value = av;
        // Обновляем hero аватар
        document.querySelector('.profile-hero-avatar .avatar-img--hero').src = '../img/avatars/' + av + '.png';
      });
    });

    // Счётчик символов bio.
    // На чужом профиле формы редактирования нет, и без этой проверки
    // скрипт падал бы здесь — а вместе с ним не рисовался бы график,
    // который идёт ниже по коду.
    const bioEl = document.getElementById('bio');
    const cntEl = document.getElementById('bioCount');
    if (bioEl && cntEl) {
      bioEl.addEventListener('input', () => { cntEl.textContent = bioEl.value.length; });
    }

    const progressRoot = document.querySelector('[data-profile-chart]');
    if (progressRoot) {
      const chartData = JSON.parse(progressRoot.dataset.profileChart);
      const svg = progressRoot.querySelector('.profile-progress-svg');
      const tooltip = progressRoot.querySelector('.profile-progress-tooltip');
      const toggleButtons = Array.from(progressRoot.querySelectorAll('[data-chart-mode]'));

      const NS = 'http://www.w3.org/2000/svg';
      const width = 760;
      const height = 320;
      const pad = { top: 18, right: 18, bottom: 34, left: 58 };
      const innerWidth = width - pad.left - pad.right;
      const innerHeight = height - pad.top - pad.bottom;

      const niceMax = (value) => {
        if (value <= 10) return 10;
        const power = 10 ** Math.floor(Math.log10(value));
        return Math.ceil((value / power) * 4) * power / 4;
      };

      const make = (name, attrs = {}) => {
        const el = document.createElementNS(NS, name);
        Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, String(value)));
        return el;
      };

      const seriesByMode = {
        total: chartData.series.filter(series => series.id === 'total'),
        games: chartData.series.filter(series => series.id !== 'total')
      };
      let currentMode = 'total';

      const setActiveModeUi = (mode) => {
        progressRoot.dataset.chartMode = mode;
        toggleButtons.forEach(btn => btn.classList.toggle('is-active', btn.dataset.chartMode === mode));
        const visibleIds = new Set(seriesByMode[mode].map(series => series.id));
        progressRoot.querySelectorAll('.profile-progress-legend-item, .profile-progress-card').forEach(el => {
          el.classList.toggle('is-dimmed', !visibleIds.has(el.dataset.seriesId));
        });
      };

      const hideTooltip = () => {
        tooltip.hidden = true;
      };

      const showTooltip = (event, series, point) => {
        tooltip.hidden = false;
        tooltip.innerHTML = `<strong>${series.name}</strong><span>Попытка ${point.x}</span><span>${point.y.toLocaleString('ru-RU')} очков</span>`;
        const stageRect = progressRoot.querySelector('.profile-progress-stage').getBoundingClientRect();
        const tooltipRect = tooltip.getBoundingClientRect();
        let left = event.clientX - stageRect.left + 14;
        let top = event.clientY - stageRect.top - tooltipRect.height - 14;
        if (left + tooltipRect.width > stageRect.width - 8) left = stageRect.width - tooltipRect.width - 8;
        if (top < 8) top = event.clientY - stageRect.top + 18;
        tooltip.style.left = `${left}px`;
        tooltip.style.top = `${top}px`;
      };

      const renderChart = (mode) => {
        currentMode = mode;
        setActiveModeUi(mode);
        hideTooltip();
        svg.innerHTML = '';

        const visibleSeries = seriesByMode[mode];
        if (!visibleSeries.length) return;

        const allPoints = visibleSeries.flatMap(series => series.points);
        const maxX = Math.max(...allPoints.map(point => point.x), 1);
        const maxYRaw = Math.max(...allPoints.map(point => point.y), 10);
        const maxY = niceMax(maxYRaw);

        const xFor = (x) => pad.left + ((x - 1) / Math.max(1, maxX - 1)) * innerWidth;
        const yFor = (y) => pad.top + innerHeight - (y / maxY) * innerHeight;

        svg.appendChild(make('rect', {
          x: pad.left,
          y: pad.top,
          width: innerWidth,
          height: innerHeight,
          class: 'profile-progress-frame'
        }));

        for (let i = 0; i <= 4; i++) {
          const value = (maxY / 4) * i;
          const y = yFor(value);
          svg.appendChild(make('line', {
            x1: pad.left,
            y1: y,
            x2: pad.left + innerWidth,
            y2: y,
            class: 'profile-progress-grid'
          }));

          const label = make('text', {
            x: pad.left - 10,
            y: y + 4,
            'text-anchor': 'end',
            class: 'profile-progress-label'
          });
          label.textContent = Math.round(value).toLocaleString('ru-RU');
          svg.appendChild(label);
        }

        const verticalSteps = Math.min(6, Math.max(1, maxX - 1));
        for (let i = 0; i <= verticalSteps; i++) {
          const x = pad.left + (innerWidth / Math.max(1, verticalSteps)) * i;
          svg.appendChild(make('line', {
            x1: x,
            y1: pad.top,
            x2: x,
            y2: pad.top + innerHeight,
            class: 'profile-progress-grid profile-progress-grid--v'
          }));
        }

        visibleSeries.forEach(series => {
          const points = series.points.map(point => `${xFor(point.x)},${yFor(point.y)}`).join(' ');
          svg.appendChild(make('polyline', {
            points,
            fill: 'none',
            stroke: series.color,
            'stroke-width': series.id === 'total' ? 5 : 3,
            'stroke-linecap': 'square',
            'stroke-linejoin': 'miter',
            class: 'profile-progress-line'
          }));

          series.points.forEach((point, pointIndex) => {
            const size = pointIndex === series.points.length - 1 ? 8 : 5;
            svg.appendChild(make('rect', {
              x: xFor(point.x) - size / 2,
              y: yFor(point.y) - size / 2,
              width: size,
              height: size,
              fill: series.color,
              class: 'profile-progress-point'
            }));

            const hoverTarget = make('circle', {
              cx: xFor(point.x),
              cy: yFor(point.y),
              r: 10,
              class: 'profile-progress-hit'
            });
            hoverTarget.addEventListener('mouseenter', (event) => showTooltip(event, series, point));
            hoverTarget.addEventListener('mousemove', (event) => showTooltip(event, series, point));
            hoverTarget.addEventListener('mouseleave', hideTooltip);
            svg.appendChild(hoverTarget);
          });
        });
      };

      toggleButtons.forEach(btn => {
        btn.addEventListener('click', () => renderChart(btn.dataset.chartMode));
      });

      progressRoot.querySelector('.profile-progress-stage').addEventListener('mouseleave', hideTooltip);
      renderChart(currentMode);
    }
  </script>
</body>
</html>
