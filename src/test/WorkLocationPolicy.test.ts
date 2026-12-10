import {describe,it,expect} from 'vitest';
import {assessWorkLocation} from '../features/department/services/workLocationPolicy';
describe('Uncertainty-aware officer location',()=>{
 it.each([[0,124,'inconclusive_accuracy'],[11.3,116,'inconclusive_accuracy'],[20,20,'verified'],[40,10,'verified'],[40,11,'inconclusive_accuracy'],[60,15,'inconclusive_accuracy'],[60,9,'outside_radius'],[100,50,'inconclusive_accuracy'],[101,50,'outside_radius'],[0,50,'verified'],[0,51,'inconclusive_accuracy']])('distance %s accuracy %s is %s',(distance,accuracy,expected)=>{expect(assessWorkLocation(Number(distance),Number(accuracy))).toBe(expected);});
 it('rejects invalid accuracy estimates',()=>{expect(assessWorkLocation(0,0)).toBe('inconclusive_accuracy');expect(assessWorkLocation(0,NaN)).toBe('inconclusive_accuracy');});
});