-- ============================================================
--  Миграция 010: AI ZERO — игра про машинное обучение
--
--  Что создаёт:
--    games            — строка игры 'aizero' (каталог, карусель, админка)
--    aizero_progress  — прогресс игрока: одна строка на аккаунт
--    aizero_levels    — каждый уровень игрока: попытки, победы, лучший
--                       результат и что робот «запомнил» с уровня
--    aizero_attempts  — журнал попыток (старт, итог, длительность):
--                       для аналитики, разбора жалоб и защиты от накруток
--
--  Очков и коинов в игре нет. За полное прохождение будет приз —
--  для него заранее есть completed_at / prize_at / prize: выдать
--  приз ровно один раз можно атомарно
--    UPDATE aizero_progress SET prize_at = now(), prize = ...
--     WHERE user_id = $1 AND completed_at IS NOT NULL AND prize_at IS NULL
--
--  Гости играют без записи в базу: их прогресс живёт в сессии и
--  переносится на аккаунт при первом заходе в игру после входа
--  (includes/aizero.php, aiz_attach_guest).
--
--  Игра добавляется с wip = true («в разработке»): пока её делают
--  по этапам, на сайте она видна, но не открывается (js/wip-guard.js).
--  Когда игра будет готова, флаг снимается в админке.
--
--  Миграция идемпотентна (её запускает docker/entrypoint.sh при каждом
--  старте контейнера): таблицы — IF NOT EXISTS, строка игры —
--  ON CONFLICT DO NOTHING (правки из админки, в том числе снятый
--  флаг wip, не перезаписываются).
--
--  Откат:
--    DROP TABLE IF EXISTS aizero_attempts, aizero_levels, aizero_progress;
--    DELETE FROM games WHERE id = 'aizero';
-- ============================================================

-- Файл в UTF-8; psql в консоли Windows иначе читает его как WIN1251.
SET client_encoding = 'UTF8';

BEGIN;

INSERT INTO public.games (id, title, emoji, description, level, stars, wip, link, sort_order)
SELECT 'aizero', 'AI ZERO', '🤖',
       'Научи робота НУЛИКА машинному обучению: найди признаки, почисти данные и подготовь его к экзамену.',
       'medium', 2, true, 'games/aizero/index.html',
       COALESCE((SELECT MAX(sort_order) + 1 FROM public.games), 0)
ON CONFLICT (id) DO NOTHING;

-- ---------- прогресс игрока ----------
CREATE TABLE IF NOT EXISTS public.aizero_progress (
    user_id      integer     PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    -- сколько уровней пройдено подряд: открыт уровень levels_done + 1
    levels_done  smallint    NOT NULL DEFAULT 0 CHECK (levels_done BETWEEN 0 AND 10),
    -- имя робота (игрок сможет дать своё) и его состояние: характер,
    -- внешний вид, выученные слова — всё, что копится между уровнями
    robot_name   varchar(16) NOT NULL DEFAULT 'НУЛИК',
    robot        jsonb       NOT NULL DEFAULT '{}'::jsonb,
    -- сколько всего времени провёл в уровнях (по часам сервера)
    play_ms      bigint      NOT NULL DEFAULT 0,
    -- когда пройден 10-й уровень (впервые)
    completed_at timestamptz,
    -- приз за прохождение: когда выдан и что именно (выдаётся один раз)
    prize_at     timestamptz,
    prize        jsonb,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);

-- ---------- уровни игрока ----------
CREATE TABLE IF NOT EXISTS public.aizero_levels (
    user_id        integer     NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    level          smallint    NOT NULL CHECK (level BETWEEN 1 AND 10),
    attempts       integer     NOT NULL DEFAULT 0,
    wins           integer     NOT NULL DEFAULT 0,
    first_won_at   timestamptz,
    last_played_at timestamptz NOT NULL DEFAULT now(),
    best_time_ms   integer,
    -- лучший результат уровня (например точность модели) — формат задаёт уровень
    best           jsonb       NOT NULL DEFAULT '{}'::jsonb,
    -- что робот «запомнил» с уровня: выбор игрока, смешные ошибки — для реплик и дневника
    memory         jsonb       NOT NULL DEFAULT '{}'::jsonb,
    PRIMARY KEY (user_id, level)
);

-- ---------- журнал попыток ----------
CREATE TABLE IF NOT EXISTS public.aizero_attempts (
    id            bigserial   PRIMARY KEY,
    user_id       integer     NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    level         smallint    NOT NULL CHECK (level BETWEEN 1 AND 10),
    -- версия уровня: если уровень переделают, старые итоги не смешаются с новыми
    level_version smallint    NOT NULL DEFAULT 1,
    started_at    timestamptz NOT NULL DEFAULT now(),
    finished_at   timestamptz,
    -- NULL — попытка не закончена (закрыл вкладку)
    result        varchar(8)  CHECK (result IN ('win', 'lose', 'quit')),
    duration_ms   integer,
    -- итог попытки: что сделал игрок и что получилось (формат задаёт уровень)
    summary       jsonb       NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_aizero_attempts_user  ON public.aizero_attempts (user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_aizero_attempts_level ON public.aizero_attempts (level, started_at DESC);

COMMIT;

ALTER TABLE public.aizero_progress OWNER TO gamecode_user;
ALTER TABLE public.aizero_levels   OWNER TO gamecode_user;
ALTER TABLE public.aizero_attempts OWNER TO gamecode_user;
