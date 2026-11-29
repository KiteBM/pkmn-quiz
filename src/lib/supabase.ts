import { createClient } from '@supabase/supabase-js';

// Both values are public by design: the publishable key only grants what the
// Row Level Security policies in supabase/schema.sql allow.
const SUPABASE_URL = 'https://yptiumcwbecrwsruxiek.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_7Oput_8tAIFRjt2ro69Ssw_oQRF8mN4';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
