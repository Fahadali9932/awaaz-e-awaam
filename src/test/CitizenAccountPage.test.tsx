import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../context/LanguageContext';
import { CitizenAccountPage } from '../features/citizen/account/CitizenAccountPage';

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  getUser: vi.fn(),
  onAuthStateChange: vi.fn(),
  signOut: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  maybeSingle: vi.fn(),
}));
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: auth.maybeSingle }) }) }),
  },
}));

function renderAccount() {
  return render(<MemoryRouter initialEntries={['/account']}><LanguageProvider><CitizenAccountPage /></LanguageProvider></MemoryRouter>);
}

describe('CitizenAccountPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.removeItem('preferred_language');
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    auth.getUser.mockResolvedValue({ data: { user: { id: 'citizen-1', email: 'citizen@example.test', user_metadata: { phone: '12345' } } }, error: null });
    auth.maybeSingle.mockResolvedValue({ data: { role: 'citizen', full_name: 'Example Citizen' }, error: null });
    auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    auth.signOut.mockResolvedValue({ error: null });
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  });

  it('shows a noninteractive skeleton until verification finishes, then renders the account', async () => {
    let finish!: (value: unknown) => void;
    auth.getSession.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    renderAccount();
    expect(screen.getByTestId('account-skeleton')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('Loading account');
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Manage cookies' })).not.toBeInTheDocument();
    await act(async () => { finish({ data: { session: { user: { id: 'citizen-1' } } }, error: null }); });
    expect(await screen.findByText('citizen@example.test')).toBeInTheDocument();
    expect(screen.queryByTestId('account-skeleton')).not.toBeInTheDocument();
  });

  it('removes the skeleton after an authentication error', async () => {
    auth.getSession.mockRejectedValueOnce(new Error('Unavailable'));
    renderAccount();
    expect(await screen.findByText('Account verification is unavailable. Sign in when connected.')).toBeInTheDocument();
    expect(screen.queryByTestId('account-skeleton')).not.toBeInTheDocument();
  });

  it('shows guest sign-in and essential settings without tabs or a sessions area', async () => {
    renderAccount();
    expect(screen.getByRole('heading', { name: 'Your account' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Password' })).not.toBeInTheDocument();
    expect(screen.queryByText('Your sessions')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage cookies' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('shows real citizen profile, reset, language and sign-out together', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'citizen-1' } } }, error: null });
    renderAccount();
    expect(await screen.findByText('citizen@example.test')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Example Citizen' })).toBeInTheDocument();
    expect(screen.queryByText('Your sessions')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send password reset email' }));
    expect(await screen.findByText('Request accepted. Check your email.')).toBeInTheDocument();
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('citizen@example.test', expect.objectContaining({ redirectTo: expect.stringContaining('/reset-password') }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('does not display a staff profile in the citizen settings', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'citizen-1' } } }, error: null });
    auth.maybeSingle.mockResolvedValue({ data: { role: 'department_staff', full_name: 'Example Staff' }, error: null });
    renderAccount();
    expect(await screen.findByText('This is not a citizen account.')).toBeInTheDocument();
    expect(screen.queryByText('citizen@example.test')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });
});
