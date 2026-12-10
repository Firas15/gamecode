<?php
/**
 * ============================================================
 *  AI ZERO — уровень 1 «Пробуждение»: первая модель
 *
 *  Чему учит: модель не видит мир — только числа с датчиков.
 *  Признаки (измерения) + метка (правильный ответ от человека) =
 *  обучающий пример. Обученная модель узнаёт новый объект, ища
 *  самый похожий пример (метод ближайшего соседа, 1-NN), и знает
 *  только то, что было в данных.
 *
 *  Ход уровня (всё решает сервер, браузер присылает только действия):
 *    wire   — подключить три датчика к портам НУЛИКА (порядок портов
 *             перемешан, неверный порт — промах).
 *    decode — 5 фруктов обучающей выборки. Для каждого:
 *               chips — разложить показания по признакам, мусор и
 *                       числа без единиц — в «шум»;
 *               label — назвать фрукт (метка).
 *             В выборке всегда есть банан и лимон: оба жёлтые,
 *             различить их можно только по нескольким признакам.
 *    exam   — 3 скрытых фрукта, видны только признаки. Игрок может
 *             угадать сам, потом отвечает НУЛИК (ближайшая строка).
 *               1) знакомый фрукт — модель права;
 *               2) банан или лимон — цвет одинаковый, решает размер;
 *               3) фрукт, которого нет в выборке, — модель ошибается.
 *    done   — уровень можно завершить.
 *
 *  Проиграть нельзя: промахи только пишутся в итог попытки.
 *  Состояние уровня лежит в сессии рядом с раном ($g['play']).
 * ============================================================
 */

// какой датчик какой признак измеряет
const AIZ_L1_PLUGS = ['camera' => 'color', 'scale' => 'weight', 'ruler' => 'size'];
const AIZ_L1_SLOTS = ['weight', 'size', 'color', 'noise'];

// фрукты: цвет, вес (г) и размер (см) — в разумных пределах.
// Цвета у всех, кроме банана и лимона, разные.
const AIZ_L1_FRUITS = [
    'apple'  => ['color' => 'красный',    'w' => [140, 200], 's' => [7, 9]],
    'banana' => ['color' => 'жёлтый',     'w' => [110, 150], 's' => [17, 21]],
    'pear'   => ['color' => 'зелёный',    'w' => [150, 210], 's' => [9, 12]],
    'orange' => ['color' => 'оранжевый',  'w' => [170, 240], 's' => [7, 9]],
    'lemon'  => ['color' => 'жёлтый',     'w' => [90, 130],  's' => [6, 8]],
    'plum'   => ['color' => 'фиолетовый', 'w' => [30, 60],   's' => [4, 5]],
    'kiwi'   => ['color' => 'коричневый', 'w' => [70, 100],  's' => [5, 7]],
];
const AIZ_L1_PAIR  = ['banana', 'lemon'];   // одного цвета — всегда в выборке
const AIZ_L1_NOISE = ['#@!', 'ERR', '0000', '~~~', '%&*', '???', '0x7F', '10110', '!!!', '<?>', '@@@', 'FFFF'];

// сколько шума у каждого из 5 фруктов и сколько из него — «голые» числа
// без единиц (с третьего фрукта: «47» — чего? это тоже шум)
const AIZ_L1_PLAN = [[1, 0], [1, 0], [1, 1], [2, 1], [2, 1]];

// быстрее не пройти даже без ошибок: провода, 22 фишки, 5 меток, экзамен
const AIZ_L1_MIN_MS = 30000;

/** Случайные признаки фрукта: ['weight' => 163, 'size' => 9, 'color' => 'красный'] */
function aiz_l1_measure(string $kind): array {
    $f = AIZ_L1_FRUITS[$kind];
    return [
        'weight' => random_int($f['w'][0], $f['w'][1]),
        'size'   => random_int($f['s'][0], $f['s'][1]),
        'color'  => $f['color'],
    ];
}
function aiz_l1_fmt(array $m): array {
    return ['weight' => $m['weight'] . ' г', 'size' => $m['size'] . ' см', 'color' => $m['color']];
}

