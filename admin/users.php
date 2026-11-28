<?php
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/csrf.php';
require_once dirname(__DIR__) . '/includes/shop.php';
requireAdmin();

$msg = ''; $msgType = '';

// Игры, очки которых можно править: те же, что в таблицах лидеров.
$scoreGames = [
    'sorter'      => 'Сортировщик',
    'network'     => 'Сетевой маршрут',
    'millionaire' => 'Миллионер',
    'pixelgame'   => 'CodeQuest',
    'glitch'      => 'Глюк-атака',
];

/** Очки игрока в одной игре: сумма его записей в scores, как у таблицы лидеров. */
function gc_admin_game_points(int $uid, string $game): int {
    $rows = gamecode_pg_query_all(
        'SELECT COALESCE(SUM(score), 0) AS total FROM scores WHERE user_id = $1 AND game_id = $2',
        [$uid, $game]
    );
    return (int)($rows[0]['total'] ?? 0);
}

// Удаление пользователя
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    admin_csrf_check();
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['action'])) {
    if ($_POST['action'] === 'delete' && !empty($_POST['user_id'])) {
        // Удаляем одну строку по id. Раньше таблица пользователей
        // перезаписывалась целиком — см. комментарий в includes/db.php.
        $uid  = (int)$_POST['user_id'];
        $user = findUserById($uid);
        $nick = $user['nickname'] ?? '';
        if ($user && deleteUser($uid)) {
            cache_invalidate_user($uid, $nick);
            cache_invalidate_leaderboards_all();
            writeLog('Удалён пользователь', $nick);
            $msg = "Пользователь «{$nick}» удалён."; $msgType = 'success';
        } else {
            $msg = 'Не удалось удалить пользователя.'; $msgType = 'error';
        }
    }
    // Выдача и списание пиксель коинов.
    //
    // gc_shop_admin_adjust() делает атомарный UPDATE и не пускает в минус.
    if ($_POST['action'] === 'coins' && !empty($_POST['user_id'])) {
        $uid  = (int)$_POST['user_id'];
        $sign = ($_POST['sign'] ?? '') === 'minus' ? -1 : 1;

        // Из формы приходит только модуль: знак задаёт нажатая кнопка.
        $amount = (int)($_POST['amount'] ?? 0);
        if ($amount < 0) $amount = 0;
        if ($amount > 1000000) $amount = 1000000;

        $user = findUserById($uid);
        $nick = $user['nickname'] ?? ('#' . $uid);

        if ($amount === 0) {
            $msg = 'Укажите количество больше нуля.'; $msgType = 'error';
        } elseif (!gc_shop_ready()) {
            $msg = 'Магазин не подключён: не применена миграция 002-shop.sql.'; $msgType = 'error';
        } else {
            $before = gc_shop_coins($uid);
            $left   = gc_shop_admin_adjust($uid, $sign * $amount);
            if ($left === null) {
                $msg = 'Не удалось изменить баланс.'; $msgType = 'error';
            } else {
                // Сообщаем то, что произошло на самом деле, а не то, что
                // было в поле: при списании больше баланса он упирается
                // в ноль, и «списано 999999» было бы неправдой.
                $realDelta = abs($left - $before);
                $word = $sign > 0 ? 'начислено' : 'списано';
                writeLog("Пиксель коины: {$word} {$realDelta}", $nick);
                cache_invalidate_user($uid, $nick);
                $msg = "«{$nick}»: {$word} {$realDelta}. Баланс: {$left}."; $msgType = 'success';
            }
        }
    }
    // Начисление и списание очков.
    //
    // Очки игрока — это сумма его записей в scores по игре: так считают
    // таблицы лидеров, ранги в профиле и users.best_score. Поэтому старые
    // партии не трогаем, а добавляем запись-поправку с meta.admin = true:
    // история партий остаётся честной, любую правку видно в базе и её
    // можно отменить обратной. В профиле поправки не считаются партиями
    // (см. pages/profile.php). Ниже нуля очки в игре не уходят.
    if ($_POST['action'] === 'points' && !empty($_POST['user_id'])) {
        $uid    = (int)$_POST['user_id'];
        $game   = (string)($_POST['game'] ?? '');
        $sign   = ($_POST['sign'] ?? '') === 'minus' ? -1 : 1;
        $amount = (int)($_POST['amount'] ?? 0);
        if ($amount < 0) $amount = 0;
        if ($amount > 1000000) $amount = 1000000;

        $user = findUserById($uid);
        $nick = $user['nickname'] ?? ('#' . $uid);
        $label = $scoreGames[$game] ?? $game;

        if (!$user) {
            $msg = 'Пользователь не найден.'; $msgType = 'error';
        } elseif (!isset($scoreGames[$game])) {
            $msg = 'Выберите игру.'; $msgType = 'error';
        } elseif ($amount === 0) {
            $msg = 'Укажите количество больше нуля.'; $msgType = 'error';
        } else {
            $before = gc_admin_game_points($uid, $game);
            $delta  = $sign * $amount;
            if ($before + $delta < 0) $delta = -$before;

            if ($delta === 0) {
                $msg = "У «{$nick}» в игре «{$label}» и так 0 очков."; $msgType = 'error';
            } else {
                addScore($uid, $game, $delta, ['admin' => true]);
                $after = gc_admin_game_points($uid, $game);

                // best_score у пользователя — сумма всех очков, как в api/score.php
                gamecode_user_sync_best_score($uid);

                cache_invalidate_leaderboard($game);
                cache_invalidate_user($uid, $nick);

                // Как и с коинами, сообщаем то, что произошло на самом деле:
                // при списании больше, чем есть, очки упираются в ноль.
                $word = $delta > 0 ? 'начислено' : 'списано';
                $real = abs($delta);
                writeLog("Очки ({$label}): {$word} {$real}", $nick);
                $msg = "«{$nick}», {$label}: {$word} {$real}. Очков в игре: {$after}."; $msgType = 'success';
            }
        }
    }
    if ($_POST['action'] === 'ban' && !empty($_POST['user_id'])) {
        // Меняем флаг у одной строки, остальных пользователей не трогаем.
        $uid  = (int)$_POST['user_id'];
        $user = findUserById($uid);
        if ($user && updateUser($uid, ['banned' => empty($user['banned'])])) {
            $nick   = $user['nickname'];
            $status = empty($user['banned']) ? 'заблокирован' : 'разблокирован';
            cache_invalidate_user($uid, $nick);
            writeLog("Пользователь {$status}", $nick);
            $msg = "Пользователь «{$nick}» {$status}."; $msgType = 'success';
        } else {
            $msg = 'Не удалось изменить блокировку.'; $msgType = 'error';
        }
    }
}

