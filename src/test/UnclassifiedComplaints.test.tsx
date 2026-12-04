import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { UnclassifiedComplaintsPage } from '../features/admin/triage/UnclassifiedComplaintsPage';
import { loadUnclassified, assignUnclassified } from '../features/admin/triage/unclassifiedService';
vi.mock('../context/AdminAuthContext',()=>({useAdminAuth:()=>({isAuthenticated:true,isCheckingSession:false})}));
vi.mock('../features/auth/components/AdminHeader',()=>({AdminHeader:()=>null}));
vi.mock('../features/admin/triage/unclassifiedService',()=>({PAGE_SIZE:50,loadUnclassified:vi.fn(),assignUnclassified:vi.fn()}));
const item={id:'test-1',referenceNumber:'TEST-1',createdAt:'2026-12-04T09:00:00Z',hazard:false,privacyHold:false,text:'Gali mein pani aur kachra',predictedDepartment:null,confidence:0.2,candidates:[],reason:'NO_DEPARTMENT_MET_THRESHOLD'};
const queue={total:1,verifiedCount:0,departments:[{id:'kmc',name:'Roads'},{id:'kwsc',name:'Water'},{id:'sswmb',name:'Waste'}],items:[item]};
describe('Unclassified complaint routing',()=>{
  beforeEach(()=>{vi.clearAllMocks();vi.mocked(loadUnclassified).mockResolvedValue(queue);vi.mocked(assignUnclassified).mockResolvedValue();});
  it('requires explicit human selection and records at most two departments',async()=>{
    render(<MemoryRouter><UnclassifiedComplaintsPage/></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button',{name:'Review complaint'}));
    const detail=within(screen.getByRole('region',{name:'Complaint routing review'}));
    expect(detail.getByRole('button',{name:'Confirm and assign'})).toBeDisabled();
    fireEvent.click(detail.getByLabelText('Roads'));
    fireEvent.click(detail.getByLabelText('Water'));
    expect(detail.getByLabelText('Waste')).toBeDisabled();
    vi.mocked(loadUnclassified).mockResolvedValue({...queue,total:0,verifiedCount:1,items:[]});
    fireEvent.click(detail.getByRole('button',{name:'Confirm and assign'}));
    await waitFor(()=>expect(assignUnclassified).toHaveBeenCalledWith('test-1',['kmc','kwsc']));
    expect(await screen.findByText('No unclassified complaints')).toBeInTheDocument();
  });
  it('keeps privacy-held cases unassigned',async()=>{
    vi.mocked(loadUnclassified).mockResolvedValue({...queue,items:[{...item,privacyHold:true,text:'Complaint pending privacy review.'}]});
    render(<MemoryRouter><UnclassifiedComplaintsPage/></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button',{name:'Review complaint'}));
    expect(screen.queryByRole('button',{name:'Confirm and assign'})).not.toBeInTheDocument();
    expect(assignUnclassified).not.toHaveBeenCalled();
  });
  it('does not fabricate a queue on service failure',async()=>{
    vi.mocked(loadUnclassified).mockRejectedValue(new Error('Service unavailable'));
    render(<MemoryRouter><UnclassifiedComplaintsPage/></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Service unavailable');
    expect(screen.queryByText('No unclassified complaints')).not.toBeInTheDocument();
  });
});
