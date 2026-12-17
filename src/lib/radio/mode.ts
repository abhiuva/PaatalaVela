export function isStandaloneRadio() {
  if (process.env.NODE_ENV === "test" && !process.env.RADIO_DATA_DIR) return false;
  return Boolean(process.env.RADIO_DATA_DIR) || !(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);
}
