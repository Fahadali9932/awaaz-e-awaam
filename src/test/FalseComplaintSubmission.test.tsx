import {beforeEach,describe,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor} from '@testing-library/react';
const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../lib/supabase',()=>({supabase:{rpc}}));
import {OfficerFalseComplaintFlag,HodFalseComplaintReview} from '../features/department/components/v19/FalseComplaintReview';
describe('False complaint submission',()=>{
 beforeEach(()=>{rpc.mockReset();rpc.mockImplementation(async(name:string)=>({data:name==='v42_officer_flag_targets'?[{id:'complaint',referenceNumber:'REF-1',pending:false}]:{success:true},error:null}));});
 it('explains missing reason and submits selected reason with confirmation',async()=>{
 const submitted=vi.fn();render(<OfficerFalseComplaintFlag orderId="order" onSubmitted={submitted}/>);
 fireEvent.click(screen.getByRole('button',{name:/Flag possible false complaint/}));
 await waitFor(()=>expect(screen.getByLabelText('Complaint')).toHaveValue('complaint'));
 fireEvent.change(screen.getByLabelText(/Explanation/),{target:{value:'Already resolved before inspection'}});
 fireEvent.click(screen.getByRole('button',{name:'Submit for review'}));
 expect(screen.getByRole('alert')).toHaveTextContent('Select a reason');
 expect(rpc).not.toHaveBeenCalledWith('v42_flag_report',expect.anything());
 fireEvent.change(screen.getByLabelText(/Reason/),{target:{value:'no_issue_found'}});
 fireEvent.click(screen.getByRole('button',{name:'Submit for review'}));
 await waitFor(()=>expect(submitted).toHaveBeenCalledTimes(1));
 expect(rpc).toHaveBeenCalledWith('v42_flag_report',{p_order:'order',p_complaint:'complaint',p_reason:'no_issue_found',p_note:'Already resolved before inspection'});
 expect(screen.getByRole('status')).toHaveTextContent('Flag submitted for HOD review');
 });
 it('keeps the form open on RPC failure',async()=>{
 rpc.mockImplementation(async(name:string)=>name==='v42_officer_flag_targets'?{data:[{id:'complaint',referenceNumber:'REF-1',pending:false}],error:null}:{data:null,error:{message:'denied'}});
 render(<OfficerFalseComplaintFlag orderId="order" onSubmitted={vi.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:/Flag possible false complaint/}));
 await waitFor(()=>expect(screen.getByLabelText('Complaint')).toHaveValue('complaint'));
 fireEvent.change(screen.getByLabelText(/Reason/),{target:{value:'other'}});
 fireEvent.change(screen.getByLabelText(/Explanation/),{target:{value:'Inspection notes'}});
 fireEvent.click(screen.getByRole('button',{name:'Submit for review'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('Submission was not confirmed');
 expect(screen.getByLabelText(/Explanation/)).toHaveValue('Inspection notes');
 });
 it('refreshes HOD flags when the window regains focus',async()=>{
 rpc.mockResolvedValue({data:[],error:null});render(<HodFalseComplaintReview departmentId="kmc" onDecision={vi.fn()}/>);
 await waitFor(()=>expect(rpc).toHaveBeenCalledWith('v40_hod_false_flags',{p_department:'kmc'}));
 rpc.mockResolvedValue({data:[{id:'f',referenceNumber:'REF-1',officerName:'Officer',reason:'other',note:'Inspection notes',status:'pending'}],error:null});
 fireEvent(window,new Event('focus'));
 expect(await screen.findByRole('button',{name:'Review flag'})).toBeInTheDocument();
 });
});
it('removes a confirmed flag from pending review and retains its decision in collapsed history',async()=>{
 const row={id:'f',referenceNumber:'REF-1',officerName:'Officer',reason:'other',note:'Inspection notes',status:'pending'};
 rpc.mockImplementation(async(name:string)=>({data:name==='v40_hod_false_flags'?[row]:{success:true},error:null}));
 const onDecision=vi.fn();render(<HodFalseComplaintReview departmentId="kmc" onDecision={onDecision}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Review flag'}));
 fireEvent.click(screen.getByRole('button',{name:'Approve flag'}));
 expect(screen.getByRole('alert')).toHaveTextContent('Enter a decision reason');
 fireEvent.change(screen.getByLabelText('Decision reason'),{target:{value:'Confirmed after inspection'}});
 fireEvent.click(screen.getByRole('button',{name:'Approve flag'}));
 await waitFor(()=>expect(onDecision).toHaveBeenCalledTimes(1));
 expect(screen.queryByText('REF-1')).not.toBeInTheDocument();
 expect(screen.getByText('No reported complaints awaiting review.')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Decision history (1)'}));
 expect(screen.getByText('Confirmed after inspection')).toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'Review flag'})).not.toBeInTheDocument();
});
