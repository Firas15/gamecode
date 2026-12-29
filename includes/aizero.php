<?php
/**
 * ============================================================
 *  AI ZERO — серверная часть игры
 *
 *  Игрок учит робота НУЛИКА готовить данные для машинного обучения.
 *  10 уровней, открываются по порядку. Очков и коинов в игре нет:
 *  за полное прохождение позже будет приз.
 *
 *  Как и в остальных играх, партию ведёт сервер: уровень — это ран
 *  из api/ping-game.php, состояние уровня лежит в сессии рядом
 *  с раном ($_SESSION['game_runs'][$runId]['aizero']). Браузер
 *  присылает только действия игрока, а прошёл ли он уровень,
 *  решает сервер.
 *
 *  ГДЕ ХРАНИТСЯ ПРОГРЕСС (таблицы — db/migrations/010-aizero.sql)
 *    Аккаунт — PostgreSQL:
 *      aizero_progress  — сколько уровней пройдено, робот, приз
 *      aizero_levels    — попытки и победы по каждому уровню
 *      aizero_attempts  — журнал попыток
 *    Кэш — Redis: gamecode:aizero:progress:{user_id}, 10 минут,
 *      сбрасывается при каждом изменении прогресса.
 *    Гость — сессия ($_SESSION['aizero_done']). При первом заходе
 *      в игру после входа гостевой прогресс переносится на аккаунт.
 *    Если базы нет (локальная разработка без PostgreSQL), игрок
 *      с аккаунтом играет как гость — игра не ломается.
 * ============================================================
 */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/game_security.php';
require_once __DIR__ . '/rate_limit.php';

const AIZ_GAME_ID = 'aizero';
const AIZ_LEVELS  = 10;

// Версия каждого уровня: меняем число, когда уровень переделываем,
// чтобы в журнале попыток старые итоги не смешались с новыми.
const AIZ_LEVEL_VERSION = [1 => 2, 2 => 6, 3 => 2, 4 => 1, 5 => 1, 6 => 1, 7 => 1, 8 => 1, 9 => 1, 10 => 1];

// Быстрее этого уровень не пройти даже идеально (по часам сервера).
// Защита от скрипта, который «проходит» уровни подряд без игры.
// У готовых уровней свой минимум (AIZ_Ln_MIN_MS в файле уровня).
const AIZ_MIN_LEVEL_MS = 1500;

// Защита API от спама запросами: не больше AIZ_RL_LIMIT запросов
// из одной сессии за AIZ_RL_WINDOW секунд. Счётчик — в Redis (gamecode:rl:aizero:*).
// Считаем по сессии, а не по IP: в школьном классе все ученики выходят
// в сеть с одного адреса. Без cookie сессии нет и рана — API бесполезно.
const AIZ_RL_LIMIT  = 240;
const AIZ_RL_WINDOW = 60;
// Запасной лимит на IP: клиент без cookie каждый раз получает новую
// сессию и обходил бы лимит выше. Он мягкий — на целый класс за одним IP.
const AIZ_RL_IP_LIMIT = 3000;

const AIZ_CACHE_TTL = 600;

// ---------- механики уровней ----------
// Каждый готовый уровень — свой файл includes/aizero_lN.php с функциями
// aiz_lN_init / _public / _act / _summary и константой AIZ_LN_MIN_MS.
// Уровни без файла — пока заглушки: их засчитывает кнопка «завершить».
require_once __DIR__ . '/aizero_l1.php';
require_once __DIR__ . '/aizero_l2.php';
require_once __DIR__ . '/aizero_l3.php';
const AIZ_PLAYABLE = [1 => 'aiz_l1', 2 => 'aiz_l2', 3 => 'aiz_l3'];

