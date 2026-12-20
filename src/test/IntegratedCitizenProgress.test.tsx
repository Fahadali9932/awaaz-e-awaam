import { describe,it,expect } from 'vitest';
import { render,screen,fireEvent,within } from '@testing-library/react';
import { CitizenProgress } from '../components/citizen/CitizenProgress';
import type { GuestTrackingRecord } from '../features/citizen/guestTrackingPresentation';
const record:GuestTrackingRecord={found:true,public_status:'partly_resolved',public_issues:[{department_id:'kmc',department_name:'Roads',status:'completed',display_status:'Completed'},{department_id:'kwsc',department_name:'Water',status:'in_progress',display_status:'In progress'}],public_work:[{department:'kmc',assignedAt:'2026-12-01T00:00:00Z',deadline:'2026-12-03T00:00:00Z',serverNow:'2026-12-02T00:00:00Z',status:'verified'},{department:'kwsc',assignedAt:'2026-12-01T00:00:00Z',deadline:'2026-12-04T00:00:00Z',serverNow:'2026-12-02T00:00:00Z',status:'in_progress'}],public_updates:Array.from({length:7},(_,i)=>({status:['submitted','assigned','accepted','officer_assigned','work_started','evidence_submitted','work_verified'][i],at:'2026-12-0'+(i+1)+'T00:00:00Z',message:'Recorded'}))};
describe('Integrated citizen progress',()=>{
it('keeps both department states distinct, never marking partial as resolved',()=>{render(<CitizenProgress record={record} ur={false}/>);expect(screen.getByRole('heading',{name:'Partially resolved'})).toBeInTheDocument();const panel=screen.getByRole('region',{name:'Department progress'});expect(within(panel).getByText('Roads')).toBeInTheDocument();expect(within(panel).getByText('Work verified')).toBeInTheDocument();expect(within(panel).getByText('Water')).toBeInTheDocument();expect(within(panel).getByText('Field work in progress')).toBeInTheDocument();});
it('expands confirmed history without exposing internal review events',()=>{render(<CitizenProgress record={record} ur={false} stale/>);expect(screen.getByRole('status')).toHaveTextContent('Refresh unavailable');expect(screen.getAllByRole('listitem')).toHaveLength(5);fireEvent.click(screen.getByRole('button',{name:'Show all 7 updates'}));expect(screen.getAllByRole('listitem')).toHaveLength(7);});
});
it('shows completed work awaiting review without marking the complaint resolved',()=>{render(<CitizenProgress record={{found:true,public_status:'in_progress',public_work:[{department:'kelectric',assignedAt:'2026-12-10T12:00:00Z',deadline:'2026-12-11T12:00:00Z',status:'pending_review',serverNow:'2026-12-10T17:00:00Z'}]}} ur={false}/>);expect(screen.getByRole('heading',{name:'Awaiting department verification'})).toBeInTheDocument();expect(screen.queryByRole('heading',{name:'Marked resolved'})).not.toBeInTheDocument();});

it('distinguishes approved repair from formal closure and removes duplicate milestones',()=>{const at='2026-12-10T12:00:00Z';render(<CitizenProgress record={{found:true,public_status:'in_progress',public_issues:[{department_id:'kelectric',department_name:'K-Electric',status:'completed',display_status:'Completed'}],public_work:[{department:'kelectric',assignedAt:at,deadline:at,serverNow:at,status:'verified'}],public_updates:[{status:'work_verified',at,message:'Verified',department:'K-Electric'},{status:'work_verified',at:'2026-12-10T12:00:01Z',message:'Verified',department:'K-Electric'}]}} ur={false}/>);expect(screen.getByRole('heading',{name:'Repair completed'})).toBeInTheDocument();expect(screen.getAllByRole('listitem')).toHaveLength(1);});

it.each([false,true])('shows only a single receipt and never exposes internal review (Urdu=%s)',ur=>{const at='2026-12-11T00:07:00Z';const later='2026-12-11T00:10:00Z';render(<CitizenProgress record={{...record,public_status:'under_review',submitted_at:at,updated_at:later,public_updates:[{status:'submitted',at,message:'Received'},{status:'under_review',at:later,message:'Sent for routing review',department:'Unconfirmed department'}]}} ur={ur}/>);const label=ur?'شکایت موصول ہو گئی':'Complaint received';expect(screen.getByRole('heading',{name:label})).toBeInTheDocument();expect(screen.getAllByRole('listitem')).toHaveLength(1);expect(screen.getByRole('listitem')).toHaveTextContent(label);expect(screen.queryByText('Sent for routing review')).not.toBeInTheDocument();expect(screen.queryByText('Unconfirmed department')).not.toBeInTheDocument();expect(screen.queryByText('Roads')).not.toBeInTheDocument();expect(screen.getByRole('listitem').querySelector('time')).toHaveAttribute('datetime',at);});
it('keeps confirmed department milestones after referral without showing earlier routing review',()=>{const at='2026-12-11T00:07:00Z';render(<CitizenProgress record={{found:true,public_status:'assigned',submitted_at:at,public_updates:[{status:'submitted',at,message:'Received'},{status:'under_review',at,message:'Internal review'},{status:'assigned',at:'2026-12-11T00:09:00Z',message:'Assigned'}]}} ur={false}/>);expect(screen.getAllByRole('listitem')).toHaveLength(2);expect(screen.getAllByText('Sent to responsible department')).toHaveLength(2);expect(screen.queryByText('Internal review')).not.toBeInTheDocument();});

it('shows the actual confirmed department in tracking status and assignment timeline',()=>{
  const at='2026-12-20T07:34:00Z';
  render(<CitizenProgress record={{found:true,public_status:'assigned',submitted_at:at,public_issues:[{department_id:'kelectric',department_name:'K-Electric (Infrastructure & Distribution)',status:'assigned',display_status:'Assigned'}],public_updates:[{status:'assigned',at,message:'Sent to responsible department'}]}} ur={false}/>);
  const label='Sent to K-Electric (Infrastructure & Distribution)';
  expect(screen.getByRole('heading',{name:label})).toBeInTheDocument();
  expect(screen.getByRole('list').textContent).toContain(label);
  expect(screen.queryByText('Sent to responsible department')).not.toBeInTheDocument();
});

it('localizes the Urdu heading, description, department card and dispatch timeline',()=>{
  const at='2026-12-20T07:39:00Z';
  render(<CitizenProgress record={{found:true,public_status:'assigned',submitted_at:at,public_issues:[{department_id:'kmc',department_name:'Karachi Metropolitan Corporation (KMC / DMCs)',status:'assigned',display_status:'Assigned'}],public_updates:[{status:'assigned',at,message:'Sent to department'}]}} ur/>);
  const label='شکایت کراچی میٹروپولیٹن کارپوریشن کو بھیج دی گئی';
  expect(screen.getByRole('heading',{name:label})).toBeInTheDocument();
  expect(screen.getByRole('list').textContent).toContain(label);
  expect(screen.getByRole('region',{name:'محکموں کی پیش رفت'})).toHaveTextContent('کراچی میٹروپولیٹن کارپوریشن');
  expect(screen.getByRole('region',{name:'شکایت کی پیش رفت'})).not.toHaveTextContent('Karachi Metropolitan Corporation');
});
