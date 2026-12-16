<?php

require_once dirname(__DIR__) . '/includes/auth.php';
require_once dirname(__DIR__) . '/includes/advent-access.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Метод не поддерживается']);
    exit;
}

$nick     = $_POST['nickname'] ?? '';
$pass     = $_POST['password'] ?? '';
$confirm  = $_POST['confirm'] ?? '';
$question = $_POST['secret_question'] ?? '';
$answer   = $_POST['secret_answer'] ?? '';

$result = registerUser($nick, $pass, $confirm, $question, $answer, !empty($_POST['consent']), !empty($_POST['age_ok']));

if (isset($result['ok'])) {
    $redirect = gc_advent_return_url($_POST['from'] ?? null) ?? 'profile.php?new=1';
    echo json_encode(['ok' => true, 'redirect' => $redirect]);
    exit;
}

echo json_encode(['error' => $result['error']]);
