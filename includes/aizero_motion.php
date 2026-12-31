<?php
/** Слепая зона. Между снимками и до линии ворот проходит одинаковое время.
 * Обучаем величину продолжения пути по размеченным игроком эпизодам. */
const AIZ_MOTION_MIN_MS = 16000;
const AIZ_MOTION_LESSONS = 5;
const AIZ_MOTION_TESTS = 4;
const AIZ_MOTION_STEP = 56;

function aiz_motion_init(array $memory): array {
    // Для ранних сохранений берём ту же версию сети, что использовала дуэль.
    $net = $memory['net'] ?? null;
    if (count($net['in'][0] ?? []) !== 2) $net = aiz_trick_init($memory)['net'];
    $base = ['net'=>$net, 'weights'=>$memory['trick']['weights']];
    // Цвет, молния, расстояние до отбойника (0 — свободный лёд), сектор ворот.
    // Два одинаковых последних положения, но противоположное движение.
    $rounds = [['blue',false,56,1], ['blue',true,56,-1]];
    $practice = [
        ['red',false,random_int(40,60),0],
        ['red',true,random_int(19,28),-1],
        ['blue',true,random_int(27,45),-1],
    ];
    shuffle($practice);
    $tests = [
        ['red',true,0,-1],
        ['blue',false,random_int(31,39),0],
        ['blue',true,random_int(48,55),-1],
        ['red',true,random_int(29,40),1],
    ];
    shuffle($tests);
    return [
        'phase'=>'rewind', 'rev'=>0, 'count'=>0, 'guesses'=>0, 'botSaves'=>0, 'weight'=>0.,
        'base'=>$base, 'rounds'=>array_merge($rounds,$practice,$tests),
        'samples'=>[], 'last'=>null, 'errors'=>0,
    ];
}

function aiz_motion_shot(array $st): array {
    [$color,$bolt,$distance,$sector] = $st['rounds'][$st['count']];
    $initial = aiz_trick_score($st['base'],$color,$bolt) >= 0 ? 1 : -1;
    $first = $initial * $distance;
    $second = ($first + $sector*AIZ_MOTION_STEP)/2;
    return compact('color','bolt','initial','first','second');
}

function aiz_motion_predict(array $shot, float $weight): int {
    if (!$shot['first']) return $shot['initial'];
    $estimate = $shot['second'] + $weight * ($shot['second'] - $shot['first']);
    return max(-1, min(1, (int)round($estimate / AIZ_MOTION_STEP)));
}

function aiz_motion_public(array $st): array {
    $p = array_intersect_key($st,array_flip(['phase','rev','count','guesses','botSaves','last','errors']));
    $p += ['lessons'=>AIZ_MOTION_LESSONS,'tests'=>AIZ_MOTION_TESTS,'spacing'=>AIZ_MOTION_STEP];
    if ($st['phase'] !== 'done') {
        $p['shot'] = aiz_motion_shot($st);
    }
    return $p;
}

function aiz_motion_act(array &$st, array $body): array {
    $rev = $body['rev'] ?? null;
    if (!is_int($rev) || $rev<0 || $rev>$st['rev']) return ['error'=>'Обнови игру'];
    if ($rev<$st['rev']) return ['play'=>aiz_motion_public($st)];
    if ($st['phase']==='done' || ($body['do'] ?? '')!==$st['phase']) return ['error'=>'Сначала закончи текущий эпизод'];
    $shot = aiz_motion_shot($st);
    $answer = $st['rounds'][$st['count']][3];
    switch ($st['phase']) {
        case 'rewind':
            // Номер кадра на записи. Захват вблизи метки привязывается к кадру 100.
            $frame = $body['frame'] ?? null;
            if (!is_int($frame) || abs($frame-100)>16) return ['error'=>'Найди кадр на жёлтой линии'];
            $st['phase']='trace';
            break;
        case 'trace':
            $choice=$body['sector'] ?? null;
            if (!in_array($choice,[-1,0,1],true)) return ['error'=>'Выбери участок ворот'];
            $st['last']=['hit'=>$choice===$answer,'choice'=>$choice];
            if ($choice!==$answer) {
                $st['errors']++;
                break;
            }
            $st['samples'][]=['first'=>$shot['first'],'second'=>$shot['second'],'sector'=>$choice];
            // Один обучаемый вес. Шаг градиентного спуска по квадрату ошибки
            // на парах кадров. Без смещения вес не меняется.
            foreach ($st['samples'] as $s) {
                $delta=($s['second']-$s['first'])/AIZ_MOTION_STEP;
                $prediction=$s['second']/AIZ_MOTION_STEP+$st['weight']*$delta;
                $st['weight']+=.65*($s['sector']-$prediction)*$delta;
            }
            $st['count']++;
            $st['phase']=$st['count']===AIZ_MOTION_LESSONS?'test':'rewind';
            break;
        case 'test':
            // На проверке ответы игрока не используются для дообучения.
            $guess=$body['sector'] ?? null;
            if (!in_array($guess,[-1,0,1],true)) return ['error'=>'Выбери участок ворот'];
            $prediction=aiz_motion_predict($shot,$st['weight']);
            $st['last']=['hit'=>$prediction===$answer,'sector'=>$answer,'prediction'=>$prediction];
            $st['guesses']+=(int)($guess===$answer);
            $st['botSaves']+=(int)$st['last']['hit'];
            $st['count']++;
            if ($st['count']===count($st['rounds'])) $st['phase']='done';
            break;
    }
    $st['rev']++;
    return ['play'=>aiz_motion_public($st)];
}

function aiz_motion_summary(array $st): array {
    return array_intersect_key($st,array_flip(['count','guesses','botSaves','errors','samples','weight']));
}
