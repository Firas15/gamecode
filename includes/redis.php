<?php
/**
 * Подключить в includes/db.php одной строкой:
 *   require_once __DIR__ . '/redis.php';
 *
 * Паттерн Cache-Aside везде одинаковый:
 *   1. Смотрим в Redis
 *   2. Если есть — отдаём сразу (не идём в PG)
 *   3. Если нет — идём в PG, кладём в Redis, отдаём
 *   4. При изменении данных — чистим нужные ключи
 *
 * КЛЮЧИ REDIS (что хранится и сколько):
 *   gamecode:games          — список игр           TTL: 1 час
 *   gamecode:news           — список новостей      TTL: 30 мин
 *   gamecode:faq            — FAQ чат-бота         TTL: 1 час
 *   gamecode:lb:v3:all      — лидерборд общий      TTL: 5 мин
 *   gamecode:lb:v3:{game}   — лидерборд по игре    TTL: 5 мин
 *   gamecode:user:{id}      — профиль пользователя TTL: 10 мин
 *   gamecode:user:nick:{lc} — поиск по нику        TTL: 10 мин
 */

declare(strict_types=1);

// ПОДКЛЮЧЕНИЕ К REDIS

function gamecode_redis(): ?\Redis {
    static $redis = null;
    static $attempted = false;

    if ($attempted) {
        return $redis;
    }
    $attempted = true;

    if (!class_exists('Redis')) {
        return null;
    }

    $host = gamecode_env('REDIS_HOST', '127.0.0.1');
    $port = (int) gamecode_env('REDIS_PORT', '6379');
    $pass = gamecode_env('REDIS_PASSWORD', '');
    $db   = (int) gamecode_env('REDIS_DB', '0');

    try {
        $r = new \Redis();
        if (!$r->connect($host, $port, 1.0)) {
            error_log('[GameCode Redis] connect() returned false for ' . $host . ':' . $port);
            return null;
        }
        if ($pass !== '') {
            if (!$r->auth($pass)) {
                error_log('[GameCode Redis] auth() failed for ' . $host . ':' . $port);
                return null;
            }
        }
        if ($db !== 0) {
            if (!$r->select($db)) {
                error_log('[GameCode Redis] select(' . $db . ') failed for ' . $host . ':' . $port);
                return null;
            }
        }

        $pong = $r->ping();
        if ($pong !== true && strtoupper((string)$pong) !== 'PONG' && strtoupper((string)$pong) !== '+PONG') {
            error_log('[GameCode Redis] ping() returned unexpected value: ' . var_export($pong, true));
        }
        $redis = $r;
    } catch (\Throwable $e) {
        error_log('[GameCode Redis] Connection failed: ' . $e->getMessage());
        $redis = null;
    }

    return $redis;
}


// НИЗКОУРОВНЕВЫЕ ХЕЛПЕРЫ
function cache_get(string $key): ?array {
    $r = gamecode_redis();
    if (!$r) return null;

    try {
        $raw = $r->get($key);
        if ($raw === false) return null; // ключа нет
        $data = json_decode($raw, true);
        return is_array($data) ? $data : null;
    } catch (\Throwable $e) {
        return null;
    }
}

function cache_set(string $key, array $data, int $ttl): void {
    $r = gamecode_redis();
    if (!$r) return;

    try {
        $r->setex($key, $ttl, json_encode($data, JSON_UNESCAPED_UNICODE));
    } catch (\Throwable $e) {
        // Молча игнорируем — кэш необязателен
    }
}

/** Удалить один или несколько ключей из Redis. */
function cache_delete(string ...$keys): void {
    $r = gamecode_redis();
    if (!$r || empty($keys)) return;

    try {
        $r->del($keys);
    } catch (\Throwable $e) {
        // Молча игнорируем
    }
}

/** Удалить все ключи с заданным префиксом (например gamecode:lb:*). */
function cache_delete_pattern(string $pattern): void {
    $r = gamecode_redis();
    if (!$r) return;

    try {
        $keys = $r->keys($pattern);
        if (!empty($keys)) {
            $r->del($keys);
        }
    } catch (\Throwable $e) {
        // Молча игнорируем
    }
}

// TTL КОНСТАНТЫ

