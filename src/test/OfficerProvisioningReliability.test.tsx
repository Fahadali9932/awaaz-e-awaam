import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { HodOfficersView } from '../features/department/components/v19/HodOfficersView';
import { staffManagement } from '../features/department/services/staffManagement';
import { generateOfficerEmployeeId, officerDirectoryId, officerProvisioningError, validateOfficerProvisioning } from '../features/department/services/officerProvisioning';

const fields = { fullName: 'Test Officer', email: 'test-officer@example.test', cnic: '42101-1234567-1', phoneNumber: '0300-1234567' };

describe('HOD officer provisioning reliability', () => {
  it('generates private, collision-resistant IDs unrelated to CNIC', () => {
    const ids = Array.from({ length: 100 }, generateOfficerEmployeeId);
    expect(new Set(ids).size).toBe(100);
    expect(ids.every(id => /^off-[0-9a-hjkmnp-tv-z]{8}$/.test(id))).toBe(true);
  });

  it('validates required identity fields and optional phone', () => {
    expect(validateOfficerProvisioning(fields)).toBeNull();
    expect(validateOfficerProvisioning({ ...fields, cnic: '4210112345671', phoneNumber: '' })).toBeNull();
    expect(validateOfficerProvisioning({ ...fields, cnic: 'abc123' })).toMatch(/13-digit CNIC/);
    expect(validateOfficerProvisioning({ ...fields, email: 'bad' })).toMatch(/valid officer email/);
    expect(validateOfficerProvisioning({ ...fields, phoneNumber: 'abc' })).toMatch(/valid phone/);
    expect(validateOfficerProvisioning({ ...fields, fullName: ' ' })).toMatch(/full name/);
  });

  it('extracts and translates actual HTTP error response bodies', async () => {
    const http = (status: number, error: string) => ({ context: { status, json: async () => ({ error }) } });
    expect((await officerProvisioningError(http(409, "Employee ID 'existing' is already registered in this department."))).message).toMatch(/generated employee ID/);
    expect((await officerProvisioningError(http(409, 'A user with this email address has already been registered'))).message).toMatch(/email is already registered/);
    expect((await officerProvisioningError(http(403, 'Authenticator MFA verification (AAL2) required.'))).message).toMatch(/authenticator verification/);
    expect((await officerProvisioningError(http(401, 'Invalid session.'))).message).toMatch(/session has expired/);
    expect((await officerProvisioningError(http(429, 'Too many requests'))).message).toMatch(/Wait a minute/);
    expect((await officerProvisioningError(http(500, 'private debug details'))).message).not.toContain('private debug details');
    expect((await officerProvisioningError({context: { status: 409, json: async () => { throw new Error('invalid JSON'); } }})).message).toMatch(/account conflict/);
  });

  it.each(['KMC','KELECTRIC','KWSC','SSWMB','SSGC','SBCA'])('shows rejection and permits successful retry in %s without losing input', async departmentCode => {
    const onProvision = vi.fn()
      .mockRejectedValueOnce(new Error('This email is already registered.'))
      .mockResolvedValueOnce({ officerUserId: 'test-new-officer', employeeId: 'off-test', staffUsername: 'test-staff', temporaryAccessKey: 'TMP-TEST-ONLY', mustChangePassword: false });
    render(<HodOfficersView departmentCode={departmentCode} officers={[]} orders={[]} onProvisionOfficer={onProvision} onToggleSuspension={vi.fn()} onIssueWarning={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Add New Officer/i }));
    const dialog = within(screen.getByRole('dialog', { name: 'Add new officer' }));
    const submit = () => fireEvent.click(dialog.getByRole('button', { name: /Generate Credentials/i }));
    submit();
    expect(dialog.getByRole('alert')).toHaveTextContent(/full name/);
    expect(onProvision).not.toHaveBeenCalled();
    fireEvent.change(dialog.getByLabelText(/Full Name/i), { target: { value: fields.fullName } });
    fireEvent.change(dialog.getByLabelText(/Official Email/i), { target: { value: fields.email } });
    fireEvent.change(dialog.getByLabelText(/CNIC/i), { target: { value: fields.cnic } });
    submit();
    await waitFor(() => expect(dialog.getByRole('alert')).toHaveTextContent(/email is already registered/));
    expect(dialog.getByLabelText(/Official Email/i)).toHaveValue(fields.email);
    expect(dialog.getByLabelText(/CNIC/i)).toHaveValue(fields.cnic);
    fireEvent.change(dialog.getByLabelText(/Official Email/i), { target: { value: 'another@example.test' } });
    submit();
    await waitFor(() => expect(dialog.getByText('TMP-TEST-ONLY')).toBeInTheDocument());
    expect(onProvision).toHaveBeenCalledTimes(2);
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
  });
});


