import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { LanguageProvider } from '../context/LanguageContext';
import { SimplifiedComplaintContainer } from '../features/citizen/simplified-complaint/SimplifiedComplaintContainer';
import { SupabaseComplaintService } from '../services/SupabaseComplaintService';
import { MockComplaintService } from '../services/MockComplaintService';
import {
  assessComplaintDraft,
  resolveComplaintClarification,
  type ClarificationAnswer,
} from '../services/complaintUnderstanding';
import {
  classifyV11RelationAware,
  championV11Model,
} from '../services/v11InferenceAdapter';
import type { ComplaintSubmissionInput } from '../types';

function multipartPayload(body: unknown) {
  expect(body).toBeInstanceOf(FormData);
  const form = body as FormData;
  expect(form.get('photo')).toBeInstanceOf(Blob);
  const photo = form.get('photo') as Blob;
  expect(photo.size).toBeGreaterThan(0);
  expect(photo.size).toBeLessThanOrEqual(1024 * 1024);
  return JSON.parse(String(form.get('payload')));
}

// Mock supabase client
const captureCameraPhoto = async () => {
  const startBtn = screen.getByRole('button', { name: /capture photo|تصویر کھینچیں/i });
  fireEvent.click(startBtn);
  const snapBtn = await screen.findByRole('button', { name: /^capture$|^تصویر لیں$/i });
  fireEvent.click(snapBtn);
  const useBtn = await screen.findByRole('button', { name: /use photo|تصویر استعمال کریں/i });
  fireEvent.click(useBtn);
  await screen.findByText(/photo captured\.|تصویر محفوظ ہو گئی۔/i);
};

const attachLiveLocation = async (lat = 24.9056, lon = 67.0822) => {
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
  openIncidentDialog();
  fireEvent.click(screen.getByRole('button', { name: /^(Confirm and add location|مقام کی تصدیق کریں)$/i }));
  await screen.findByText(/location attached\.|مقام منسلک ہو گیا۔/i);
};

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    functions: {
      invoke: vi.fn(),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        })),
        or: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
        })),
      })),
    })),
  },
  isSupabaseConfigured: () => true,
}));

