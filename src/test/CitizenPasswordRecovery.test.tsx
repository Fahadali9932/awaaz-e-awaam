import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../context/LanguageContext';
import { LoginPage } from '../features/auth/LoginPage';

const { resetPasswordForEmail } = vi.hoisted(() => ({ resetPasswordForEmail: vi.fn() }));
vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: { auth: { resetPasswordForEmail } },
}));

describe('Citizen password recovery', () => {
  beforeEach(() => {
    localStorage.removeItem('preferred_language');
    resetPasswordForEmail.mockReset();
  });
  afterEach(() => {
    cleanup();
    localStorage.removeItem('preferred_language');
  });

  const requestRecovery = () => {
    render(<MemoryRouter><LanguageProvider><LoginPage /></LanguageProvider></MemoryRouter>);
    fireEvent.change(screen.getByPlaceholderText(/citizen@example.com/i), { target: { value: 'Citizen@Example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Forgot password/i }));
  };

  it('normalizes the email and requests the existing password-reset route', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: null });
    requestRecovery();
    expect(await screen.findByRole('status')).toHaveTextContent(/password-reset link has been sent/i);
    expect(screen.getByRole('link', { name: 'Open Gmail' })).toHaveAttribute('href', 'https://mail.google.com/mail/');
    expect(resetPasswordForEmail).toHaveBeenCalledWith('citizen@example.com', {
      redirectTo: window.location.origin + '/reset-password',
    });
  });

  it('explains a rate limit without claiming an email was delivered', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: { status: 429, message: 'email rate limit exceeded' } });
    requestRecovery();
    expect(await screen.findByRole('alert')).toHaveTextContent(/Too many email requests/i);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('handles a gateway timeout without displaying raw HTTP errors', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: { status: 504, message: 'HTTP 504' } });
    requestRecovery();
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not confirm that your password-reset email was sent/i);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('blocks overlapping password-reset requests', async () => {
    let finish!: (result: { error: null }) => void;
    resetPasswordForEmail.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    requestRecovery();
    const pending = screen.getByRole('button', { name: /Sending/i });
    expect(pending).toBeDisabled();
    fireEvent.click(pending);
    expect(resetPasswordForEmail).toHaveBeenCalledTimes(1);
    finish({ error: null });
    await waitFor(() => expect(screen.getByRole('button', { name: /Forgot password/i })).toBeEnabled());
  });
});
