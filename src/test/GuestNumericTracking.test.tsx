import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../context/LanguageContext';
import { ComplaintTracker } from '../features/citizen/ComplaintTracker';
import { complaintService } from '../services';
import { fetchGuestNarrative } from '../features/citizen/guestNarrative';
vi.mock('../features/citizen/guestNarrative', () => ({ fetchGuestNarrative: vi.fn() }));

describe('AWAAZ-E-AWAM — Gate C: One-Number 24-Digit Guest Tracking', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the 24-digit tracking input by default with security copy', () => {
    render(
      <MemoryRouter initialEntries={['/track']}>
        <LanguageProvider>
          <ComplaintTracker />
        </LanguageProvider>
      </MemoryRouter>
    );

    expect(screen.getByLabelText(/24-digit tracking number/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Check Complaint Status/i })).toBeInTheDocument();
    expect(
      screen.getByText(/Keep your number private/i)
    ).toBeInTheDocument();
  });

  it('formats digits into 4-character chunks and rejects incomplete input', async () => {
    render(
      <MemoryRouter initialEntries={['/track']}>
        <LanguageProvider>
          <ComplaintTracker />
        </LanguageProvider>
      </MemoryRouter>
    );

    const input = screen.getByLabelText(/Tracking number/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '804172639150' } });
    expect(input.value).toBe('8041 7263 9150');

    const submitBtn = screen.getByRole('button', { name: /Check Complaint Status/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/Enter all 24 digits from your receipt/i)
      ).toBeInTheDocument();
    });
  });

  it('shows friendly helper when pasting a CLM claim code into the tracking input', () => {
    render(
      <MemoryRouter initialEntries={['/track']}>
        <LanguageProvider>
          <ComplaintTracker />
        </LanguageProvider>
      </MemoryRouter>
    );

    const input = screen.getByLabelText(/Tracking number/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'CLM-ABCD-EFGH-JKLM' } });

    expect(
      screen.getByText(/Use the private 24-digit tracking number from your receipt/i)
    ).toBeInTheDocument();
  });

  it('displays minimal public status with ZERO PII when tracking succeeds', async () => {
    vi.spyOn(complaintService, 'trackGuestComplaint').mockResolvedValueOnce({
      found: true,
      public_status: 'in_progress',
      display_status: 'Work started',
      public_category: 'Roads & Infrastructure',
      submitted_at: '2026-11-16T08:00:00Z',
      updated_at: '2026-11-16T09:30:00Z',
      public_updates: [
        { status: 'submitted', at: '2026-11-16T08:00:00Z', message: 'We received your complaint.' },
        { status: 'in_progress', at: '2026-11-16T09:30:00Z', message: 'The department has started work.' },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/track']}>
        <LanguageProvider>
          <ComplaintTracker />
        </LanguageProvider>
      </MemoryRouter>
    );

    const input = screen.getByLabelText(/Tracking number/i);
    fireEvent.change(input, { target: { value: '804172639150284603716628' } });

    const submitBtn = screen.getByRole('button', { name: /Check Complaint Status/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Work in progress/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Complaint timeline/i })).toBeInTheDocument();
        expect(screen.getByText('Complaint received')).toBeInTheDocument();
    });

    // Zero PII audit: ensure no sensitive keys are rendered in the document
    expect(screen.queryByText(/Phone/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Email/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Address/i)).not.toBeInTheDocument();
  });
  it('opens the submitted statement with the private receipt without registration', async () => {
    vi.spyOn(complaintService, 'trackGuestComplaint').mockResolvedValueOnce({ found: true, public_status: 'submitted' });
    vi.mocked(fetchGuestNarrative).mockResolvedValueOnce('Electricity has been unavailable for six days.');
    render(<MemoryRouter initialEntries={['/track']}><LanguageProvider><ComplaintTracker /></LanguageProvider></MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/Tracking number/i), { target: { value: '804172639150284603716628' } });
    fireEvent.click(screen.getByRole('button', { name: /Check Complaint Status/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Open complaint/i }));
    expect(await screen.findByText('Electricity has been unavailable for six days.')).toBeInTheDocument();
    expect(fetchGuestNarrative).toHaveBeenCalledWith('804172639150284603716628');
    fireEvent.click(screen.getByRole('button', { name: /Hide complaint/i }));
    expect(screen.queryByText('Electricity has been unavailable for six days.')).not.toBeInTheDocument();
  });
});