/** Начальное состояние уровня (null — уровень-заглушка). */
function aiz_play_init(int $level): ?array {
    $p = AIZ_PLAYABLE[$level] ?? null;
    return $p ? ($p . '_init')() : null;
}
function aiz_play_public(int $level, ?array $st): ?array {
    $p = AIZ_PLAYABLE[$level] ?? null;
    return $p && $st ? ($p . '_public')($st) : null;
}
/** Действие игрока внутри уровня; меняет $st. */
function aiz_play_act(int $level, array &$st, array $body): array {
    $p = AIZ_PLAYABLE[$level] ?? null;
    if (!$p) return ['error' => 'В этом уровне нечего делать'];
    $fn = $p . '_act';
    return $fn($st, $body);
}
/** Пройден ли уровень (заглушку можно завершить всегда). */
function aiz_play_done(int $level, ?array $st): bool {
    if (!isset(AIZ_PLAYABLE[$level])) return true;
    return is_array($st) && ($st['phase'] ?? '') === 'done';
}
function aiz_play_summary(int $level, ?array $st): array {
    $p = AIZ_PLAYABLE[$level] ?? null;
    return $p && $st ? ($p . '_summary')($st) : [];
}
function aiz_play_min_ms(int $level): int {
    $c = 'AIZ_L' . $level . '_MIN_MS';
    return defined($c) ? (int)constant($c) : AIZ_MIN_LEVEL_MS;
}

/** Лимит запросов: true — запрос пропускаем и засчитываем. */
function aiz_rate_ok(): bool {
    $ip  = 'ip:' . gc_client_ip();
    $who = session_id() !== '' ? 'sid:' . session_id() : $ip;
    if (gc_rl_blocked(AIZ_GAME_ID, $who, AIZ_RL_LIMIT)) return false;
    if (gc_rl_blocked(AIZ_GAME_ID, $ip, AIZ_RL_IP_LIMIT)) return false;
    gc_rl_hit(AIZ_GAME_ID, $who, AIZ_RL_WINDOW);
    if ($who !== $ip) gc_rl_hit(AIZ_GAME_ID, $ip, AIZ_RL_WINDOW);
    return true;
}

// ============================================================
//  КТО ИГРАЕТ И ГДЕ ЕГО ПРОГРЕСС
// ============================================================

/** Таблицы игры на месте (миграция применена). */
function aiz_db_ready(): bool {
    static $ok = null;
    if ($ok === null) $ok = gamecode_pg_connection() !== null && gamecode_pg_table_exists('aizero_attempts');
    return $ok;
}

/** id игрока с аккаунтом, чей прогресс пишется в базу; 0 — гость. */
function aiz_uid(): int {
    $uid = isset($_SESSION['user_id']) ? (int)$_SESSION['user_id'] : 0;
    return ($uid > 0 && aiz_db_ready()) ? $uid : 0;
}

function aiz_cache_key(int $uid): string {
    return 'gamecode:aizero:progress:' . $uid;
}

function aiz_clamp_done(int $n): int {
    return max(0, min(AIZ_LEVELS, $n));
}

/**
 * Прогресс для меню:
 *   done — сколько уровней пройдено подряд, completed — пройдена вся игра,
 *   robot_name, levels — по каждому уровню: attempts, wins,
 *   saved — прогресс хранится в аккаунте (false — гость, только сессия).
 */
