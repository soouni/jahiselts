import type {Entry} from '../types';
import {saveHuntDriveArea,listRoster,linkRosterAccount,addRosterPerson,removeRosterPerson,setRosterRole,addRosterParticipant,createHuntFromPrevious} from './api';
import type {RosterPerson} from './api';
import {HuntPositionMap} from './HuntPositionMap';
import {HuntAccessCodePanel} from './HuntAccessCodePanel';
import {HuntOrderPanel} from './HuntOrderPanel';
import {HuntAttendanceList,attendanceChoices,normalizedName,selectedParticipant} from './HuntAttendanceList';
import type {AttendanceChoice,AttendanceRole} from './HuntAttendanceList';
import '../ui/club-menu.css';
import {deleteHunt,huntChoices,huntPeople,addHuntPerson,huntPositions,addHuntPosition,assignHuntPosition,removeHuntPerson,moveHuntPosition,removeHuntPosition} from './api';
import type {ClubChoice,HuntRow,HuntPersonRow,HuntPositionRow} from './api';
import {createHunt,listHunts,setHuntStatus,activateHuntDrive,finishHuntDrive,assignHuntLeader} from './api';
import {db} from '../api';
import {useEffect,useRef,useState} from 'react';
import type {HuntType} from './types';

type DraftDrive={id:string;title:string;positions:number};
type DraftHunt={title:string;type:HuntType;allowSelfSelection:boolean;drives:DraftDrive[]};
const initial:DraftHunt={title:'',type:'drive',allowSelfSelection:false,drives:[{id:'1',title:'Aju 1',positions:0}]};

