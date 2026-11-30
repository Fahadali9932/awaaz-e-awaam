import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../context/LanguageContext';
import { RegisterPage } from '../features/auth/RegisterPage';

const { signUp } = vi.hoisted(() => ({ signUp: vi.fn() }));
vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  supabase: { auth: { signUp } },
}));

describe('Citizen registration confirmation notice', () => {
  beforeEach(() => {
    localStorage.removeItem('preferred_language');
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
    fill('fullName', 'Test Citizen');
    fill('email', 'citizen@example.com');
    fill('phone', '03001234567');
    fill('password', 'ExamplePassphrase2026!');
    fill('confirmPassword', 'ExamplePassphrase2026!');
    fireEvent.submit(container.querySelector('form')!);
  };

  it('uses a conditional, provider-independent notice in English', async () => {
    submitRegistration('en');
    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent(/If this address can be registered/i);
    expect(notice).toHaveTextContent(/Check your inbox and spam folder/i);
    expect(notice).not.toHaveTextContent(/Supabase|2\/hour/i);
    expect(screen.getByRole('heading', { name: 'Verify your email' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Gmail' })).toHaveAttribute('href', 'https://mail.google.com/mail/');
    expect(screen.queryByLabelText(/^Password/i)).not.toBeInTheDocument();
    expect(signUp).toHaveBeenCalledTimes(1);
    expect(signUp).toHaveBeenCalledWith(expect.objectContaining({
      options: expect.objectContaining({ emailRedirectTo: window.location.origin + '/dashboard' }),
    }));
  });

  it('renders the notice in Urdu without internal provider limits', async () => {
    submitRegistration('ur');
    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('تصدیقی ای میل');
    expect(notice).not.toHaveTextContent(/Supabase|2\/hour/i);
  });

  it('does not show a confirmation notice when sign-up fails', async () => {
    signUp.mockResolvedValueOnce({ data: null, error: new Error('Email delivery unavailable') });
    submitRegistration('en');
    expect(await screen.findByRole('alert')).toHaveTextContent('Email delivery unavailable');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
