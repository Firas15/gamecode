<?php
/**
 * AI ZERO, уровень 2 — «Охота за образцами».
 * Продолжаем распознавать фрукты той же моделью ближайшего соседа.
 */

const AIZ_L2_MIN_MS = 1500;
const AIZ_L2_BASE = [
    ['kind' => 'banana', 'sprite' => 'banana-long', 'm' => ['color' => 'жёлтый', 'weight' => 130, 'size' => 18]],
    ['kind' => 'lemon',  'm' => ['color' => 'жёлтый', 'weight' => 108, 'size' => 7]],
    ['kind' => 'apple',  'm' => ['color' => 'красный', 'weight' => 165, 'size' => 8]],
    ['kind' => 'pear',   'm' => ['color' => 'зелёный', 'weight' => 170, 'size' => 10]],
];
const AIZ_L2_STOCK = [
    'b-long'  => ['kind' => 'banana', 'sprite' => 'banana-long', 'm' => ['color' => 'жёлтый', 'weight' => 135, 'size' => 19]],
    'l-small' => ['kind' => 'lemon',  'm' => ['color' => 'жёлтый', 'weight' => 104, 'size' => 6]],
    'orange'  => ['kind' => 'orange', 'm' => ['color' => 'оранжевый', 'weight' => 149, 'size' => 8]],
    'l-large' => ['kind' => 'lemon',  'm' => ['color' => 'жёлтый', 'weight' => 112, 'size' => 9]],
    'apple'   => ['kind' => 'apple',  'm' => ['color' => 'красный', 'weight' => 160, 'size' => 8]],
    'b-short' => ['kind' => 'banana', 'sprite' => 'banana-short', 'm' => ['color' => 'жёлтый', 'weight' => 115, 'size' => 10]],
];
const AIZ_L2_CASES = [
    ['kind' => 'banana', 'sprite' => 'banana-short', 'm' => ['color' => 'жёлтый', 'weight' => 111, 'size' => 10]],
    ['kind' => 'lemon',  'm' => ['color' => 'жёлтый', 'weight' => 116, 'size' => 9]],
];
const AIZ_L2_FRESH = [
    ['kind' => 'banana', 'sprite' => 'banana-long', 'm' => ['color' => 'жёлтый', 'weight' => 137, 'size' => 17]],
    ['kind' => 'banana', 'sprite' => 'banana-short', 'm' => ['color' => 'жёлтый', 'weight' => 119, 'size' => 10]],
    ['kind' => 'lemon',  'm' => ['color' => 'жёлтый', 'weight' => 102, 'size' => 6]],
    ['kind' => 'lemon',  'm' => ['color' => 'жёлтый', 'weight' => 109, 'size' => 9]],
];
const AIZ_L2_LIGHT = ['b-long' => 48, 'l-small' => 30, 'orange' => 76, 'l-large' => 61, 'apple' => 42, 'b-short' => 82];
const AIZ_L2_FIELDS = ['color', 'weight', 'size'];

function aiz_l2_report(array $items, array $library): array {
    $results = [];
    foreach ($items as $index => $item) {
        $light = [32, 74, 56, 38, 79, 45][$index];
        $near = null;
        $best = INF;
        foreach ($library as $example) {
            $distance = aiz_l1_distance($example['m'], $item['m']);
            if (isset($example['light'])) $distance += abs($example['light'] - $light) / 35;
            if ($distance < $best) {
                $best = $distance;
                $near = $example;
            }
        }
        $label = $near['label'] ?? $near['kind'];
        $results[] = [
            'kind' => $item['kind'], 'sprite' => $item['sprite'] ?? $item['kind'], 'm' => aiz_l1_fmt($item['m']),
            'near' => ['kind' => $near['kind'], 'sprite' => $near['sprite'] ?? $near['kind'], 'label' => $label, 'm' => aiz_l1_fmt($near['m']), 'id' => $near['id'] ?? null],
            'correct' => $label === $item['kind'],
        ];
    }
    return $results;
}

function aiz_l2_init(): array {
    $order = array_keys(AIZ_L2_STOCK);
    shuffle($order);
    return [
        'phase' => 'hunt', 'version' => 3, 'rev' => 0, 'order' => $order,
        'inspect' => null, 'measured' => [], 'prepared' => [], 'slots' => [null, null],
        'report' => aiz_l2_report([AIZ_L2_CASES[0]], AIZ_L2_BASE),
        'fresh' => [], 'attempts' => 0,
    ];
}

