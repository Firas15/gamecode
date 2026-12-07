<?php
/**
 * Game Session Ping
 * POST /api/ping-game.php
 * Body: { game_id: "sorter"|"network"|"millionaire"|"pixelgame"|"glitch"|"aizero" }
 *
 * Вызывается при каждом запуске игры (startLevel).
 * Увеличивает счётчик games_played у пользователя.
 */

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Cache-Control: no-store');

require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/game_security.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

// Гость тоже получает подписанный run: иначе его результат нечем проверить,
// а «сохраню очки после регистрации» превратилось бы в доверие к браузеру.
$isGuest = !isLoggedIn();

$body   = json_decode(file_get_contents('php://input'), true);
$gameId = isset($body['game_id']) ? trim($body['game_id']) : '';

$allowedGames = ['sorter', 'network', 'millionaire', 'pixelgame', 'glitch', 'aizero'];
if (!in_array($gameId, $allowedGames, true)) {
    http_response_code(400);
    echo json_encode(['error' => 'Unknown game_id']);
    exit;
}

$userId   = $isGuest ? 0 : (int)$_SESSION['user_id'];
$newCount = 0;

if (!$isGuest) {
    // +1 делает сама база одним запросом. Раньше значение читалось,
    // увеличивалось в PHP и записывалось обратно вместе со всей таблицей
    // пользователей: из десяти одновременных стартов засчитывались два.
    $newCount = gamecode_user_bump_games_played($userId);
    if ($newCount === 0) {
        echo json_encode(['error' => 'User not found']);
        exit;
    }
}

$runId = bin2hex(random_bytes(16));
$startedAt = time();

if (!isset($_SESSION['game_runs']) || !is_array($_SESSION['game_runs'])) {
    $_SESSION['game_runs'] = [];
}
// ОДИН ОТКРЫТЫЙ РАН НА ИГРУ В СЕССИИ.
//
// Без этого можно было открыть двадцать ранов одной игры разом,
// выждать минимальное время один раз — и сдать их подряд: проверка
// «слишком быстро» смотрит на started_at каждого рана по отдельности
// и у всех двадцати оказывается пройденной. Получалось около
// шести тысяч очков в минуту без единой сыгранной партии.
//
// В одной вкладке в двадцать партий одной игры не играют, поэтому
// новый пинг просто отменяет предыдущий ран этой же игры. Ранов
// других игр это не трогает: держать открытыми «Сортировщик» и
// «Миллионера» одновременно — нормально.
foreach ($_SESSION['game_runs'] as $oldRunId => $oldRun) {
    if (is_array($oldRun) && ($oldRun['game_id'] ?? '') === $gameId) {
        unset($_SESSION['game_runs'][$oldRunId]);
    }
}

$_SESSION['game_runs'][$runId] = [
    'game_id'     => $gameId,
    'started_at'  => $startedAt,
    'used'        => false,
];

// Страховка от разрастания сессии: игр всего четыре, так что после
// правки выше в норме здесь не больше четырёх записей.
if (count($_SESSION['game_runs']) > 20) {
    $_SESSION['game_runs'] = array_slice($_SESSION['game_runs'], -20, null, true);
}

$token = gc_sign_run_token($userId, $runId, $gameId, $startedAt);

echo json_encode([
    'ok' => true,
    'guest' => $isGuest,
    'games_played' => $newCount,
    'run_id' => $runId,
    'run_token' => $token,
    'started_at' => $startedAt,
]);