$users  = readUsersAdmin();

// Балансы и надетые титулы одним запросом, а не по разу на строку таблицы.
$coinsById = [];
$equippedTitleById = [];
if (gc_shop_ready()) {
    $rows = gamecode_pg_query_all('SELECT id, coins, equipped_title FROM users');
    foreach ((is_array($rows) ? $rows : []) as $row) {
        $coinsById[(int)$row['id']] = (int)$row['coins'];
        $equippedTitleById[(int)$row['id']] = (string)($row['equipped_title'] ?? '');
    }
}

// Титулы для фильтра: только платные — бесплатные есть у всех, по ним
// фильтровать нечего. Снятые с продажи тоже берём: у кого-то они куплены.
$filterTitles = [];
if (gc_shop_ready()) {
    foreach (gc_shop_by_kind('title') as $t) {
        if (gc_shop_is_free($t)) continue;
        $filterTitles[$t['id']] = $t;
    }
}
$titleFilter = (string)($_GET['title'] ?? '');
if (!isset($filterTitles[$titleFilter])) $titleFilter = '';
$titleWornOnly = $titleFilter !== '' && !empty($_GET['worn']);

// Очки одним запросом: сумма по каждой игре, как в таблицах лидеров.
$pointsById = [];
$pointRows = gamecode_pg_query_all(
    'SELECT user_id, game_id, SUM(score) AS total FROM scores
     WHERE user_id IS NOT NULL GROUP BY user_id, game_id'
);
foreach ((is_array($pointRows) ? $pointRows : []) as $row) {
    $uid = (int)$row['user_id'];
    $pointsById[$uid]['games'][(string)$row['game_id']] = (int)$row['total'];
    $pointsById[$uid]['total'] = ($pointsById[$uid]['total'] ?? 0) + (int)$row['total'];
}

