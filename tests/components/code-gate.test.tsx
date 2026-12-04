import {afterEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {snapshot} from './fixtures';

const redeem=vi.fn();
vi.mock('../../src/guest/api',()=>({
 guestAvailable:true,
 GuestError:class GuestError extends Error{code:string;constructor(code:string){super(code);this.code=code;}},
 redeemHuntCode:(code:string)=>redeem(code)
}));
const {CodeGate}=await import('../../src/guest/CodeGate');
const {GuestError}=await import('../../src/guest/api');

const setup=()=>{const handlers={onGuest:vi.fn(),onLogin:vi.fn(),onPublicMap:vi.fn()};render(<CodeGate {...handlers}/>);return handlers;};
const input=()=>screen.getByRole('textbox',{name:'Sisesta neljakohaline kood'}) as HTMLInputElement;
const slots=()=>Array.from(input().parentElement!.querySelectorAll('span'),slot=>slot.textContent);
afterEach(()=>{cleanup();redeem.mockReset();});

describe('CodeGate',()=>{
 it('shows the club crest in the sign-in header',()=>{
  setup();
  const logo=screen.getByRole('img',{name:'Pärnjõe Jahiselts'});
  expect(logo.getAttribute('src')).toMatch(/parnjoe-jahiselts\.webp$/);
  expect(logo.parentElement?.textContent).toBe('');
 });

 it('keeps only digits and disables incomplete codes',()=>{
  setup();
  expect(slots()).toEqual(['','','','']);
  expect(input().inputMode).toBe('numeric');
  for(const [typed,shown] of [['1',['1','','','']],['1a2',['1','2','','']],['123',['1','2','3','']],['12',['1','2','','']]] as const){
   fireEvent.change(input(),{target:{value:typed}});
   expect(slots()).toEqual(shown);
  }
  expect(input().value).toBe('12');
  fireEvent.change(input(),{target:{value:'12345'}});
  expect(input().value).toBe('12');
  expect((screen.getByRole('button',{name:/Ava külalisvaade/}) as HTMLButtonElement).disabled).toBe(true);
  expect(redeem).not.toHaveBeenCalled();
 });
 it.each([[35,'','9137'],[85,'0','0937'],[135,'04','0497'],[185,'048','0489']])(
  'restarts from the tapped slot at x=%s without changing earlier digits',
  (clientX,prefix,replacement)=>{
   setup();
   const field=input();
   vi.spyOn(field,'getBoundingClientRect').mockReturnValue(new DOMRect(10,0,200,50));
   fireEvent.change(field,{target:{value:'0482'}});
   fireEvent.click(field,{clientX,detail:1});
   expect(field.value).toBe(prefix);
   expect(field.selectionStart).toBe(prefix.length);
   expect(slots().join('')).toBe(prefix);
   fireEvent.change(field,{target:{value:replacement}});
   expect(slots()).toEqual(replacement.split(''));
   expect(redeem).not.toHaveBeenCalled();
  },
 );
 it('does not erase digits when a click has no pointer position',()=>{
  setup();
  const field=input();
  fireEvent.change(field,{target:{value:'0482'}});
  fireEvent.click(field);
  expect(field.value).toBe('0482');
 });
 it('opens on submit for four digits, preserving the leading zero',async()=>{
  redeem.mockResolvedValue({token:'v1.test',snapshot});
  const h=setup();
  fireEvent.change(input(),{target:{value:'04 82'}});
  expect(slots()).toEqual(['0','4','8','2']);
  expect(redeem).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:/Ava külalisvaade/}));
  await waitFor(()=>expect(h.onGuest).toHaveBeenCalledWith('v1.test',snapshot));
  expect(redeem).toHaveBeenCalledOnce();expect(redeem).toHaveBeenCalledWith('0482');
 });
 it('says why a wrong code failed, clears the field and keeps it announced for screen readers',async()=>{
  redeem.mockRejectedValue(new GuestError('invalid_code'));
  const h=setup();
  fireEvent.change(input(),{target:{value:'1357'}});fireEvent.click(screen.getByRole('button',{name:/Ava külalisvaade/}));
  const alert=await screen.findByRole('alert');
  expect(alert.textContent).toMatch(/vale või aegunud/);
  expect(input().value).toBe('');expect(slots()).toEqual(['','','','']);expect(input().getAttribute('aria-invalid')).toBe('true');
  expect(h.onGuest).not.toHaveBeenCalled();
 });
 it('tells a device lock apart from a legacy-code lock',async()=>{
  redeem.mockRejectedValueOnce(new GuestError('over_request_rate_limit'));
  setup();fireEvent.change(input(),{target:{value:'1357'}});fireEvent.click(screen.getByRole('button',{name:/Ava külalisvaade/}));
  expect((await screen.findByRole('alert')).textContent).toMatch(/seadmest.*15 minutit/);
  redeem.mockRejectedValueOnce(new GuestError('temporarily_locked'));
  fireEvent.change(input(),{target:{value:'1358'}});fireEvent.click(screen.getByRole('button',{name:/Ava külalisvaade/}));
  await waitFor(()=>expect(screen.getByRole('alert').textContent).toMatch(/sisenemine on ajutiselt piiratud/i));
 });
 it('offers account sign-in for hunt leaders and the public map without a code',()=>{
  const h=setup();
  fireEvent.click(screen.getByRole('button',{name:/Jahijuht või admin/}));fireEvent.click(screen.getByRole('button',{name:/avalikku jahiala kaarti/}));
  expect(h.onLogin).toHaveBeenCalledOnce();expect(h.onPublicMap).toHaveBeenCalledOnce();
 });
});
