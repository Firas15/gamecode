-- ============================================================
--  Серия: сколько дней подряд игрок сыграл хотя бы одну партию.
--  Логика — includes/streak.php.
--
--  Миграция идемпотентна: entrypoint прогоняет её при каждом старте.
--  Заполнение из истории трогает только тех, у кого серия ещё
--  ни разу не считалась (streak_last_day IS NULL), поэтому повторный
--  запуск уже посчитанное не перезаписывает.
-- ============================================================

BEGIN;

-- Текущая серия и рекорд, в днях.
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_current  integer DEFAULT 0 NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_best     integer DEFAULT 0 NOT NULL;
-- Последний день с партией, по московскому календарю. NULL — ещё не играл.
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_last_day date;
-- Заморозки в запасе (покупаются в магазине, спасают пропущенный день).
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_freezes  integer DEFAULT 0 NOT NULL;
-- Сколько коинов потрачено на заморозки: нужно для «потрачено» в кошельке.
-- shop_purchases не годится — там одна строка на предмет навсегда.
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_freeze_spent integer DEFAULT 0 NOT NULL;
-- Дни, которые спасла заморозка (через запятую, последние 14):
-- чтобы в календаре на их месте был лёд, а не дыра.
ALTER TABLE users ADD COLUMN IF NOT EXISTS streak_frozen_days character varying(200) DEFAULT ''::character varying NOT NULL;

-- Серии из уже сыгранных партий: на запуске активные игроки видят
-- свою настоящую серию, а не ноль. Поправки из админки — не партии.
WITH d AS (
    SELECT DISTINCT user_id, (created_at AT TIME ZONE 'Europe/Moscow')::date AS day
      FROM scores
     WHERE user_id IS NOT NULL
       AND (meta->>'admin') IS DISTINCT FROM 'true'
),
g AS (
    -- Классика «острова и проливы»: у дней подряд разность
    -- «дата минус номер по порядку» одинаковая.
    SELECT user_id, day,
           day - (ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY day))::int AS grp
      FROM d
),
runs AS (
    SELECT user_id, COUNT(*)::int AS len, MAX(day) AS last_day
      FROM g GROUP BY user_id, grp
),
agg AS (
    SELECT user_id, MAX(len) AS best, MAX(last_day) AS last_day
      FROM runs GROUP BY user_id
)
UPDATE users u
   SET streak_current  = r.len,
       streak_best     = GREATEST(u.streak_best, a.best),
       streak_last_day = a.last_day
  FROM agg a
  JOIN runs r ON r.user_id = a.user_id AND r.last_day = a.last_day
 WHERE u.id = a.user_id
   AND u.streak_last_day IS NULL;

COMMIT;
