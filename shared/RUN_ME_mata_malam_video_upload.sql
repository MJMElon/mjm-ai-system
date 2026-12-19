-- Mata Malam: the Cannot Patrol video may be uploaded.
--
-- The upload rule for mata_malam_photos took only names ending .jpg, so every
-- Cannot Patrol video (.webm or .mp4) was refused and none ever reached the
-- office. This lets a .webm or .mp4 through the same ticket, and nothing else
-- changes. RUN_ME_mata_malam.sql carries the same rule.
--
-- Safe to run twice.
--
-- A good result is one row reading OK.

DO $do$
BEGIN
  IF to_regclass('storage.objects') IS NULL THEN
    RAISE NOTICE 'no storage schema here, skipping the upload rule';
    RETURN;
  END IF;
  EXECUTE $p$DROP POLICY IF EXISTS "documents bucket - mata malam photo upload" ON storage.objects$p$;
  EXECUTE $p$
    CREATE POLICY "documents bucket - mata malam photo upload"
    ON storage.objects FOR INSERT
    TO anon
    WITH CHECK (
      bucket_id = 'documents'
      AND (right(name, 4) = '.jpg' OR right(name, 4) = '.mp4' OR right(name, 5) = '.webm')
      AND (storage.foldername(name))[1] = 'mata_malam_photos'
      AND public.worker_photo_ticket_live((storage.foldername(name))[2], 'mata_malam')
    )
  $p$;
END
$do$;

SELECT 'video upload allowed' AS item,
       CASE WHEN EXISTS (SELECT 1 FROM pg_policies
                          WHERE schemaname = 'storage' AND tablename = 'objects'
                            AND policyname = 'documents bucket - mata malam photo upload'
                            AND with_check LIKE '%webm%' AND with_check LIKE '%mp4%')
            THEN 'OK' ELSE 'NOT OK' END AS result;