function aiz_l1_init(): array {
    $sockets = array_values(AIZ_L1_PLUGS);
    shuffle($sockets);

    // обучающая выборка: банан, лимон и ещё 3 из остальных; 2 оставшихся — «незнакомцы»
    $others = array_values(array_diff(array_keys(AIZ_L1_FRUITS), AIZ_L1_PAIR));
    shuffle($others);
    $train = array_merge(AIZ_L1_PAIR, array_slice($others, 0, 3));
    shuffle($train);
    $unknown = array_slice($others, 3);

    $objs = [];
    foreach (AIZ_L1_PLAN as $i => [$noise, $bare]) {
        $kind = $train[$i];
        $m = aiz_l1_measure($kind);
        $t = aiz_l1_fmt($m);
        $list = [
            ['t' => $t['weight'], 'slot' => 'weight'],
            ['t' => $t['size'],   'slot' => 'size'],
            ['t' => $t['color'],  'slot' => 'color'],
        ];
        $pool = AIZ_L1_NOISE;
        shuffle($pool);
        for ($k = 0; $k < $noise - $bare; $k++) $list[] = ['t' => $pool[$k], 'slot' => 'noise'];
        for ($k = 0; $k < $bare; $k++) $list[] = ['t' => (string)random_int(12, 299), 'slot' => 'noise', 'bare' => true];
        shuffle($list);
        $chips = [];
        foreach ($list as $c) $chips['c' . bin2hex(random_bytes(4))] = $c;
        // варианты метки: верный + 3 других
        $opts = array_values(array_diff(array_keys(AIZ_L1_FRUITS), [$kind]));
        shuffle($opts);
        $opts = array_merge([$kind], array_slice($opts, 0, 3));
        shuffle($opts);
        $objs[] = ['kind' => $kind, 'm' => $m, 'chips' => $chips, 'opts' => $opts, 'stage' => 'chips'];
    }

    // экзамен: знакомый не жёлтый, один из жёлтой пары, незнакомый
    $known = array_values(array_diff($train, AIZ_L1_PAIR));
    $exam = [];
    foreach ([$known[random_int(0, count($known) - 1)], AIZ_L1_PAIR[random_int(0, 1)], $unknown[random_int(0, count($unknown) - 1)]] as $kind) {
        $exam[] = ['kind' => $kind, 'm' => aiz_l1_measure($kind)];
    }

    return [
        'phase'      => 'wire',
        'sockets'    => $sockets,
        'wired'      => [],
        'objs'       => $objs,
        'cur'        => 0,
        'exam'       => $exam,
        'ecur'       => 0,
        'miss'       => 0,
        'wire_miss'  => 0,
        'label_miss' => 0,
        'guess_ok'   => 0,
    ];
}

/** Текущий фрукт для браузера: только тексты фишек, без ответов. */
function aiz_l1_obj(array $st): ?array {
    $o = $st['objs'][$st['cur']] ?? null;
    if (!$o) return null;
    $chips = [];
    foreach ($o['chips'] as $id => $c) {
        if (empty($c['placed'])) $chips[] = ['id' => $id, 't' => $c['t']];
    }
    return ['n' => $st['cur'] + 1, 'of' => count($st['objs']), 'fruit' => $o['kind'], 'chips' => $chips];
}

/** Метки обучающей выборки по порядку строк таблицы. */
function aiz_l1_train_kinds(array $st): array {
    return array_column($st['objs'], 'kind');
}

/** Скрытый фрукт экзамена: только признаки. */
function aiz_l1_exam_item(array $st): ?array {
    $e = $st['exam'][$st['ecur']] ?? null;
    if (!$e) return null;
    $opts = array_values(array_unique(aiz_l1_train_kinds($st)));
    $opts[] = 'other';
    return ['n' => $st['ecur'] + 1, 'of' => count($st['exam']), 'f' => aiz_l1_fmt($e['m']), 'options' => $opts];
}