const CACHE_TTL_GAMES       = 3600;  // 1 час  — игры меняются редко
const CACHE_TTL_NEWS        = 1800;  // 30 мин — новости обновляются редко
const CACHE_TTL_FAQ         = 3600;  // 1 час  — FAQ почти статичен
const CACHE_TTL_LEADERBOARD = 300;   // 5 мин  — лидерборд обновляется часто
const CACHE_TTL_USER        = 600;   // 10 мин — профиль может меняться
const CACHE_TTL_PIXELGAME_CONTENT = 3600; // 1 час — контент уровней меняется редко (как games/faq)

// КЛЮЧИ REDIS

const CACHE_KEY_GAMES    = 'gamecode:games';
const CACHE_KEY_NEWS     = 'gamecode:news';
const CACHE_KEY_FAQ      = 'gamecode:faq';
// v3 — в строках лидерборда появился id игрока (ссылка на профиль).
// v2 — до этого добавились рамка и титул из магазина.
// Версия в ключе нужна, чтобы после деплоя не отдавались ещё живые
// записи старого формата: они пролежали бы в кэше до конца TTL,
// и рамки у всех появились бы с задержкой в пять минут.
const CACHE_KEY_LB_ALL   = 'gamecode:lb:v3:all';

function cache_key_lb(string $game): string {
    return 'gamecode:lb:v3:' . $game;
}
// CodeQuest: у каждого языка свои уровни и вопросы боёв, поэтому язык — в ключе.
// Префикс v2 — чтобы после деплоя не отдавались ключи без языка (там был только Go).
function cache_key_pixelgame_level(int $levelNumber, string $lang = 'go'): string {
    return 'gamecode:pixelgame:v2:level:' . $lang . ':' . $levelNumber;
}
function cache_key_pixelgame_questions(string $lang = 'go'): string {
    return 'gamecode:pixelgame:v2:questions:' . $lang;
}
// Список уровней языка (номер + название) для меню игры
function cache_key_pixelgame_level_list(string $lang = 'go'): string {
    return 'gamecode:pixelgame:v2:levels:' . $lang;
}
function cache_key_user(int $id): string {
    return 'gamecode:user:' . $id;
}
function cache_key_user_nick(string $nickname): string {
    return 'gamecode:user:nick:' . strtolower($nickname);
}

// КЭШИРОВАННЫЕ ФУНКЦИИ — ИГРЫ

/**
 * Читает список игр.
 * Cache-Aside: Redis → PostgreSQL → Redis.
 */
function cached_read_games(): array {
    // 1. Смотрим кэш
    $cached = cache_get(CACHE_KEY_GAMES);
    if ($cached !== null) {
        return $cached;
    }

    // 2. Идём в PostgreSQL
    $games = readGames();

    // 3. Кладём в кэш
    cache_set(CACHE_KEY_GAMES, $games, CACHE_TTL_GAMES);

    return $games;
}

function cached_write_games(array $games): void {
    writeGames($games);
    cache_delete(CACHE_KEY_GAMES);
}

// КЭШИРОВАННЫЕ ФУНКЦИИ — PIXELGAME (контент уровней и вопросов)

function cached_read_pixelgame_level(int $levelNumber, string $lang = 'go'): ?array {
    $lang = pixelgame_lang($lang);
    $key = cache_key_pixelgame_level($levelNumber, $lang);

    $cached = cache_get($key);
    if ($cached !== null) {
        return $cached;
    }

    $level = readPixelgameLevel($levelNumber, $lang);
    if (!is_array($level)) {
        return null;
    }

    cache_set($key, $level, CACHE_TTL_PIXELGAME_CONTENT);
    return $level;
}

/**
 * Список уровней для меню игры: [{level, title}, ...] по возрастанию номера.
 * Берётся из той же таблицы, куда пишет редактор в админке, поэтому
 * новый уровень появляется в игре сразу после сохранения.
 */
function cached_read_pixelgame_level_list(string $lang = 'go'): array {
    $lang = pixelgame_lang($lang);
    $key = cache_key_pixelgame_level_list($lang);
    $cached = cache_get($key);
    if (is_array($cached)) {
        return $cached;
    }

    $list = [];
    foreach (readPixelgameLevels($lang) as $number => $data) {
        if (!is_array($data) || empty($data['chests'])) {
            continue;                       // уровень без сундуков сервер не запустит
        }
        $list[] = [
            'level' => (int)$number,
            'title' => (string)($data['title'] ?? ($data['name'] ?? '')),
        ];
    }
    usort($list, static fn($a, $b) => $a['level'] <=> $b['level']);

    cache_set($key, $list, CACHE_TTL_PIXELGAME_CONTENT);
    return $list;
}

