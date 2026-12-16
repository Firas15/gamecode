<?php
/**
 * ============================================================
 *  СЕРИЯ — сколько дней подряд игрок сыграл хотя бы одну партию
 * ============================================================
 *
 *  День засчитывается первой сохранённой партией в любой игре,
 *  с любым счётом (и с нулём тоже). Сутки — московские.
 *  Поправки очков из админки партиями не считаются: они идут
 *  мимо api/score.php и сюда не попадают.
 *
 *  Состояния, которые видит игрок:
 *    active  — сегодня уже играл: огонёк цветной;
 *    pending — последний раз играл вчера (или пропуск закроет
 *              заморозка): огонёк серый, серию ещё можно спасти;
 *    lost    — пропущен день, заморозок не хватило: серия 0;
 *    none    — ещё ни одной партии.
 *
 *  Сброс нигде не «выполняется»: серия хранит только последний
 *  день с партией, а сгорела она или нет, видно по календарю.
 *  Поэтому не нужен ни cron, ни ночной пересчёт.
 *
 *  Награда: GC_STREAK_REWARD_COINS пиксель коинов на 7-й день,
 *  дальше каждые 10 дней — на 17-й, 27-й, 37-й…
 *
 *  Заморозка — расходник из магазина. Пропущенный день она
 *  закрывает автоматически, в момент следующей партии: сколько
 *  дней пропущено, столько заморозок и уходит. Если не хватает —
 *  серия начинается заново, а заморозки остаются в запасе.
 * ============================================================
 */

require_once __DIR__ . '/db.php';

const GC_STREAK_TZ               = 'Europe/Moscow';
const GC_STREAK_FIRST_REWARD_DAY = 7;
const GC_STREAK_REWARD_EVERY     = 10;
const GC_STREAK_REWARD_COINS     = 300;
const GC_STREAK_FREEZE_PRICE     = 1500;
const GC_STREAK_FREEZE_MAX       = 2;

/** Пиксельный огонёк 7×9: o — край, i — середина, c — сердцевина. */
const GC_STREAK_FLAME = [
    '...o...',
    '..oo...',
    '..ooo.o',
    '.oooooo',
    '.ooiioo',
    'ooiiioo',
    'ooicioo',
    'oicccio',
    '.oiiio.',
];

/** Снежинка 7×7 — значок заморозки. */
const GC_STREAK_SNOW = [
    '...o...',
    '.o.o.o.',
    '..oio..',
    'ooicioo',
    '..oio..',
    '.o.o.o.',
    '...o...',
];

/** Миграция 009-streak.sql прогнана — иначе серия молча выключена. */
function gc_streak_ready(): bool {
    static $ready = null;
    if ($ready === null) {
        $cols  = gamecode_pg_table_columns('users');
        $ready = in_array('streak_last_day', $cols, true)
              && in_array('streak_freezes', $cols, true)
              && in_array('streak_frozen_days', $cols, true);
    }
    return $ready;
}

function gc_streak_today(): string {
    return (new DateTimeImmutable('now', new DateTimeZone(GC_STREAK_TZ)))->format('Y-m-d');
}

/** Сколько дней от $from до $to (Y-m-d). */
function gc_streak_diff(string $from, string $to): int {
    $tz = new DateTimeZone(GC_STREAK_TZ);
    $a  = new DateTimeImmutable($from, $tz);
    $b  = new DateTimeImmutable($to, $tz);
    return (int)$a->diff($b)->format('%r%a');
}

function gc_streak_shift(string $day, int $days): string {
    return (new DateTimeImmutable($day, new DateTimeZone(GC_STREAK_TZ)))
        ->modify(($days >= 0 ? '+' : '') . $days . ' day')->format('Y-m-d');
}

/** На этот день серии положена награда: 7, 17, 27, … */
function gc_streak_is_reward_day(int $n): bool {
    return $n >= GC_STREAK_FIRST_REWARD_DAY
        && ($n - GC_STREAK_FIRST_REWARD_DAY) % GC_STREAK_REWARD_EVERY === 0;
}