/**
 * Модель НУЛИКА — ближайший сосед: какая строка выборки больше всего похожа.
 * Расстояние: разница веса (на 60 г) + разница размера (на 4 см) +
 * 3 за другой цвет. Цвет весомее — у разных фруктов он почти всегда разный,
 * а там, где одинаковый (банан и лимон), решают вес и размер.
 */
function aiz_l1_distance(array $a, array $b): float {
    return abs($a['weight'] - $b['weight']) / 60
        + abs($a['size'] - $b['size']) / 4
        + ($a['color'] === $b['color'] ? 0 : 3);
}

function aiz_l1_predict(array $st, array $m): array {
    $best = -1; $bd = INF;
    foreach ($st['objs'] as $i => $o) {
        $d = aiz_l1_distance($o['m'], $m);
        if ($d < $bd) { $bd = $d; $best = $i; }
    }
    $o = $st['objs'][$best]['m'];
    // какие признаки «совпали» — робот назовёт их, объясняя ответ
    $same = [];
    if ($o['color'] === $m['color']) $same[] = 'color';
    if (abs($o['weight'] - $m['weight']) <= max($o['weight'], $m['weight']) * 0.2) $same[] = 'weight';
    if (abs($o['size'] - $m['size']) <= max($o['size'], $m['size']) * 0.2) $same[] = 'size';
    return ['row' => $best + 1, 'name' => $st['objs'][$best]['kind'], 'same' => $same];
}

/** Что браузер видит в начале уровня. */
function aiz_l1_public(array $st): array {
    return ['phase' => $st['phase'], 'sockets' => $st['sockets'], 'plugs' => array_keys(AIZ_L1_PLUGS)];
}

