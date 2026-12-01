import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CitizenRenderBoundary } from '../features/citizen/errors/CitizenErrorPage';
import { safeCitizenReturn, useUnsavedComplaintWarning, classifyCitizenFailure } from '../features/citizen/reliability';

describe('Citizen reliability', () => {
  it('only permits citizen return destinations', () => {
    expect(safeCitizenReturn('/submit')).toBe('/submit');
    expect(safeCitizenReturn('//evil.test')).toBe('/dashboard');
    expect(safeCitizenReturn('/department/head')).toBe('/dashboard');
  });
  it('separates service errors from validation failures', () => {
    expect(classifyCitizenFailure({ status: 503 })).toBe('service');
    expect(classifyCitizenFailure({ status: 400 })).toBe('other');
  });
  it('requests a fresh document on retry after a citizen rendering exception', () => {
    let broken = true;
    function Page() { if (broken) throw new Error('test fault'); return <h1>Recovered</h1>; }
    const reloadPage = vi.fn();
    const view = render(<MemoryRouter><CitizenRenderBoundary reloadPage={reloadPage}><Page /></CitizenRenderBoundary></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Something went wrong.' })).toBeInTheDocument();
    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloadPage).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
    // Simulate the new document mount; the real reload is exercised in Chromium.
    view.unmount();
    render(<MemoryRouter><CitizenRenderBoundary reloadPage={reloadPage}><Page /></CitizenRenderBoundary></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'Recovered' })).toBeInTheDocument();
  });
  it('blocks unload only while a complaint is unfinished', () => {
    function Page({ dirty }: { dirty: boolean }) { useUnsavedComplaintWarning(dirty, 'Leave?'); return null; }
    const { rerender } = render(<Page dirty />);
    const pending = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(pending);
    expect(pending.defaultPrevented).toBe(true);
    rerender(<Page dirty={false}/>);
    const completed = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(completed);
    expect(completed.defaultPrevented).toBe(false);
  });
});
