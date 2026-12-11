-- A CONSENT CAN BE SIGNED FOR STICKERS INSTEAD OF SEALS
--
-- The Admin Portal consent form now asks Seal or Stickers. Seals are keyed
-- as ranges exactly as before (seal_ranges). Stickers may carry a 4-digit
-- number or none at all, so a sticker consent stores the total and, where
-- numbered, the first and last number. Nothing here touches the seals or
-- any seal check: a sticker consent carries no seal_ranges.
--
-- A consent saved before this reads as a seal consent (issue_type empty).
--
-- Safe to run twice. A good result is one row reading
--   sticker columns 4 of 4

ALTER TABLE public.mobile_consent_records ADD COLUMN IF NOT EXISTS issue_type TEXT;
ALTER TABLE public.mobile_consent_records ADD COLUMN IF NOT EXISTS sticker_qty INTEGER;
ALTER TABLE public.mobile_consent_records ADD COLUMN IF NOT EXISTS sticker_start TEXT;
ALTER TABLE public.mobile_consent_records ADD COLUMN IF NOT EXISTS sticker_end TEXT;

NOTIFY pgrst, 'reload schema';

SELECT 'sticker columns ' || count(*) || ' of 4' AS result
  FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'mobile_consent_records'
   AND column_name IN ('issue_type', 'sticker_qty', 'sticker_start', 'sticker_end');
