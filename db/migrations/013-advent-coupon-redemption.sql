ALTER TABLE public.advent_coupons
    ADD COLUMN IF NOT EXISTS redeemed_at timestamptz;
