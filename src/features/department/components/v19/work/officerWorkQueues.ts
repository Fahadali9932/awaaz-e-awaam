import type { DepartmentWorkOrder } from '../../../services/fieldOperations';
export type OfficerQueue = 'active'|'verification'|'flagged'|'completed';
export type OfficerFlagState = {orderId:string;status:'pending'|'approved'|'declined';reviewNote?:string|null};
export function officerWorkQueue(order:DepartmentWorkOrder,flags:OfficerFlagState[]):OfficerQueue {
 // Terminal decisions are authoritative; never count closed or completed work as active.
 if(order.status==='verified'||order.status==='rejected')return 'completed';
 if(order.status==='pending_review')return 'verification';
 if(flags.some(f=>f.orderId===order.id&&f.status==='pending'))return 'flagged';
 return 'active';
}
export function officerWorkReturned(order:DepartmentWorkOrder,flags:OfficerFlagState[]):boolean {
 return order.status==='returned'||flags.find(f=>f.orderId===order.id)?.status==='declined';
}