describe('HOD card and credential rotation', () => {
  const legacyId = 'off-' + 'a'.repeat(32);
  const officer = { user_id: 'test-long-id', display_name: 'A very long officer name for layout testing', staff_role: 'officer' as const, active_cases: 0, verified_cases: 0, on_time_cases: 0, overdue_cases: 0, disputed_cases: 0, employee_id: legacyId, staff_username: 'kmc-' + legacyId, membership_status: 'active' as const };

  it('shortens only the directory label and retains full identifiers in the profile', async () => {
    expect(officerDirectoryId(legacyId)).toBe('off-aaaaaa…aaaa');
    expect(officerDirectoryId('off-0123456789')).toBe('off-0123456789');
    render(<HodOfficersView departmentCode="KMC" officers={[officer]} orders={[]} onProvisionOfficer={vi.fn()} onResetCredentials={vi.fn()} onToggleSuspension={vi.fn()} onIssueWarning={vi.fn()} />);
    const card = screen.getByTestId('v20-officer-card-test-long-id');
    expect(within(card).getByTitle(legacyId)).toHaveTextContent('off-aaaaaa…aaaa');
    fireEvent.click(within(card).getByRole('button', {name: /View profile/}));
    expect(screen.getByText(legacyId)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:/Management/i}));
    expect(screen.getByText(officer.staff_username)).toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Shorten staff username'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'View access key'})).not.toBeInTheDocument();
    expect(screen.queryByText('Attendance',{exact:true})).not.toBeInTheDocument();
  });

  it('requires confirmation, shows reset failures, then displays a replacement key only until closed', async () => {
    const verification = vi.spyOn(staffManagement,'verifyHeadAuthenticator').mockResolvedValue();
    const reset = vi.fn().mockRejectedValueOnce(new Error('Reset unavailable.')).mockResolvedValueOnce({officerUserId: officer.user_id, temporaryAccessKey: 'REPLACEMENT-TEST-ONLY', mustChangePassword: false});
    render(<HodOfficersView departmentCode="KMC" officers={[officer]} orders={[]} onProvisionOfficer={vi.fn()} onResetCredentials={reset} onToggleSuspension={vi.fn()} onIssueWarning={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', {name: /View profile/}));
    fireEvent.click(screen.getByRole('button',{name:/Management/i}));
    fireEvent.click(screen.getByRole('button', {name: 'Reset access key'}));
    const dialog = within(screen.getByRole('dialog', {name: 'Reset access key'}));
    expect(reset).not.toHaveBeenCalled();
    expect(dialog.getByLabelText('HOD authenticator code')).toHaveAttribute('type','text');
    expect(dialog.getByLabelText('HOD authenticator code')).toHaveAttribute('autocomplete','one-time-code');
    fireEvent.click(dialog.getByRole('button', {name: 'Cancel'}));
    expect(reset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', {name: 'Reset access key'}));
    const current = within(screen.getByRole('dialog', {name: 'Reset access key'}));
    fireEvent.change(current.getByLabelText('HOD authenticator code'),{target:{value:'123456'}});
    fireEvent.click(current.getByRole('button', {name: 'Generate new access key'}));
    await waitFor(() => expect(current.getByRole('alert')).toHaveTextContent('Reset unavailable.'));
    fireEvent.change(current.getByLabelText('HOD authenticator code'),{target:{value:'654321'}});
    fireEvent.click(current.getByRole('button', {name: 'Generate new access key'}));
    await waitFor(() => expect(current.getByText('REPLACEMENT-TEST-ONLY')).toBeInTheDocument());
    expect(verification).toHaveBeenCalledTimes(2);
    expect(reset).toHaveBeenLastCalledWith(officer.user_id);
    expect(current.getByRole('button', {name: 'Copy access key'})).toBeInTheDocument();
    fireEvent.click(current.getByRole('button', {name: 'Done'}));
    expect(screen.queryByText('REPLACEMENT-TEST-ONLY')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', {name: 'Reset access key'}));
    expect(screen.queryByText('REPLACEMENT-TEST-ONLY')).not.toBeInTheDocument();
    verification.mockRestore();
  });
  it('shows staff account identifiers only after HOD verification and refuses to reveal an existing key', async () => {
    const verify=vi.spyOn(staffManagement,'verifyHeadAuthenticator').mockResolvedValue();
    const show=vi.spyOn(staffManagement,'showStaffCredentials').mockResolvedValue({staffUsername:officer.staff_username,employeeId:legacyId,officialEmail:'officer@example.test',available:true,accessKey:'TEST-ISSUED-KEY'});
    render(<HodOfficersView departmentCode="KMC" officers={[officer]} orders={[]} onProvisionOfficer={vi.fn()} onResetCredentials={vi.fn()} onToggleSuspension={vi.fn()} onIssueWarning={vi.fn()} />);
    fireEvent.click(screen.getByRole('button',{name:/View profile/}));
    fireEvent.click(screen.getByRole('button',{name:/Management/i}));
    fireEvent.click(screen.getByRole('button',{name:'Show staff credentials'}));
    const dialog=within(screen.getByRole('dialog',{name:'Show staff credentials'}));
    expect(show).not.toHaveBeenCalled();
    expect(dialog.queryByText('TEST-ISSUED-KEY')).not.toBeInTheDocument();
    fireEvent.change(dialog.getByLabelText('HOD authenticator code'),{target:{value:'123456'}});
    fireEvent.click(dialog.getByRole('button',{name:'Show staff credentials'}));
    await waitFor(()=>expect(dialog.getByText('officer@example.test')).toBeInTheDocument());
    expect(dialog.queryByText('TEST-ISSUED-KEY')).not.toBeInTheDocument();
    expect(dialog.getByText('Access key is not recoverable')).toBeInTheDocument();
    expect(dialog.queryByRole('button',{name:'Copy access key'})).not.toBeInTheDocument();
    expect(verify).toHaveBeenCalledWith('123456');
    expect(show).toHaveBeenCalledWith('kmc',officer.user_id);
    expect(dialog.getByText('officer@example.test')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button',{name:'Done'}));
    expect(screen.queryByText('TEST-ISSUED-KEY')).not.toBeInTheDocument();
    verify.mockRestore();show.mockRestore();
  });

});
