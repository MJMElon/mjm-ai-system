import { createClient } from '@supabase/supabase-js';

/* The same project and the same anon key the rest of the portal uses.
   Note what this file proves rather than what it hides: the key is in the
   built bundle, in plain text, exactly as it is in shared_supabase.js. It
   is meant to be. What an anon key can actually DO is decided by the RLS
   policies in shared/*.sql, not by where the key is written. */
export const SUPA_URL = 'https://kibqjztozokohqmhqqqf.supabase.co';
export const SUPA_KEY = 'sb_publishable_Eqa20kX-1ZsH4BC9xRmSbg_7iFcjPWo';

export const supabase = createClient(SUPA_URL, SUPA_KEY);
