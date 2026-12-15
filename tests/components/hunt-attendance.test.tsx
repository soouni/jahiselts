import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {HuntPlanner} from '../../src/hunt/HuntPlanner';
import type {ClubChoice,HuntPersonRow} from '../../src/hunt/api';

const mock=vi.hoisted(()=>{
 const people: HuntPersonRow[]=[];
 return {
  people,
  listHunts:vi.fn(async()=>[{id:'hunt',title:'Näidisjaht',status:'planned',leader_id:'owner',hunt_drives:[]}]),
  listRoster:vi.fn(async()=>[{id:'legacy',user_id:null,display_name:'Sidumata Nimi',default_role:'driver'}]),
  huntChoices:vi.fn(async():Promise<ClubChoice[]>=>[{user_id:'member',display_name:'Seltsi Liige'}]),
  huntPeople:vi.fn(async()=>people.slice()),
  addHuntPerson:vi.fn(async(hunt_id:string,p:{user_id:string|null;display_name:string},role:string)=>{
   people.push({id:p.display_name,hunt_id,...p,role,status:'active',roster_id:null});
  }),
  addRosterParticipant:vi.fn(async(hunt_id:string,p:{id:string;user_id:string|null;display_name:string;default_role:'driver'})=>{
   const row={id:p.display_name,hunt_id,user_id:p.user_id,display_name:p.display_name,role:p.default_role,status:'active',roster_id:p.id};
   people.push(row);
   return row;
  }),
  removeHuntPerson:vi.fn(async(id:string)=>{people.splice(people.findIndex(p=>p.id===id),1);}),
 };
});
vi.mock('../../src/hunt/api',()=>mock);
vi.mock('../../src/api',()=>({db:{auth:{getUser:async()=>({data:{user:{id:'owner'}}})}}}));
vi.mock('../../src/hunt/HuntAccessCodePanel',()=>({HuntAccessCodePanel:()=>null}));
vi.mock('../../src/hunt/HuntPositionMap',()=>({HuntPositionMap:()=>null}));
vi.mock('../../src/hunt/HuntOrderPanel',()=>({HuntOrderPanel:()=>null}));
afterEach(()=>{cleanup();mock.people.length=0;vi.clearAllMocks();});

it('opens the two lists independently and toggles only the selected hunt’s members and guests',async()=>{
 render(<HuntPlanner clubRole="owner" onExit={()=>{}}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Ava jaht'}));
 const members=(await screen.findByText('Jahiseltsi liikmed (0 valitud)')).closest('details')!;
 const guests=screen.getByText('Külalised (0 valitud)').closest('details')!;
 expect(members.open).toBe(false);
 expect(guests.open).toBe(false);
 fireEvent.click(members.querySelector('summary')!);
 expect(members.open).toBe(true);
 expect(guests.open).toBe(false);
 expect(within(members).getByRole('checkbox',{name:/Sidumata Nimi/})).toBeTruthy();
 const member=within(members).getByRole('checkbox',{name:'Seltsi Liige'}) as HTMLInputElement;
 fireEvent.click(member);
 await waitFor(()=>expect(member.checked).toBe(true));
 expect(mock.addHuntPerson).toHaveBeenLastCalledWith('hunt',{user_id:'member',display_name:'Seltsi Liige'},'hunter');

 fireEvent.click(guests.querySelector('summary')!);
 expect(guests.open).toBe(true);
 expect(members.open).toBe(true);
 fireEvent.change(within(guests).getByLabelText('Külalise nimi'),{target:{value:'Näidis Külaline'}});
 fireEvent.change(within(guests).getByLabelText('Külalise roll'),{target:{value:'driver'}});
 fireEvent.click(within(guests).getByRole('button',{name:'Lisa külalise nimi'}));
 expect(mock.addHuntPerson).toHaveBeenCalledTimes(1);
 const guest=within(guests).getByRole('checkbox',{name:/Näidis Külaline/}) as HTMLInputElement;
 fireEvent.click(guest);
 await waitFor(()=>expect(guest.checked).toBe(true));
 expect(mock.addHuntPerson).toHaveBeenLastCalledWith('hunt',{user_id:null,display_name:'Näidis Külaline'},'driver');

 const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);
 fireEvent.click(guest);
 await waitFor(()=>expect(guest.checked).toBe(false));
 expect(mock.removeHuntPerson).toHaveBeenCalledExactlyOnceWith('Näidis Külaline');
 expect(within(guests).getByText('Külalised (0 valitud)')).toBeTruthy();
 expect(member.checked).toBe(true);

 fireEvent.click(member);
 await waitFor(()=>expect(member.checked).toBe(false));
 expect(mock.removeHuntPerson).toHaveBeenLastCalledWith('Seltsi Liige');
 expect(within(members).getByText('Jahiseltsi liikmed (0 valitud)')).toBeTruthy();
 expect(confirm).not.toHaveBeenCalled();
 confirm.mockRestore();
 const preset=within(members).getByRole('checkbox',{name:/Sidumata Nimi.*Ajaja/}) as HTMLInputElement;
 fireEvent.click(preset);
 await waitFor(()=>expect(preset.checked).toBe(true));
 expect(mock.addRosterParticipant).toHaveBeenLastCalledWith('hunt',expect.objectContaining({id:'legacy',default_role:'driver'}));
});

