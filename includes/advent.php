<?php

require_once __DIR__ . '/db.php';

const GC_ADVENT_TIMEZONE = 'Europe/Moscow';
const GC_ADVENT_SCHEDULE = [
    '2026-12-17' => 'pup',
    '2026-12-18' => 'coins_50',
    '2026-12-19' => 'coupon_10',
    '2026-12-20' => 'sweater',
    '2026-12-21' => 'coins_75',
    '2026-12-22' => 'ice',
    '2026-12-23' => 'freeze',
    '2026-12-24' => 'lights',
    '2026-12-25' => 'coins_100',
    '2026-12-26' => 'coupon_20',
    '2026-12-27' => 'deer',
    '2026-12-28' => 'coins_500',
    '2026-12-29' => 'candy',
    '2026-12-30' => 'cat',
    '2026-12-31' => 'galaxy',
];

/** Формирует состояние по московской дате и уже завершённым выдачам. */
function gc_advent_schedule(array $claimedDays, DateTimeImmutable $now): array {
    $tz = new DateTimeZone(GC_ADVENT_TIMEZONE);
    $now = $now->setTimezone($tz);
    $today = $now->format('Y-m-d');
    $first = array_key_first(GC_ADVENT_SCHEDULE);
    $last = array_key_last(GC_ADVENT_SCHEDULE);
    $startsAt = new DateTimeImmutable($first, $tz);
    $nextMidnight = $now->setTime(0, 0)->modify('+1 day');
    $claimed = array_fill_keys($claimedDays, true);
    $days = [];

    foreach (GC_ADVENT_SCHEDULE as $date => $reward) {
        if ($date > $today) {
            $status = 'locked';
        } elseif (isset($claimed[$date])) {
            $status = 'received';
        } else {
            $status = $date === $today ? 'ready' : 'missed';
        }
        $days[] = ['date' => $date, 'reward' => $reward, 'status' => $status];
    }

    $phase = 'active';
    if ($today < $first) {
        $phase = 'before';
    } elseif ($today > $last) {
        $phase = 'finished';
    }

    return [
        'days' => $days,
        'today' => $today,
        'phase' => $phase,
        'now' => (int)$now->format('Uv'),
        'startsAt' => $startsAt->getTimestamp() * 1000,
        'nextMidnight' => $nextMidnight->getTimestamp() * 1000,
    ];
}

function gc_advent_claimed_days(int $userId): ?array {
    $rows = gamecode_pg_query_all(
        'SELECT reward_day FROM public.advent_claims
         WHERE user_id = $1 AND reward_day BETWEEN $2 AND $3',
        [$userId, array_key_first(GC_ADVENT_SCHEDULE), array_key_last(GC_ADVENT_SCHEDULE)]
    );
    return $rows === false ? null : array_column($rows, 'reward_day');
}
