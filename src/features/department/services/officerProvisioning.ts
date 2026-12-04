/** Officer provisioning validation and safe user-facing error messages. */
export interface OfficerProvisioningFields {
  fullName: string;
  email: string;
  cnic: string;
  phoneNumber: string;
}

export function validateOfficerProvisioning(input: OfficerProvisioningFields): string | null {
  const name = input.fullName.trim();
  if (name.length < 2 || name.length > 100) return 'Enter a full name between 2 and 100 characters.';
  const email = input.email.trim();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Enter a valid officer email address.';
  const cnic = input.cnic.trim();
  if (!/^(?:[0-9]{13}|[0-9]{5}-[0-9]{7}-[0-9])$/.test(cnic)) return 'Enter a valid 13-digit CNIC (with or without hyphens).';
  const phone = input.phoneNumber.trim();
  if (phone && (!/^\+?[0-9][0-9 ()-]*$/.test(phone) || phone.replace(/[^0-9]/g, '').length < 7 || phone.replace(/[^0-9]/g, '').length > 15)) return 'Enter a valid phone number, or leave it blank.';
  return null;
}

// Do not derive usernames or employee IDs from a national identity number.
// Eight base32 symbols provide 40 bits of random entropy; the server still checks uniqueness.
export function generateOfficerEmployeeId(): string {
  const alphabet = '0123456789abcdefghjkmnpqrstvwxyz';
  return 'off-' + Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => alphabet[byte & 31]).join('');
}

type FunctionFailure = { message?: unknown; context?: { status?: number; json?: () => Promise<unknown> } };

/** Supabase HTTP errors keep the response body in error.context, not data. */
export async function officerProvisioningError(error: unknown, data?: unknown): Promise<Error> {
  const failure = error && typeof error === 'object' ? error as FunctionFailure : undefined;
  const status = failure?.context?.status;
  let payload = data;
  if (typeof failure?.context?.json === 'function') {
    try { payload = await failure.context.json(); } catch { /* Non-JSON gateway response. */ }
  }
  const detail = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
    ? payload.error : '';
  // Translate only known errors. Never reveal arbitrary server details or credentials.
  if (status === 401) return new Error('Your session has expired. Sign in again before adding an officer.');
  if (status === 403) {
    if (/aal2|authenticator|mfa/i.test(detail)) return new Error('Complete authenticator verification by signing in again.');
    return new Error('You are not authorized to add officers in this department.');
  }
  if (status === 429) return new Error('Too many requests. Wait a minute before trying again.');
  if (status === 409 || /already registered|already exists|already been registered|duplicate/i.test(detail)) {
    if (/employee id/i.test(detail)) return new Error('The generated employee ID already exists. Please try again.');
    if (/email|user already|already registered|already exists/i.test(detail)) return new Error('This email is already registered. Use the officer’s own unused email, or contact the administrator about the existing account.');
    return new Error('An account conflict prevented officer creation. Check whether the officer or email already exists before retrying.');
  }
  if (status === 400) return new Error('Officer details were rejected. Check the full name and email address, then try again.');
  if (status && status >= 500) return new Error('The officer creation service could not complete the request. Check the officer directory before retrying.');
  return new Error('Unable to confirm officer creation. Check your connection and the officer directory before retrying.');
}

/** A directory label only. Never use a shortened display string for authentication. */
export function officerDirectoryId(value: string): string {
  return value.length > 18 ? value.slice(0, 10) + '…' + value.slice(-4) : value;
}
