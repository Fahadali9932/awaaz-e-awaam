import { supabase } from '../../lib/supabase';

/** The receipt is a private capability; do not store it or send the digest instead. */
export async function fetchGuestNarrative(receipt: string): Promise<string | null> {
  if (!supabase || !/^\d{24}$/.test(receipt)) return null;
  const { data, error } = await supabase.rpc('get_guest_complaint_narrative', { p_tracking_number: receipt });
  if (error) throw new Error('Complaint narrative unavailable');
  if (data?.rate_limited === true) throw new Error('Too many tracking requests. Try again shortly.');
  return data?.found === true && typeof data.narrative === 'string' ? data.narrative : null;
}
