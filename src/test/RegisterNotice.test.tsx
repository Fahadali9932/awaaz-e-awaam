import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../context/LanguageContext';
import { RegisterPage } from '../features/auth/RegisterPage';
import { CitizenApiError } from '../lib/citizenSessionApi';

const { signUp, register, flags } = vi.hoisted(() => ({ signUp: vi.fn(), register: vi.fn(), flags: { cookieSessions: false } }));
vi.mock('../lib/citizenSessionApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/citizenSessionApi')>();
  return { ...actual, get citizenCookieSessionsEnabled() { return flags.cookieSessions; }, citizenSessionApi: { ...actual.citizenSessionApi, register } };
});
vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: { auth: { signUp } },
}));

describe('Citizen registration confirmation notice', () => {
  beforeEach(() => {
    localStorage.removeItem('preferred_language');
    flags.cookieSessions = false;
    register.mockReset();
    signUp.mockReset();
    signUp.mockResolvedValue({ data: { session: null }, error: null });
  });
  afterEach(() => {
    cleanup();
    localStorage.removeItem('preferred_language');
  });

  const submitRegistration = (language: 'en' | 'ur') => {
    localStorage.setItem('preferred_language', language);
    const { container } = render(
      <MemoryRouter>
        <LanguageProvider><RegisterPage /></LanguageProvider>
      </MemoryRouter>,
    );
    const fill = (id: string, value: string) =>
      fireEvent.change(container.querySelector('#' + id)!, { target: { value } });
    fill('citizen-register-name', 'Test Citizen');
    fill('citizen-register-email', 'citizen@example.com');
    fill('citizen-register-phone', '03001234567');
    fill('citizen-register-new-password', 'ExamplePassphrase2026!');
    fill('citizen-register-confirm-password', 'ExamplePassphrase2026!');
    fireEvent.submit(container.querySelector('form')!);
  };

  it('opens a verification modal with clear email confirmation instructions in English', async () => {
    submitRegistration('en');
    const notice = await screen.findByRole('status');
    expect(screen.getByRole('dialog', { name: 'Verify your email' })).toBeInTheDocument();
    expect(notice).toHaveTextContent(/Verification email requested for:/i);
    expect(notice).toHaveTextContent('citizen@example.com');
    expect(notice).toHaveTextContent(/Check your inbox and spam folder/i);
    expect(notice).toHaveTextContent(/must verify your email before signing in/i);
    expect(notice).not.toHaveTextContent(/Supabase|2\/hour/i);
    expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Gmail' })).toHaveAttribute('href', 'https://mail.google.com/mail/');
    expect(screen.getByLabelText(/^Password/i)).toHaveValue('');
    expect(screen.getByLabelText(/^Confirm Password/i)).toHaveValue('');
    expect(signUp).toHaveBeenCalledTimes(1);
    expect(signUp).toHaveBeenCalledWith(expect.objectContaining({
      options: expect.objectContaining({ emailRedirectTo: window.location.origin + '/dashboard' }),
    }));
  });

  it('closes the verification dialog and leaves the registration form available', async () => {
    submitRegistration('en');
    await screen.findByRole('dialog');
    const close = screen.getByRole('button', { name: 'Close dialog' });
    expect(close).toHaveFocus();
    fireEvent.click(close);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Email Address/i)).toHaveValue('citizen@example.com');
    expect(screen.getByLabelText(/^Email Address/i)).toHaveFocus();
    expect(signUp).toHaveBeenCalledTimes(1);
  });

  it('renders the notice in Urdu without internal provider limits', async () => {
    submitRegistration('ur');
    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('تصدیقی ای میل');
    expect(notice).not.toHaveTextContent(/Supabase|2\/hour/i);
  });

  it('shows the duplicate-email dialog for an obfuscated existing account', async () => {
    signUp.mockResolvedValueOnce({ data: { session: null, user: { identities: [] } }, error: null });
    submitRegistration('en');
    const dialog = await screen.findByRole('dialog', { name: 'Email already in use' });
    expect(dialog).toHaveTextContent('This email is already being used');
    expect(screen.queryByRole('link', { name: 'Open Gmail' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    fireEvent.click(screen.getByRole('button', { name: 'Use another email' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Email Address/i)).toHaveValue('citizen@example.com');
    expect(signUp).toHaveBeenCalledTimes(1);
  });

  it('handles the explicit duplicate-account error from Supabase', async () => {
    signUp.mockResolvedValueOnce({ data: null, error: { code: 'user_already_exists', message: 'User already registered' } });
    submitRegistration('en');
    expect(await screen.findByRole('dialog', { name: 'Email already in use' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('still displays verification for a new identity', async () => {
    signUp.mockResolvedValueOnce({ data: { session: null, user: { identities: [{ id: 'new-identity' }] } }, error: null });
    submitRegistration('en');
    expect(await screen.findByRole('dialog', { name: 'Verify your email' })).toBeInTheDocument();
  });

  it('shows the duplicate-email dialog for the live cookie-session gateway', async () => {
    flags.cookieSessions = true;
    register.mockRejectedValueOnce(new CitizenApiError('This email is already being used.', 409, 'EMAIL_ALREADY_IN_USE'));
    submitRegistration('en');
    const dialog = await screen.findByRole('dialog', { name: 'Email already in use' });
    expect(dialog).toHaveTextContent('This email is already being used');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/^Password/i)).toHaveValue('');
    expect(register).toHaveBeenCalledTimes(1);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('requests email verification for a new citizen through the live gateway', async () => {
    flags.cookieSessions = true;
    register.mockResolvedValueOnce({ state: 'verification' });
    submitRegistration('en');
    expect(await screen.findByRole('dialog', { name: 'Verify your email' })).toBeInTheDocument();
    expect(register).toHaveBeenCalledTimes(1);
    expect(signUp).not.toHaveBeenCalled();
  });

  it('does not show a confirmation notice when sign-up fails', async () => {
    signUp.mockResolvedValueOnce({ data: null, error: new Error('Email delivery unavailable') });
    submitRegistration('en');
    expect(await screen.findByRole('alert')).toHaveTextContent('Email delivery unavailable');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
