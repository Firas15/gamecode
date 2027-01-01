<?php
require_once dirname(__DIR__) . '/includes/advent-access.php';
if (!GC_ADVENT_ENABLED) {
    http_response_code(410);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    exit('{"error":"event_ended"}');
}


require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/advent-claim.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    echo '{"error":"method_not_allowed"}';
    exit;
}

if (!isLoggedIn()) {
    http_response_code(401);
    echo '{"error":"authentication_required"}';
    exit;
}

$token = $_SERVER['HTTP_X_ADVENT_CSRF'] ?? '';
$expected = $_SESSION['advent_csrf'] ?? null;
$userId = (int)$_SESSION['user_id'];
session_write_close();

if ($expected === null || !hash_equals($expected, $token)) {
    http_response_code(403);
    echo '{"error":"invalid_token"}';
    exit;
}

$body = json_decode(file_get_contents('php://input'), true);
$day = $body['day'] ?? null;
$result = is_string($day) ? gc_advent_claim($userId, $day) : ['error' => 'invalid_day'];
$status = match ($result['error'] ?? null) {
    null => 200,
    'invalid_day' => 400,
    'authentication_required' => 401,
    'account_blocked' => 403,
    'not_yet_available', 'expired' => 409,
    default => 503,
};
http_response_code($status);
echo json_encode($result);
