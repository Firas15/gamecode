<?php
/** Финал. Замораживаем память на весь матч. Игрок управляет нападающим,
 * а сторона, приём и результат сейва вычисляются по пройденным урокам. */
const AIZ_FINAL_MIN_MS = 8500;
const AIZ_FINAL_GOALS = 4;

function aiz_final_init(array $memory): array {
    $st = aiz_academy_memory($memory) + [
        'scores'=>$memory['academy']['scores'],
        'phase'=>'attack','rev'=>0,'ours'=>0,'theirs'=>0,'botSaves'=>0,'blocks'=>0,
        'shots'=>0,'last'=>null,'deck'=>[], 'incoming'=>null,'lanes'=>[],
    ];
    aiz_final_serve($st);
    return $st;
}

function aiz_final_serve(array &$st): void {
    // Даже при четырёх голах подряд встречаются все приёмы и оба типа траекторий.
    if (!$st['deck']) {
        $color = random_int(0,1) ? 'blue' : 'red';
        $d = random_int(0,1) ? 1 : -1;
        $st['deck'] = [
            ['fast',$color,false,0,0],
            ['heavy',$color,true,0,0],
            ['high',$d>0?'blue':'red',false,random_int(31,53),$d],
            [random_int(0,1)?'high':'heavy',$d>0?'red':'blue',true,random_int(32,54),$d],
        ];
        if ($st['shots']) shuffle($st['deck']);
    }
    $spec = array_shift($st['deck']);
    $st['incoming'] = aiz_academy_resolve($st,$spec);
    $st['shots']++;
    // На добивании свободен угол напротив вратаря.
    if ($st['phase']==='cover') {
        $st['corner'] = -$st['incoming']['target']*($st['shots']<=2 ? 52 : random_int(28,61));
    }
    aiz_final_defence($st);
}

function aiz_final_defence(array &$st): void {
    $n = min(3,$st['ours']);
    // У «Бури» короткая память. Два броска подряд в одну зону — вратарь ждёт там.
    $lanes=$st['lanes'];
    $read=count($lanes)===2 && $lanes[0]===$lanes[1] ? $lanes[0] : null;
    $st['line'] = [
        'read'=>$read,'start'=>random_int(0,628)/100, 'speed'=>1.65+.37*$n,
        'offset'=>random_int(0,628)/100, 'guard'=>$n>0 || $st['theirs']>=2,
        'limit'=>$st['rev']===0 ? 0 : 7500-900*$n,
        'coverMs'=>$st['shots']<=2 ? 2900 : 2040-180*$n,
        'radius'=>$st['shots']<=2 ? 23 : 19-$n,
    ];
}

function aiz_final_public(array $st): array {
    return ['goal'=>AIZ_FINAL_GOALS] + array_intersect_key($st,array_flip([
        'phase','rev','ours','theirs','botSaves','blocks','incoming','line','corner','last'
    ]));
}

function aiz_final_act(array &$st, array $body): array {
    $rev=$body['rev'] ?? null;
    if (!is_int($rev) || $rev<0 || $rev>$st['rev']) return ['error'=>'Обнови игру'];
    if ($rev<$st['rev']) return ['play'=>aiz_final_public($st)];
    $phase=$st['phase'];
    if (!in_array($phase,['attack','cover'],true) || ($body['do'] ?? '')!==$phase) {
        return ['error'=>'Сейчас другой игровой момент'];
    }
    $x=$body['x'] ?? null;
    $ms=$body['ms'] ?? null;
    if (!is_int($x) || abs($x)>70 || !is_int($ms) || $ms<0 || $ms>86400000) {
        return ['error'=>'Проверь позицию на льду'];
    }
    $line=$st['line'];
    $incoming=$st['incoming'];
    $st['incoming']=null;
    $st['rev']++;
    if ($incoming && $incoming['saved']) $st['botSaves']++;
    if ($incoming && !$incoming['saved']) {
        $st['last']=['event'=>'miss'];
        $st['theirs']++;
    } elseif ($phase==='attack') {
        // Координаты соперников в момент броска. Клиент передаёт только время и позицию.
        $t=$ms*.001*$line['speed'];
        $keeper=$line['read']!==null ? $line['read']*47 : (int)round(54*sin($line['start']+$t));
        $guard=$line['guard'] ? (int)round(60*sin($line['offset']-1.23*$t)) : null;
        if ($line['limit'] && $ms>=$line['limit']) $event='steal';
        elseif ($guard!==null && abs($x-$guard)<=16) $event='guard';
        elseif (abs($x-$keeper)<=24) $event='stop';
        else $event='goal';
        if ($event!=='steal') {
            $st['lanes'][]=abs($x)<=23 ? 0 : ($x<0 ? -1 : 1);
            if (count($st['lanes'])>2) array_shift($st['lanes']);
        }
        $st['last']=compact('event','keeper','guard','x');
        if ($event==='goal') $st['ours']++;
    } else {
        $saved=abs($x-$st['corner'])<=$line['radius'] && $ms<=$line['coverMs'];
        $st['last']=['event'=>$saved?'block':'against','x'=>$x,'corner'=>$st['corner']];
        if ($saved) $st['blocks']++;
        else $st['theirs']++;
    }
    unset($st['corner']);
    if ($st['ours']>=AIZ_FINAL_GOALS) $st['phase']='done';
    elseif ($st['theirs']>=AIZ_FINAL_GOALS) $st['phase']='lost';
    elseif ($st['last']['event']==='block') {
        $st['phase']='attack';
        aiz_final_defence($st);
    } else {
        $st['phase']=in_array($st['last']['event'],['against','miss'],true)?'attack':'cover';
        aiz_final_serve($st);
    }
    return ['play'=>aiz_final_public($st)];
}

function aiz_final_summary(array $st): array {
    return array_intersect_key($st,array_flip(['ours','theirs','botSaves','blocks']));
}
