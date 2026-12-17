import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { LanguageProvider } from '../context/LanguageContext';
import { ComplaintForm } from '../features/citizen/ComplaintForm';

const renderForm = () => render(<BrowserRouter><LanguageProvider><ComplaintForm /></LanguageProvider></BrowserRouter>);

const mockGeolocation = (lat = 24.8607, lon = 67.0011) => {
  Object.defineProperty(navigator, 'geolocation', {
    writable: true,
    configurable: true,
    value: {
      getCurrentPosition: (success: any) =>
        success({
          coords: {
            latitude: lat,
            longitude: lon,
            accuracy: 10,
          },
        }),
      watchPosition: vi.fn(),
      clearWatch: vi.fn(),
    },
  });
};

const reachLocation = async () => {
  renderForm();
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Tariq Mehmood' } });
  fireEvent.change(screen.getByLabelText(/phone number/i), { target: { value: '03001234567' } });
  fireEvent.click(screen.getByRole('button', { name: /continue/i }));
  await screen.findByRole('heading', { level: 2, name: /capture or attach/i });
  
  // Camera capture flow
  fireEvent.click(screen.getByRole('button', { name: /capture photo/i }));
  const snapBtn = await screen.findByRole('button', { name: /^capture$/i });
  fireEvent.click(snapBtn);
  const useBtn = await screen.findByRole('button', { name: /use photo/i });
  fireEvent.click(useBtn);
  await screen.findByText(/photo captured\./i);

  fireEvent.click(screen.getByRole('button', { name: /continue/i }));
  await screen.findByRole('heading', { level: 2, name: /tell us where/i });
};

describe('Complaint form safeguards', () => {
  it('accepts GPS-only capture outside Sindh without manual site fields or geocoding choice', async () => {
    await reachLocation();
    fireEvent.change(screen.getByLabelText(/home address/i), { target: { value: 'Private House 42' } });
    openIncidentDialog();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByLabelText(/area \/ locality/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/karachi district/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/street, block or nearby landmark/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /identify area/i })).not.toBeInTheDocument();
    mockGeolocation(28.4212, 70.2989);
    fireEvent.click(screen.getByRole('button', { name: /^(Confirm and add location|مقام کی تصدیق کریں)$/i }));
    expect(await screen.findByTestId('location-attached-badge')).toBeInTheDocument();
    expect(screen.queryByTestId('outside-sindh-dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /continue/i })).not.toBeDisabled();
  });

  it('can update GPS without requiring any district confirmation', async () => {
    await reachLocation();
    fireEvent.change(screen.getByLabelText(/home address/i), { target: { value: 'Private House 42' } });
    mockGeolocation(24.8607, 67.0011);
    openIncidentDialog();
    fireEvent.click(screen.getByRole('button', { name: /^(Confirm and add location|مقام کی تصدیق کریں)$/i }));
    await screen.findByTestId('location-attached-badge');
    mockGeolocation(31.5204, 74.3587);
    openIncidentDialog();
    fireEvent.click(screen.getByRole('button', { name: /^(Confirm and add location|مقام کی تصدیق کریں)$/i }));
    await screen.findByTestId('location-attached-badge');
    expect(screen.queryByTestId('outside-sindh-dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /continue/i })).not.toBeDisabled();
  });

  it('keeps a home address client-only', async () => {
    await reachLocation();
    fireEvent.change(screen.getByLabelText(/home address/i), { target: { value: 'Private Street House 42' } });
    expect(screen.getByLabelText(/home address/i)).toHaveValue('Private Street House 42');
    expect(localStorage.getItem('applicantAddress')).toBeNull();
    expect(sessionStorage.getItem('applicantAddress')).toBeNull();
  });

  it('requires a home address and live location before proceeding from the location stage', async () => {
    await reachLocation();
    openIncidentDialog();
    
    // Continue is disabled without location
    const continueBtn = screen.getByRole('button', { name: /continue/i });
    expect(continueBtn).toBeDisabled();

    // Attach location
    mockGeolocation(24.8594, 67.0241);
    openIncidentDialog();
    fireEvent.click(screen.getByRole('button', { name: /^(Confirm and add location|مقام کی تصدیق کریں)$/i }));
    await screen.findByText(/location attached\./i);

    // Attempting to continue without home address
    expect(continueBtn).toBeDisabled();
    expect(screen.queryByLabelText(/complaint description/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/home address/i), { target: { value: 'Private House 42' } });
    expect(continueBtn).not.toBeDisabled();
    fireEvent.click(continueBtn);
    expect(await screen.findByLabelText(/complaint description/i)).toBeInTheDocument();
  });

  it('enforces the 200-word description limit', async () => {
    await reachLocation();
    openIncidentDialog();
    fireEvent.change(screen.getByLabelText(/home address/i), { target: { value: 'House 99, Saddar' } });
    
    mockGeolocation(24.8607, 67.0011);
    openIncidentDialog();
    fireEvent.click(screen.getByRole('button', { name: /^(Confirm and add location|مقام کی تصدیق کریں)$/i }));
    await screen.findByText(/location attached\./i);

    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    const description = await screen.findByLabelText(/complaint description/i);
    fireEvent.change(description, { target: { value: Array.from({ length: 205 }, (_, index) => `word${index}`).join(' ') } });
    expect(screen.getByTestId('word-count-display')).toHaveTextContent('205');
    expect(screen.getByText(/within 200 words/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /submit complaint/i })).toBeDisabled();
  });
});


function openIncidentDialog() {
  if (!screen.queryByRole('dialog', { name: /Add the exact complaint location|مسئلے کا درست مقام شامل کریں/i })) {
    fireEvent.click(screen.getByRole('button', { name: /^(Add location|Update location|مقام شامل کریں|مقام تبدیل کریں)$/i }));
  }
}