/** Ближайший день с наградой, строго после $n. */
function gc_streak_next_reward_day(int $n): int {
    if ($n < GC_STREAK_FIRST_REWARD_DAY) return GC_STREAK_FIRST_REWARD_DAY;
    $steps = intdiv($n - GC_STREAK_FIRST_REWARD_DAY, GC_STREAK_REWARD_EVERY) + 1;
    return GC_STREAK_FIRST_REWARD_DAY + $steps * GC_STREAK_REWARD_EVERY;
}

/** Цвет огонька растёт вместе с серией. */
function gc_streak_tier(int $n): string {
    if ($n >= 100) return 'green';
    if ($n >= 30)  return 'purple';
    if ($n >= 7)   return 'cyan';
    return 'orange';
}

/** Сырые поля серии из users. null — игрока нет или серия не подключена. */
function gc_streak_row(int $userId): ?array {
    if ($userId <= 0 || !gc_streak_ready()) return null;
    $rows = gamecode_pg_query_all(
        'SELECT streak_current, streak_best, streak_last_day, streak_freezes, streak_frozen_days
           FROM users WHERE id = $1',
        [$userId]
    );
    return (is_array($rows) && !empty($rows)) ? $rows[0] : null;
}

/**
 * Что показывать: состояние, число на огоньке, сколько до награды.
 * Считается по календарю на момент запроса.
 */
function gc_streak_state(?array $row, ?string $today = null): array {
    $today   = $today ?? gc_streak_today();
    $cur     = (int)($row['streak_current'] ?? 0);
    $best    = (int)($row['streak_best'] ?? 0);
    $freezes = (int)($row['streak_freezes'] ?? 0);
    $last    = (string)($row['streak_last_day'] ?? '');

    $state  = 'none';
    $rescue = 0;   // сколько заморозок уйдёт, если сыграть сегодня
    if ($last !== '' && $cur > 0) {
        $missed = gc_streak_diff($last, $today) - 1;   // целых дней без партии
        if ($missed < 0) {
            $state = 'active';
        } elseif ($missed <= $freezes) {
            $state  = 'pending';
            $rescue = $missed;
        } else {
            $state = 'lost';
        }
    }
    $shown = in_array($state, ['active', 'pending'], true) ? $cur : 0;
    $next  = gc_streak_next_reward_day($shown);

    return [
        'state'          => $state,
        'current'        => $shown,
        'best'           => max($best, $shown),
        'freezes'        => $freezes,
        'freeze_max'     => GC_STREAK_FREEZE_MAX,
        'rescue'         => $rescue,
        'tier'           => gc_streak_tier(max(1, $shown)),
        'look'           => $state === 'active' ? gc_streak_tier($shown) : ($state === 'pending' ? 'gray' : 'ash'),
        'next_reward_day'=> $next,
        'days_to_reward' => $next - $shown,
        'reward_coins'   => GC_STREAK_REWARD_COINS,
        'last_day'       => $last !== '' ? $last : null,
        'today'          => $today,
    ];
}

/**
 * Партия сохранена — засчитываем день.
 *
 * Один UPDATE: условие «последний день ещё не сегодня» в WHERE, поэтому
 * две партии, сохранённые в одну секунду, день дважды не засчитают —
 * вторая увидит уже обновлённую строку и ничего не изменит.
 *
 * Возвращает ['counted' => bool, 'streak' => int, 'reward' => int, 'freezes_used' => int].
 */
