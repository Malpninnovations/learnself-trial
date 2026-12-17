/** True until the DPDP review and college agreement are done. */
export const DUMMY_DATA_ONLY = process.env.LEARNSELF_DUMMY_DATA_ONLY !== "false";
export const isConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);
