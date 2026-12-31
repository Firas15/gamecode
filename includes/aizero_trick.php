<?php
/** «Перехитри Нулика». Ледяное кольцо оставляет бросок обычным,
 * молния меняет сторону. Модель не получает физический результат до удара. */
const AIZ_TRICK_MIN_MS = 14000;

function aiz_trick_init(array $memory): array {
    $net = $memory['net'] ?? null;
    // Старые тестовые сохранения до смены цветов имели два входа.
    if (count($net['in'][0] ?? []) !== 2) {
        $net = aiz_hockey_train(array_map(
            static fn($s) => ['color' => $s['color'], 'side' => $s['to'] < 0 ? -1 : 1],
            aiz_hockey_init()['shots']
        ));
    }
    $test = [];
    foreach (['blue', 'red'] as $color) {
        foreach ([false, true] as $bolt) $test[] = [$color, $bolt];
    }
    shuffle($test);
    return [
        'phase'=>'shoot', 'rev'=>0, 'step'=>0, 'count'=>0, 'botSaves'=>0,
        'last'=>null, 'net'=>$net, 'weights'=>['blue'=>0, 'red'=>0],
        'samples'=>[], 'rounds'=>array_merge([['blue',false],['blue',true],['red',true]], $test),
    ];
}

function aiz_trick_side(string $color, bool $bolt): int {
    return ($color === 'blue' ? -1 : 1) * ($bolt ? -1 : 1);
}

function aiz_trick_score(array $st, string $color, bool $bolt): float {
    $base = aiz_hockey_forward($st['net'], ['color'=>$color])[0];
    return $base + ($bolt ? $st['weights'][$color] : 0);
}

function aiz_trick_public(array $st): array {
    $p = array_intersect_key($st, array_flip(['phase','rev','step','last','count','botSaves']));
    $p['learned'] = count($st['samples']);
    if ($st['phase'] === 'shoot') {
        [$color, $bolt] = $st['rounds'][$st['step']];
        $p['color'] = $color;
        $p['target'] = $st['step'] >= 3 ? aiz_trick_side($color, $bolt) : null;
    }
    return $p;
}

function aiz_trick_act(array &$st, array $body): array {
    $rev = $body['rev'] ?? null;
    if (!is_int($rev) || $rev < 0 || $rev > $st['rev']) return ['error'=>'Обнови игру'];
    if ($rev < $st['rev']) return ['play'=>aiz_trick_public($st)];
    if ($st['phase']==='done' || ($body['do'] ?? '') !== $st['phase']) return ['error'=>'Ход уже завершён'];

    if ($st['phase'] === 'shoot') {
        [$color,$required] = $st['rounds'][$st['step']];
        $bolt = $body['bolt'] ?? null;
        if (!is_bool($bolt) || ($st['step'] < 2 && $bolt !== $required)) return ['error'=>'Выбери кольцо на льду'];
        $prediction = aiz_trick_score($st,$color,$bolt) >= 0 ? 1 : -1;
        $side = aiz_trick_side($color,$bolt);
        $hit = $bolt === $required;
        $st['last'] = compact('color','bolt','prediction','side','hit');
        $st['count']++;
        if ($prediction !== $side) {
            $st['phase'] = 'label';
        } elseif ($hit) {
            if ($st['step'] >= 3) $st['botSaves']++;
            $st['step']++;
        }
    } else {
        $shot = $st['last'];
        $side = $body['side'] ?? null;
        if (!in_array($side, [-1,1], true)) return ['error'=>'Покажи сторону ворот'];
        if ($shot['side'] === $side) {
            $color = $shot['color'];
            $st['samples'][] = ['color'=>$color, 'bolt'=>true, 'side'=>$side];
            // Замораживаем сеть первого уровня. Два новых бинарных признака
            // «синяя с молнией» и «красная с молнией» дают поправку к её выходу.
            // Обучаем активный вес по логистической ошибке на размеченном броске.
            for ($i=0; $i<32; $i++) {
                $score = aiz_trick_score($st,$color,true);
                $st['weights'][$color] += .5 * (($side > 0 ? 1 : 0) - 1/(1+exp(-$score)));
            }
            $st['last']['replay'] = aiz_trick_score($st,$color,true) >= 0 ? 1 : -1;
            $st['phase'] = 'shoot';
            $st['step']++;
        }
    }
    if ($st['step'] === count($st['rounds'])) $st['phase'] = 'done';
    $st['rev']++;
    return ['play'=>aiz_trick_public($st)];
}

function aiz_trick_summary(array $st): array {
    return array_intersect_key($st, array_flip(['count','samples','weights','botSaves']));
}