function gc_streak_on_game(int $userId): array {
    $out = ['counted' => false, 'streak' => 0, 'reward' => 0, 'freezes_used' => 0];
    if ($userId <= 0 || !gc_streak_ready()) return $out;

    $today = gc_streak_today();
    $rows = gamecode_pg_query_all(
        'UPDATE users u
            SET streak_current  = n.cur,
                streak_best     = GREATEST(u.streak_best, n.cur),
                streak_freezes  = u.streak_freezes - n.used,
                streak_last_day = $2::date
           FROM (
                SELECT id, streak_last_day AS prev_day,
                       CASE WHEN streak_last_day >= $2::date - 1 - streak_freezes
                            THEN streak_current + 1 ELSE 1 END AS cur,
                       CASE WHEN streak_last_day <  $2::date - 1
                             AND streak_last_day >= $2::date - 1 - streak_freezes
                            THEN ($2::date - 1 - streak_last_day) ELSE 0 END AS used
                  FROM users WHERE id = $1
           ) n
          WHERE u.id = n.id
            AND u.streak_last_day IS DISTINCT FROM $2::date
        RETURNING u.streak_current AS cur, n.used AS used, n.prev_day AS prev_day',
        [$userId, $today]
    );
    if (!is_array($rows) || empty($rows)) return $out;

    $cur  = (int)$rows[0]['cur'];
    $used = (int)$rows[0]['used'];
    $out['counted'] = true;
    $out['streak']  = $cur;
    $out['freezes_used'] = $used;

    // Пропущенные дни, которые закрыла заморозка: в календаре на их месте лёд.
    if ($used > 0 && !empty($rows[0]['prev_day'])) {
        $row  = gc_streak_row($userId);
        $list = gc_streak_frozen_days($row);
        for ($i = 1; $i <= $used; $i++) {
            $list[] = gc_streak_shift((string)$rows[0]['prev_day'], $i);
        }
        $list = array_slice(array_values(array_unique($list)), -14);
        gamecode_pg_exec('UPDATE users SET streak_frozen_days = $2 WHERE id = $1', [$userId, implode(',', $list)]);
    }

    // Награда. День засчитывается один раз, значит и награда одна.
    if (gc_streak_is_reward_day($cur) && function_exists('gc_shop_ready') && gc_shop_ready()) {
        $res = gamecode_pg_exec(
            'UPDATE users SET coins = coins + $2, coins_earned = coins_earned + $2, updated_at = NOW() WHERE id = $1',
            [$userId, GC_STREAK_REWARD_COINS]
        );
        if ($res !== false) $out['reward'] = GC_STREAK_REWARD_COINS;
    }

    // Показать игроку, когда он вернётся на сайт: игры — статические
    // страницы, сами они об этом не расскажут. Забирает check-auth.php.
    if (session_status() === PHP_SESSION_ACTIVE) {
        $_SESSION['gc_streak_flash'] = [
            'streak'       => $cur,
            'reward'       => $out['reward'],
            'freezes_used' => $used,
        ];
    }
    return $out;
}

/** Забрать сообщение о засчитанном дне (один раз). */
function gc_streak_flash_take(): ?array {
    if (session_status() !== PHP_SESSION_ACTIVE || empty($_SESSION['gc_streak_flash'])) return null;
    $f = $_SESSION['gc_streak_flash'];
    unset($_SESSION['gc_streak_flash']);
    return is_array($f) ? $f : null;
}

function gc_streak_freeze_stock_label(int $amount): string {
    $base = min($amount, GC_STREAK_FREEZE_MAX);
    $bonus = $amount - $base;
    return $base . '/' . GC_STREAK_FREEZE_MAX . ($bonus > 0 ? ' +' . $bonus : '');
}

/** Купить заморозку. Списание и выдача — одним условным UPDATE. */
function gc_streak_buy_freeze(int $userId, ?string $couponId = null, ?int $expectedPrice = null): array {
    if ($userId <= 0 || !gc_streak_ready() || !function_exists('gc_shop_ready') || !gc_shop_ready()) {
        return ['ok' => false, 'error' => 'Заморозки пока недоступны'];
    }
    return gc_shop_checkout($userId, GC_STREAK_FREEZE_PRICE, $couponId, $expectedPrice, function (int $price) use ($userId): array {
        $rows = gamecode_pg_query_all(
            'UPDATE public.users
                SET coins = coins - $2,
                    streak_freezes = streak_freezes + 1,
                    streak_freeze_spent = streak_freeze_spent + $2,
                    updated_at = now()
              WHERE id = $1 AND coins >= $2 AND streak_freezes < $3
            RETURNING coins, streak_freezes',
            [$userId, $price, GC_STREAK_FREEZE_MAX]
        );
        if ($rows === false) return ['ok' => false, 'error' => 'Не удалось купить заморозку'];
        if ($rows) {
            return ['ok' => true, 'coins' => (int)$rows[0]['coins'], 'freezes' => (int)$rows[0]['streak_freezes']];
        }
        $row = gc_streak_row($userId);
        if ((int)($row['streak_freezes'] ?? 0) >= GC_STREAK_FREEZE_MAX) {
            return ['ok' => false, 'error' => 'Запас заморозок полон'];
        }
        return ['ok' => false, 'error' => 'Не хватает пиксель коинов — сыграй ещё'];
    });
}