it('uses the saved category when grouping named guests and members',async()=>{
 const {attendanceChoices}=await import('../../src/hunt/HuntAttendanceList');
 const a=attendanceChoices(
  [{id:'g',user_id:null,display_name:'Külaline',default_role:'hunter',hunt_category:'guest'},
   {id:'m',user_id:'linked',display_name:'Seotud nimi',default_role:'hunter',hunt_category:'guest'},
   {id:'u',user_id:null,display_name:'Määramata',default_role:'hunter'}],
  [{user_id:'linked',display_name:'Konto',hunt_category:'member'},
   {user_id:'account-guest',display_name:'Külalise konto',hunt_category:'guest'}],[],[]);
 expect(a.namedGuests.map(p=>p.person.display_name)).toEqual(['Külaline','Külalise konto']);
 expect(a.confirmed.map(p=>p.person.display_name)).toEqual(['Seotud nimi']);
 expect(a.unlinked.map(p=>p.person.display_name)).toEqual(['Määramata']);
});

it('adds an account classified as a guest with the role chosen in the guest list',async()=>{
 mock.huntChoices.mockResolvedValueOnce([{user_id:'example-guest',display_name:'Näidis Konto',hunt_category:'guest'}]);
 render(<HuntPlanner clubRole="owner" onExit={()=>{}}/>);
 fireEvent.click(await screen.findByRole('button',{name:'Ava jaht'}));
 const guests=(await screen.findByText('Külalised (0 valitud)')).closest('details')!;
 const members=screen.getByText('Jahiseltsi liikmed (0 valitud)').closest('details')!;
 expect(within(members).queryByLabelText('Uue osaleja roll, kui püsivas nimekirjas rolli pole')).toBeNull();
 fireEvent.click(guests.querySelector('summary')!);
 fireEvent.change(within(guests).getByLabelText('Külalise roll'),{target:{value:'driver'}});
 const guest=within(guests).getByRole('checkbox',{name:'Näidis Konto'});
 fireEvent.click(guest);
 await waitFor(()=>expect(mock.addHuntPerson).toHaveBeenLastCalledWith('hunt',expect.objectContaining({user_id:'example-guest'}),'driver'));
 await within(guests).findByText('Külalised (1 valitud)');
 const selected=within(guests).getByRole('checkbox',{name:/Näidis Konto.*Ajaja/}) as HTMLInputElement;
 expect(selected.checked).toBe(true);
});
