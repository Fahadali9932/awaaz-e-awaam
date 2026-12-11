import {describe,it,expect} from 'vitest';
import {getEnabledPressTarget} from '../services/pressFeedback';
describe('Shared press feedback',()=>{
 it('finds actual enabled buttons and their nested icons',()=>{
 const b=document.createElement('button');const span=document.createElement('span');b.append(span);
 expect(getEnabledPressTarget(span)).toBe(b);b.disabled=true;expect(getEnabledPressTarget(span)).toBeNull();
 });
 it('ignores disabled, inert and non-interactive controls',()=>{
 const root=document.createElement('div');root.innerHTML='<button aria-disabled="true">Disabled</button><div inert><button>Inert</button></div><span>Text</span><a href="/track">Track</a>';
 expect(getEnabledPressTarget(root.querySelector('button'))).toBeNull();
 expect(getEnabledPressTarget(root.querySelector('[inert] button'))).toBeNull();
 expect(getEnabledPressTarget(root.querySelector('span'))).toBeNull();
 expect(getEnabledPressTarget(root.querySelector('a'))).not.toBeNull();
 });
});
