<?php
/**
 * Shop API
 * POST /api/shop.php. Для покупки клиент подтверждает показанную цену.
 *
 * Цена, скидка, право владения и баланс проверяются на сервере.
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

require_once __DIR__ . '/../includes/auth.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'Method not allowed']);
    exit;
}

if (!isLoggedIn()) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'error' => 'Нужно войти в аккаунт'], JSON_UNESCAPED_UNICODE);
    exit;
}

$userId = (int)$_SESSION['user_id'];
$nickname = (string)($_SESSION['nickname'] ?? '');
$checkoutToken = $_SESSION['shop_checkout_csrf'] ?? null;
session_write_close();

$body = json_decode(file_get_contents('php://input'), true);
if (!is_array($body)) $body = $_POST;

$action = is_string($body['action'] ?? null) ? trim($body['action']) : '';
$itemId = is_string($body['item_id'] ?? null) ? trim($body['item_id']) : '';
if (!in_array($action, ['buy', 'buy_freeze', 'equip'], true)) {
    http_response_code(400);
    echo json_encode(['ok' => false, 'error' => 'Неизвестное действие'], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($action === 'equip') {
    $result = gc_shop_equip($userId, $itemId);
} else {
    $token = $_SERVER['HTTP_X_SHOP_CSRF'] ?? '';
    if ($checkoutToken === null || !hash_equals($checkoutToken, $token)) {
        http_response_code(403);
        echo json_encode(['ok' => false, 'error' => 'Обнови страницу магазина перед покупкой'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $couponId = $body['coupon_id'] ?? null;
    $expectedPrice = $body['expected_price'] ?? null;
    if (($couponId !== null && (!is_string($couponId) || !preg_match('/\A\d{4}-\d{2}-\d{2}\z/', $couponId)))
        || !is_int($expectedPrice) || $expectedPrice < 0
    ) {
        http_response_code(400);
        echo json_encode(['ok' => false, 'error' => 'Покупка не подтверждена. Обнови магазин и проверь цену.'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $result = $action === 'buy_freeze'
        ? gc_streak_buy_freeze($userId, $couponId, $expectedPrice)
        : gc_shop_buy($userId, $itemId, $couponId, $expectedPrice);
}

if (empty($result['ok'])) {
    http_response_code(($result['code'] ?? '') === 'coupon_unavailable' ? 409 : 400);
    echo json_encode($result, JSON_UNESCAPED_UNICODE);
    exit;
}

// После смены аватара сбрасываем кэш шапки и рейтинга.
if ($action === 'equip' && ($result['item']['kind'] ?? '') === 'avatar') {
    cache_invalidate_user($userId, $nickname);
}

$payload = [
    'ok' => true,
    'action' => $action,
    'coins' => $result['coins'] ?? gc_shop_coins($userId),
];
if ($action === 'buy_freeze') {
    $payload['freezes'] = $result['freezes'];
} else {
    $payload['item_id'] = $itemId;
    $payload['kind'] = $result['item']['kind'] ?? '';
    $payload['equipped'] = gc_shop_equipped($userId);
}
if ($action !== 'equip') {
    $payload['price'] = $result['price'];
    $payload['coupon_used'] = $result['coupon_used'];
}

echo json_encode($payload, JSON_UNESCAPED_UNICODE);