/** Действие игрока. Ошибка — ['error' => текст]. */
function aiz_l1_act(array &$st, array $body): array {
    $do = (string)($body['do'] ?? '');

    // ---------- подключить датчик к порту ----------
    if ($do === 'wire') {
        if ($st['phase'] !== 'wire') return ['error' => 'Датчики уже подключены'];
        $plug = (string)($body['plug'] ?? '');
        $sock = (int)($body['socket'] ?? -1);
        if (!isset(AIZ_L1_PLUGS[$plug]) || $sock < 0 || $sock >= count($st['sockets'])) return ['error' => 'Нет такого провода'];
        if (isset($st['wired'][$plug])) return ['error' => 'Этот датчик уже подключён'];
        if (in_array($sock, $st['wired'], true)) return ['error' => 'Порт уже занят'];
        if ($st['sockets'][$sock] !== AIZ_L1_PLUGS[$plug]) {
            $st['wire_miss']++;
            return ['right' => false, 'phase' => $st['phase']];
        }
        $st['wired'][$plug] = $sock;
        $out = ['right' => true];
        if (count($st['wired']) === count(AIZ_L1_PLUGS)) {
            $st['phase'] = 'decode';
            $out['obj'] = aiz_l1_obj($st);
        }
        return $out + ['phase' => $st['phase']];
    }

    // ---------- положить фишку в ячейку или в шум ----------
    if ($do === 'place') {
        $cur = (int)$st['cur'];
        if ($st['phase'] !== 'decode' || ($st['objs'][$cur]['stage'] ?? '') !== 'chips') return ['error' => 'Сейчас нечего раскладывать'];
        $id = (string)($body['chip'] ?? '');
        $slot = (string)($body['slot'] ?? '');
        $c = $st['objs'][$cur]['chips'][$id] ?? null;
        if (!$c || !empty($c['placed']) || !in_array($slot, AIZ_L1_SLOTS, true)) return ['error' => 'Нет такой фишки'];

        if ($c['slot'] !== $slot) {
            $st['miss']++;
            // почему не туда — робот объяснит
            if ($c['slot'] === 'noise') $why = !empty($c['bare']) ? 'bare' : 'noise';
            else $why = $slot === 'noise' ? 'real' : 'slot';
            $out = ['right' => false, 'why' => $why, 'phase' => $st['phase']];
            if ($why === 'slot') $out['want'] = $c['slot'];
            return $out;
        }

        $st['objs'][$cur]['chips'][$id]['placed'] = true;
        $out = ['right' => true, 'slot' => $slot];
        $left = 0;
        foreach ($st['objs'][$cur]['chips'] as $x) if (empty($x['placed'])) $left++;
        if ($left === 0) {
            // признаки собраны — строка таблицы готова, нужна метка
            $st['objs'][$cur]['stage'] = 'label';
            $out['obj_done'] = true;
            $out['row'] = aiz_l1_fmt($st['objs'][$cur]['m']);
            $out['options'] = $st['objs'][$cur]['opts'];
        }
        return $out + ['phase' => $st['phase']];
    }

    // ---------- метка: что это за фрукт ----------
    if ($do === 'label') {
        $cur = (int)$st['cur'];
        if ($st['phase'] !== 'decode' || ($st['objs'][$cur]['stage'] ?? '') !== 'label') return ['error' => 'Сейчас нечего размечать'];
        $name = (string)($body['name'] ?? '');
        if (!in_array($name, $st['objs'][$cur]['opts'], true)) return ['error' => 'Нет такого варианта'];
        if ($name !== $st['objs'][$cur]['kind']) {
            $st['label_miss']++;
            return ['right' => false, 'phase' => $st['phase']];
        }
        $st['objs'][$cur]['stage'] = 'done';
        $st['cur'] = $cur + 1;
        $out = ['right' => true, 'label' => $name];
        if ($st['cur'] >= count($st['objs'])) {
            $st['phase'] = 'exam';
            $out['exam'] = aiz_l1_exam_item($st);
        } else {
            $out['obj'] = aiz_l1_obj($st);
        }
        return $out + ['phase' => $st['phase']];
    }

    // ---------- экзамен: догадка игрока, ответ модели, правда ----------
    if ($do === 'exam') {
        if ($st['phase'] !== 'exam') return ['error' => 'Экзамен ещё не начался'];
        $e = $st['exam'][$st['ecur']];
        $known = in_array($e['kind'], aiz_l1_train_kinds($st), true);
        $guess = (string)($body['guess'] ?? '');
        $item = aiz_l1_exam_item($st);
        if ($guess !== '' && !in_array($guess, $item['options'], true)) return ['error' => 'Нет такого варианта'];
        $playerRight = null;
        if ($guess !== '') {
            $playerRight = $guess === $e['kind'] || ($guess === 'other' && !$known);
            if ($playerRight) $st['guess_ok']++;
        }
        $p = aiz_l1_predict($st, $e['m']);
        $out = [
            'player'       => $guess === '' ? null : $guess,
            'player_right' => $playerRight,
            'robot'        => $p + ['right' => $p['name'] === $e['kind']],
            'truth'        => $e['kind'],
            'known'        => $known,
        ];
        $st['ecur']++;
        if ($st['ecur'] >= count($st['exam'])) $st['phase'] = 'done';
        else $out['next'] = aiz_l1_exam_item($st);
        return $out + ['phase' => $st['phase']];
    }

    return ['error' => 'Неизвестное действие'];
}

/** Итог попытки для журнала. */
function aiz_l1_summary(array $st): array {
    return [
        'phase'      => $st['phase'],
        'miss'       => (int)$st['miss'],
        'wire_miss'  => (int)$st['wire_miss'],
        'label_miss' => (int)$st['label_miss'],
        'guess_ok'   => (int)$st['guess_ok'],
        'objs_done'  => (int)$st['cur'],
        'exam_done'  => (int)$st['ecur'],
        'train'      => array_column($st['objs'], 'kind'),
        'exam'       => array_column($st['exam'], 'kind'),
    ];
}
