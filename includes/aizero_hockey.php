<?php
/** Первый сейв. Координата по горизонтали от -100 до 100.
 * На вход сети идёт только цвет со снимка. Точка попадания
 * используется для разметки после броска и проверки сейва. */
const AIZ_HOCKEY_MIN_MS = 15000;
const AIZ_HOCKEY_SHOTS = 12;
const AIZ_HOCKEY_SAVES = 5;
const AIZ_HOCKEY_TEST = 3;
const AIZ_HOCKEY_REACH = 24;
const AIZ_CAMERA = 0.43;

function aiz_hockey_shot(int $side, bool $test = false, bool $tutorial = false): array {
    $from = $tutorial ? $side * 55 : random_int(-1, 1) * 55;
    $to = $side * ($test ? random_int(17, 34) * 2 + 1 : random_int(16, 36) * 2);
    return [
        'from' => $from, 'to' => $to, 'color' => $side < 0 ? 'blue' : 'red',
        'x' => round($from + ($to - $from) * AIZ_CAMERA, 2),
    ];
}

function aiz_hockey_init(): array {
    $sides = [-1, 1];
    // Две серии, в каждой поровну левых и правых бросков.
    foreach ([2, 3] as $n) {
        $batch = array_merge(array_fill(0, $n, -1), array_fill(0, $n, 1));
        shuffle($batch);
        array_push($sides, ...$batch);
    }
    $shots = [];
    foreach ($sides as $i => $side) $shots[] = aiz_hockey_shot($side, false, $i < 2);
    return [
        'phase' => 'play', 'rev' => 0, 'shots' => $shots, 'count' => 0,
        'saves' => 0, 'streak' => 0, 'best' => 0, 'last' => null,
        'samples' => [], 'net' => null, 'tested' => 0, 'botSaves' => 0,
    ];
}

/** 1 вход (цвет), 4 скрытых нейрона с tanh, один выход (знак задаёт сторону).
 * Последний столбец каждой матрицы — смещение. */
function aiz_hockey_forward(array $net, array $shot): array {
    $inputs = [$shot['color'] === 'blue' ? 1 : -1, 1];
    $hidden = [];
    $score = $net['out'][4];
    foreach ($net['in'] as $i => $w) {
        $hidden[$i] = tanh($w[0]*$inputs[0] + $w[1]);
        $score += $hidden[$i] * $net['out'][$i];
    }
    return [$score, $hidden, $inputs];
}

function aiz_hockey_train(array $samples, ?array &$history=null): array {
    $net = ['in' => [[.1,.1],[.3,0],[-.2,-.1],[-.1,0]], 'out' => [0,0,0,0,0]];
    // Градиентный спуск по логистической ошибке. Проходим примеры
    // несколько раз, включая шайбы, которые игрок не успел отбить.
    for ($epoch = 0; $epoch <= 16; $epoch++) {
        // Положение маркеров на шкале «влево — вправо» до и после каждого прохода.
        if ($history !== null) {
            $frame = [];
            foreach (['blue','red'] as $color) {
                $score = aiz_hockey_forward($net, ['color'=>$color])[0];
                $frame[$color] = round(100/(1+exp(-$score)), 1);
            }
            $history[] = $frame;
        }
        if ($epoch === 16) break;
        foreach ($samples as $s) {
            [$score, $hidden, $inputs] = aiz_hockey_forward($net, $s);
            $delta = .08 * (($s['side'] > 0 ? 1 : 0) - 1 / (1 + exp(-$score)));
            foreach ($hidden as $i => $h) {
                $d = $delta * $net['out'][$i] * (1 - $h*$h);
                foreach ($inputs as $k => $v) $net['in'][$i][$k] += $d * $v;
                $net['out'][$i] += $delta * $h;
            }
            $net['out'][4] += $delta;
        }
    }
    return $net;
}

function aiz_hockey_public(array $st): array {
    $out = array_intersect_key($st, array_flip(['phase','rev','count','saves','streak','best','last','tested','botSaves']));
    $out += ['goal' => AIZ_HOCKEY_SHOTS, 'minimum' => AIZ_HOCKEY_SAVES, 'tests' => AIZ_HOCKEY_TEST,
             'reach' => AIZ_HOCKEY_REACH, 'camera' => AIZ_CAMERA];
    if ($st['phase'] === 'play') $out['shot'] = $st['shots'][$st['count']] ?? $st['extra'];
    if ($st['phase'] === 'test') {
        if (!$st['tested']) $out['history'] = $st['history'] ?? [];
        $out['shot'] = $st['test'][$st['tested']];
        $out['prediction'] = aiz_hockey_forward($st['net'], $out['shot'])[0] >= 0 ? 1 : -1;
    }
    return $out;
}

function aiz_hockey_act(array &$st, array $body): array {
    $rev = $body['rev'] ?? null;
    if (!is_int($rev) || $rev < 0 || $rev > $st['rev']) return ['error' => 'Обнови игру'];
    if ($rev < $st['rev']) return ['play' => aiz_hockey_public($st)];
    if (($body['do'] ?? '') !== $st['phase']) return ['error' => 'Сначала закончи текущий бросок'];

    switch ($st['phase']) {
        case 'play':
            $x = $body['keeper'] ?? null;
            if (!is_int($x) || abs($x) > 100) return ['error' => 'Вратарь за пределами ворот'];
            $shot = $st['shots'][$st['count']] ?? $st['extra'];
            $saved = abs($x - $shot['to']) <= AIZ_HOCKEY_REACH;
            $side = $shot['to'] < 0 ? -1 : 1;
            $st['samples'][] = ['x' => $shot['x'], 'color' => $shot['color'], 'side' => $side];
            // Оставляем исходную серию и не более 12 дополнительных примеров.
            if (count($st['samples']) > 24) array_splice($st['samples'], 12, 1);
            $st['last'] = ['saved' => $saved, 'side' => $side];
            $st['count']++;
            $st['saves'] += (int)$saved;
            $st['streak'] = $saved ? $st['streak'] + 1 : 0;
            $st['best'] = max($st['best'], $st['streak']);
            if ($st['count'] >= AIZ_HOCKEY_SHOTS) {
                if ($st['saves'] >= AIZ_HOCKEY_SAVES) $st['phase'] = 'train';
                else $st['extra'] = aiz_hockey_shot($st['count'] % 2 ? 1 : -1);
            }
            break;
        case 'train':
            $st['history'] = [];
            $st['net'] = aiz_hockey_train($st['samples'], $st['history']);
            $first = random_int(0, 1) ? 1 : -1;
            $st['test'] = [];
            foreach ([$first, -$first, $first] as $side) {
                do { $shot = aiz_hockey_shot($side, true); } while (in_array($shot, $st['test'], true));
                $st['test'][] = $shot;
            }
            $st['phase'] = 'test';
            break;
        case 'test':
            $shot = $st['test'][$st['tested']++];
            $side = aiz_hockey_forward($st['net'], $shot)[0] >= 0 ? 1 : -1;
            $st['botSaves'] += (int)($side * $shot['to'] > 0);
            if ($st['tested'] === AIZ_HOCKEY_TEST) $st['phase'] = 'done';
            break;
        default:
            return ['error' => 'Тренировка окончена'];
    }
    $st['rev']++;
    return ['play' => aiz_hockey_public($st)];
}

function aiz_hockey_summary(array $st): array {
    return array_intersect_key($st, array_flip(['count','saves','best','botSaves','samples','net']));
}