/** Дни, которые спасла заморозка. */
function gc_streak_frozen_days(?array $row): array {
    $raw = trim((string)($row['streak_frozen_days'] ?? ''));
    return $raw === '' ? [] : array_values(array_filter(explode(',', $raw)));
}

/** Дни с партиями в диапазоне [$from, $to], Y-m-d => true. */
function gc_streak_played_days(int $userId, string $from, string $to): array {
    if ($userId <= 0) return [];
    $rows = gamecode_pg_query_all(
        "SELECT DISTINCT (created_at AT TIME ZONE 'Europe/Moscow')::date AS day
           FROM scores
          WHERE user_id = $1
            AND created_at >= ($2::date)::timestamp AT TIME ZONE 'Europe/Moscow'
            AND created_at <  ($3::date + 1)::timestamp AT TIME ZONE 'Europe/Moscow'
            AND (meta->>'admin') IS DISTINCT FROM 'true'",
        [$userId, $from, $to]
    );
    $out = [];
    foreach ((is_array($rows) ? $rows : []) as $r) {
        $out[(string)$r['day']] = true;
    }
    return $out;
}

/**
 * Календарь дней: played / frozen / missed / today / future.
 * today — сегодня, но партии ещё не было.
 */
function gc_streak_calendar(int $userId, ?array $row, string $from, string $to): array {
    $today  = gc_streak_today();
    $played = gc_streak_played_days($userId, $from, $to);
    $frozen = array_flip(gc_streak_frozen_days($row));
    $out = [];
    for ($d = $from; $d <= $to; $d = gc_streak_shift($d, 1)) {
        if (isset($played[$d]))      $s = 'played';
        elseif (isset($frozen[$d]))  $s = 'frozen';
        elseif ($d === $today)       $s = 'today';
        elseif ($d > $today)         $s = 'future';
        else                         $s = 'missed';
        $out[] = ['day' => $d, 'status' => $s];
    }
    return $out;
}

/** Пиксельная картинка (огонёк или снежинка) как inline SVG. */
function gc_streak_pixel_svg(array $pattern, string $class, string $label = ''): string {
    $paths = ['o' => '', 'i' => '', 'c' => ''];
    foreach ($pattern as $y => $line) {
        foreach (str_split($line) as $x => $ch) {
            if (isset($paths[$ch])) $paths[$ch] .= "M{$x} {$y}h1v1h-1z";
        }
    }
    $w = strlen($pattern[0]);
    $h = count($pattern);
    $aria = $label !== '' ? 'role="img" aria-label="' . htmlspecialchars($label, ENT_QUOTES, 'UTF-8') . '"' : 'aria-hidden="true"';
    return '<svg class="' . htmlspecialchars($class, ENT_QUOTES, 'UTF-8') . '" viewBox="0 0 ' . $w . ' ' . $h . '" ' . $aria
         . ' shape-rendering="crispEdges"><path class="px-o" d="' . $paths['o'] . '"/><path class="px-i" d="' . $paths['i']
         . '"/><path class="px-c" d="' . $paths['c'] . '"/></svg>';
}

function gc_streak_flame_svg(string $look, string $extraClass = ''): string {
    return gc_streak_pixel_svg(GC_STREAK_FLAME, trim('gc-flame gc-flame--' . $look . ' ' . $extraClass));
}

function gc_streak_snow_svg(string $extraClass = ''): string {
    return gc_streak_pixel_svg(GC_STREAK_SNOW, trim('gc-flame gc-flame--ice ' . $extraClass));
}

/** Склонение «день / дня / дней». */
function gc_streak_days_word(int $n): string {
    $n10 = $n % 10; $n100 = $n % 100;
    if ($n10 === 1 && $n100 !== 11) return 'день';
    if ($n10 >= 2 && $n10 <= 4 && ($n100 < 12 || $n100 > 14)) return 'дня';
    return 'дней';
}
