import type {HuntPersonCategory,HuntPersonCategoryTarget} from './personCategory';
import {db} from '../api';
import {cleanLiveFixes} from '../guest/session';
import type {HuntType} from './types';
export async function canManageHunt(huntId:string){if(!db)return false;const {data,error}=await db.rpc('can_manage_hunt',{target_hunt_id:huntId});if(error)throw error;return Boolean(data);}
export async function assignHuntLeader(huntId:string,userId:string){if(!db)throw new Error('Andmebaasi ühendus puudub.');const {error}=await db.rpc('assign_hunt_leader',{target_hunt_id:huntId,new_leader_id:userId});if(error)throw error;}
export async function deleteHunt(huntId:string){if(!db)throw new Error('Andmebaasi ühendus puudub.');const {data,error}=await db.rpc('delete_hunt',{target_hunt_id:huntId});if(error)throw error;return data as {title:string;drives:number;participants:number};}
export type HuntDraft={title:string;type:HuntType;allowSelfSelection:boolean;drives:{title:string}[]};
export async function createHunt(draft:HuntDraft){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data:userResult,error:userError}=await db.auth.getUser();
 if(userError||!userResult.user)throw new Error('Jahi loomiseks logi sisse.');
 const {data:hunt,error}=await db.from('hunts').insert({
  title:draft.title.trim(),type:draft.type,leader_id:userResult.user.id,allow_self_selection:draft.allowSelfSelection
 }).select('id').single();
 if(error)throw error;
 const {error:driveError}=await db.from('hunt_drives').insert(draft.drives.map((d,i)=>({hunt_id:hunt.id,sequence:i+1,title:d.title.trim()})));
 if(driveError)throw new Error('Jaht loodi, kuid ajude salvestamine ebaõnnestus. Jahi ID: '+hunt.id+'. '+driveError.message);
 return hunt.id as string;
}
export async function listHunts(){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.from('hunts').select('id,title,type,status,leader_id,allow_self_selection,starts_at,created_at,updated_at,hunt_drives(id,hunt_id,sequence,title,status,area_geojson,started_at,finished_at,updated_at)').order('created_at',{ascending:false}).limit(40);
 if(error)throw error;
 return data||[];
}

export type ClubChoice={hunt_category?:HuntPersonCategory|null;user_id:string;display_name:string};
export type HuntDriveRow={id:string;hunt_id?:string;sequence:number;title:string;status:string;area_geojson?:{type:'Polygon';coordinates:[number,number][][]}|null;started_at?:string|null;finished_at?:string|null;updated_at?:string};
export type HuntRow={id:string;title:string;type:string;status:string;leader_id:string;allow_self_selection:boolean;starts_at?:string|null;updated_at?:string;hunt_drives:HuntDriveRow[]};
export type HuntPersonRow={id:string;hunt_id:string;user_id:string|null;display_name:string;role:string;status:string;roster_id:string|null};
export type HuntPositionRow={id:string;drive_id:string;number:number;location:{type:'Point';coordinates:[number,number]};assigned_participant_id:string|null;confirmed_at:string|null;confirmation_accuracy_m?:number|null;confirmation_distance_m?:number|null};
export type HuntLocationRow={guest_name?:string;participant_id:string;hunt_id:string;user_id:string;location:{type:'Point';coordinates:[number,number]};accuracy_m:number;heading_deg:number|null;recorded_at:string;received_at:string};
export async function huntChoices():Promise<ClubChoice[]>{
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const next=await db.rpc('hunt_member_choices_with_category');
 if(!next.error)return next.data||[];
 if(next.error.code!=='PGRST202')throw next.error;
 const {data,error}=await db.rpc('hunt_member_choices');if(error)throw error;return data||[];
}
export async function huntPeople(huntId:string):Promise<HuntPersonRow[]>{
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.from('hunt_participants').select('*').eq('hunt_id',huntId).order('display_name');if(error)throw error;return data||[];
}
export async function addHuntPerson(huntId:string,person:Pick<HuntPersonRow,'user_id'|'display_name'>,role:'hunter'|'driver'|'dog_driver'|'leader'|'guest'){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.from('hunt_participants').insert({hunt_id:huntId,user_id:person.user_id,display_name:person.display_name,role});if(error)throw error;
}
export async function saveHuntDriveArea(driveId:string,area:{type:'Polygon';coordinates:[number,number][][]}|null){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.rpc('set_hunt_drive_area',{target_drive_id:driveId,new_area:area});
 if(error)throw error;
}
export async function huntPositions(driveId:string):Promise<HuntPositionRow[]>{
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.from('hunt_positions').select('*').eq('drive_id',driveId).order('number');if(error)throw error;return data||[];
}
export async function addHuntPosition(driveId:string,number:number,coordinates:[number,number],personId:string|null){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.from('hunt_positions').insert({drive_id:driveId,number,location:{type:'Point',coordinates},assigned_participant_id:personId});if(error)throw error;
}
export async function assignHuntPosition(positionId:string,personId:string|null){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.from('hunt_positions').update({assigned_participant_id:personId,confirmed_at:null}).eq('id',positionId);if(error)throw error;
}

