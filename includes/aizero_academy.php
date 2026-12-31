<?php
/** Академия роботов. Прежняя модель выбирает место, новая — приём.
 * За каждую попытку обновляется только оценка выбранного приёма для этого броска. */
const AIZ_ACADEMY_MIN_MS = 18000;
const AIZ_COACHES = ['dash', 'shield', 'jump'];

function aiz_academy_memory(array $memory): array {
    $net = $memory['net'] ?? null;
    if (count($net['in'][0] ?? []) !== 2) $net = aiz_trick_init($memory)['net'];
    $base = ['net'=>$net,'weights'=>$memory['trick']['weights']];
    $motion = $memory['motion']['weight'];
    return compact('base','motion');
}

function aiz_academy_init(array $memory): array {
    // Вид броска, цвет, молния, расстояние до отбойника и сектор после отскока.
    $rounds = [
        [['fast','blue',false,0,0]],
        [['heavy','blue',true,0,0],['fast','red',false,0,0]],
        [['high','red',true,random_int(39,53),1],['fast','red',true,0,0],['heavy','blue',false,random_int(32,46),0]],
        [['heavy','red',false,random_int(38,59),-1],['high','blue',false,0,0],['fast','blue',true,0,0]],
    ];
    foreach ([1,2,3] as $i) shuffle($rounds[$i]);
    $scores = array_fill_keys(['fast','heavy','high'],array_fill_keys(AIZ_COACHES,0.0));
    return aiz_academy_memory($memory) + [
        'phase'=>'coach','rev'=>0,'round'=>0,'rounds'=>$rounds,
        'fixed'=>[],'scores'=>$scores,'last'=>[],'saves'=>0,'count'=>0,'botSaves'=>0,
    ];
}

function aiz_academy_shot(array $st, array $spec): array {
    [$kind,$color,$bolt,$distance,$sector] = $spec;
    $initial = aiz_trick_score($st['base'],$color,$bolt)>=0 ? 1 : -1;
    $first = $initial*$distance;
    $target = $distance ? $sector : aiz_trick_side($color,$bolt);
    $second = ($first+$target*AIZ_MOTION_STEP)/2;
    $prediction = aiz_motion_predict(compact('initial','first','second'),$st['motion']);
    return compact('kind','color','bolt','first','second','target','prediction');
}

function aiz_academy_public(array $st): array {
    $p = array_intersect_key($st,array_flip(['phase','rev','round','last','saves','count','botSaves']));
    $p['slots'] = [];
    foreach ($st['rounds'][$st['round']] ?? [] as $i=>$shot) {
        $p['slots'][] = ['kind'=>$shot[0],'color'=>$shot[1],'bolt'=>$shot[2],'fixed'=>$st['fixed'][$i] ?? null];
    }
    $p['coaches'] = array_slice(AIZ_COACHES,0,$st['round']<2 ? 2 : 3);
    return $p;
}

function aiz_academy_resolve(array $st, array $spec, ?string $move=null): array {
    $shot = aiz_academy_shot($st,$spec);
    $kind = $shot['kind'];
    if ($move===null) {
        $values=$st['scores'][$kind];
        $move=array_search(max($values),$values,true);
    }
    // Быстрый бросок требует скорости, тяжёлый — упора, высокий — высоты.
    $reached = $shot['prediction']===$shot['target'] && ($kind!=='fast' || $move==='dash');
    $height = ($kind==='high')===($move==='jump');
    $held = $kind!=='heavy' || $move==='shield';
    $saved = $reached && $height && $held;
    return $shot + compact('move','saved','reached','height');
}

function aiz_academy_attempt(array &$st, int $slot, ?string $move=null): void {
    $train = $move!==null;
    $shot = aiz_academy_resolve($st,$st['rounds'][$st['round']][$slot],$move);
    $kind = $shot['kind'];
    $move = $shot['move'];
    $saved = $shot['saved'];
    if ($train) {
        $value = $st['scores'][$kind][$move];
        $reward = $saved ? 1 : -1;
        $st['scores'][$kind][$move] += .6*($reward-$value);
        $st['count']++;
        if ($saved) $st['saves']++;
    } elseif ($saved) $st['botSaves']++;
    if ($saved || !$train) $st['fixed'][$slot]=$move;
    $st['last'][] = $shot + compact('slot');
}

function aiz_academy_act(array &$st, array $body): array {
    $rev=$body['rev'] ?? null;
    if (!is_int($rev) || $rev<0 || $rev>$st['rev']) return ['error'=>'Обнови игру'];
    if ($rev<$st['rev']) return ['play'=>aiz_academy_public($st)];
    if ($st['phase']==='done' || ($body['do'] ?? '')!==$st['phase']) return ['error'=>'Тренировка завершена'];
    $slots=$st['rounds'][$st['round']];
    if ($st['phase']==='coach') {
        $plan=$body['plan'] ?? null;
        if (!is_array($plan) || count($plan)!==count($slots)) return ['error'=>'Заполни все места'];
        $allowed=aiz_academy_public($st)['coaches'];
        foreach ($slots as $i=>$_) {
            $move=$plan[$i] ?? null;
            if (!in_array($move,$allowed,true) || ($st['fixed'][$i] ?? $move)!==$move) {
                return ['error'=>'Проверь расстановку тренеров'];
            }
        }
        if (count(array_unique($plan))!==count($plan)) return ['error'=>'Один тренер на один бросок'];
        $st['last']=[];
        foreach ($slots as $i=>$_) {
            if (!isset($st['fixed'][$i])) aiz_academy_attempt($st,$i,$plan[$i]);
        }
    } else {
        $i=$body['slot'] ?? null;
        if (!is_int($i) || !isset($slots[$i]) || isset($st['fixed'][$i])) return ['error'=>'Выбери другую шайбу'];
        $st['last']=[];
        aiz_academy_attempt($st,$i);
    }
    if (count($st['fixed'])===count($slots)) {
        $st['fixed']=[];
        $st['round']++;
        if ($st['round']===3) $st['phase']='test';
        if ($st['round']===4) $st['phase']='done';
    }
    $st['rev']++;
    return ['play'=>aiz_academy_public($st)];
}

function aiz_academy_summary(array $st): array {
    return array_intersect_key($st,array_flip(['scores','saves','count','botSaves']));
}
