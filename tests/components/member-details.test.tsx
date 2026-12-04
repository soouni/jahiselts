import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {MemberDetailsForm} from '../../src/ui/MemberDetailsForm';
import type {Member} from '../../src/types';

const member:Member={user_id:'linked',email:'login@example.test',contact_email:'contact@example.test',display_name:'Liige',role:'member',active:true};
afterEach(cleanup);

it('edits the display name and contact address without changing the shown login address',()=>{
 const onSave=vi.fn();
 render(<MemberDetailsForm member={member} busy={false} onSave={onSave} onCancel={vi.fn()}/>);
 const contact=screen.getByRole('textbox',{name:'Kontaktmeil'}) as HTMLInputElement;
 expect(contact.value).toBe('contact@example.test');
 expect(screen.getByText('Sisselogimisaadress (login@example.test) ei muutu.')).toBeTruthy();
 fireEvent.change(screen.getByRole('textbox',{name:'Nimi'}),{target:{value:'Liige Näidis'}});
 fireEvent.change(contact,{target:{value:'new@example.test'}});
 fireEvent.click(screen.getByRole('button',{name:'Salvesta'}));
 expect(onSave).toHaveBeenCalledWith('Liige Näidis','new@example.test');
});

it('can correct the invitation address before an account is linked',()=>{
 render(<MemberDetailsForm member={{...member,user_id:null,contact_email:null}} busy={false} onSave={vi.fn()} onCancel={vi.fn()}/>);
 expect((screen.getByRole('textbox',{name:'Kutse e-posti aadress'}) as HTMLInputElement).value).toBe(member.email);
});
