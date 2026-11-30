import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../context/LanguageContext';
import { CitizenAccountPage } from '../features/citizen/account/CitizenAccountPage';

describe('CitizenAccountPage', () => {
  it('renders a page, not a dialog, with sign-in returning to account', () => {
    render(<MemoryRouter initialEntries={['/account']}><LanguageProvider><CitizenAccountPage /></LanguageProvider></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Your account' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    const nav = screen.getByRole('navigation', { name: 'Account settings' });
    expect(within(nav).queryByRole('button', { name: 'Security' })).not.toBeInTheDocument();
    fireEvent.click(within(nav).getByRole('button', { name: 'Data and privacy' }));
    expect(screen.getByRole('button', { name: 'Manage cookies' })).toBeInTheDocument();
    fireEvent.click(within(nav).getByRole('button', { name: 'Language' }));
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
  });
});
