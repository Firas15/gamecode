<?php
/**
 * GAME CODE — Pixelgame Editor Save API (админка)
 * POST /admin/pixelgame_editor_save.php
 *
 * Actions (JSON body), lang — go|cs|python|cpp (без него — Go):
 *   { action: 'save_level',     lang, level_number: N, level: {...} }
 *   { action: 'delete_level',   lang, level_number: N }
 *   { action: 'save_questions', lang, data: { topic, questions: [...] } }   — вопросы боёв
 *
 * Пишет в PostgreSQL (pixelgame_levels / pixelgame_monster_questions),
 * сбрасывает Redis-кэш контента, логирует в admin_log.
 */

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/csrf.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (!adminIsLoggedIn()) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Not authorized']);
    exit;
}

// Тело здесь — JSON, скрытому полю взяться неоткуда, поэтому токен
// редактор присылает заголовком X-CSRF-Token.
admin_csrf_check(true);

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Invalid JSON body']);
    exit;
}

$action = (string)($body['action'] ?? '');
$lang = pixelgame_lang($body['lang'] ?? 'go');
$langLabel = ['go' => 'Go', 'cs' => 'C#', 'python' => 'Python', 'cpp' => 'C++'][$lang];

if ($action === 'save_level') {
    $levelNumber = (int)($body['level_number'] ?? 0);
    $level = $body['level'] ?? null;

    if ($levelNumber < 1 || $levelNumber > 100) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Invalid level_number']);
        exit;
    }
    if (!is_array($level) || !isset($level['chests']) || !is_array($level['chests'])) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Invalid level data (chests required)']);
        exit;
    }

    if (!writePixelgameLevel($levelNumber, $level, $lang)) {
        http_response_code(500);
        echo json_encode(['ok' => false, 'error' => 'Cannot write to PostgreSQL']);
        exit;
    }

    cache_invalidate_pixelgame($levelNumber, $lang);
    writeLog('Pixelgame: сохранён уровень', $langLabel . ', level ' . $levelNumber . ' — ' . (string)($level['title'] ?? ''));
    echo json_encode(['ok' => true, 'lang' => $lang, 'level_number' => $levelNumber]);
    exit;
}

if ($action === 'delete_level') {
    $levelNumber = (int)($body['level_number'] ?? 0);
    if ($levelNumber < 1 || $levelNumber > 100) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Invalid level_number']);
        exit;
    }

    if (!deletePixelgameLevel($levelNumber, $lang)) {
        http_response_code(500);
        echo json_encode(['ok' => false, 'error' => 'Cannot delete from PostgreSQL']);
        exit;
    }

    cache_invalidate_pixelgame($levelNumber, $lang);
    writeLog('Pixelgame: удалён уровень', $langLabel . ', level ' . $levelNumber);
    echo json_encode(['ok' => true]);
    exit;
}

if ($action === 'save_questions') {
    $data = $body['data'] ?? null;
    if (!is_array($data) || !isset($data['questions']) || !is_array($data['questions'])) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Invalid questions data']);
        exit;
    }

    // Вопрос боя: текст и минимум 2 варианта, правильный — один из них
    foreach ($data['questions'] as $i => $q) {
        $opts = is_array($q) ? array_values((array)($q['options'] ?? [])) : [];
        $c = is_array($q) ? ($q['correct'] ?? null) : null;
        if (!is_array($q) || trim((string)($q['text'] ?? '')) === '' || count($opts) < 2
            || !is_int($c) || $c < 0 || $c >= count($opts)) {
            http_response_code(400);
            echo json_encode(['ok' => false, 'error' => 'Вопрос №' . ($i + 1) . ': нужен текст, 2+ варианта и правильный ответ']);
            exit;
        }
    }

    if (!writePixelgameMonsterQuestions($data, $lang)) {
        http_response_code(500);
        echo json_encode(['ok' => false, 'error' => 'Cannot write to PostgreSQL']);
        exit;
    }

    cache_invalidate_pixelgame();
    writeLog('Pixelgame: сохранены вопросы боёв', $langLabel . ', вопросов: ' . count($data['questions']));
    echo json_encode(['ok' => true]);
    exit;
}

http_response_code(400);
echo json_encode(['ok' => false, 'error' => 'Unknown action']);
