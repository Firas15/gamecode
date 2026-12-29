<?php
/**
 * Сломанный мост. Сервер ведёт доставку и проверяет подбор соседей.
 * Координаты, прыжки и необязательные кристаллы остаются на клиенте.
 */
const AIZ_L3_MIN_MS = 8000;

function aiz_l3_mission(int $index): array {
    $stock = AIZ_L2_STOCK;
    $fresh = AIZ_L2_FRESH;
    if ($index === 0) {
        $target = $fresh[1];
        $target['m']['weight'] = random_int(116, 120);
        $examples = [$stock['b-short'], $stock['b-long'], $stock['apple']];
    } elseif ($index === 1) {
        $target = $fresh[3];
        $target['m']['weight'] = random_int(110, 114);
        $target['m']['size'] = 10;
        $examples = [$stock['l-large'], $stock['l-small'], $stock['orange']];
    } elseif (random_int(0, 1)) {
        $target = AIZ_L2_BASE[0];
        $target['m']['weight'] = random_int(130, 135);
        $examples = [$fresh[0], $stock['b-long'], $stock['b-short']];
    } else {
        $target = AIZ_L2_BASE[1];
        $target['m']['weight'] = random_int(106, 109);
        $medium = $stock['l-large'];
        $medium['m'] = array_replace($medium['m'], ['size' => 8, 'weight' => 110]);
        $examples = [$medium, $stock['l-small'], $stock['l-large']];
    }
    shuffle($examples);
    return [
        'index' => $index, 'target' => $target, 'examples' => $examples,
        'missing' => $index === 1 ? 'size' : 'weight',
        'need' => $index === 2 ? 2 : 1, 'chosen' => [], 'estimate' => null,
        'feedback' => null, 'phase' => 'pickup',
    ];
}

function aiz_l3_init(): array {
    return aiz_l3_mission(0) + ['rev' => 0, 'errors' => 0, 'checks' => []];
}

// Известна метка. Ищем ближайших соседей того же вида, сравнивая
// только доступные признаки. В этих задачах у одного вида один цвет.
function aiz_l3_neighbors(array $st): array {
    $known = $st['missing'] === 'size' ? 'weight' : 'size';
    $target = $st['target'];
    $d = [];
    foreach ($st['examples'] as $i => $item) {
        if ($item['kind'] !== $target['kind'] || $item['m']['color'] !== $target['m']['color']) continue;
        $d[$i] = abs($target['m'][$known] - $item['m'][$known]);
    }
    asort($d);
    return array_slice(array_keys($d), 0, $st['need']);
}

function aiz_l3_public(array $st): array {
    $out = array_intersect_key($st, array_flip([
        'index', 'phase', 'rev', 'need', 'missing', 'target', 'examples', 'chosen', 'estimate', 'feedback',
    ]));
    // Настоящее значение знает только контрольный прибор на другом берегу.
    if (!in_array($st['phase'], ['review', 'done'], true)) {
        $out['target']['m'][$st['missing']] = null;
    }
    return $out;
}

function aiz_l3_act(array &$st, array $body): array {
    $rev = $body['rev'] ?? null;
    if (!is_int($rev) || $rev < 0 || $rev > $st['rev']) return ['error' => 'Обнови показания'];
    if ($rev < $st['rev']) return ['play' => aiz_l3_public($st)];
    $action = $body['do'] ?? null;
    if ($action !== $st['phase'] || $action === 'done') return ['error' => 'Закончи текущий шаг'];
    switch ($action) {
        case 'pickup':
            $st['phase'] = 'dock';
            break;
        case 'dock':
            $st['phase'] = 'search';
            break;
        case 'search':
            $id = $body['id'] ?? null;
            if (!is_int($id) || !isset($st['examples'][$id]) || in_array($id, $st['chosen'], true)) {
                return ['error' => 'Выбери другой образец'];
            }
            if (!in_array($id, aiz_l3_neighbors($st), true)) {
                $st['errors']++;
                $st['feedback'] = $st['examples'][$id]['kind'] !== $st['target']['kind'] ? 'kind' : 'distance';
                break;
            }
            $st['feedback'] = null;
            $st['chosen'][] = $id;
            if (count($st['chosen']) === $st['need']) {
                $sum = 0;
                foreach ($st['chosen'] as $i) $sum += $st['examples'][$i]['m'][$st['missing']];
                $st['estimate'] = $sum / $st['need'];
                $st['phase'] = 'cross';
            }
            break;
        case 'cross':
            $st['checks'][] = ['field' => $st['missing'], 'estimate' => $st['estimate'], 'actual' => $st['target']['m'][$st['missing']]];
            $st['phase'] = 'review';
            break;
        case 'review':
            if ($st['index'] === 2) {
                $st['phase'] = 'done';
            } else {
                $st = aiz_l3_mission($st['index'] + 1) + $st;
            }
            break;
        default:
            return ['error' => 'Нет такого действия'];
    }
    $st['rev']++;
    return ['play' => aiz_l3_public($st)];
}

function aiz_l3_summary(array $st): array {
    return ['checked' => count($st['checks']), 'checks' => $st['checks'], 'mistakes' => $st['errors']];
}
