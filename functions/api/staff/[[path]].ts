import { handleStaffRequest,type StaffRuntime } from '../../../server/staff-session/runtime';
export const onRequest=(context:{request:Request;env:StaffRuntime})=>handleStaffRequest(context.request,context.env);
