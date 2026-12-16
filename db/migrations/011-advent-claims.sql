CREATE TABLE IF NOT EXISTS public.advent_claims (
    user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    reward_day date NOT NULL,
    claimed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, reward_day)
);
