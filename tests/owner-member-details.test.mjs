import test from 'node:test';
import assert from 'node:assert/strict';
import {createHuntDb} from './helpers/hunt-db.mjs';

test('only the owner can edit member details without changing linked login identity',async()=>{
 const {db,as}=await createHuntDb();
 const owner='10000000-0000-0000-0000-000000000001';
 const admin='10000000-0000-0000-0000-000000000002';
 const member='10000000-0000-0000-0000-000000000003';
 const login='member@example.test';
 const save=(actor,current,expected,name,email)=>as(actor,
  'select public.owner_edit_member($1,$2,$3,$4)',[current,expected,name,email]);
 const read=async email=>(await db.query('select user_id,display_name,email,contact_email,role,active from public.memberships where email=$1',[email])).rows[0];
 try{
  for(const [id,email,role,active] of [[owner,'owner@example.test','owner',true],[admin,'admin@example.test','admin',true],[member,login,'member',true],[null,'invite@example.test','viewer',false]]){
   if(id)await db.query('insert into auth.users(id) values($1)',[id]);
   await db.query('insert into memberships(email,user_id,display_name,role,active) values($1,$2,$3,$4,$5)',[email,id,role,role,active]);
  }
  for(const actor of [admin,member,null])await assert.rejects(save(actor,login,member,'New name',login),e=>e.code==='42501');
  await assert.rejects(save(owner,'owner@example.test',owner,'Owner','other@example.test'),e=>e.code==='42501');
  await assert.rejects(save(owner,login,null,'New name','contact@example.test'),e=>e.code==='22023');
  await assert.rejects(save(owner,login,member,'  ','contact@example.test'),e=>e.code==='22023');
  await assert.rejects(save(owner,login,member,'New name','invalid'),e=>e.code==='22023');
  await save(owner,login,member,'  Uus Nimi  ',' Contact@Example.Test ');
  assert.deepEqual(await read(login),{user_id:member,display_name:'Uus Nimi',email:login,contact_email:'contact@example.test',role:'member',active:true});
  assert.equal(await read('contact@example.test'),undefined);
  await save(owner,login,member,'Uus Nimi',login);
  assert.equal((await read(login)).contact_email,null);
  await assert.rejects(save(owner,'invite@example.test',null,'Kutsutu',login),e=>e.code==='23505');
  assert.equal((await read('invite@example.test')).display_name,'viewer');
  await save(owner,'invite@example.test',null,'Kutsutu','corrected@example.test');
  assert.equal(await read('invite@example.test'),undefined);
  assert.deepEqual(await read('corrected@example.test'),{user_id:null,display_name:'Kutsutu',email:'corrected@example.test',contact_email:null,role:'viewer',active:false});
  assert.equal((await db.query("select has_function_privilege('anon','public.owner_edit_member(text,uuid,text,text)','execute') as allowed")).rows[0].allowed,false);
 }finally{await db.close();}
});
