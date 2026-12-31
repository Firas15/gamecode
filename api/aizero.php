<?php
/**
 * ============================================================
 *  API AI ZERO. Логика и хранение прогресса — в includes/aizero.php
 *
 *  GET                                               — прогресс для меню
 *  POST {action:'start',  run_id, run_token, level}  — начать уровень
 *  POST {action:'act',    run_id, run_token, do, …}  — ход внутри уровня
 *  POST {action:'finish', run_id, run_token}         — уровень пройден
 *  POST {action:'quit',   run_id, run_token}         — ушёл с уровня
 *
 *  run_id/run_token выдаёт api/ping-game.php — один ран на попытку уровня.
 *  Очков нет, поэтому api/score.php игра не вызывает.
 * ============================================================
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/aizero.php';

if (!aiz_rate_ok()) gc_game_fail('Слишком много запросов, подожди минуту', 429);

$uid = aiz_uid();
// Гость прошёл уровни и вошёл в аккаунт — забираем его прогресс
if ($uid > 0) aiz_attach_guest($uid);

// ---------- прогресс (для меню, ран не нужен) ----------
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    gc_game_out(['ok' => true, 'levels_total' => AIZ_LEVELS] + aiz_progress($uid));
}

[$body, $action, $runId, $run] = gc_game_request(AIZ_GAME_ID);
$g = $run[AIZ_GAME_ID] ?? null;

// ---------- старт уровня ----------
if ($action === 'start') {
    if (is_array($g)) gc_game_fail('Уровень уже начат', 409);
    $level = (int)($body['level'] ?? 0);
    if ($level < 1 || $level > AIZ_LEVELS) gc_game_fail('Нет такого уровня');
    if (!aiz_level_open($uid, $level)) gc_game_fail('Уровень ещё закрыт', 403);
    $g = [
        'version'    => AIZ_LEVEL_VERSION[$level],
        'level'      => $level,
        'uid'        => $uid,
        'attempt_id' => aiz_start_attempt($uid, $level),
        'started_ms' => (int)(microtime(true) * 1000),
        'finished'   => false,
        'play'       => aiz_play_init($level, $uid),
    ];
    gc_game_save($runId, AIZ_GAME_ID, $g);
    gc_game_out(['ok' => true, 'level' => $level, 'play' => aiz_play_public($level, $g['play'])]);
}

if (!is_array($g)) gc_game_fail('Уровень не начат', 409);
if (!empty($g['finished'])) gc_game_fail('Уровень уже завершён', 409);
// Ран подписан на того, кто его начал: вошёл или вышел посреди уровня — начни заново
if ((int)$g['uid'] !== $uid) gc_game_fail('Аккаунт сменился, начни уровень заново', 409);

if (!isset(AIZ_PLAYABLE[$g['level']]) || ($g['version'] ?? null) !== AIZ_LEVEL_VERSION[$g['level']]) {
    gc_game_fail('Игра обновилась. Начни уровень заново', 409);
}
$ms = (int)(microtime(true) * 1000) - (int)$g['started_ms'];

/** Закрыть ран и записать итог попытки. */
function aiz_close(string $runId, array $g, string $result, int $ms): array {
    $g['finished'] = true;
    gc_game_save($runId, AIZ_GAME_ID, $g);
    $_SESSION['game_runs'][$runId]['used'] = true;
    $summary = aiz_play_summary((int)$g['level'], $g['play'] ?? null);
    return aiz_finish_attempt((int)$g['uid'], (int)$g['level'], (int)$g['attempt_id'], $result, $ms, $summary);
}

// ---------- ход внутри уровня ----------
if ($action === 'act') {
    $level = (int)$g['level'];
    if (!is_array($g['play'] ?? null)) gc_game_fail('В этом уровне нечего делать', 409);
    $r = aiz_play_act($level, $g['play'], $body);
    if (isset($r['error'])) gc_game_fail($r['error'], 409);
    gc_game_save($runId, AIZ_GAME_ID, $g);
    gc_game_out(['ok' => true] + $r);
}

// ---------- уровень пройден ----------
// Засчитываем, только если сервер видел, что уровень пройден целиком
if ($action === 'finish') {
    $level = (int)$g['level'];
    $lost = $level === 5 && ($g['play']['phase'] ?? '') === 'lost';
    if (!$lost && !aiz_play_done($level, $g['play'] ?? null)) gc_game_fail('Уровень ещё не пройден', 409);
    if ($ms < aiz_play_min_ms($level)) gc_game_fail('Слишком быстро', 409);
    $r = aiz_close($runId, $g, $lost ? 'lose' : 'win', $ms);
    if (isset($r['error'])) gc_game_fail($r['error'], 500);
    $stats = aiz_play_summary($level, $g['play']);
    $summary = ['won'=>!$lost,'summary' => array_intersect_key($stats, array_flip(['count','saves','best','botSaves','guesses','ours','theirs','blocks']))];
    gc_game_out(['ok' => true, 'level' => $level] + $summary + $r);
}

// ---------- ушёл с уровня ----------
if ($action === 'quit') {
    aiz_close($runId, $g, 'quit', $ms);
    gc_game_out(['ok' => true]);
}

gc_game_fail('Неизвестное действие');