function aiz_progress(int $uid): array {
    if ($uid <= 0) {
        $done = aiz_clamp_done((int)($_SESSION['aizero_done'] ?? 0));
        return ['done' => $done, 'completed' => $done >= AIZ_LEVELS, 'robot_name' => 'НУЛИК', 'levels' => (object)[], 'saved' => false];
    }

    $cached = cache_get(aiz_cache_key($uid));
    if (is_array($cached) && isset($cached['done'])) return $cached;

    $p = gamecode_pg_query_all(
        'SELECT levels_done, robot_name, completed_at FROM aizero_progress WHERE user_id = $1',
        [$uid]
    );
    $rows = gamecode_pg_query_all(
        'SELECT level, attempts, wins FROM aizero_levels WHERE user_id = $1 ORDER BY level',
        [$uid]
    );
    $levels = [];
    foreach (is_array($rows) ? $rows : [] as $r) {
        $levels[(string)(int)$r['level']] = ['attempts' => (int)$r['attempts'], 'wins' => (int)$r['wins']];
    }
    $row = is_array($p) && $p ? $p[0] : null;
    $out = [
        'done'       => aiz_clamp_done((int)($row['levels_done'] ?? 0)),
        'completed'  => !empty($row['completed_at']),
        'robot_name' => (string)($row['robot_name'] ?? 'НУЛИК'),
        'levels'     => $levels ?: (object)[],
        'saved'      => true,
    ];
    // Ошибка базы — не кэшируем, чтобы не держать 10 минут пустой прогресс
    if ($p !== false && $rows !== false) cache_set(aiz_cache_key($uid), $out, AIZ_CACHE_TTL);
    return $out;
}

/** Уровень открыт, если пройдены все предыдущие. */
function aiz_level_open(int $uid, int $level): bool {
    return $level >= 1 && $level <= AIZ_LEVELS && $level <= aiz_progress($uid)['done'] + 1;
}

