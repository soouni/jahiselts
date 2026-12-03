import test from 'node:test';
import assert from 'node:assert/strict';
import {createHuntDb} from './helpers/hunt-db.mjs';

test('admin and owner can select a code without overwriting an active code on another hunt',async()=>{
 const {db,as}=await createHuntDb();
 const admin='10000000-0000-0000-0000-000000000001',owner='10000000-0000-0000-0000-000000000002',leader='10000000-0000-0000-0000-000000000003',inactive='10000000-0000-0000-0000-000000000004';
 const a='10000000-0000-0000-0000-000000000010',b='10000000-0000-0000-0000-000000000020';
 try{
  for(const [id,role,active] of [[admin,'admin',true],[owner,'owner',true],[leader,'member',true],[inactive,'admin',false]]){
   await db.query('insert into auth.users values($1)',[id]);
   await db.query('insert into memberships values($1,$2,$3,$4,$5)',[id+'@example.invalid',id,role,role,active]);
  }
  for(const id of [a,b])await db.query("insert into hunts(id,title,leader_id,status) values($1,'Test',$2,'planned')",[id,leader]);
  const pick=async (user,hunt,code)=>(await as(user,'select public.set_hunt_access_code($1,$2) as c',[hunt,code])).rows[0].c;
  const current=async (hunt)=>(await as(admin,'select public.get_hunt_access_code($1) as c',[hunt])).rows[0].c;
  await assert.rejects(pick(leader,a,'0492'),e=>e.code==='42501');
  await assert.rejects(pick(inactive,a,'0492'),e=>e.code==='42501');
  for(const bad of [null,'12','1234','0001','1212','1230','1234567890'])await assert.rejects(pick(admin,a,bad),e=>e.code==='22023');
  const first=await pick(admin,a,'0492');
  assert.equal(first.code,'0492');
  assert.ok(Date.parse(first.expires_at)>Date.now());
  assert.deepEqual(await pick(admin,a,'0492'),first,'saving the same code does not extend its life');
  assert.equal((await pick(owner,b,'6285')).code,'6285');
  await assert.rejects(pick(admin,b,'0492'),e=>e.code==='23505');
  assert.equal((await current(b)).code,'6285','a conflict does not revoke the previous code');
  await pick(admin,a,'6427');
  assert.equal((await current(a)).code,'6427');
  await as(admin,'select public.revoke_hunt_access_code($1)',[a]);
  assert.equal(await current(a),null);
  const generated=(await as(leader,'select public.create_hunt_access_code($1) as c',[a])).rows[0].c;
  assert.match(generated.code,/^[0-9]{4}$/);
  assert.equal((await current(a)).code,generated.code);
  await assert.rejects(as(admin,'select hunt_private.save_hunt_access_code($1,$2)',[a,'0492']),e=>e.code==='42501');
  await db.query("update hunts set status='finished' where id=$1",[a]);
  await assert.rejects(pick(admin,a,'0492'),e=>e.code==='22023');
  await assert.rejects(as(admin,'select public.create_hunt_access_code($1)',[a]),e=>e.code==='42501');
  const permissions=(await db.query("select has_function_privilege('anon','public.set_hunt_access_code(uuid,text)','execute') as anon")).rows[0];
  assert.equal(permissions.anon,false);
 }finally{await db.close();}
});
