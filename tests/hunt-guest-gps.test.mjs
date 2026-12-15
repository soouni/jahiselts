import test from 'node:test';
import assert from 'node:assert/strict';
import {createHuntDb} from './helpers/hunt-db.mjs';

test('hunt sharing: opted-in members and guests stay scoped to the current hunt',async()=>{
 const {db,as}=await createHuntDb();
 const user='00000000-0000-0000-0000-000000000001',outsider='00000000-0000-0000-0000-000000000002',hunt='00000000-0000-0000-0000-000000000010',other='00000000-0000-0000-0000-000000000011';
 const code='00000000-0000-0000-0000-000000000021',otherCode='00000000-0000-0000-0000-000000000022',device='11111f00-0000-4000-8000-000000000023',viewer='22222f00-0000-4000-8000-000000000024';
 const read=async(c,by=viewer)=>(await db.query('select public.read_hunt_guest_gps($1,$2) as r',[c,by])).rows[0].r;
 const write=async()=>(await db.query('select public.write_hunt_guest_gps($1,$2,24.9,58.6,now()) as r',[code,device])).rows[0].r;
 const list=async(who,h=hunt)=>(await as(who,'select public.list_hunt_guest_positions($1) as r',[h])).rows[0].r;
 try{
  await db.exec(`insert into auth.users values('${user}'),('${outsider}');
   insert into memberships values('user@test.invalid','${user}','Kati Kask','member',true),('other@test.invalid','${outsider}','Muu','member',true);
   insert into hunts(id,title,leader_id,status) values('${hunt}','Test 1','${user}','active'),('${other}','Test 2','${outsider}','planned');
   insert into hunt_participants(hunt_id,user_id,display_name,role) values('${hunt}','${user}','Kati Kask','leader'),('${other}','${outsider}','Muu','leader');
   insert into hunt_access_codes(id,hunt_id,code,created_by,expires_at) values('${code}','${hunt}','4827','${user}',now()+interval '1 hour'),('${otherCode}','${other}','7354','${outsider}',now()+interval '1 hour');`);
  await assert.rejects(as(user,'select * from hunt_gps_private.guest_fix'),/permission denied/);
  await assert.rejects(as(user,'select public.write_hunt_guest_gps($1,$2,24.9,58.6,now())',[code,device]),/permission denied/);
  await assert.rejects(as(user,'select public.read_hunt_guest_gps($1,$2)',[code,device]),/permission denied/);
  assert.equal(await write(),true);
  assert.equal((await read(code)).live[0].name,'Külaline 11111');
  assert.deepEqual((await read(code,device)).live,[]);
  assert.deepEqual((await read(otherCode)).live,[]);
  assert.deepEqual(await list(outsider),[]);
  assert.equal((await list(user)).length,1);
  const position=JSON.stringify({type:'Point',coordinates:[24.8,58.7]});
  await as(user,'select public.share_my_hunt_location($1,$2,14,null,now())',[hunt,position]);
  assert.equal((await read(code)).live.length,1,'member share does not broaden its audience');
  await as(user,'select public.share_my_hunt_location_with_guests($1,$2,14,null,now())',[hunt,position]);
  assert.deepEqual((await read(code)).live.map(p=>p.name).sort(),['Kati','Külaline 11111']);
  await as(user,'select public.stop_my_hunt_location($1)',[hunt]);
  assert.equal((await read(code)).live.length,1);
  await db.query("update hunt_gps_private.guest_fix set measured_at=now()-interval '31 seconds' where code_id=$1",[code]);
  assert.deepEqual((await read(code)).live,[]);
  await db.query("update public.hunt_access_codes set revoked_at=now() where id=$1",[code]);
  assert.equal(await read(code),null);
  assert.equal(await write(),false);
  assert.equal((await db.query('select count(*)::int as n from hunt_gps_private.guest_fix')).rows[0].n,0);
 }finally{await db.close();}
});
