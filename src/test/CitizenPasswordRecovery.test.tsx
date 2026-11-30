import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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
    vi.useRealTimers();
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
    expect(await screen.findByRole('dialog', { name: 'Check your email' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Password reset requested for:/i);
    expect(screen.getByRole('status')).toHaveTextContent('citizen@example.com');
    expect(screen.getByRole('button', { name: /Resend in \d+s/i })).toBeDisabled();
    expect(screen.getByRole('link', { name: 'Open Gmail' })).toHaveAttribute('href', 'https://mail.google.com/mail/');
    expect(resetPasswordForEmail).toHaveBeenCalledWith('citizen@example.com', {
      redirectTo: window.location.origin + '/reset-password',
    });
  });

  it('closes the modal without clearing the resend cooldown or sending another request', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: null });
    requestRecovery();
    await screen.findByRole('dialog');
    const close = screen.getByRole('button', { name: 'Close dialog' });
    expect(close).toHaveFocus();
    fireEvent.click(close);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Resend in \d+s/i })).toBeDisabled();
    expect(resetPasswordForEmail).toHaveBeenCalledTimes(1);
  });

  it('dismisses the modal with Escape', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: null });
    requestRecovery();
    await screen.findByRole('dialog');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('explains a rate limit without claiming an email was delivered', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: { status: 429, message: 'email rate limit exceeded' } });
    requestRecovery();
    expect(await screen.findByRole('alert')).toHaveTextContent(/Too many email requests/i);
    expect(screen.getByRole('dialog', { name: 'Password recovery' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open Gmail' })).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('handles a gateway timeout without displaying raw HTTP errors', async () => {
    resetPasswordForEmail.mockResolvedValue({ error: { status: 504, message: 'HTTP 504' } });
    requestRecovery();
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not confirm that your password-reset email was sent/i);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps resend disabled for 15 seconds and allows a retry after the cooldown', async () => {
    vi.useFakeTimers();
    resetPasswordForEmail.mockResolvedValue({ error: null });
    requestRecovery();
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Resend in 15s' })).toBeDisabled();
    act(() => { vi.advanceTimersByTime(14_000); });
    expect(screen.getByRole('button', { name: 'Resend in 1s' })).toBeDisabled();
    act(() => { vi.advanceTimersByTime(1_000); });
    const resend = screen.getByRole('button', { name: 'Resend reset email' });
    expect(resend).toBeEnabled();
    fireEvent.click(resend);
    await act(async () => {});
    expect(resetPasswordForEmail).toHaveBeenCalledTimes(2);
  });

  it('blocks overlapping password-reset requests', async () => {
    let finish!: (result: { error: null }) => void;
    resetPasswordForEmail.mockReturnValue(new Promise(resolve => { finish = resolve; }));
    requestRecovery();
    const pending = screen.getByRole('button', { name: /Sending/i });
    expect(pending).toBeDisabled();
    fireEvent.click(pending);
    expect(resetPasswordForEmail).toHaveBeenCalledTimes(1);
    await act(async () => { finish({ error: null }); });
    expect(screen.getByRole('button', { name: /Resend in \d+s/i })).toBeDisabled();
  });
});
