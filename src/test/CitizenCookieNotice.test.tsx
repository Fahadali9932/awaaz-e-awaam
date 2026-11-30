import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../context/LanguageContext';
import { CitizenCookieNotice, openCookiePreferences } from '../components/layout/CitizenCookieNotice';

const KEY = 'awaaz_cookie_preferences_v1';
function mount(language = 'en') {
  localStorage.setItem('preferred_language',language);
  return render(<MemoryRouter><LanguageProvider><CitizenCookieNotice /></LanguageProvider></MemoryRouter>);
}
afterEach(cleanup);

describe('Citizen cookie notice', () => {
  it('shows a truthful first-visit notice and remembers acceptance across reloads', () => {
    const first = mount();
    expect(screen.getByRole('region',{name:'Cookie notice'})).toBeInTheDocument();
    expect(screen.getByText(/We do not use advertising or tracking cookies/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Accept cookies'}));
    expect(screen.queryByRole('region',{name:'Cookie notice'})).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(KEY)!).choice).toBe('accepted');
    first.unmount();
    mount();
    expect(screen.queryByRole('region',{name:'Cookie notice'})).not.toBeInTheDocument();
  });
  it('manages preferences without inventing optional trackers and can reopen settings', () => {
    mount();
    fireEvent.click(screen.getByRole('button',{name:'Manage cookies'}));
    const dialog = screen.getByRole('dialog',{name:'Cookie preferences'});
    expect(dialog).toHaveTextContent('Always active');
    expect(within(dialog).getAllByText('Not used')).toHaveLength(2);
    fireEvent.click(within(dialog).getByRole('button',{name:'Essential only'}));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(KEY)!).choice).toBe('essential');
    act(() => openCookiePreferences());
    expect(screen.getByRole('dialog',{name:'Cookie preferences'})).toBeInTheDocument();
    fireEvent.keyDown(document,{key:'Escape'});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(KEY)!).choice).toBe('essential');
  });
  it('does not treat closing the settings as consent', () => {
    mount();
    fireEvent.click(screen.getByRole('button',{name:'Manage cookies'}));
    fireEvent.click(screen.getByRole('button',{name:'Close cookie settings'}));
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(screen.getByRole('region',{name:'Cookie notice'})).toBeInTheDocument();
  });
  it('renews expired preferences and supports Urdu', () => {
    localStorage.setItem(KEY,JSON.stringify({version:1,choice:'accepted',savedAt:Date.now()-181*86400000}));
    mount('ur');
    expect(screen.getByRole('button',{name:'کوکیز قبول کریں'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'کوکیز کی ترتیبات'}));
    expect(screen.getByRole('dialog',{name:'کوکیز کی ترتیبات'})).toBeInTheDocument();
  });
});
