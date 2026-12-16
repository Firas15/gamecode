<?php

require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/advent.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: private, no-store');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo '{"error":"method_not_allowed"}';
    exit;
}

if (!isLoggedIn()) {
    http_response_code(401);
    echo '{"error":"authentication_required"}';
    exit;
}

session_write_close();
$user = getCurrentUser();
if ($user === null) {
    http_response_code(gamecode_pg_connection() ? 401 : 503);
    echo '{"error":"calendar_unavailable"}';
    exit;
}
if (!empty($user['banned'])) {
    http_response_code(403);
    echo '{"error":"account_blocked"}';
    exit;
}

$claimed = gc_advent_claimed_days((int)$user['id']);
if ($claimed === null) {
    http_response_code(503);
    echo '{"error":"calendar_unavailable"}';
    exit;
}

echo json_encode(gc_advent_schedule($claimed, new DateTimeImmutable()));