/** Строка прогресса есть всегда, когда игрок с аккаунтом что-то делает. */
function aiz_ensure_row(int $uid): void {
    gamecode_pg_exec('INSERT INTO aizero_progress (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [$uid]);
}

/**
 * Гость прошёл несколько уровней и вошёл в аккаунт — переносим.
 * Уровни гостя проверены сервером так же, как у всех, поэтому им можно
 * доверять. Берём лучшее из двух: аккаунт, где уже пройдено больше,
 * не откатывается. Перенос один раз — гостевой прогресс стирается.
 */
function aiz_attach_guest(int $uid): void {
    $guest = aiz_clamp_done((int)($_SESSION['aizero_done'] ?? 0));
    if ($uid <= 0 || !isset($_SESSION['aizero_done'])) return;
    unset($_SESSION['aizero_done']);
    if ($guest <= 0) return;

    aiz_ensure_row($uid);
    gamecode_pg_exec(
        'UPDATE aizero_progress
            SET levels_done  = GREATEST(levels_done, $2::smallint),
                completed_at = CASE WHEN GREATEST(levels_done, $2::smallint) >= $3::int THEN COALESCE(completed_at, now()) ELSE completed_at END,
                robot        = robot || jsonb_build_object(\'from_guest\', true),
                updated_at   = now()
          WHERE user_id = $1',
        [$uid, $guest, AIZ_LEVELS]
    );
    // Пройденные гостем уровни — и в таблицу уровней, чтобы статистика
    // сходилась с прогрессом (иначе повтор считался бы первой победой)
    gamecode_pg_exec(
        'INSERT INTO aizero_levels (user_id, level, attempts, wins, first_won_at, last_played_at)
         SELECT $1, l, 1, 1, now(), now() FROM generate_series(1, $2::int) AS l
         ON CONFLICT (user_id, level) DO UPDATE
            SET wins = GREATEST(aizero_levels.wins, 1),
                first_won_at = COALESCE(aizero_levels.first_won_at, now())',
        [$uid, $guest]
    );
    cache_delete(aiz_cache_key($uid));
}

// ============================================================
//  ПОПЫТКА УРОВНЯ
// ============================================================

/** Начало уровня. Для аккаунта — запись в журнал; возвращает id попытки (0 — гость). */
function aiz_start_attempt(int $uid, int $level): int {
    if ($uid <= 0) return 0;
    aiz_ensure_row($uid);
    gamecode_pg_exec(
        'INSERT INTO aizero_levels (user_id, level, attempts, last_played_at)
         VALUES ($1, $2, 1, now())
         ON CONFLICT (user_id, level) DO UPDATE
            SET attempts = aizero_levels.attempts + 1, last_played_at = now()',
        [$uid, $level]
    );
    $rows = gamecode_pg_query_all(
        'INSERT INTO aizero_attempts (user_id, level, level_version) VALUES ($1, $2, $3) RETURNING id',
        [$uid, $level, AIZ_LEVEL_VERSION[$level] ?? 1]
    );
    cache_delete(aiz_cache_key($uid));
    return is_array($rows) && $rows ? (int)$rows[0]['id'] : 0;
}

/**
 * Конец попытки: win — уровень пройден, lose — не вышло, quit — ушёл.
 * Возвращает новый прогресс (done, completed, first_win).
 * Всё одним блоком в транзакции: прогресс не разъедется с журналом.
 */
function aiz_finish_attempt(int $uid, int $level, int $attemptId, string $result, int $ms, array $summary = []): array {
    $ms = max(0, min($ms, 86400000));

    // ---------- гость: только сессия ----------
    if ($uid <= 0) {
        $done = aiz_clamp_done((int)($_SESSION['aizero_done'] ?? 0));
        $first = $result === 'win' && $level === $done + 1;
        if ($first) $_SESSION['aizero_done'] = $done = $level;
        return ['done' => $done, 'completed' => $done >= AIZ_LEVELS, 'first_win' => $first];
    }

    // ---------- аккаунт: база ----------
    $json = json_encode($summary ?: (object)[], JSON_UNESCAPED_UNICODE);
    gamecode_pg_exec('BEGIN');
    if ($attemptId > 0) {
        gamecode_pg_exec(
            'UPDATE aizero_attempts
                SET finished_at = now(), result = $3, duration_ms = $4, summary = $5::jsonb
              WHERE id = $1 AND user_id = $2 AND finished_at IS NULL',
            [$attemptId, $uid, $result, $ms, $json]
        );
    }
    $first = false;
    if ($result === 'win') {
        $w = gamecode_pg_query_all(
            'UPDATE aizero_levels
                SET wins = wins + 1,
                    first_won_at = COALESCE(first_won_at, now()),
                    best_time_ms = LEAST(COALESCE(best_time_ms, $3::int), $3::int)
              WHERE user_id = $1 AND level = $2
            RETURNING wins',
            [$uid, $level, $ms]
        );
        $first = is_array($w) && $w && (int)$w[0]['wins'] === 1;
    }
    // Следующий уровень открывается, только если пройден ровно очередной
    $p = gamecode_pg_query_all(
        'UPDATE aizero_progress
            SET levels_done  = CASE WHEN $2::boolean AND levels_done = $3::int - 1 THEN $3::int ELSE levels_done END,
                completed_at = CASE WHEN $2::boolean AND levels_done = $3::int - 1 AND $3::int >= $5::int
                                    THEN COALESCE(completed_at, now()) ELSE completed_at END,
                play_ms      = play_ms + $4::bigint,
                updated_at   = now()
          WHERE user_id = $1
        RETURNING levels_done, completed_at',
        [$uid, $result === 'win' ? 'true' : 'false', $level, $ms, AIZ_LEVELS]
    );
    if (!is_array($p) || !$p) {
        gamecode_pg_exec('ROLLBACK');
        return ['error' => 'Не удалось сохранить прогресс'];
    }
    gamecode_pg_exec('COMMIT');
    cache_delete(aiz_cache_key($uid));

    // Пройденный уровень (любой, в том числе повтор) продлевает серию дней
    // на сайте — как сыгранная партия в других играх. Награду за серию
    // начисляет сама серия (includes/streak.php), игра коинов не даёт.
    $streak = null;
    if ($result === 'win' && function_exists('gc_streak_on_game')) {
        $s = gc_streak_on_game($uid);
        if (!empty($s['counted'])) $streak = ['days' => (int)$s['streak'], 'reward' => (int)$s['reward']];
    }
    return [
        'streak'    => $streak,
        'done'      => aiz_clamp_done((int)$p[0]['levels_done']),
        'completed' => !empty($p[0]['completed_at']),
        'first_win' => $first,
    ];
}
