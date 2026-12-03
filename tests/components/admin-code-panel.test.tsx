import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';

const setCode=vi.fn();
vi.mock('../../src/hunt/api',()=>({
 getHuntAccessCode:async()=>null,
 createHuntAccessCode:vi.fn(),
 revokeHuntAccessCode:vi.fn(),
 setHuntAccessCode:(id:string,code:string)=>setCode(id,code),
}));
const {HuntAccessCodePanel}=await import('../../src/hunt/HuntAccessCodePanel');
afterEach(()=>{cleanup();setCode.mockReset();});

it('keeps random code creation available without a custom code field for a non-admin',async()=>{
 render(<HuntAccessCodePanel huntId="h" huntTitle="Test"/>);
 await screen.findByRole('button',{name:'Loo jahikood'});
 expect(screen.queryByLabelText('Vali neljakohaline kood')).toBeNull();
});
it('submits the administrator’s four digits and preserves a leading zero',async()=>{
 setCode.mockResolvedValue({code:'0492',expires_at:'2027-01-01T10:00:00Z'});
 render(<HuntAccessCodePanel huntId="h" huntTitle="Test" canChooseCode/>);
 const input=await screen.findByLabelText('Vali neljakohaline kood');
 const save=screen.getByRole('button',{name:'Määra kood'}) as HTMLButtonElement;
 fireEvent.change(input,{target:{value:'049'}});
 expect(save.disabled).toBe(true);
 fireEvent.change(input,{target:{value:'0492'}});
 fireEvent.click(save);
 await waitFor(()=>expect(setCode).toHaveBeenCalledWith('h','0492'));
 expect(await screen.findByText('Valitud jahikood salvestatud.')).toBeTruthy();
});
