import type {ReactNode} from 'react';
import type {ClubChoice,HuntPersonRow,RosterPerson} from './api';

export type AttendanceRole='hunter'|'driver'|'dog_driver'|'guest';
type GuestChoice={display_name:string;role:AttendanceRole};
export type AttendanceChoice=
 | {kind:'roster';person:RosterPerson}
 | {kind:'member';person:ClubChoice}
 | {kind:'guest';person:GuestChoice};

const byName=(a:AttendanceChoice,b:AttendanceChoice)=>a.person.display_name.localeCompare(b.person.display_name,'et');
export const normalizedName=(name:string)=>name.trim().replace(/\s+/g,' ').toLocaleLowerCase('et');

export function selectedParticipant(choice:AttendanceChoice,participants:HuntPersonRow[]){
 const {person}=choice;
 if(choice.kind==='guest')return participants.find(p=>!p.roster_id&&!p.user_id&&normalizedName(p.display_name)===normalizedName(person.display_name));
 if(choice.kind==='member')return participants.find(p=>p.user_id===choice.person.user_id);
 return participants.find(p=>p.roster_id===choice.person.id||!!choice.person.user_id&&p.user_id===choice.person.user_id);
}

export function attendanceChoices(roster:RosterPerson[],members:ClubChoice[],participants:HuntPersonRow[],guests:GuestChoice[]){
 const confirmed:AttendanceChoice[]=[],unlinked:AttendanceChoice[]=[],namedGuests:AttendanceChoice[]=[];
 const memberMap=new Map(members.map(p=>[p.user_id,p]));
 const rosterAccounts=new Set(roster.flatMap(p=>p.user_id?[p.user_id]:[]));
 for(const person of roster){
  const choice={kind:'roster',person} as const;
  const account=person.user_id?memberMap.get(person.user_id):undefined;
  const category=account?.hunt_category??person.hunt_category;
  if(person.user_id&&!account){if(selectedParticipant(choice,participants))unlinked.push(choice);continue;}
  if(category==='guest')namedGuests.push(choice);
  else if(category==='member'||account)confirmed.push(choice);
  else unlinked.push(choice);
 }
 for(const person of members)if(!rosterAccounts.has(person.user_id))(person.hunt_category==='guest'?namedGuests:confirmed).push({kind:'member',person});
 // Preserve selected accounts no longer returned by the active-members query, for removal only.
 const historicalMembers=participants.filter(p=>p.user_id&&!rosterAccounts.has(p.user_id)&&!memberMap.has(p.user_id));
 for(const p of historicalMembers)unlinked.push({kind:'member',person:{user_id:p.user_id!,display_name:p.display_name}});
 const guestNames=new Map(guests.map(p=>[normalizedName(p.display_name),p]));
 for(const p of participants)if(!p.user_id&&!p.roster_id){
  const role:AttendanceRole=p.role==='driver'||p.role==='dog_driver'||p.role==='guest'?p.role:'hunter';
  guestNames.set(normalizedName(p.display_name),{display_name:p.display_name,role});
 }
 for(const person of guestNames.values())namedGuests.push({kind:'guest',person});
 return {confirmed:confirmed.sort(byName),unlinked:unlinked.sort(byName),namedGuests:namedGuests.sort(byName)};
}

const roleLabel={hunter:'Kütt',driver:'Ajaja',dog_driver:'Ajaja koeraga',guest:'Külaline',leader:'Jahijuht'};
export function HuntAttendanceList({label,rows,other=[],otherLabel,participants,disabled,onToggle,before,children}:{
 label:string;rows:AttendanceChoice[];other?:AttendanceChoice[];otherLabel?:string;participants:HuntPersonRow[];
 disabled:boolean;before?:ReactNode;onToggle:(choice:AttendanceChoice,checked:boolean)=>void;children?:ReactNode;
}){
 const row=(choice:AttendanceChoice)=>{
  const checked=selectedParticipant(choice,participants);
  const role=checked?.role??(choice.kind==='roster'?choice.person.default_role:choice.kind==='guest'?choice.person.role:'');
  const key=choice.kind==='roster'?choice.person.id:choice.kind==='member'?choice.person.user_id:normalizedName(choice.person.display_name);
  return <label className="checkrow" key={choice.kind+key}>
   <span>{choice.person.display_name}{role in roleLabel&&<small>{roleLabel[role as keyof typeof roleLabel]}</small>}</span>
   <input type="checkbox" checked={!!checked} disabled={disabled} onChange={e=>onToggle(choice,e.target.checked)}/>
  </label>;
 };
 return <details className="club-card">
  <summary>{label} ({[...rows,...other].filter(p=>selectedParticipant(p,participants)).length} valitud)</summary>
  {before}
  {rows.map(row)}
  {other.length>0&&<><p className="muted">{otherLabel}</p>{other.map(row)}</>}
  {!rows.length&&!other.length&&<p className="muted">Nimekiri on tühi.</p>}
  {children}
 </details>;
}
