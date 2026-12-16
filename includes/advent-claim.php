<?php

require_once __DIR__ . '/advent.php';
require_once __DIR__ . '/shop.php';

const GC_ADVENT_GRANTS = [
    'pup' => ['item', 'avatar-advent-pup'],
    'coins_50' => ['coins', 50],
    'coupon_10' => ['coupon', 10],
    'sweater' => ['item', 'skin_advent_sweater'],
    'coins_75' => ['coins', 75],
    'ice' => ['item', 'frame_advent_ice'],
    'freeze' => ['freeze', 1],
    'lights' => ['item', 'frame_advent_lights'],
    'coins_100' => ['coins', 100],
    'coupon_20' => ['coupon', 20],
    'deer' => ['item', 'avatar-advent-deer'],
    'coins_500' => ['coins', 500],
    'candy' => ['item', 'frame_advent_candy'],
    'cat' => ['item', 'avatar-advent-cat'],
    'galaxy' => ['item', 'skin_advent_guardian'],
];

function gc_advent_grant(int $userId, string $rewardDay, string $reward): bool {
    [$type, $value] = GC_ADVENT_GRANTS[$reward];
    if ($type === 'item') {
        return isset(GC_ADVENT_REWARDS[$value]) && gamecode_pg_exec(
            'INSERT INTO public.shop_purchases (user_id, item_id, price) VALUES ($1, $2, 0)
             ON CONFLICT (user_id, item_id) DO NOTHING',
            [$userId, $value]
        ) !== false;
    }
    if ($type === 'coins') {
        return gamecode_pg_exec(
            'UPDATE public.users SET coins = coins + $2, updated_at = now() WHERE id = $1',
            [$userId, $value]
        ) !== false;
    }
    if ($type === 'freeze') {
        // Подарок пополняет запас даже при достижении лимита покупок в магазине.
        return gamecode_pg_exec(
            'UPDATE public.users SET streak_freezes = streak_freezes + $2, updated_at = now()
             WHERE id = $1',
            [$userId, $value]
        ) !== false;
    }
    if ($type === 'coupon') {
        return gamecode_pg_exec(
            'INSERT INTO public.advent_coupons (user_id, reward_day, discount_percent)
             VALUES ($1, $2, $3)',
            [$userId, $rewardDay, $value]
        ) !== false;
    }
    return false;
}

/** Тесты передают часы напрямую, HTTP-обработчик использует время сервера. */
function gc_advent_claim(int $userId, string $rewardDay, ?DateTimeImmutable $now = null): array {
    $reward = GC_ADVENT_SCHEDULE[$rewardDay] ?? null;
    if (!isset(GC_ADVENT_GRANTS[$reward ?? ''])) {
        return ['error' => 'invalid_day'];
    }
    $conn = gamecode_pg_connection();
    if (!$conn || !@pg_query($conn, 'BEGIN')) {
        return ['error' => 'unavailable'];
    }

    $committed = false;
    try {
        // Запросы для одного игрока проходят по очереди, даже в разных сессиях.
        $users = gamecode_pg_query_all(
            'SELECT banned::int AS banned FROM public.users WHERE id = $1 FOR NO KEY UPDATE',
            [$userId]
        );
        if ($users === false) return ['error' => 'unavailable'];
        if (!$users) return ['error' => 'authentication_required'];
        if ((int)$users[0]['banned'] === 1) return ['error' => 'account_blocked'];

        $existing = gamecode_pg_query_all(
            'SELECT 1 FROM public.advent_claims WHERE user_id = $1 AND reward_day = $2',
            [$userId, $rewardDay]
        );
        if ($existing === false) return ['error' => 'unavailable'];
        if ($existing) return ['status' => 'received', 'alreadyReceived' => true];

        // Проверяем часы после ожидания блокировки, в том числе около полуночи.
        $now = ($now ?? new DateTimeImmutable())->setTimezone(new DateTimeZone(GC_ADVENT_TIMEZONE));
        $today = $now->format('Y-m-d');
        if ($rewardDay > $today) return ['error' => 'not_yet_available'];
        if ($rewardDay < $today) return ['error' => 'expired'];

        $inserted = gamecode_pg_query_all(
            'INSERT INTO public.advent_claims (user_id, reward_day, claimed_at) VALUES ($1, $2, $3)
             ON CONFLICT (user_id, reward_day) DO NOTHING RETURNING reward_day',
            [$userId, $rewardDay, $now->format(DateTimeInterface::ATOM)]
        );
        if ($inserted === false) return ['error' => 'unavailable'];
        if (!$inserted) return ['status' => 'received', 'alreadyReceived' => true];
        if (!gc_advent_grant($userId, $rewardDay, $reward)) {
            error_log('Advent grant failed for reward ' . $reward);
            return ['error' => 'unavailable'];
        }
        if (!@pg_query($conn, 'COMMIT')) return ['error' => 'unavailable'];

        $committed = true;
        return ['status' => 'received', 'alreadyReceived' => false];
    } finally {
        if (!$committed) @pg_query($conn, 'ROLLBACK');
    }
}