$search = trim($_GET['q'] ?? '');
if ($search) {
    $users = array_filter($users, fn($u) => stripos($u['nickname'], $search) !== false);
}
$users = array_reverse($users);

// Фильтр по титулу: владельцы титула (или только те, кто его носит),
// от большего числа очков к меньшему.
if ($titleFilter !== '') {
    $ownerIds = [];
    $ownRows = gamecode_pg_query_all(
        'SELECT user_id FROM shop_purchases WHERE item_id = $1',
        [$titleFilter]
    );
    foreach ((is_array($ownRows) ? $ownRows : []) as $row) {
        $ownerIds[(int)$row['user_id']] = true;
    }
    $users = array_filter($users, function ($u) use ($ownerIds, $equippedTitleById, $titleFilter, $titleWornOnly) {
        $uid  = (int)$u['id'];
        $worn = ($equippedTitleById[$uid] ?? '') === $titleFilter;
        // Надетый считаем и купленным: вдруг титул выдали в обход магазина
        return $titleWornOnly ? $worn : ($worn || isset($ownerIds[$uid]));
    });
    usort($users, function ($a, $b) use ($pointsById) {
        $pa = (int)($pointsById[(int)$a['id']]['total'] ?? 0);
        $pb = (int)($pointsById[(int)$b['id']]['total'] ?? 0);
        return $pb <=> $pa ?: (int)$a['id'] <=> (int)$b['id'];
    });
}
$isFiltered = $search !== '' || $titleFilter !== '';
?>
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Пользователи — Admin</title>
  <link rel="stylesheet" href="../css/fonts.css"/>
  <link rel="stylesheet" href="<?= htmlspecialchars(asset_url('admin.css', 'admin/admin.css'), ENT_QUOTES, 'UTF-8') ?>"/>
