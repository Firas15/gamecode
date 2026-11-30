<?php
require_once dirname(__DIR__) . '/includes/auth.php';
header('Content-Type: application/json');
header('Cache-Control: no-store');

if (isLoggedIn()) {
    $u = getCurrentUser();
    $uid = (int)($u['id'] ?? 0);
    $equipped = gc_shop_equipped($uid);

    // Серия для значка в шапке. null — миграция ещё не прогнана.
    $streakRow = gc_streak_row($uid);
    $streak = null;
    if ($streakRow !== null) {
        $st = gc_streak_state($streakRow);
        $streak = [
            'state'        => $st['state'],
            'current'      => $st['current'],
            'best'         => $st['best'],
            'look'         => $st['look'],
            'freezes'      => $st['freezes'],
            'rescue'       => $st['rescue'],
            'daysToReward' => $st['days_to_reward'],
            'rewardCoins'  => $st['reward_coins'],
        ];
    }

    echo json_encode([
        'loggedIn'     => true,
        'nickname'     => $u['nickname'] ?? '',
        'avatarEmoji'  => $u['avatar_emoji'] ?? '👾',
        'gamesPlayed'  => (int)($u['games_played'] ?? 0),
        'bestScore'    => (int)($u['best_score'] ?? 0),
        'banned'       => !empty($u['banned']),
        'coins'        => gc_shop_coins($uid),
        // Папка спрайтов надетого скина. Пустая строка — базовый персонаж.
        // Игры статические, поэтому узнать свой скин они могут только отсюда.
        'skinDir'      => gc_shop_skin_dir($equipped['skin']),
        'frameCss'     => gc_shop_frame_css($equipped['frame']),
        'titleText'    => gc_shop_title_text($equipped['title']),
        'streak'       => $streak,
        // «День засчитан / награда» после партии — показывается один раз
        'streakFlash'  => gc_streak_flash_take(),
    ], JSON_UNESCAPED_UNICODE);
} else {
    echo json_encode(['loggedIn' => false]);
}
