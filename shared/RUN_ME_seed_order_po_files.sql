-- Seeds Control: a seed order keeps its PO file (PDF or photos), so it can be
-- viewed from the Seed Delivery Schedule. The files go into the documents
-- bucket under seed_po/ and the order holds the list of them.
--
-- Safe to run twice. Nothing is deleted and no existing order is changed:
-- every order starts with no PO file.
--
-- WHAT A GOOD RESULT LOOKS LIKE: one row reading
--   po_files column | yes | orders <n> | with a PO file <n>

ALTER TABLE public.nops_seed_orders
  ADD COLUMN IF NOT EXISTS po_files JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.nops_seed_orders.po_files IS
  'The PO files of this order: a list of {url, path, name, at, by}. Taking one off the list leaves the file in storage.';

NOTIFY pgrst, 'reload schema';

SELECT 'po_files column' AS checked,
       CASE WHEN EXISTS (SELECT 1 FROM information_schema.columns
                          WHERE table_schema = 'public' AND table_name = 'nops_seed_orders'
                            AND column_name = 'po_files') THEN 'yes' ELSE 'NO' END AS present,
       'orders ' || (SELECT count(*) FROM public.nops_seed_orders)::text AS orders,
       'with a PO file ' || (SELECT count(*) FROM public.nops_seed_orders WHERE jsonb_array_length(po_files) > 0)::text AS with_file;