function cached_read_pixelgame_monster_questions(string $lang = 'go'): ?array {
    $lang = pixelgame_lang($lang);
    $key = cache_key_pixelgame_questions($lang);
    $cached = cache_get($key);
    if ($cached !== null) {
        return $cached;
    }

    $questions = readPixelgameMonsterQuestions($lang);
    if (!is_array($questions)) {
        return null;
    }

    cache_set($key, $questions, CACHE_TTL_PIXELGAME_CONTENT);
    return $questions;
}

/**
 * Сбрасывает кэш контента Pixelgame.
 * Вызывается из админки после сохранения уровня/вопросов.
 * @param int $levelNumber 0 — сбросить все уровни
 */
function cache_invalidate_pixelgame(int $levelNumber = 0, string $lang = 'go'): void {
    $lang = pixelgame_lang($lang);
    if ($levelNumber > 0) {
        cache_delete(cache_key_pixelgame_level($levelNumber, $lang), cache_key_pixelgame_questions($lang), cache_key_pixelgame_level_list($lang));
        return;
    }
    cache_delete_pattern('gamecode:pixelgame:*');
}

// КЭШИРОВАННЫЕ ФУНКЦИИ — НОВОСТИ

function cached_read_news(): array {
    $cached = cache_get(CACHE_KEY_NEWS);
    if ($cached !== null) {
        return $cached;
    }

    $news = readNews();
    cache_set(CACHE_KEY_NEWS, $news, CACHE_TTL_NEWS);

    return $news;
}


function cached_write_news(array $news): void {
    writeNews($news);
    cache_delete(CACHE_KEY_NEWS);
}


// КЭШИРОВАННЫЕ ФУНКЦИИ — FAQ

function cached_load_faq(): array {
    $cached = cache_get(CACHE_KEY_FAQ);
    if ($cached !== null) {
        return $cached;
    }

    $items = gamecode_chat_faq_load_items();
    cache_set(CACHE_KEY_FAQ, $items, CACHE_TTL_FAQ);

    return $items;
}

function cached_save_faq(array $items): bool {
    $ok = gamecode_chat_faq_save_items($items);
    if ($ok) {
        cache_delete(CACHE_KEY_FAQ);
    }
    return $ok;
}

// КЭШИРОВАННЫЕ ФУНКЦИИ — ПОЛЬЗОВАТЕЛИ

/**
 * Поиск пользователя по id.
 * Кэшируем профиль на 10 мин — часто нужен при каждом запросе (check-auth, profile).
 */
function cached_find_user_by_id(int $id): ?array {
    $key = cache_key_user($id);

    $cached = cache_get($key);
    if ($cached !== null) {
        // Специальный маркер "пользователь не найден" — чтобы не долбить PG
        if (isset($cached['__not_found'])) return null;
        return $cached;
    }

    $user = findUserById($id);

    if ($user !== null) {
        cache_set($key, $user, CACHE_TTL_USER);
    } else {
        // Кэшируем "не найден" на 1 мин чтобы не долбить PG несуществующими id
        cache_set($key, ['__not_found' => true], 60);
    }

    return $user;
}

function cached_find_user_by_nick(string $nickname): ?array {
    $nickKey = cache_key_user_nick($nickname);

    // Кэш хранит только id пользователя
    $cached = cache_get($nickKey);
    if ($cached !== null) {
        if (isset($cached['__not_found'])) return null;
        $id = (int)($cached['id'] ?? 0);
        if ($id > 0) {
            return cached_find_user_by_id($id);
        }
    }

    $user = findUserByNick($nickname);

    if ($user !== null) {
        // Кэшируем маппинг nick → id
        cache_set($nickKey, ['id' => $user['id']], CACHE_TTL_USER);
        // И сам профиль
        cache_set(cache_key_user($user['id']), $user, CACHE_TTL_USER);
    } else {
        cache_set($nickKey, ['__not_found' => true], 60);
    }

    return $user;
}

/**
 * Сбросить кэш пользователя (при изменении профиля, бане и т.д.)
 */
function cache_invalidate_user(int $id, string $nickname = ''): void {
    $keys = [cache_key_user($id)];
    if ($nickname !== '') {
        $keys[] = cache_key_user_nick($nickname);
    }
    cache_delete(...$keys);
}

