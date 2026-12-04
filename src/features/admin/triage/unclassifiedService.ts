import { supabase } from '../../../lib/supabase';

export interface TriageItem {
  id: string;
  referenceNumber: string;
  createdAt: string;
  hazard: boolean;
  privacyHold: boolean;
  text: string;
  predictedDepartment: string | null;
  confidence: number | null;
  candidates: string[];
  reason: string;
}
export interface TriageQueue {
  total: number;
  verifiedCount: number;
  departments: { id: string; name: string }[];
  items: TriageItem[];
}
export const PAGE_SIZE = 50;
export async function loadUnclassified(offset = 0): Promise<TriageQueue> {
  if (!supabase) throw new Error('The live review service is unavailable.');
  const { data, error } = await supabase.rpc('v37_unclassified_queue', { p_offset: offset });
  if (error || !data || !Array.isArray(data.items) || !Array.isArray(data.departments) ||
      typeof data.total !== 'number' || typeof data.verifiedCount !== 'number') {
    throw new Error('Could not load unclassified complaints. Check your administrator session and retry.');
  }
  return data as TriageQueue;
}
export async function assignUnclassified(id: string, departments: string[]): Promise<void> {
  if (departments.length < 1 || departments.length > 2 || new Set(departments).size !== departments.length) {
    throw new Error('Select one or two different departments.');
  }
  if (!supabase) throw new Error('The live review service is unavailable.');
  const { data, error } = await supabase.rpc('v37_assign_unclassified', { p_complaint: id, p_departments: departments });
  if (error || data?.success !== true) throw new Error('Assignment was not confirmed. Refresh the queue before retrying.');
}
