export const WORK_LOCATION_RADIUS_M=50;
export const WORK_LOCATION_MAX_ACCURACY_M=50;
export const WORK_LOCATION_TARGET_ACCURACY_M=20;
export const WORK_LOCATION_TIMEOUT_MS=15000;
// Conservative containment against the stored complaint pin. Accuracy is an estimated radius, not proof of presence.
export function assessWorkLocation(distance:number,accuracy:number):'verified'|'inconclusive_accuracy'|'outside_radius'{
 if(!Number.isFinite(distance)||distance<0||!Number.isFinite(accuracy)||accuracy<=0)return 'inconclusive_accuracy';
 if(distance+accuracy<=WORK_LOCATION_RADIUS_M)return 'verified';
 if(distance-accuracy>WORK_LOCATION_RADIUS_M)return 'outside_radius';
 return 'inconclusive_accuracy';
}
