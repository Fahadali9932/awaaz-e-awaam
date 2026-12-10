import {describe,it,expect} from 'vitest';import {workEvidenceFailure} from '../features/department/services/workEvidenceError';
describe('Work evidence failure messages',()=>{
it('does not suggest GPS retry for a storage error',async()=>{const e=await workEvidenceFailure({context:new Response(JSON.stringify({code:'PHOTO_UPLOAD_FAILED'}),{status:503})},null);expect(e.message).toBe('Photo upload failed. Try submitting again.');});
it('requests GPS retry only for a location error',async()=>{const e=await workEvidenceFailure({context:new Response(JSON.stringify({code:'LOCATION_TOKEN_INVALID'}),{status:409})},null);expect(e.message).toBe('Location expired or changed. Verify again.');});
it('does not expose raw backend messages',async()=>{const e=await workEvidenceFailure({context:new Response(JSON.stringify({error:'internal secret'}),{status:503})},null);expect(e.message).toBe('Submission failed. Try again.');});
});