export async function removeHuntPerson(personId:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error:clearError}=await db.from('hunt_positions').update({assigned_participant_id:null,confirmed_at:null}).eq('assigned_participant_id',personId);
 if(clearError)throw clearError;
 const {error}=await db.from('hunt_participants').delete().eq('id',personId);
 if(error)throw error;
}
export async function moveHuntPosition(positionId:string,coordinates:[number,number]){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.from('hunt_positions').update({location:{type:'Point',coordinates},confirmed_at:null,confirmation_accuracy_m:null,confirmation_distance_m:null}).eq('id',positionId);
 if(error)throw error;
}
export async function removeHuntPosition(positionId:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.from('hunt_positions').delete().eq('id',positionId);
 if(error)throw error;
}

export type RosterPerson={hunt_category?:HuntPersonCategory|null;created_at?:string;id:string;user_id:string|null;display_name:string;default_role:'hunter'|'driver'|'dog_driver'};
export async function listRoster():Promise<RosterPerson[]>{
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.from('hunt_roster').select('*').order('display_name');
 if(error)throw error;return data||[];
}
export async function saveHuntPersonCategory(target:HuntPersonCategoryTarget,category:HuntPersonCategory){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.rpc('set_hunt_person_category',{
  target_roster_id:'rosterId' in target?target.rosterId:null,
  target_email:'email' in target?target.email:null,
  expected_user_id:'userId' in target?target.userId:null,
  new_category:category,
 });
 if(error)throw error;
}
/** Omanik seob püsiva nimekirja inimese seltsi kasutajakontoga. */
export async function linkRosterAccount(rosterId:string,userId:string|null){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.rpc('owner_link_roster_account',{target_roster_id:rosterId,target_user_id:userId});
 if(error)throw error;
}
export async function addRosterPerson(name:string,role:'hunter'|'driver'|'dog_driver',userId?:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 if(!name.trim()||name.trim().length>120)throw new Error('Sisesta kuni 120 tähemärgiga nimi.');
 const {data,error}=await db.from('hunt_roster').insert({display_name:name.trim(),default_role:role,user_id:userId||null}).select('id,user_id,display_name,default_role').single();if(error)throw error;return data as RosterPerson;
}
export async function removeRosterPerson(id:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.from('hunt_roster').delete().eq('id',id);if(error)throw error;
}
export async function renameUnlinkedRosterPerson(id:string,expectedName:string,name:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const display_name=name.trim().replace(/\s+/g,' ');
 if(!display_name||display_name.length>120)throw new Error('Sisesta kuni 120 tähemärgiga nimi.');
 const {data,error}=await db.from('hunt_roster').update({display_name}).eq('id',id).is('user_id',null).eq('display_name',expectedName).select('display_name').maybeSingle();
 if(error)throw error;
 if(!data)throw new Error('Kirje on muutunud. Ava nimekiri uuesti.');
 return data.display_name as string;
}
export async function removeUnlinkedRosterPerson(id:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.from('hunt_roster').delete().eq('id',id).is('user_id',null).select('id').maybeSingle();
 if(error)throw error;
 if(!data)throw new Error('Kirje on juba eemaldatud või kasutajakontoga seotud. Ava nimekiri uuesti.');
}
export async function setRosterRole(id:string,role:'hunter'|'driver'|'dog_driver'){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.from('hunt_roster').update({default_role:role}).eq('id',id);if(error)throw error;
}
export async function addRosterParticipant(huntId:string,person:RosterPerson){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.from('hunt_participants').insert({hunt_id:huntId,roster_id:person.id,user_id:person.user_id,display_name:person.display_name,role:person.default_role}).select('*').single();if(error)throw error;return data as HuntPersonRow;
}
export async function createHuntFromPrevious(previous:HuntRow,title:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const drives=previous.hunt_drives.slice().sort((a,b)=>a.sequence-b.sequence).map(d=>({title:d.title}));
 const id=await createHunt({title,type:previous.type as HuntType,allowSelfSelection:previous.allow_self_selection,drives:drives.length?drives:[{title:'Aju 1'}]});
 const {data,error}=await db.from('hunt_participants').select('user_id,roster_id,display_name,role').eq('hunt_id',previous.id);
 if(error)throw new Error('Uus jaht loodi, aga osalejate lugemine ebaõnnestus: '+error.message);
 if(data?.length){const {error:copyError}=await db.from('hunt_participants').insert(data.map(p=>({...p,hunt_id:id})));if(copyError)throw new Error('Uus jaht loodi, aga osalejate kopeerimine ebaõnnestus: '+copyError.message);}
 return id;
}