</head>
<body>
<?php include __DIR__ . '/sidebar.php'; ?>
<div class="adm-main adm-main--wide">
  <div class="adm-topbar">
    <h1 class="adm-page-title pixel">// ПОЛЬЗОВАТЕЛИ</h1>
    <a href="logout.php" class="adm-btn-danger pixel">[ ВЫЙТИ ]</a>
  </div>

  <?php if ($msg): ?>
  <div class="adm-alert adm-alert-<?= $msgType ?> pixel"><?= htmlspecialchars($msg) ?></div>
  <?php endif; ?>

  <!-- Поиск -->
  <form method="GET" class="adm-search-form">
    <div class="adm-input-wrap" style="max-width:360px">
      <span class="adm-ico">🔍</span>
      <input class="adm-input" type="text" name="q" placeholder="Поиск по нику..." value="<?= htmlspecialchars($search) ?>"/>
    </div>
    <?php if ($filterTitles): ?>
    <div class="adm-input-wrap" style="max-width:300px" title="Владельцы титула, по убыванию очков">
      <span class="adm-ico">🏷</span>
      <select class="adm-input" name="title" onchange="this.form.submit()">
        <option value="">Все титулы</option>
        <?php foreach ($filterTitles as $tid => $t): ?>
        <option value="<?= htmlspecialchars($tid) ?>"<?= $tid === $titleFilter ? ' selected' : '' ?>><?= htmlspecialchars($t['name']) ?><?= !empty($t['hidden']) ? ' (снят с продажи)' : '' ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <label class="adm-toggle-label pixel" title="Только те, у кого титул надет сейчас">
      <input type="checkbox" name="worn" value="1"<?= $titleWornOnly ? ' checked' : '' ?> onchange="this.form.submit()"/>
      <span class="adm-checkbox-custom"></span>ТОЛЬКО НАДЕТ
    </label>
    <?php endif; ?>
    <button type="submit" class="adm-btn pixel">[ НАЙТИ ]</button>
    <?php if ($isFiltered): ?>
    <a href="users.php" class="adm-btn pixel">[ СБРОС ]</a>
    <?php endif; ?>
  </form>

  <div class="adm-panel adm-panel--scroll">
    <div class="adm-panel-header">
      <span class="pixel">👥 ВСЕГО: <?= count($users) ?><?php if ($titleFilter !== ''): ?> · ТИТУЛ «<?= htmlspecialchars($filterTitles[$titleFilter]['name']) ?>»<?= $titleWornOnly ? ' (НАДЕТ)' : '' ?> · ПО ОЧКАМ ↓<?php endif; ?></span>
    </div>
    <table class="adm-table adm-table-full">
      <thead>
        <tr>
          <th>ID</th>
          <th>Аватар</th>
          <th>Никнейм</th>
          <th>Биография</th>
          <th>Язык</th>
          <th>Титул</th>
          <th>Пиксель коины</th>
          <th>Очки</th>
          <th>Регистрация</th>
          <th>Статус</th>
          <th>Действия</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($users as $u): ?>
        <tr class="<?= !empty($u['banned']) ? 'row-banned' : '' ?>">
          <td class="pixel dim"><?= (int)$u['id'] ?></td>
          <td>
            <img src="../img/avatars/<?= htmlspecialchars(adminAvatarFileKey($u)) ?>.png" alt="" class="adm-user-avatar" width="36" height="36" loading="lazy"/>
          </td>
          <td class="pixel"><?= htmlspecialchars($u['nickname']) ?></td>
          <td class="dim"><?= htmlspecialchars(mb_substr($u['bio'] ?? '', 0, 40)) ?><?= mb_strlen($u['bio'] ?? '') > 40 ? '...' : '' ?></td>
          <td class="pixel dim"><?= htmlspecialchars($u['favorite_lang'] ?? '—') ?></td>
          <?php
            $eqTitleId = $equippedTitleById[(int)$u['id']] ?? '';
            $eqTitle   = $eqTitleId !== '' ? gc_shop_item($eqTitleId) : null;
            $eqTitleName = ($eqTitle && $eqTitle['kind'] === 'title' && !gc_shop_is_free($eqTitle)) ? $eqTitle['name'] : '';
          ?>
          <td class="pixel <?= $eqTitleName === '' ? 'dim' : '' ?> adm-nowrap"><?= $eqTitleName !== '' ? htmlspecialchars($eqTitleName) : '—' ?></td>
          <td>
            <?php if (!gc_shop_ready()): ?>
              <span class="pixel dim">—</span>
            <?php else: ?>
              <div class="adm-coins">
                <span class="adm-coins-val pixel">
                  <img src="../img/pixel_coin.png" alt="" class="adm-coin-img"/><?= (int)($coinsById[(int)$u['id']] ?? 0) ?>
                </span>
                <form method="POST" class="adm-coins-form">
              <?= admin_csrf_field() ?>
                  <input type="hidden" name="action" value="coins"/>
                  <input type="hidden" name="user_id" value="<?= (int)$u['id'] ?>"/>
                  <input class="adm-coins-input pixel" type="number" name="amount"
                         min="1" max="1000000" step="1" placeholder="0" required/>
                  <button type="submit" name="sign" value="plus"
                          class="adm-btn-sm adm-btn-coin-plus pixel" title="Начислить">+</button>
                  <button type="submit" name="sign" value="minus"
                          class="adm-btn-sm adm-btn-coin-minus pixel" title="Списать">&minus;</button>
                </form>
              </div>
            <?php endif; ?>
          </td>
          <td>
            <?php
              $pts = $pointsById[(int)$u['id']] ?? ['total' => 0, 'games' => []];
              // По умолчанию в списке — игра, где у игрока больше всего очков
              $ptsGames = $pts['games'] ?? [];
              $ptsTop = $ptsGames ? array_search(max($ptsGames), $ptsGames, true) : '';
              $ptsTitle = [];
              foreach ($scoreGames as $gid => $glabel) {
                  $ptsTitle[] = $glabel . ': ' . number_format((int)($pts['games'][$gid] ?? 0), 0, '.', ' ');
              }
            ?>
            <div class="adm-coins">
              <span class="adm-coins-val adm-points-val pixel" title="<?= htmlspecialchars(implode("\n", $ptsTitle), ENT_QUOTES, 'UTF-8') ?>">
                ★ <?= number_format((int)($pts['total'] ?? 0), 0, '.', ' ') ?>
              </span>
              <form method="POST" class="adm-coins-form">
                <?= admin_csrf_field() ?>
                <input type="hidden" name="action" value="points"/>
                <input type="hidden" name="user_id" value="<?= (int)$u['id'] ?>"/>
                <select class="adm-points-game pixel" name="game" required title="Игра">
                  <?php foreach ($scoreGames as $gid => $glabel): ?>
                  <option value="<?= htmlspecialchars($gid) ?>"<?= $gid === $ptsTop ? ' selected' : '' ?>><?= htmlspecialchars($glabel) ?> (<?= number_format((int)($pts['games'][$gid] ?? 0), 0, '.', ' ') ?>)</option>
                  <?php endforeach; ?>
                </select>
                <input class="adm-coins-input pixel" type="number" name="amount"
                       min="1" max="1000000" step="1" placeholder="0" required/>
                <button type="submit" name="sign" value="plus"
                        class="adm-btn-sm adm-btn-coin-plus pixel" title="Начислить очки">+</button>
                <button type="submit" name="sign" value="minus"
                        class="adm-btn-sm adm-btn-coin-minus pixel" title="Списать очки">&minus;</button>
              </form>
            </div>
          </td>
          <td class="pixel dim adm-nowrap"><?= htmlspecialchars(substr($u['created_at'], 0, 10)) ?></td>
          <td>
            <?php if (!empty($u['banned'])): ?>
            <span class="adm-badge banned pixel">БАН</span>
            <?php else: ?>
            <span class="adm-badge active pixel">OK</span>
            <?php endif; ?>
          </td>
          <td class="adm-actions">
            <form method="POST" style="display:inline">
              <?= admin_csrf_field() ?>
              <input type="hidden" name="action" value="ban"/>
              <input type="hidden" name="user_id" value="<?= (int)$u['id'] ?>"/>
              <button type="submit" class="adm-btn-sm adm-btn-warn pixel"
                title="<?= !empty($u['banned']) ? 'Разблокировать' : 'Заблокировать' ?>">
                <?= !empty($u['banned']) ? '🔓' : '🔒' ?>
              </button>
            </form>
            <form method="POST" style="display:inline"
                  onsubmit="return confirm('Удалить «<?= htmlspecialchars($u['nickname'], ENT_QUOTES) ?>»? Это действие нельзя отменить.')">
              <?= admin_csrf_field() ?>
              <input type="hidden" name="action" value="delete"/>
              <input type="hidden" name="user_id" value="<?= (int)$u['id'] ?>"/>
              <button type="submit" class="adm-btn-sm adm-btn-danger pixel">🗑</button>
            </form>
          </td>
        </tr>
        <?php endforeach; ?>
        <?php if (empty($users)): ?>
        <tr><td colspan="11" class="pixel dim" style="text-align:center;padding:24px">Нет пользователей</td></tr>
        <?php endif; ?>
      </tbody>
    </table>
  </div>
</div>
</body>
</html>
