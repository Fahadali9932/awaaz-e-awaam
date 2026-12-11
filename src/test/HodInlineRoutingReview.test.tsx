import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
const {rpc,invoke}=vi.hoisted(()=>({rpc:vi.fn(),invoke:vi.fn()}));
vi.mock('../lib/supabase',()=>({supabase:{rpc,functions:{invoke}}}));
import { HodRoutingReview } from '../features/department/components/v19/HodRoutingReview';

const queue={total:2,departments:[{id:'kmc',name:'KMC'},{id:'kelectric',name:'K-Electric'},{id:'water',name:'Water'}],items:[
{id:'eligible',referenceNumber:'REF-READY',text:'Street light is not working.',createdAt:'2026-12-11T00:00:00Z',hold:null},
{id:'held',referenceNumber:'REF-HELD',text:'Complaint pending privacy review.',createdAt:'2026-12-11T00:01:00Z',hold:'privacy'}
]};
describe('Inline HOD routing review',()=>{
 beforeEach(()=>{rpc.mockReset();invoke.mockReset();invoke.mockResolvedValue({data:{prepared:false},error:null});rpc.mockImplementation(async(name:string)=>({data:name==='v52_hod_routing_queue'?queue:{success:true},error:null}));});
 it('shows individual review actions and refers eligible complaints to selected departments',async()=>{
  const onRouted=vi.fn();render(<HodRoutingReview departmentId="kmc" onRouted={onRouted}/>);
  fireEvent.click(await screen.findByRole('button',{name:'Review complaint REF-READY'}));
  expect(screen.getByText('Street light is not working.')).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Refer complaint'})).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox',{name:'K-Electric'}));
  fireEvent.click(screen.getByRole('button',{name:'Refer complaint'}));
  await waitFor(()=>expect(onRouted).toHaveBeenCalledTimes(1));
  expect(rpc).toHaveBeenCalledWith('v43_hod_route_complaint',{p_department:'kmc',p_complaint:'eligible',p_departments:['kelectric']});
 });
 it('enforces two destinations and clears selections on closing and reopening',async()=>{
  render(<HodRoutingReview departmentId="kmc" onRouted={vi.fn()}/>);
  const toggle=await screen.findByRole('button',{name:'Review complaint REF-READY'});
  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole('checkbox',{name:'KMC'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'K-Electric'}));
  expect(screen.getByRole('checkbox',{name:'Water'})).toBeDisabled();
  expect(screen.getByText('2 of 2 selected')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox',{name:'KMC'}));
  expect(screen.getByRole('checkbox',{name:'Water'})).toBeEnabled();
  fireEvent.click(toggle);expect(toggle).toHaveAttribute('aria-expanded','false');
  fireEvent.click(toggle);
  expect(screen.getByText('0 of 2 selected')).toBeInTheDocument();
  expect(screen.getByRole('button',{name:'Refer complaint'})).toBeDisabled();
 });
 it('retains selection and requires refresh after an unconfirmed referral',async()=>{
  rpc.mockImplementation(async(name:string)=>({data:name==='v52_hod_routing_queue'?queue:{success:false},error:null}));
  const onRouted=vi.fn();render(<HodRoutingReview departmentId="kmc" onRouted={onRouted}/>);
  fireEvent.click(await screen.findByRole('button',{name:'Review complaint REF-READY'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'K-Electric'}));
  fireEvent.click(screen.getByRole('button',{name:'Refer complaint'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Referral could not be confirmed');
  expect(screen.getByRole('checkbox',{name:'K-Electric'})).toBeChecked();
  expect(screen.getByRole('button',{name:'Refer complaint'})).toBeDisabled();
  expect(onRouted).not.toHaveBeenCalled();
 });
 it('lets the head inspect the hold without exposing raw text or enabling referral',async()=>{
  render(<HodRoutingReview departmentId="kmc" onRouted={vi.fn()}/>);
  fireEvent.click(await screen.findByRole('button',{name:'Review complaint REF-HELD'}));
  expect(await screen.findByText('Complaint pending privacy review.')).toBeInTheDocument();
  expect(invoke).toHaveBeenCalledWith('prepare-hod-review',{body:{departmentId:'kmc',complaintId:'held'}});
  expect(screen.queryByRole('button',{name:'Refer complaint'})).not.toBeInTheDocument();
  expect(rpc.mock.calls.every(([name])=>name==='v52_hod_routing_queue')).toBe(true);
 });
});