export async function finishHunt(huntId:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data:authData,error:authError}=await db.auth.getUser();
 if(authError||!authData.user)throw new Error('Jahi lõpetamiseks logi sisse.');
 const {data,error}=await db.from('hunts').update({status:'finished'}).eq('id',huntId).neq('status','finished').select('id,status').maybeSingle();
 if(error)throw error;
 if(!data)throw new Error('Jaht on juba lõpetatud või puudub sul selle lõpetamiseks jahijuhi õigus.');
 return data;
}

export async function updateHuntParticipantRole(participantId:string,role:'hunter'|'driver'|'dog_driver'){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.from('hunt_participants').update({role}).eq('id',participantId);
 if(error)throw error;
}

export async function setHuntStatus(huntId:string,status:'active'|'paused'|'finished'){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.rpc('set_hunt_status',{target_hunt_id:huntId,new_status:status});
 if(error)throw error;return data as HuntRow;
}
export async function activateHuntDrive(driveId:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.rpc('activate_hunt_drive',{target_drive_id:driveId});
 if(error)throw error;return data as HuntDriveRow;
}
export async function finishHuntDrive(driveId:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.rpc('finish_hunt_drive',{target_drive_id:driveId});
 if(error)throw error;return data as HuntDriveRow;
}
export async function claimHuntPosition(positionId:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.rpc('claim_hunt_position',{target_position_id:positionId});
 if(error)throw error;return data as HuntPositionRow;
}
export async function confirmMyHuntPosition(positionId:string,coordinates:[number,number],accuracy:number,measuredAt:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.rpc('confirm_my_hunt_position',{target_position_id:positionId,current_location:{type:'Point',coordinates},current_accuracy_m:accuracy,measured_at:measuredAt});
 if(error)throw error;return data as HuntPositionRow;
}
export async function huntLocations(huntId:string):Promise<HuntLocationRow[]>{
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const [member,guest]=await Promise.all([db.from('hunt_locations').select('*').eq('hunt_id',huntId),db.rpc('list_hunt_guest_positions',{target_hunt:huntId})]);
 if(member.error)throw member.error;
 return [...(member.data||[]),...cleanLiveFixes(guest.data).map((fix):HuntLocationRow=>({
  guest_name:fix.name,participant_id:fix.id,hunt_id:huntId,user_id:'',location:{type:'Point',coordinates:fix.coordinates},
  accuracy_m:0,heading_deg:null,recorded_at:fix.at,received_at:fix.at,
 }))];
}
export async function shareMyHuntLocation(huntId:string,coordinates:[number,number],accuracy:number,heading:number|null,recordedAt:string,withGuests=false){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.rpc(withGuests?'share_my_hunt_location_with_guests':'share_my_hunt_location',{target_hunt_id:huntId,current_location:{type:'Point',coordinates},current_accuracy_m:accuracy,current_heading_deg:heading,measured_at:recordedAt});
 if(error)throw error;return data as HuntLocationRow;
}
export async function stopMyHuntLocation(huntId:string){
 if(!db)return;const {error}=await db.rpc('stop_my_hunt_location',{target_hunt_id:huntId});if(error)throw error;
}

export async function placeHuntParticipant(driveId:string,participantId:string,coordinates:[number,number]){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.rpc('place_hunt_participant',{target_drive_id:driveId,target_participant_id:participantId,new_location:{type:'Point',coordinates}});
 if(error)throw error;return data as HuntPositionRow;
}

export type HuntAccessCode={code:string;expires_at:string};
/** Jahikood: ainult jahijuht ja admin näevad, loovad ja tühistavad koodi. */
export async function getHuntAccessCode(huntId:string):Promise<HuntAccessCode|null>{
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.rpc('get_hunt_access_code',{target_hunt_id:huntId});
 if(error)throw error;return (data as HuntAccessCode|null)||null;
}
export async function createHuntAccessCode(huntId:string):Promise<HuntAccessCode>{
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.rpc('create_hunt_access_code',{target_hunt_id:huntId});
 if(error)throw error;return data as HuntAccessCode;
}
export async function setHuntAccessCode(huntId:string,chosenCode:string):Promise<HuntAccessCode>{
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {data,error}=await db.rpc('set_hunt_access_code',{target_hunt_id:huntId,chosen_code:chosenCode});
 if(error)throw error;return data as HuntAccessCode;
}
export async function revokeHuntAccessCode(huntId:string){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.rpc('revoke_hunt_access_code',{target_hunt_id:huntId});
 if(error)throw error;
}

/** Apply a verified hunter sequence atomically; only the hunt manager may call this RPC. */
export async function confirmHuntPositionOrder(driveId:string,positionIds:string[]){
 if(!db)throw new Error('Andmebaasi ühendus puudub.');
 const {error}=await db.rpc('confirm_hunt_position_order',{target_drive_id:driveId,ordered_position_ids:positionIds});
 if(error)throw error;
}