describe('PHASE V13.0 — REAL CITIZEN SUBMISSION & V11 INTEGRATION', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const { supabase } = await import('../lib/supabase');
    vi.mocked(supabase.functions.invoke).mockReset();
  });

  describe('Objective 1 & 2: Pipeline Audit & Server-Side V11 Integration', () => {
    it('SupabaseComplaintService forwards clarificationAnswer to submit-classified-complaint Edge Function', async () => {
      const { supabase } = await import('../lib/supabase');
      const mockInvoke = vi.mocked(supabase.functions.invoke);

      mockInvoke.mockResolvedValueOnce({
        data: {
          complaint_id: 'cmp-v13-test',
          reference_number: 'KHI-2026-V1301',
          status: 'assigned',
          assigned_department_id: 'ssgc',
          assigned_department_ids: ['ssgc'],
          prediction: {
            departmentId: 'ssgc',
            departments: ['ssgc'],
            confidence: 0.94,
            isMultiLabel: false,
            needsReview: false,
          },
          claim_code: 'CLM-ABCD-EFGH-JKLM',
          guest_tracking_number: '1234 5678 9012 3456 7890 1234',
        },
        error: null,
      });

      const service = new SupabaseComplaintService();
      const input: ComplaintSubmissionInput = {
        title: 'Gas band hai',
        description: 'Hamare ilaqe mein pichle char din se gas bilkul band hai choolhe thande hain.',
        district: 'District East',
        locality: 'Gulshan-e-Iqbal',
        publicLocation: 'Block 7 Main Market',
        incidentLatitude: 24.9056,
        incidentLongitude: 67.0822,
        photo: new File(['synthetic-camera-fixture'], 'incident.jpg', { type: 'image/jpeg' }),
        citizenName: 'Fahad',
        citizenPhone: '03001234567',
        residentialAddress: 'House 12, Block 7',
        clarificationAnswer: {
          draftText: 'Hamare ilaqe mein bohot masla hai',
          questionId: 'describe_issue',
          details: 'Gas bilkul band hai',
        },
      };

      const result = await service.submitComplaint(input);

      expect(mockInvoke).toHaveBeenCalledTimes(1);
      const callArgs = mockInvoke.mock.calls[0];
      expect(callArgs[0]).toBe('submit-classified-complaint');
      expect(multipartPayload(callArgs[1]?.body)).toMatchObject({
        title: input.title,
        description: input.description,
        incidentDistrict: input.district,
        incidentLocality: input.locality,
        incidentPublicLocation: input.publicLocation,
        citizenName: input.citizenName,
        citizenPhone: input.citizenPhone,
        residentialAddress: input.residentialAddress,
        clarificationAnswer: input.clarificationAnswer,
      });

      expect(result.referenceNumber).toBe('KHI-2026-V1301');
      expect(result.departmentId).toBe('ssgc');
      expect(result.departments).toEqual(['ssgc']);
      expect(result.needsReview).toBe(false);
      expect(result.claimCode).toBe('CLM-ABCD-EFGH-JKLM');
    });

    it('uses the persisted routing, not classifier candidates, in the citizen receipt', async () => {
      const { supabase } = await import('../lib/supabase');
      const invoke = vi.mocked(supabase.functions.invoke);
      const service = new SupabaseComplaintService();
      const input: ComplaintSubmissionInput = {
        title: 'Road damage', description: 'Sarak kharab hai aur repair chahiye',
        district: 'Not identified' as ComplaintSubmissionInput['district'], locality: 'Not identified',
        publicLocation: 'GPS location attached', incidentLatitude: 25.3960,
        incidentLongitude: 68.3578, photo: new File(['fixture'], 'incident.jpg', { type: 'image/jpeg' }),
        citizenName: 'Test Citizen', citizenPhone: '03001234567', residentialAddress: 'Test address',
      };
      invoke.mockResolvedValueOnce({ data: {
        complaint_id: 'assigned-test', reference_number: 'TEST-ASSIGNED', status: 'assigned',
        assigned_department_id: 'kmc', assigned_department_ids: ['kmc'], needs_review: false,
        prediction: { departmentId: 'ssgc', departments: ['ssgc'] },
      }, error: null });
      const assigned = await service.submitComplaint(input);
      expect(assigned.departmentId).toBe('kmc');
      expect(assigned.departments).toEqual(['kmc']);
      invoke.mockResolvedValueOnce({ data: {
        complaint_id: 'held-test', reference_number: 'TEST-HELD', status: 'under_review',
        assigned_department_id: null, assigned_department_ids: [], needs_review: true,
        prediction: { departmentId: 'kmc', departments: ['kmc'] },
      }, error: null });
      const held = await service.submitComplaint(input);
      expect(held.departmentId).toBeUndefined();
      expect(held.departments).toEqual([]);
      expect(held.needsReview).toBe(true);
    });

    it('MockComplaintService uses V11 relation-aware engine with frozen Run004 model', async () => {
      const mockService = new MockComplaintService();
      const input: ComplaintSubmissionInput = {
        title: 'Gas cut off',
        description: 'Hamare ilaqe Gulshan Block 7 mein pichle 4 din se gas bilkul band hai choolhe thande hain',
        district: 'District East',
        locality: 'Gulshan Block 7',
        publicLocation: 'Street 4',
        citizenName: 'Fahad',
        citizenPhone: '03001234567',
        residentialAddress: 'House 12, Block 7',
      };

      const result = await mockService.submitComplaint(input);
      expect(result.departments).toEqual(['ssgc']);
      expect(result.departmentId).toBe('ssgc');
      expect(result.needsReview).toBe(false);
    });
  });

  describe('Objective 3: Natural Roman Urdu Understanding (Examples A–G)', () => {
    it('Example A: Fahad paragraph with frustration routes cleanly to SSGC without admin hold', () => {
      const fahadText =
        'Mera naam Fahad hai. Yeh teesri dafa likh raha hoon, tum log sab chor ho koi kaam dhang se nahi karte, itni ghatiya service hai ke sharam aani chahiye. Hamare ilaqe Block 7 Gulshan mein pichle char din se gas bilkul band hai, choolhe thande pare hain, auratain subah se nashte ke liye taras rahi hain aur bahar se khana mangwana par raha hai jo hum afford nahi kar sakte. Meharbani karke is gas ke masle ko foran theek karein warna hum ehtijaj karein ge.';

      const assessment = assessComplaintDraft(fahadText, championV11Model);
      expect(assessment.state).toBe('ready');
      if (assessment.state === 'ready') {
        expect(assessment.departments).toEqual(['ssgc']);
        expect(assessment.prediction.needsReview).toBe(false);
      }

      const prediction = classifyV11RelationAware(fahadText, championV11Model);
      expect(prediction.departments).toEqual(['ssgc']);
      expect(prediction.needsReview).toBe(false);
      expect(prediction.suppressedDepartments).not.toContain('ssgc');
    });

    it('Example B: Causal consequence routes only to responsible department (root cause)', () => {
      const causalText = 'K-Electric ki taar toot kar gir gayi jis se kachray mein aag lag gayi';
      const prediction = classifyV11RelationAware(causalText, championV11Model);

      expect(prediction.departments).toEqual(['kelectric']);
      expect(prediction.departments).not.toContain('sswmb');
    });

    it('Example C: Independent faults route to multiple departments', () => {
      const dualText = 'Bijli bhi teen din se band hai aur gutter ka ganda pani bhi sadak par beh raha hai';
      const prediction = classifyV11RelationAware(dualText, championV11Model);

      expect(prediction.departments).toContain('kelectric');
      expect(prediction.departments).toContain('kwsc');
      expect(prediction.relation).toBe('INDEPENDENT');
    });

    it('Example D: Truly ambiguous complaints require clarification (state: ask)', () => {
      const ambiguousText = 'Hamare ilaqe mein bohot shadeed masla hai log bohot pareshan hain kripya madad karein';
      const assessment = assessComplaintDraft(ambiguousText, championV11Model);

      expect(assessment.state).toBe('ask');
      if (assessment.state === 'ask') {
        expect(assessment.question.id).toBe('describe_issue');
      }
    });

    it('Example E: Answered clarification correctly resolves to target department without admin intervention', () => {
      const ambiguousText = 'Hamare ilaqe mein bohot shadeed masla hai log bohot pareshan hain kripya madad karein';
      const assessment = assessComplaintDraft(ambiguousText, championV11Model);
      expect(assessment.state).toBe('ask');

      if (assessment.state === 'ask') {
        const answer: ClarificationAnswer = {
          draftText: ambiguousText,
          questionId: 'describe_issue',
          details: 'Gas band hai choolhe nahi jal rahe khana nahi ban raha',
        };
        const resolved = resolveComplaintClarification(ambiguousText, answer, championV11Model);
        expect(resolved.state).toBe('ready');
        if (resolved.state === 'ready') {
          expect(resolved.departments).toEqual(['ssgc']);
          expect(resolved.prediction.needsReview).toBe(false);
        }
      }
    });

    it('Example F: Full natural paragraph up to 200 words processed gracefully', () => {
      const words = Array(180).fill('masla').join(' ');
      const validText = `Hamare ilaqe Block 7 mein gas band hai aur log pareshan hain. ${words}`;
      const assessment = assessComplaintDraft(validText, championV11Model);
      expect(assessment.state).not.toBe('invalid');

      const overText = Array(205).fill('masla').join(' ');
      const overAssessment = assessComplaintDraft(overText, championV11Model);
      expect(overAssessment.state).toBe('invalid');
      if (overAssessment.state === 'invalid') {
        expect(overAssessment.reason).toBe('WORD_LIMIT');
      }
    });

    it('Example G: Abusive language alone with clear fault routes directly to responsible department', () => {
      const angryComplaint = 'Tum sab na-ahal aur be-hiss ho! Main do din se complaint kar raha hoon, hamare Block 4 mein bijli ka transformer phat gaya hai!';
      const assessment = assessComplaintDraft(angryComplaint, championV11Model);
      expect(assessment.state).toBe('ready');
      if (assessment.state === 'ready') {
        expect(assessment.departments).toEqual(['kelectric']);
        expect(assessment.prediction.needsReview).toBe(false);
      }
    });
  });

  describe('Objective 4: One-step submission with internal routing decisions', () => {
    it.each([
      {description:'Hamare ilaqe mein bohot shadeed masla hai log bohot pareshan hain',status:'under_review',departments:[],reference:'KHI-2026-V1304'},
      {description:'Hamare mohalle ki bijli pechle 5 din se band hai na hi building mein pani aarha hai',status:'under_review',departments:[],reference:'KHI-2026-V1305'},
      {description:'Hamare ilaqe mein pichle char din se gas bilkul band hai choolhe thande pare hain.',status:'assigned',departments:['ssgc'],reference:'KHI-2026-V1302'},
    ])('submits directly for $status without classifier questions',async ({description,status,departments,reference})=>{
      const {supabase}=await import('../lib/supabase');
      const invoke=vi.mocked(supabase.functions.invoke);
      invoke.mockResolvedValueOnce({data:{complaint_id:'cmp-v13-direct',reference_number:reference,status,assigned_department_id:departments[0]||null,assigned_department_ids:departments,needs_review:status==='under_review',prediction:{departmentId:departments[0],departments,confidence:0.94,isMultiLabel:false,needsReview:status==='under_review'}},error:null});
      const {container}=render(<BrowserRouter><LanguageProvider><SimplifiedComplaintContainer/></LanguageProvider></BrowserRouter>);
      fireEvent.change(container.querySelector('#citizenName')!,{target:{value:'Test Citizen'}});
      fireEvent.change(container.querySelector('#citizenPhone')!,{target:{value:'03001234567'}});
      fireEvent.click(screen.getByRole('button',{name:/Continue|آگے بڑھیں/i}));
      await captureCameraPhoto();fireEvent.click(screen.getByRole('button',{name:/Continue|آگے بڑھیں/i}));
      openIncidentDialog();fireEvent.change(container.querySelector('#applicantAddress')!,{target:{value:'Test address'}});
      await attachLiveLocation(24.9056,67.0822);fireEvent.click(screen.getByRole('button',{name:/Continue|آگے بڑھیں/i}));
      fireEvent.change(container.querySelector('#description')!,{target:{value:description}});
      fireEvent.click(screen.getByRole('button',{name:/Submit Complaint|شکایت جمع کروائیں/i}));
      await waitFor(()=>expect(screen.getByText(reference)).toBeInTheDocument());
      expect(invoke).toHaveBeenCalledTimes(1);
      expect(multipartPayload(invoke.mock.calls[0][1]?.body).description).toBe(description);
      expect(multipartPayload(invoke.mock.calls[0][1]?.body).clarificationAnswer).toBeUndefined();
      expect(screen.queryByTestId('inline-clarification-card')).not.toBeInTheDocument();
      expect(screen.queryByText(/Local AI Preflight|Skip \/ Proceed to Review|Under review/i)).not.toBeInTheDocument();
    });
  });
});


function openIncidentDialog() {
  if (!screen.queryByRole('dialog', { name: /Add the exact complaint location|مسئلے کا درست مقام شامل کریں/i })) {
    fireEvent.click(screen.getByRole('button', { name: /^(Add location|Update location|مقام شامل کریں|مقام تبدیل کریں)$/i }));
  }
}
