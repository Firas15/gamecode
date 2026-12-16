<?php

require_once __DIR__ . '/db.php';

function gc_shop_active_coupons(int $userId): array {
    $rows = gamecode_pg_query_all(
        "SELECT c.reward_day AS id, c.discount_percent,
                (a.claimed_at + interval '24 hours') AS expires_at
         FROM public.advent_coupons c
         JOIN public.advent_claims a USING (user_id, reward_day)
         WHERE c.user_id = $1 AND c.redeemed_at IS NULL
           AND a.claimed_at <= clock_timestamp()
           AND a.claimed_at + interval '24 hours' > clock_timestamp()
         ORDER BY expires_at",
        [$userId]
    );
    return $rows === false ? [] : $rows;
}

function gc_shop_discounted_price(int $price, int $discount): int {
    // Округление цены вверх до целого коина.
    return intdiv($price * (100 - $discount) + 99, 100);
}

/**
 * Оплата, покупка и погашение купона выполняются в одной транзакции.
 * Функция оплаты получает окончательную цену и возвращает результат покупки.
 */
function gc_shop_checkout(
    int $userId,
    int $basePrice,
    ?string $couponId,
    ?int $expectedPrice,
    callable $pay
): array {
    $unavailable = ['ok' => false, 'error' => 'Не удалось провести покупку. Попробуй ещё раз.'];
    $couponUnavailable = [
        'ok' => false,
        'code' => 'coupon_unavailable',
        'error' => 'Купон истёк или уже использован. Коины не списаны.',
    ];
    $conn = gamecode_pg_connection();
    if (!$conn || !@pg_query($conn, 'BEGIN')) return $unavailable;

    $committed = false;
    try {
        // Сериализуем покупки одного игрока, включая заморозки.
        $users = gamecode_pg_query_all(
            'SELECT 1 FROM public.users WHERE id = $1 AND NOT banned FOR NO KEY UPDATE',
            [$userId]
        );
        if ($users === false) return $unavailable;
        if (!$users) return ['ok' => false, 'error' => 'Покупки недоступны для этого аккаунта'];

        $price = $basePrice;
        if ($couponId !== null) {
            $coupons = array_column(gc_shop_active_coupons($userId), 'discount_percent', 'id');
            if (!isset($coupons[$couponId])) return $couponUnavailable;
            $price = gc_shop_discounted_price($basePrice, (int)$coupons[$couponId]);
            if ($price === $basePrice) {
                return ['ok' => false, 'error' => 'На этот товар скидка меньше одного коина. Выбери покупку без купона.'];
            }
        }
        if ($expectedPrice !== null && $expectedPrice !== $price) {
            return ['ok' => false, 'error' => 'Цена изменилась. Обнови магазин и проверь сумму.'];
        }

        $result = $pay($price);
        if (empty($result['ok'])) return $result;

        if ($couponId !== null) {
            $used = gamecode_pg_query_all(
                "UPDATE public.advent_coupons c SET redeemed_at = clock_timestamp()
                 FROM public.advent_claims a
                 WHERE c.user_id = $1 AND c.reward_day = $2 AND c.redeemed_at IS NULL
                   AND a.user_id = c.user_id AND a.reward_day = c.reward_day
                   AND a.claimed_at + interval '24 hours' > clock_timestamp()
                 RETURNING c.reward_day",
                [$userId, $couponId]
            );
            if ($used === false) return $unavailable;
            if (!$used) return $couponUnavailable;
        }

        if (!@pg_query($conn, 'COMMIT')) return $unavailable;
        $committed = true;
        return $result + ['price' => $price, 'coupon_used' => $couponId];
    } finally {
        if (!$committed) @pg_query($conn, 'ROLLBACK');
    }
}
