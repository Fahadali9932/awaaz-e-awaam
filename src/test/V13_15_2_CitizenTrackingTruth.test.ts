import { describe, expect, it } from 'vitest';
import { getConfirmedDepartments, getDispatchLabel, getTrackingCopy, getTrackingStage, getLifecycleCopy, getPublicWorkLabel, type GuestTrackingRecord } from '../features/citizen/guestTrackingPresentation';

const base = (status: string): GuestTrackingRecord => ({
  found: true,
  public_status: status,
  public_category: 'Electricity',
  public_issues: [{ department_name: 'K-Electric', department_id: 'kelectric', status, display_status: status }],
});

describe('V13.15.2: concise public status without invented progress or unverified departments', () => {
  it.each([
    ['submitted', 'received'],
    ['under_review', 'review'],
    ['assigned', 'assigned'],
    ['accepted', 'assigned'],
    ['in_progress', 'in_progress'],
    ['partly_resolved', 'partial'],
    ['resolved', 'resolved'],
    ['rejected', 'rejected'],
  ] as const)('maps %s to only the recorded stage %s', (status, expected) => {
    expect(getTrackingStage(base(status))).toBe(expected);
  });

  it('never suggests that work started on an assigned but not started case', () => {
    const copy = getTrackingCopy(getTrackingStage(base('assigned')), false);
    expect(copy.title).toBe('Sent to department');
    expect(copy.explanation).toMatch(/not yet been confirmed as started/i);
  });

  it('does not disclose classifier candidates while the complaint is under review', () => {
    expect(getConfirmedDepartments(base('under_review'))).toEqual([]);
    expect(getConfirmedDepartments(base('submitted'))).toEqual([]);
  });

  it('shows at most two unique confirmed departments after assignment', () => {
    const record = base('assigned');
    record.public_issues = [
      record.public_issues![0],
      { department_name: 'KMC', department_id: 'kmc', status: 'assigned', display_status: 'Assigned' },
      { department_name: 'KMC', department_id: 'kmc', status: 'assigned', display_status: 'Assigned' },
    ];
    expect(getConfirmedDepartments(record)).toEqual(['K-Electric', 'KMC']);
  });
});

describe('Confirmed work-order stages',()=>{
 it('distinguishes assignment, actual work, correction, and verification',()=>{
  const record=base('in_progress');
  const work={department:'kelectric',assignedAt:'2026-12-01T00:00:00Z',deadline:'2026-12-03T00:00:00Z',serverNow:'2026-12-01T00:00:00Z',status:'assigned'};
  record.public_work=[work];
  expect(getLifecycleCopy(record,false).title).toBe('Assigned to field officer');
  work.status='in_progress';expect(getLifecycleCopy(record,false).title).toBe('Field work in progress');
  work.status='pending_review';expect(getLifecycleCopy(record,false).title).toBe('Awaiting department verification');
  work.status='returned';expect(getLifecycleCopy(record,false).title).toBe('Returned for further action');
  expect(getPublicWorkLabel('verified',false)).toBe('Work verified');
  record.public_status='resolved';expect(getLifecycleCopy(record,false).title).toBe('Marked resolved');
 });
});

it('uses the same receipt copy for internal review and submission in both languages',()=>{for(const ur of [false,true])expect(getTrackingCopy('review',ur)).toEqual(getTrackingCopy('received',ur));});

describe('Named department dispatch', () => {
  it('names confirmed department in the current status and timeline', () => {
    const record = base('assigned');
    expect(getLifecycleCopy(record, false).title).toBe('Sent to K-Electric');
    expect(getLifecycleCopy(record, false).explanation).toContain('K-Electric');
    expect(getDispatchLabel(record, false)).toBe('Sent to K-Electric');
    expect(getDispatchLabel(record, true)).toContain('کے الیکٹرک');
    expect(getLifecycleCopy(record, true).explanation).toContain('کے الیکٹرک');
    expect(getDispatchLabel(record, true)).not.toContain('K-Electric');
    expect(getDispatchLabel(record, false, 'kelectric')).toBe('Sent to K-Electric');
  });
  it('names both confirmed departments and respects explicit timeline department', () => {
    const record = base('assigned');
    record.public_issues!.push({department_id:'kmc',department_name:'KMC',status:'assigned',display_status:'Assigned'});
    expect(getDispatchLabel(record,false)).toBe('Sent to K-Electric and KMC');
    expect(getDispatchLabel(record,false,'kmc')).toBe('Sent to KMC');
    expect(getDispatchLabel(record,true)).toContain('کے الیکٹرک (انفراسٹرکچر و تقسیم) اور کراچی میٹروپولیٹن کارپوریشن');
  });
  it('falls back only when an assignment is unknown and never claims review was dispatched', () => {
    expect(getDispatchLabel({found:true,public_status:'assigned'},false)).toBe('Sent to responsible department');
    expect(getLifecycleCopy(base('under_review'),false).title).toBe('Complaint received');
  });
});
