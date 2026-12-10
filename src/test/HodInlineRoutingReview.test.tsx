import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
const {rpc,invoke}=vi.hoisted(()=>({rpc:vi.fn(),invoke:vi.fn()}));
vi.mock('../lib/supabase',()=>({supabase:{rpc,functions:{invoke}}}));
import { HodRoutingReview } from '../features/department/components/v19/HodRoutingReview';

const queue={total:2,departments:[{id:'kmc',name:'KMC'},{id:'kelectric',name:'K-Electric'}],items:[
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
 it('lets the head inspect the hold without exposing raw text or enabling referral',async()=>{
  render(<HodRoutingReview departmentId="kmc" onRouted={vi.fn()}/>);
  fireEvent.click(await screen.findByRole('button',{name:'Review complaint REF-HELD'}));
  expect(await screen.findByText('Complaint pending privacy review.')).toBeInTheDocument();
  expect(invoke).toHaveBeenCalledWith('prepare-hod-review',{body:{departmentId:'kmc',complaintId:'held'}});
  expect(screen.queryByRole('button',{name:'Refer complaint'})).not.toBeInTheDocument();
  expect(rpc.mock.calls.every(([name])=>name==='v52_hod_routing_queue')).toBe(true);
 });
});