function aiz_l2_public(array $st): array {
    $stock = [];
    foreach ($st['order'] as $id) {
        $item = AIZ_L2_STOCK[$id];
        $stock[] = ['id' => $id, 'kind' => $item['kind'], 'sprite' => $item['sprite'] ?? $item['kind']];
    }
    $id = $st['inspect'];
    $measured = $id === null ? [] : ($st['measured'][$id] ?? []);
    $next = AIZ_L2_FIELDS[count($measured)] ?? null;
    $prepared = [];
    foreach ($st['prepared'] as $itemId => $sample) {
        $prepared[$itemId] = $sample + ['m' => aiz_l1_fmt(AIZ_L2_STOCK[$itemId]['m'])];
    }
    return [
        'phase' => $st['phase'], 'rev' => $st['rev'], 'stock' => $stock,
        'scanned' => array_keys(array_filter($st['measured'], static fn($fields) => count($fields) === count(AIZ_L2_FIELDS))),
        'base' => array_map(static fn($sample) => [
            'kind' => $sample['kind'], 'sprite' => $sample['sprite'] ?? $sample['kind'], 'm' => aiz_l1_fmt($sample['m']),
        ], array_slice(AIZ_L2_BASE, 0, 2)),
        'scan' => $id === null ? null : [
            'id' => $id, 'next' => $next,
            'm' => (object)array_intersect_key(aiz_l1_fmt(AIZ_L2_STOCK[$id]['m']), array_flip($measured)),
            'light' => $next === null ? AIZ_L2_LIGHT[$id] . '%' : null,
        ],
        'prepared' => (object)$prepared, 'slots' => $st['slots'],
        'report' => $st['report'], 'fresh' => $st['fresh'], 'attempts' => $st['attempts'],
    ];
}

function aiz_l2_act(array &$st, array $body): array {
    if (($st['version'] ?? 0) !== 3) return ['error' => 'Уровень обновился. Обнови страницу и начни заново'];
    $rev = $body['rev'] ?? null;
    if (!is_int($rev) || $rev < 0 || $rev > $st['rev']) return ['error' => 'Показания устарели'];
    if ($rev < $st['rev']) return ['play' => aiz_l2_public($st)];
    if ($st['phase'] !== 'hunt') return ['error' => 'Проверка уже пройдена'];

    $id = $st['inspect'];
    switch ($body['do'] ?? '') {
        case 'inspect':
            $next = $body['id'] ?? null;
            if (!is_string($next) || !isset(AIZ_L2_STOCK[$next])) return ['error' => 'Нет такого образца'];
            $st['inspect'] = $next;
            break;

        case 'measure':
            if ($id === null) return ['error' => 'Сначала выбери фрукт'];
            $fields = $st['measured'][$id] ?? [];
            $next = AIZ_L2_FIELDS[count($fields)] ?? null;
            if ($next === null || ($body['field'] ?? '') !== $next) return ['error' => 'Используй прибор, который сейчас подсвечен'];
            $st['measured'][$id][] = $next;
            break;

        case 'prepare':
            if ($id === null) return ['error' => 'Сначала просканируй фрукт'];
            if (count($st['measured'][$id] ?? []) !== count(AIZ_L2_FIELDS)) return ['error' => 'Сначала собери показания трёх датчиков'];
            $label = $body['label'] ?? null;
            $keepLight = $body['keepLight'] ?? null;
            if (!in_array($label, ['banana', 'lemon', 'apple', 'orange'], true) || !is_bool($keepLight)) {
                return ['error' => 'Выбери метку и какие показания сохранить'];
            }
            $st['prepared'][$id] = ['label' => $label, 'keepLight' => $keepLight];
            break;

        case 'slot':
            $slot = $body['slot'] ?? null;
            if (!is_int($slot) || $slot < 0 || $slot > 1) return ['error' => 'Нет такого места'];
            if ($id === null || empty($st['prepared'][$id])) return ['error' => 'Сначала подготовь образец'];
            if (in_array($id, $st['slots'], true)) return ['error' => 'Этот образец уже в лотке'];
            $st['slots'][$slot] = $id;
            break;

        case 'remove':
            $slot = $body['slot'] ?? null;
            if (!is_int($slot) || $slot < 0 || $slot > 1) return ['error' => 'Нет такого места'];
            $st['slots'][$slot] = null;
            break;

        case 'train':
        case 'check':
            $library = AIZ_L2_BASE;
            foreach ($st['slots'] as $chosen) {
                if ($chosen === null) continue;
                $sample = $st['prepared'][$chosen];
                $row = AIZ_L2_STOCK[$chosen] + ['label' => $sample['label'], 'id' => $chosen];
                if ($sample['keepLight']) $row['light'] = AIZ_L2_LIGHT[$chosen];
                $library[] = $row;
            }
            if (count($library) === count(AIZ_L2_BASE)) return ['error' => 'Добавь образец в лоток'];
            $st['inspect'] = null;
            $results = aiz_l2_report(array_merge(AIZ_L2_CASES, AIZ_L2_FRESH), $library);
            $st['report'] = array_slice($results, 0, 2);
            $st['fresh'] = ($body['do'] === 'check') ? array_slice($results, 2) : [];
            if ($body['do'] === 'check' && !in_array(false, array_column($results, 'correct'), true)) $st['phase'] = 'done';
            $st['attempts']++;
            break;

        default:
            return ['error' => 'Это действие сейчас недоступно'];
    }

    $st['rev']++;
    return ['play' => aiz_l2_public($st)];
}

function aiz_l2_summary(array $st): array {
    if (!isset($st['order'])) return [];
    return [
        'samples' => array_values(array_filter($st['slots'])),
        'correct' => count(array_filter(array_merge($st['report'], $st['fresh']), static fn($result) => $result['correct'])),
        'attempts' => $st['attempts'],
    ];
}
