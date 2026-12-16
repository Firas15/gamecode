CREATE TABLE IF NOT EXISTS public.advent_coupons (
    user_id integer NOT NULL,
    reward_day date NOT NULL,
    discount_percent smallint NOT NULL CHECK (discount_percent IN (10, 20)),
    PRIMARY KEY (user_id, reward_day),
    FOREIGN KEY (user_id, reward_day)
        REFERENCES public.advent_claims (user_id, reward_day) ON DELETE CASCADE
);
