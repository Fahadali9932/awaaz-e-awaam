import {describe,it,expect,vi,beforeAll,afterEach,afterAll} from 'vitest';
import {render,screen,fireEvent,waitFor,act,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {LanguageProvider} from '../context/LanguageContext';
import type {useCitizenBotChallenge as ChallengeHook} from '../features/auth/CitizenBotChallenge';

vi.mock('../lib/portalSessionBoundary',()=>({citizenCookieSessionsEnabled:true}));
vi.mock('../lib/staffSessionApi',()=>({staffCookieSessionsEnabled:true}));
vi.mock('../lib/botProof',()=>({providerCaptchaEnabled:false}));
vi.mock('../lib/citizenSessionApi',()=>({citizenCookieSessionsEnabled:true,citizenSessionApi:{}}));
vi.mock('../lib/supabase',()=>({supabase:null,isSupabaseConfigured:()=>false}));
let useChallenge:typeof ChallengeHook;
let Register:typeof import('../features/auth/RegisterPage').RegisterPage;
let callbacks:Record<string,unknown>;
const remove=vi.fn();
const renderWidget=vi.fn((_node:HTMLElement,opts:Record<string,unknown>)=>{callbacks=opts;return 'widget-1';});
const widgetWindow=window as Window&{turnstile?:unknown};
beforeAll(async()=>{
 vi.stubEnv('VITE_CITIZEN_TURNSTILE_SITE_KEY','fixture-key');
 widgetWindow.turnstile={render:renderWidget,remove};
 useChallenge=(await import('../features/auth/CitizenBotChallenge')).useCitizenBotChallenge;
 Register=(await import('../features/auth/RegisterPage')).RegisterPage;
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
afterAll(()=>{delete widgetWindow.turnstile;vi.unstubAllEnvs();});
function Harness({done}:{done:(v:unknown)=>void}){
 const {verify,dialog}=useChallenge(false);
 return <><button onClick={()=>void verify('register').then(done,done)}>Submit form</button>{dialog}</>;
}
describe('quiet authentication and isolated registration autofill semantics',()=>{
 it('does not display a modal or take focus for a noninteractive challenge',async()=>{
  const done=vi.fn();
  render(<Harness done={done}/>);
  const button=screen.getByRole('button',{name:'Submit form'});button.focus();fireEvent.click(button);
  await waitFor(()=>expect(renderWidget).toHaveBeenCalledOnce());
  expect(callbacks.appearance).toBe('interaction-only');
  expect(callbacks.action).toBe('register');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(document.activeElement).toBe(button);
  await act(async()=>{(callbacks.callback as (s:string)=>void)('one-use-fixture');});
  expect(done).toHaveBeenCalledWith('one-use-fixture');
  expect(remove).toHaveBeenCalledWith('widget-1');
 });
 it('displays a real requested challenge and fails closed on cancellation',async()=>{
  const done=vi.fn();render(<Harness done={done}/>);
  fireEvent.click(screen.getByRole('button',{name:'Submit form'}));
  await waitFor(()=>expect(renderWidget).toHaveBeenCalledOnce());
  await act(async()=>{(callbacks['before-interactive-callback'] as ()=>void)();});
  expect(screen.getByRole('dialog',{name:'Confirm you’re human'})).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
  await waitFor(()=>expect(done).toHaveBeenCalledWith(expect.any(Error)));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
 });
 it('registers new passwords and separates signup from staff credential fields',()=>{
  localStorage.removeItem('preferred_language');
  const {container}=render(<MemoryRouter><LanguageProvider><Register/></LanguageProvider></MemoryRouter>);
  const form=container.querySelector('#citizen-registration-form')!;
  const email=form.querySelector<HTMLInputElement>('input[type=email]')!;
  expect(email.value).toBe('');
  expect(email.name).toBe('citizen-registration-email');
  expect(email.autocomplete).toBe('section-citizen-registration email');
  const passwords=Array.from(form.querySelectorAll<HTMLInputElement>('input[type=password]'));
  expect(passwords).toHaveLength(2);
  for(const p of passwords){expect(p.value).toBe('');expect(p.autocomplete).toBe('section-citizen-registration new-password');}
  expect(passwords[0].name).not.toBe(passwords[1].name);
  expect(form.querySelector('input[type=tel]')).toHaveAttribute('autocomplete','section-citizen-registration tel');
 });
});
