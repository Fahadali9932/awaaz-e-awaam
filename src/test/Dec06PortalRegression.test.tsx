import React from 'react';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCivicTheme } from '../features/department/hooks/useCivicTheme';
import { V20LandingPage } from '../features/department/components/v20/V20LandingPage';
import { generateHeading } from '../../supabase/functions/submit-classified-complaint/privacy-engine';

describe('Production portal regression fixes', () => {
  beforeEach(() => { localStorage.clear(); });
  afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); });
  it('defaults to dark for a new browser and retains explicit light preference', () => {
    const {result,unmount}=renderHook(()=>useCivicTheme());
    expect(result.current.theme).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    act(()=>result.current.setTheme('light'));
    expect(localStorage.getItem('awaaz_dept_theme_mode')).toBe('light');
    unmount();
    expect(renderHook(()=>useCivicTheme()).result.current.theme).toBe('light');
  });
  it('labels the authenticated HOD role independently of a stale staff display name', () => {
    const {rerender}=render(<V20LandingPage departmentCode="kmc" departmentName="Roads" role="head" staffName="Field Officer"/>);
    expect(screen.getByTestId('v20-landing-staff-name')).toHaveTextContent('Head of Department');
    rerender(<V20LandingPage departmentCode="kmc" departmentName="Roads" role="head" staffName="Engr. Test Person"/>);
    expect(screen.getByTestId('v20-landing-staff-name')).toHaveTextContent('Engr. Test Person');
    rerender(<V20LandingPage departmentCode="kmc" departmentName="Roads" role="officer" staffName="Field Officer"/>);
    expect(screen.getByTestId('v20-landing-staff-name')).toHaveTextContent('Field Officer');
  });
  it('retains both separately reported water and sewerage defects in one heading', () => {
    expect(generateHeading('gali me gatar ka dhakkan nahi ha, hadsaat ho rahe hen or pani bhi ni arha kyunke pani ki line kharab hai','kwsc','PECHS Block 1')).toBe('Open Manhole and Damaged Water Line');
  });
  it('does not infer a missing cover from a manhole landmark alone', () => {
    expect(generateHeading('manhole ke paas pani ki line kharab hai','kwsc')).toBe('Damaged Water Supply Line');
  });
});
