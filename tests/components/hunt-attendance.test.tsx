import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {HuntPlanner} from '../../src/hunt/HuntPlanner';
import type {HuntPersonRow} from '../../src/hunt/api';

const mock=vi.hoisted(()=>{
 const people: HuntPersonRow[]=[];
 return {
  people,
  listHunts:vi.fn(async()=>[{id:'hunt',title:'Näidisjaht',status:'planned',leader_id:'owner',hunt_drives:[]}]),
  listRoster:vi.fn(async()=>[{id:'legacy',user_id:null,display_name:'Sidumata Nimi',default_role:'driver'}]),
  huntChoices:vi.fn(async()=>[{user_id:'member',display_name:'Seltsi Liige'}]),
  huntPeople:vi.fn(async()=>people.slice()),
  addHuntPerson:vi.fn(async(hunt_id:string,p:{user_id:string|null;display_name:string},role:string)=>{
   people.push({id:p.display_name,hunt_id,...p,role,status:'active',roster_id:null});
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

 vi.spyOn(window,'confirm').mockReturnValue(true);
 fireEvent.click(guest);
 await waitFor(()=>expect(guest.checked).toBe(false));
 expect(mock.removeHuntPerson).toHaveBeenCalledWith('Näidis Külaline');
 expect(member.checked).toBe(true);
});
