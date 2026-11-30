import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../context/LanguageContext';
import { CitizenConnectivityBoundary, CitizenNotFoundPage } from '../features/citizen/errors/CitizenErrorPage';

afterEach(() => vi.restoreAllMocks());
describe('Citizen recovery pages', () => {
  it('renders an unknown page with a home link', () => {
    render(<MemoryRouter initialEntries={['/unknown']}><LanguageProvider><CitizenNotFoundPage /></LanguageProvider></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Page not found.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
  });
  it('shows offline recovery and preserves form input when connection returns', () => {
    const connection = vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true);
    render(<MemoryRouter initialEntries={['/submit']}><LanguageProvider><CitizenConnectivityBoundary><input aria-label="Draft" defaultValue="Existing draft" /></CitizenConnectivityBoundary></LanguageProvider></MemoryRouter>);
    connection.mockReturnValue(false);
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(screen.getByRole('heading', { name: 'You’re offline.' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('heading', { name: 'You’re offline.' })).toBeInTheDocument();
    connection.mockReturnValue(true);
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(screen.getByRole('textbox', { name: 'Draft' })).toHaveValue('Existing draft');
    expect(screen.queryByRole('heading', { name: 'You’re offline.' })).not.toBeInTheDocument();
  });
  it('does not replace staff pages when offline', () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    render(<MemoryRouter initialEntries={['/department/head']}><LanguageProvider><CitizenConnectivityBoundary><h1>Staff workspace</h1></CitizenConnectivityBoundary></LanguageProvider></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Staff workspace' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'You’re offline.' })).not.toBeInTheDocument();
  });
});