// КЭШИРОВАННЫЕ ФУНКЦИИ — ЛИДЕРБОРД

function cached_leaderboard(string $game, int $limit = 10): array {
    $key = ($game === 'all') ? CACHE_KEY_LB_ALL : cache_key_lb($game);

    $cached = cache_get($key);
    if ($cached !== null) {
    
        return array_slice($cached, 0, $limit);
    }

    $rows = build_leaderboard_from_db($game, 50); // кэшируем топ-50

    cache_set($key, $rows, CACHE_TTL_LEADERBOARD);

    return array_slice($rows, 0, $limit);
}


function build_leaderboard_from_db(string $game, int $limit): array {
    // Колонки магазина появились в миграции 002-shop.sql. Пока её не
    // применили, запрашиваем старый набор полей — иначе таблица
    // лидеров упала бы на всём сайте из-за неизвестной колонки.
    $cols = gamecode_pg_table_columns('users');
    $hasShop = in_array('equipped_frame', $cols, true) && in_array('equipped_title', $cols, true);
    $extra = $hasShop ? ', u.equipped_frame, u.equipped_title' : '';

    if ($game === 'all') {
        $sql = '
            SELECT
                u.id,
                u.nickname,
                u.avatar_emoji' . $extra . ',
                SUM(s.score) AS total_score
            FROM scores s
            JOIN users u ON u.id = s.user_id
            WHERE s.user_id IS NOT NULL
            GROUP BY u.id, u.nickname, u.avatar_emoji' . $extra . '
            ORDER BY total_score DESC
            LIMIT $1
        ';
        $params = [$limit];
    } else {
        $sql = '
            SELECT
                u.id,
                u.nickname,
                u.avatar_emoji' . $extra . ',
                SUM(s.score) AS total_score
            FROM scores s
            JOIN users u ON u.id = s.user_id
            WHERE s.game_id = $1
              AND s.user_id IS NOT NULL
            GROUP BY u.id, u.nickname, u.avatar_emoji' . $extra . '
            ORDER BY total_score DESC
            LIMIT $2
        ';
        $params = [$game, $limit];
    }

    $rows = gamecode_pg_query_all($sql, $params);
    if (!is_array($rows)) {
        return [];
    }

    if ($hasShop) {
        require_once __DIR__ . '/shop.php';
    }

    $result = [];
    $rank = 1;
    foreach ($rows as $row) {
        $entry = [
            'rank'         => $rank++,
            // id нужен для ссылки на профиль игрока прямо из таблицы
            'id'           => (int)($row['id'] ?? 0),
            'nickname'     => (string)($row['nickname'] ?? ''),
            'avatar_emoji' => (string)($row['avatar_emoji'] ?? 'avatar1'),
            'score'        => (int)($row['total_score'] ?? 0),
        ];
        if ($hasShop) {
            // Отдаём готовый класс и текст, а не id предмета: клиенту
            // тогда не нужно знать каталог, а каталог остаётся на сервере.
            $entry['frame_css']  = gc_shop_frame_css((string)($row['equipped_frame'] ?? ''));
            $entry['title_text'] = gc_shop_title_text((string)($row['equipped_title'] ?? ''));
        }
        if ($game !== 'all') {
            $entry['game_id'] = $game;
        }
        $result[] = $entry;
    }

    return $result;
}

/**
 * Сбросить кэш лидерборда — вызывать после каждого нового score.
 */
function cache_invalidate_leaderboard(string $gameId = ''): void {
    // Всегда сбрасываем общий лидерборд
    cache_delete(CACHE_KEY_LB_ALL);

    // Если знаем конкретную игру — сбрасываем и её
    if ($gameId !== '') {
        cache_delete(cache_key_lb($gameId));
    }
}

/**
 * Сброс ВСЕХ лидербордов сразу.
 *
 * Нужен, когда поменялось не число очков, а то, как игрок выглядит:
 * аватар, рамка, титул. Эти поля лежат в каждой строке кэша, а в
 * какие именно игры человек играл — мы в этот момент не знаем, так
 * что дешевле снести все ключи, чем гадать.
 *
 * Без этого смена аватара до пяти минут не была видна в таблице
 * лидеров: строки отдавались из кэша со старой картинкой.
 */
function cache_invalidate_leaderboards_all(): void {
    cache_delete(CACHE_KEY_LB_ALL);
    cache_delete_pattern('gamecode:lb:v3:*');
}
