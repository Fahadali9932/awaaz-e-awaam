import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LanguageProvider } from '../context/LanguageContext';
import { CitizenPageSkeleton, ComplaintListSkeleton, TrackingResultSkeleton } from '../components/citizen/CitizenSkeleton';

describe('Citizen portal skeletons', () => {
  it('exposes an accessible status without fake interactive controls', () => {
    render(<LanguageProvider><CitizenPageSkeleton kind="form" /></LanguageProvider>);
    expect(screen.getByRole('status')).toHaveTextContent('Loading page');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
  it('supports distinct complaint list and result skeletons', () => {
    render(<><ComplaintListSkeleton label="Loading complaints"/><TrackingResultSkeleton label="Loading complaint status"/></>);
    expect(screen.getByText('Loading complaints')).toBeInTheDocument();
    expect(screen.getByText('Loading complaint status')).toBeInTheDocument();
    expect(screen.queryByText('No complaints yet.')).not.toBeInTheDocument();
  });
});