/** Jahi loomise, rollide, asukohtade ja oleku halduse vaade. */
export function HuntPlanner({onExit,clubRole='member',entries=[]}:{onExit:()=>void;clubRole?:string;entries?:Entry[]}){
 const [draft,setDraft]=useState<DraftHunt>(initial);
 const [notice,setNotice]=useState('');
 const [saving,setSaving]=useState(false);
 const [selected,setSelected]=useState<HuntRow|null>(null);
 const [driveId,setDriveId]=useState('');
 const [people,setPeople]=useState<HuntPersonRow[]>([]);
 const [choices,setChoices]=useState<ClubChoice[]>([]);
 const [positions,setPositions]=useState<HuntPositionRow[]>([]);
 const [personRole,setPersonRole]=useState<'hunter'|'driver'|'dog_driver'>('hunter');
 const [guestNames,setGuestNames]=useState<Record<string,{display_name:string;role:AttendanceRole}[]>>({});
 const [guestName,setGuestName]=useState('');
 const [guestRole,setGuestRole]=useState<'hunter'|'driver'|'dog_driver'>('hunter');
 const [attendanceReady,setAttendanceReady]=useState(false);
 const openRequest=useRef(0);
 const [positionPerson,setPositionPerson]=useState('');
 const [placing,setPlacing]=useState(false);
 const [movingId,setMovingId]=useState<string|null>(null);
 const [working,setWorking]=useState(false);
 const [roster,setRoster]=useState<RosterPerson[]>([]);
 const [newName,setNewName]=useState('');
 const [newRole,setNewRole]=useState<'hunter'|'driver'|'dog_driver'>('hunter');
 const [rosterOpen,setRosterOpen]=useState(false);
 const [fullMap,setFullMap]=useState(false);
 const [canFinish,setCanFinish]=useState(false);
 const [currentUid,setCurrentUid]=useState('');
 const [leaderChoice,setLeaderChoice]=useState('');
 const canCreate=['owner','admin'].includes(clubRole);
 const canLinkAccounts=clubRole==='owner';
 const canManage=Boolean(selected&&selected.status!=='finished'&&(clubRole==='owner'||clubRole==='admin'||selected.leader_id===currentUid));
 useEffect(()=>{db?.auth.getUser().then(({data})=>{setCurrentUid(data.user?.id||'');setCanFinish(Boolean(selected&&(clubRole==='owner'||clubRole==='admin'||data.user?.id===selected.leader_id)));});},[selected,clubRole]);
 async function refreshSelected(){if(!selected)return;const rows=await listHunts() as HuntRow[];setExisting(rows);const fresh=rows.find(row=>row.id===selected.id);if(fresh){setSelected(fresh);setDriveId(fresh.hunt_drives?.find(d=>d.status==='active')?.id||driveId);}}
 async function runLifecycle(action:()=>Promise<unknown>,message:string){if(!selected||working||!canManage)return;setWorking(true);try{await action();await refreshSelected();setNotice(message);}catch(e){setNotice('Toiming ebaõnnestus: '+String(e));}finally{setWorking(false);}}
 async function completeSelectedHunt(){if(!selected||working||!canManage||selected.status==='finished')return;if(!window.confirm('Kas lõpetada jaht „'+selected.title+'”? Jaht jääb ajalukku, kuid seda ei saa enam aktiivse jahina kasutada.'))return;await runLifecycle(()=>setHuntStatus(selected.id,'finished'),'Jaht lõpetatud. Osalejad ja positsioonid on ajaloo jaoks alles.');setPlacing(false);setMovingId(null);setFullMap(false);}

 useEffect(()=>{listRoster().then(setRoster).catch(e=>setNotice('Nimekirja laadimine: '+String(e)));},[]);
 async function createRosterEntry(place=false){
  if(!canCreate||working||!newName.trim()||(place&&(!canManage||!driveId)))return;
  setWorking(true);
  try{
   const name=newName.trim().replace(/\s+/g,' ');
   const duplicate=roster.find(p=>p.display_name.toLocaleLowerCase('et')===name.toLocaleLowerCase('et'));
   if(duplicate){setNotice('See nimi on juba püsivas nimekirjas. Vali olemasolev inimene aktiivseks osalejaks.');return;}
   const person=await addRosterPerson(name,newRole);
   setRoster(rows=>[...rows,person].sort((a,b)=>a.display_name.localeCompare(b.display_name,'et')));
   setNewName('');
   setNotice(person.display_name+' lisatud püsivasse nimekirja.');
   if(place&&selected){
    const participant=await addRosterParticipant(selected.id,person);
    setPeople(rows=>[...rows,participant].sort((a,b)=>a.display_name.localeCompare(b.display_name,'et')));
    setPositionPerson(participant.id);setMovingId(null);setPlacing(true);setFullMap(true);
    setNotice('Puuduta kaardil '+person.display_name+' asukohta.');
   }
  }catch(e){setNotice('Lisamine ebaõnnestus: '+String(e));}finally{setWorking(false);}
 }

 async function toggleParticipant(choice:AttendanceChoice,active:boolean){
  if(!selected||!canManage||!attendanceReady||working)return;
  const participant=selectedParticipant(choice,people);
  if(active===!!participant)return;
  if(participant&&!window.confirm('Eemaldada '+participant.display_name+' sellelt jahilt? Tema positsioonid vabastatakse.'))return;
  setWorking(true);setNotice('');
  try{
   if(participant){
    await removeHuntPerson(participant.id);
    if(choice.kind==='guest')setGuestNames(rows=>({...rows,[selected.id]:[...(rows[selected.id]??[]).filter(p=>normalizedName(p.display_name)!==normalizedName(choice.person.display_name)),choice.person]}));
   }else if(choice.kind==='roster')await addRosterParticipant(selected.id,choice.person);
   else await addHuntPerson(selected.id,choice.kind==='member'?choice.person:{user_id:null,display_name:choice.person.display_name},choice.kind==='guest'?choice.person.role:choice.person.hunt_category==='guest'?guestRole:personRole);
   setPeople(await huntPeople(selected.id));
   if(driveId)setPositions(await huntPositions(driveId));
  }catch(e){setNotice(String(e));}finally{setWorking(false);}
 }
 async function linkAccount(person:RosterPerson,userId:string){if(!canLinkAccounts||working)return;setWorking(true);try{await linkRosterAccount(person.id,userId||null);setRoster(await listRoster());if(selected)setPeople(await huntPeople(selected.id));setNotice(userId?'Kasutajakonto seotud: '+person.display_name:'Kasutajakonto seos eemaldatud: '+person.display_name);}catch(e){setNotice('Konto sidumine ebaõnnestus: '+String(e));}finally{setWorking(false);}}
 async function changeRosterRole(person:RosterPerson,role:'hunter'|'driver'|'dog_driver'){if(!canCreate)return;setWorking(true);try{await setRosterRole(person.id,role);setRoster(await listRoster());}catch(e){setNotice(String(e));}finally{setWorking(false);}}
 async function deleteRosterEntry(person:RosterPerson){if(!canCreate)return;if(!window.confirm('Eemaldada '+person.display_name+' püsivast nimekirjast?'))return;setWorking(true);try{await removeRosterPerson(person.id);setRoster(await listRoster());}catch(e){setNotice(String(e));}finally{setWorking(false);}}
 async function copyPrevious(h:HuntRow){if(!canCreate)return;const title=window.prompt('Uue jahi nimi',h.title+' – uus jaht');if(!title?.trim())return;setWorking(true);try{await createHuntFromPrevious(h,title.trim());setExisting(await listHunts());setNotice('Uus jaht loodud eelmiste osalejatega. Positsioonid on tühjad.');}catch(e){setNotice(String(e));}finally{setWorking(false);}}

 async function removeHunt(h:{id:string;title:string;status:string}){if(clubRole!=='owner'||h.status==='active')return;if(!window.confirm('Kustutada jaht „'+h.title+'” lõplikult? Kustuvad ka selle ajud, osalejad, positsioonid ja jahikoodid. Seda ei saa tagasi võtta.'))return;setWorking(true);try{const result=await deleteHunt(h.id);if(selected?.id===h.id)setSelected(null);setExisting(await listHunts());setNotice('Jaht „'+result.title+'” kustutati.');}catch(e){setNotice(e instanceof Error?e.message:String(e));}finally{setWorking(false);}}
 async function saveDriveArea(area:{type:'Polygon';coordinates:[number,number][][]}|null){if(!selected||!driveId||!canManage)return;setWorking(true);try{await saveHuntDriveArea(driveId,area);const hunts=await listHunts() as HuntRow[];setExisting(hunts);setSelected(hunts.find(h=>h.id===selected.id)||selected);setNotice(area?'Aju ala salvestatud.':'Aju ala eemaldatud.');}catch(e){setNotice('Aju ala salvestamine ebaõnnestus: '+String(e));}finally{setWorking(false);}}
 async function openHunt(h:HuntRow){const request=++openRequest.current;setSelected(h);setDriveId(h.hunt_drives?.slice().sort((a,b)=>a.sequence-b.sequence)[0]?.id||'');setNotice('');setAttendanceReady(false);setPeople([]);setChoices([]);setGuestName('');setGuestRole('hunter');setRosterOpen(false);try{const [p,c]=await Promise.all([huntPeople(h.id),huntChoices()]);if(request!==openRequest.current)return;setPeople(p);setChoices(c);setAttendanceReady(true);}catch(e){if(request===openRequest.current)setNotice('Osalejaid ei õnnestunud laadida: '+String(e));}}
 useEffect(()=>{if(!driveId){setPositions([]);return;}let active=true;huntPositions(driveId).then(p=>{if(active)setPositions(p);}).catch(e=>{if(active)setNotice(String(e));});return()=>{active=false;};},[driveId]);
 async function placePosition(coords:[number,number]){if((!placing&&!movingId)||!driveId||!selected||working||!canManage)return;setWorking(true);try{if(movingId){await moveHuntPosition(movingId,coords);setPositions(await huntPositions(driveId));setNotice('Asukoht muudetud.');setMovingId(null);return;}const existingPosition=positions.find(p=>p.assigned_participant_id===positionPerson&&!!positionPerson);if(existingPosition){await moveHuntPosition(existingPosition.id,coords);setPositions(await huntPositions(driveId));setNotice('Jahimehe olemasolev asukoht muudetud.');setPlacing(false);return;}const number=Math.max(0,...positions.map(p=>p.number))+1;await addHuntPosition(driveId,number,coords,positionPerson||null);setPositions(await huntPositions(driveId));setNotice('Positsioon K'+number+' salvestatud.');setPlacing(false);}catch(e){setNotice(String(e));}finally{setWorking(false);}}
 async function removePerson(person:HuntPersonRow){if(!selected||!window.confirm('Eemaldada '+person.display_name+' jahist? Tema positsioonid vabastatakse.'))return;setWorking(true);try{await removeHuntPerson(person.id);setPeople(await huntPeople(selected.id));if(driveId)setPositions(await huntPositions(driveId));setNotice('Osaleja eemaldatud.');}catch(e){setNotice(String(e));}finally{setWorking(false);}}
 async function deletePosition(position:HuntPositionRow){if(!window.confirm('Kustutada see positsioon kaardilt?'))return;setWorking(true);try{await removeHuntPosition(position.id);setPositions(await huntPositions(driveId));setNotice('Positsioon kustutatud.');}catch(e){setNotice(String(e));}finally{setWorking(false);}}
 async function assign(positionId:string,personId:string){if(personId&&positions.some(p=>p.id!==positionId&&p.assigned_participant_id===personId)){setNotice('See osaleja on juba paigutatud. Kasuta asukoha muutmist.');return;}setWorking(true);try{await assignHuntPosition(positionId,personId||null);setPositions(await huntPositions(driveId));}catch(e){setNotice(String(e));}finally{setWorking(false);}}

 const [existing,setExisting]=useState<{id:string;title:string;status:string}[]>([]);
 const huntOrder:Record<string,number>={active:0,paused:1,planned:2};
 const openHunts=existing.filter(h=>h.status!=='finished').sort((a,b)=>(huntOrder[a.status]??3)-(huntOrder[b.status]??3));
 const finishedHunts=existing.filter(h=>h.status==='finished');
 useEffect(()=>{let active=true;listHunts().then(rows=>{if(active)setExisting(rows);}).catch(e=>{if(active)setNotice('Jahipäevade laadimine: '+e.message);});return()=>{active=false;};},[]);
 async function save(){if(!canCreate)return;if(!draft.title.trim()||draft.drives.some(d=>!d.title.trim())){setNotice('Sisesta jahi ja kõigi ajude nimed.');return;}setSaving(true);setNotice('');try{const id=await createHunt({title:draft.title,type:draft.type,allowSelfSelection:draft.allowSelfSelection,drives:draft.drives});setNotice('Jaht salvestatud! ID: '+id);setExisting(await listHunts());setDraft(initial);}catch(e){setNotice('Salvestamine ebaõnnestus: '+(e instanceof Error?e.message:String(e)));}finally{setSaving(false);}}

 const attendance=attendanceChoices(roster,choices,people,selected?guestNames[selected.id]??[]:[]);
 const roleOptions=<><option value="hunter">Kütt</option><option value="driver">Ajaja</option><option value="dog_driver">Ajaja koeraga</option></>;
 function addGuest(){
  if(!selected||!canManage||working||!attendanceReady)return;
  const display_name=guestName.trim().replace(/\s+/g,' '),key=normalizedName(display_name);
  if(!key)return;
  if([...attendance.confirmed,...attendance.unlinked,...attendance.namedGuests].some(row=>normalizedName(row.person.display_name)===key)){
   setNotice('See nimi on juba nimekirjas. Märgi osalemine olemasoleval real.');return;
  }
  setGuestNames(rows=>({...rows,[selected.id]:[...(rows[selected.id]??[]),{display_name,role:guestRole}]}));
  setGuestName('');setNotice('');
 }
 const personForm=canCreate&&<div className="hunt-roster">
  <h3>Lisa inimene ilma e-postita</h3>
  <p className="muted">Sisesta nimi ja roll. Inimene jääb püsivasse nimekirja ning saad teda jahil kaardile paigutada. E-posti, parooli ega registreerimist pole vaja.</p>
  <label className="field"><span>Inimese nimi</span><input placeholder="Ees- ja perekonnanimi" value={newName} maxLength={120} disabled={working} onChange={e=>setNewName(e.target.value)}/></label>
  <label className="field"><span>Roll</span><select value={newRole} disabled={working} onChange={e=>setNewRole(e.target.value as 'hunter'|'driver'|'dog_driver')}><option value="hunter">Kütt</option><option value="driver">Ajaja</option><option value="dog_driver">Ajaja koeraga</option></select></label>
  <button type="button" disabled={working||!newName.trim()} onClick={()=>void createRosterEntry()}>Lisa püsivasse nimekirja</button>
  {canManage&&<button type="button" className="primary" disabled={working||!driveId||!newName.trim()} onClick={()=>void createRosterEntry(true)}>Lisa ja paiguta kaardile</button>}
 </div>;
 const addDrive=()=>setDraft(h=>({...h,drives:[...h.drives,{id:crypto.randomUUID(),title:'Aju '+(h.drives.length+1),positions:0}]}));
 return <section aria-label="Jahi planeerimine">
 {selected&&<div>
 <button type="button" disabled={working} onClick={()=>{openRequest.current++;setSelected(null);setDriveId('');setPlacing(false);setMovingId(null);setFullMap(false);}}>← Tagasi jahipäevade juurde</button>
 <h3>{selected.title}</h3>
 {(clubRole==='owner'||clubRole==='admin')&&selected.status!=='finished'&&<div className="field"><span>Määra jahijuht</span><select value={leaderChoice||selected.leader_id} onChange={e=>setLeaderChoice(e.target.value)}><option value={selected.leader_id}>Praegune jahijuht</option>{choices.filter(p=>p.user_id!==selected.leader_id).map(p=><option key={p.user_id} value={p.user_id}>{p.display_name}</option>)}</select><button type="button" disabled={working||!leaderChoice||leaderChoice===selected.leader_id} onClick={async()=>{setWorking(true);try{await assignHuntLeader(selected.id,leaderChoice);setSelected({...selected,leader_id:leaderChoice});setExisting(await listHunts());setLeaderChoice('');setNotice('Jahijuht määratud.');}catch(e){setNotice(String(e));}finally{setWorking(false);}}}>Salvesta jahijuht</button></div>}
 {canCreate&&<button type="button" disabled={working} onClick={()=>copyPrevious(selected)}>Uus samade osalejatega</button>}<div className="hunt-finish-row"><span className="muted">{selected.status==='finished'?'Jaht lõpetatud':'Staatus: '+(selected.status==='active'?'aktiivne':selected.status==='paused'?'peatatud':'planeeritud')}</span>{canFinish&&selected.status!=='finished'&&<button type="button" className="hunt-finish-button" disabled={working||!canManage} onClick={completeSelectedHunt}>{working?'Palun oota…':'Lõpeta jaht'}</button>}</div>
 {canManage&&selected.status!=='finished'&&<div className="hunt-lifecycle-actions">{selected.status==='planned'?<button type="button" className="primary" disabled={working||!selected.hunt_drives?.length} onClick={()=>void runLifecycle(()=>activateHuntDrive(selected.hunt_drives[0].id),'Jaht ja esimene aju on aktiivsed.')}>Alusta jahti</button>:<button type="button" disabled={working} onClick={()=>void runLifecycle(()=>setHuntStatus(selected.id,selected.status==='active'?'paused':'active'),selected.status==='active'?'Jaht peatati.':'Jaht jätkub.')}>{selected.status==='active'?'Peata jaht':'Jätka jahti'}</button>}</div>}
 {canManage&&selected.status!=='finished'&&<HuntAccessCodePanel huntId={selected.id} huntTitle={selected.title} canChooseCode={clubRole==='owner'||clubRole==='admin'}/>}
 {canManage&&selected.status!=='finished'&&<div className="hunt-drive-lifecycle"><strong>Ajude olek</strong>{selected.hunt_drives?.slice().sort((a,b)=>a.sequence-b.sequence).map(d=><div className="memberrow" key={d.id}><span>{d.sequence}. {d.title}</span><small>{d.status==='active'?'aktiivne':d.status==='finished'?'lõpetatud':'planeeritud'}</small>{d.status==='active'?<button type="button" disabled={working} onClick={()=>void runLifecycle(()=>finishHuntDrive(d.id),'Aju lõpetati.')}>Lõpeta aju</button>:d.status!=='finished'&&selected.status!=='planned'&&<button type="button" disabled={working||selected.status==='paused'} onClick={()=>void runLifecycle(()=>activateHuntDrive(d.id),d.title+' on aktiivne.')}>Alusta aju</button>}</div>)}</div>}
 <label className="field"><span>Vali aju</span><select value={driveId} onChange={e=>{setDriveId(e.target.value);setPlacing(false);setMovingId(null);}}>{selected.hunt_drives?.slice().sort((a,b)=>a.sequence-b.sequence).map(d=><option key={d.id} value={d.id}>{d.sequence}. {d.title}</option>)}</select></label>
 <h3>Vali selle jahi osalejad</h3>
 <div className="hunt-counts"><strong>Kütid {positions.filter(pos=>people.some(p=>p.id===pos.assigned_participant_id&&(p.role!=='driver'&&p.role!=='dog_driver'))).length}/{people.filter(p=>(p.role!=='driver'&&p.role!=='dog_driver')).length}</strong><strong>Ajajad {positions.filter(pos=>people.some(p=>p.id===pos.assigned_participant_id&&(p.role==='driver'||p.role==='dog_driver'))).length}/{people.filter(p=>(p.role==='driver'||p.role==='dog_driver')).length}</strong></div>
 {attendanceReady?<div>
  <HuntAttendanceList label="Jahiseltsi liikmed" rows={attendance.confirmed} other={attendance.unlinked}
   otherLabel="Püsiva nimekirja sidumata nimed ja varem lisatud kontod" participants={people} disabled={working||!canManage} onToggle={toggleParticipant}
   before={canManage&&attendance.confirmed.some(row=>row.kind==='member')&&<label className="field"><span>Uue osaleja roll, kui püsivas nimekirjas rolli pole</span><select value={personRole} disabled={working} onChange={e=>setPersonRole(e.target.value as typeof personRole)}>{roleOptions}</select></label>}/>
  <HuntAttendanceList label="Külalised" rows={attendance.namedGuests} participants={people} disabled={working||!canManage} onToggle={toggleParticipant}
   before={canManage&&<label className="field"><span>Külalise roll</span><select value={guestRole} disabled={working} onChange={e=>setGuestRole(e.target.value as typeof guestRole)}>{roleOptions}</select></label>}>
   {canManage&&<form onSubmit={e=>{e.preventDefault();addGuest();}}>
    <p className="muted">Lisa nimi ja märgi linnuke. Külaline lisatakse ainult sellele jahile, ilma kasutajakontota.</p>
    <label className="field"><span>Külalise nimi</span><input value={guestName} disabled={working} maxLength={120} onChange={e=>setGuestName(e.target.value)} required/></label>
    <button type="submit" disabled={working||!guestName.trim()}>Lisa külalise nimi</button>
   </form>}
  </HuntAttendanceList>
 </div>:<p className="muted">{notice?'Osalejate valik pole saadaval.':'Laadin osalejate valikut…'}</p>}
 {notice&&<p role="status" className="notice">{notice}</p>}
 <button type="button" onClick={()=>{if(!rosterOpen&&canLinkAccounts)void huntChoices().then(setChoices).catch(e=>setNotice(String(e)));setRosterOpen(!rosterOpen);}}>{rosterOpen?'Sulge püsiv nimekiri':'Halda püsivat nimekirja'}</button>
 {rosterOpen&&<div className="hunt-roster"><h3>Püsiv jahinimekiri</h3>{personForm}{roster.map(p=><div className="memberrow" key={p.id}><strong>{p.display_name}</strong><select aria-label={p.display_name+' roll'} value={p.default_role} disabled={working||!canCreate} onChange={e=>changeRosterRole(p,e.target.value as 'hunter'|'driver'|'dog_driver')}><option value="hunter">Kütt</option><option value="driver">Ajaja</option><option value="dog_driver">Ajaja koeraga</option></select>{canLinkAccounts&&<select aria-label={p.display_name+' kasutajakonto'} value={p.user_id||''} disabled={working} onChange={e=>void linkAccount(p,e.target.value)}><option value="">Konto sidumata</option>{choices.filter(c=>c.user_id===p.user_id||!roster.some(other=>other.id!==p.id&&other.user_id===c.user_id)).map(c=><option key={c.user_id} value={c.user_id}>{c.display_name}</option>)}</select>}<button type="button" disabled={working||!canCreate} onClick={()=>deleteRosterEntry(p)}>Eemalda nimekirjast</button></div>)}</div>}
 {people.map(p=><div className="memberrow" key={p.id}><strong>{p.display_name}</strong><small>{p.role==='dog_driver'?'Ajaja koeraga':(p.role==='driver'||p.role==='dog_driver')?'Ajaja':p.role==='leader'?'Jahijuht':'Kütt'}</small><button type="button" disabled={working||!canManage} onClick={()=>removePerson(p)}>Eemalda</button></div>)}
 <h3>Positsioonid kaardil</h3>
 <p className="muted">Vali kütt või ajaja ja vajuta „Lisa positsioon”. Seejärel puuduta kaardil asukohta. Nimed on kaardil pidevalt nähtavad. Kaardipunkt ei asenda jahiohutuse kontrolli.</p>
 <label className="field"><span>Positsioonile määratud osaleja</span><select value={positionPerson} onChange={e=>setPositionPerson(e.target.value)}><option value="">Määramata (vaba)</option>{people.map(p=><option key={p.id} value={p.id}>{p.display_name}</option>)}</select></label>
 <button type="button" disabled={working||!canManage||!driveId} onClick={()=>{if(!canManage)return;setMovingId(null);setPlacing(true);setFullMap(true);}}>⛶ Paiguta suurel kaardil</button>
 {placing&&<p role="status">Puuduta kaardil soovitud kohta, et lisada positsioon.</p>}{movingId&&<p role="status">Asukoha muutmine: puuduta kaardil uut kohta. <button type="button" onClick={()=>setMovingId(null)}>Tühista</button></p>}

 {fullMap&&<div className="hunt-fullscreen"><div className="hunt-fullscreen-bar"><button className="hunt-map-back" type="button" onClick={()=>{setFullMap(false);setPlacing(false);setMovingId(null);onExit();}}>← Tagasi põhikaardile</button><strong>{selected.title} · {people.length} osalejat</strong><button type="button" onClick={()=>setFullMap(false)}>Planeerimine</button></div><div className="hunt-fullscreen-map">{canManage&&selected.hunt_drives.find(d=>d.id===driveId)?.area_geojson&&<button type="button" style={{position:'absolute',right:12,top:12,zIndex:7}} disabled={working} onClick={()=>{if(window.confirm('Eemaldada selle aju ala?'))void saveDriveArea(null);}}>Kustuta aju ala</button>}<HuntPositionMap entries={entries} positions={positions} people={people} driveArea={selected.hunt_drives.find(d=>d.id===driveId)?.area_geojson||null} onAreaDraw={area=>void saveDriveArea(area)} onPlace={placePosition} canEdit={canManage&&!working} onAssign={(id,personId)=>{if(canManage&&!working)void assign(id,personId);}} onMove={id=>{if(!canManage||working)return;setMovingId(id);setPlacing(false);}}/></div><div className="hunt-fullscreen-list" role="group" aria-label="Vali paigutatav osaleja" style={{display:'flex',flexWrap:'nowrap',overflowX:'auto',minWidth:0,maxWidth:'100%',gap:8}}>{people.map(p=>{const current=positions.find(pos=>pos.assigned_participant_id===p.id);const active=!!((placing&&positionPerson===p.id)||(movingId&&current?.id===movingId));return <button type="button" key={p.id} aria-pressed={active} aria-label={p.display_name+(current?' – paigutatud':' – paigutamata')} style={{flex:'0 0 auto',width:'auto',maxWidth:'none',whiteSpace:'nowrap',background:active?'#f5c4d5':current?'#eaf7ee':'#fff',borderColor:active?'#e89ab5':current?'#b9ddc5':undefined,color:'#173e32'}} onClick={()=>{setPositionPerson(p.id);setMovingId(current?.id||null);setPlacing(!current);}}>{p.display_name}</button>;})}</div></div>}
 {canManage&&driveId&&<HuntOrderPanel key={driveId+'-'+positions.map(p=>p.id+':'+p.number+':'+p.assigned_participant_id+':'+p.location.coordinates.join(',')).join('|')+'-'+people.map(p=>p.id+':'+p.role).join('|')} driveId={driveId} positions={positions} people={people} disabled={working} onSaved={async()=>{setPositions(await huntPositions(driveId));setNotice('Küttide järjestus kinnitatud. Kohanumbrid on uuendatud.');}}/>}
 {positions.map(p=><div className="memberrow" key={p.id}><strong>K{p.number}</strong><select aria-label={'Positsiooni '+p.number+' osaleja'} disabled={working||!canManage} value={p.assigned_participant_id||''} onChange={e=>assign(p.id,e.target.value)}><option value="">Vaba</option>{people.map(person=><option key={person.id} value={person.id}>{person.display_name}</option>)}</select><button type="button" disabled={working||!canManage} onClick={()=>{setPlacing(false);setMovingId(p.id);setFullMap(true);}}>Muuda asukohta</button><button type="button" disabled={working||!canManage} onClick={()=>deletePosition(p)}>Kustuta punkt</button></div>)}
 </div>}
 {!selected&&<>
 {personForm}
 {canCreate&&<p className="muted">Püsivas nimekirjas: {roster.length} inimest. Osalejate valimiseks ava jaht.</p>}
 {canCreate&&<>
  <p className="muted">Loo jahipäev ja järjestikused ajud. Lisa ajude asukohad ja osalejad pärast jahi salvestamist.</p>
  <label className="field"><span>Jahi nimi</span><input value={draft.title} maxLength={120} placeholder="Näiteks laupäevane ühisjaht" onChange={e=>setDraft({...draft,title:e.target.value})}/></label>
  <label className="field"><span>Jahiliik</span><select value={draft.type} onChange={e=>setDraft({...draft,type:e.target.value as HuntType})}><option value="drive">Ajujaht</option><option value="stand">Varitsusjaht</option><option value="other">Muu</option></select></label>
  <label className="checkrow"><span>Luba jahimeestel ise vaba positsiooni valida</span><input type="checkbox" checked={draft.allowSelfSelection} onChange={e=>setDraft({...draft,allowSelfSelection:e.target.checked})}/></label>
  <h3>Järjestikused ajud</h3>
  {draft.drives.map((d,i)=><div className="memberrow" key={d.id}><strong>{i+1}.</strong><input aria-label={'Aju '+(i+1)+' nimi'} value={d.title} maxLength={100} onChange={e=>setDraft(h=>({...h,drives:h.drives.map(x=>x.id===d.id?{...x,title:e.target.value}:x)}))}/><button type="button" disabled={draft.drives.length===1} onClick={()=>setDraft(h=>({...h,drives:h.drives.filter(x=>x.id!==d.id)}))}>Eemalda</button></div>)}
  <button type="button" onClick={addDrive}>+ Lisa järgmine aju</button>
  <p className="muted">Lisa osalejad ja positsioonid pärast salvestamist. Korraga saab aktiivne olla üks aju.</p>
  <button type="button" className="primary full" onClick={save} disabled={saving}>{saving?'Salvestan…':'Salvesta jaht'}</button>
  {notice&&<p role="status" className="notice">{notice}</p>}
 </>}
  <h3>Salvestatud jahid</h3>{existing.length?<>{openHunts.map(h=><div className="memberrow" key={h.id} style={{background:h.status==='active'?'#e5f5eb':undefined,border:h.status==='active'?'2px solid #278354':undefined,borderRadius:h.status==='active'?12:undefined,padding:h.status==='active'?12:undefined}}><strong>{h.title}</strong><small style={{fontWeight:h.status==='active'?800:undefined,color:h.status==='active'?'#17663e':undefined}}>{h.status==='active'?'● AKTIIVNE JAHT':h.status==='paused'?'⏸ PEATATUD':h.status==='finished'?'Lõpetatud':'Planeeritud'}</small><button type="button" onClick={()=>openHunt(h as HuntRow)}>Ava jaht</button>{clubRole==='owner'&&h.status!=='active'&&<button type="button" className="danger" disabled={working} onClick={()=>void removeHunt(h)}>Kustuta jaht</button>}</div>)}{finishedHunts.length>0&&<details className="finished-hunts"><summary>Lõpetatud jahid ({finishedHunts.length})</summary>{finishedHunts.map(h=><div className="memberrow" key={h.id} style={{background:h.status==='active'?'#e5f5eb':undefined,border:h.status==='active'?'2px solid #278354':undefined,borderRadius:h.status==='active'?12:undefined,padding:h.status==='active'?12:undefined}}><strong>{h.title}</strong><small style={{fontWeight:h.status==='active'?800:undefined,color:h.status==='active'?'#17663e':undefined}}>{h.status==='active'?'● AKTIIVNE JAHT':h.status==='paused'?'⏸ PEATATUD':h.status==='finished'?'Lõpetatud':'Planeeritud'}</small><button type="button" onClick={()=>openHunt(h as HuntRow)}>Ava jaht</button>{clubRole==='owner'&&h.status!=='active'&&<button type="button" className="danger" disabled={working} onClick={()=>void removeHunt(h)}>Kustuta jaht</button>}</div>)}</details>}</>:<p className="muted">Jahte veel ei ole.</p>}
 </>}
 </section>;
}
