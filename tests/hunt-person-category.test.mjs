import test from 'node:test';
import assert from 'node:assert/strict';
import {createHuntDb} from './helpers/hunt-db.mjs';

test('category does not change access, create accounts or widen read/write access',async()=>{
 const {db,as}=await createHuntDb();
 const owner='00000000-0000-0000-0000-000000000001',member='00000000-0000-0000-0000-000000000002',paused='00000000-0000-0000-0000-000000000003';
 try{
  await db.query('insert into auth.users values($1),($2),($3)',[owner,member,paused]);
  await db.query(`insert into memberships(email,user_id,display_name,role,active) values
   ('owner@test.invalid',$1,'Omanik','owner',true),('member@test.invalid',$2,'Liige','member',true),
   ('paused@test.invalid',$3,'Peatatud','viewer',false)`,[owner,member,paused]);
  const roster=(await as(member,"insert into hunt_roster(display_name) values ('Kontota') returning id, hunt_category")).rows[0];
  assert.equal(roster.hunt_category,null);
  await assert.rejects(as(member,"select set_hunt_person_category($1,null,null,'guest')",[roster.id]),{code:'42501'});
  await assert.rejects(as(member,"update hunt_roster set hunt_category='guest' where id=$1",[roster.id]),{code:'42501'});
  await as(owner,"select set_hunt_person_category($1,null,null,'guest')",[roster.id]);
  await assert.rejects(as(owner,"select set_hunt_person_category(null,'member@test.invalid',null,'guest')"),{code:'P0002'});
  await as(owner,"select set_hunt_person_category(null,'member@test.invalid',$1,'guest')",[member]);
  assert.deepEqual((await db.query("select role, active, user_id, hunt_category from memberships where email='member@test.invalid'")).rows,[{role:'member',active:true,user_id:member,hunt_category:'guest'}]);
  assert.deepEqual((await as(member,'select user_id, hunt_category from hunt_roster where id=$1',[roster.id])).rows,[{user_id:null,hunt_category:'guest'}]);
  assert.deepEqual((await as(member,'select user_id, hunt_category from hunt_member_choices_with_category() order by user_id')).rows,[{user_id:owner,hunt_category:null},{user_id:member,hunt_category:'guest'}]);
  assert.equal((await as(paused,'select * from hunt_member_choices_with_category()')).rows.length,0);
  assert.equal((await db.query("select has_function_privilege('anon','public.set_hunt_person_category(uuid,text,uuid,text)','EXECUTE') as allowed")).rows[0].allowed,false);
 }finally{await db.close();}
});

test('renaming and removing unlinked entries preserve the other name, linked accounts and hunt history', async () => {
 const {db,as}=await createHuntDb();
 const owner='00000000-0000-0000-0000-000000000001', linked='00000000-0000-0000-0000-000000000002', hunt='00000000-0000-0000-0000-000000000010';
 try {
  await db.query('insert into auth.users values($1),($2)',[owner,linked]);
  await db.query("insert into memberships(email,user_id,display_name,role,active) values ('owner@test.invalid',$1,'Omanik','owner',true)",[owner]);
  const {rows:[keep,duplicate,account]}=await as(owner,"insert into hunt_roster(display_name,user_id) values ('Näidis',null),('Näidis',null),('Seotud',$1) returning id",[linked]);
  await db.query("insert into hunts(id,title,leader_id,status) values($1,'Näidisjaht',$2,'finished')",[hunt,owner]);
  const historical=(await db.query("insert into hunt_participants(hunt_id,roster_id,display_name,role) values($1,$2,'Näidis','driver') returning id",[hunt,duplicate.id])).rows[0];
  const remove=id=>as(owner,'delete from public.hunt_roster where id=$1 and user_id is null returning id',[id]);
  assert.deepEqual((await remove(account.id)).rows,[]);
  assert.deepEqual((await remove(duplicate.id)).rows,[duplicate]);
  assert.deepEqual((await db.query("select id from hunt_roster where display_name='Näidis'")).rows,[keep]);
  const rename=(id,oldName)=>as(owner,"update public.hunt_roster set display_name='Parandatud' where id=$1 and user_id is null and display_name=$2 returning display_name",[id,oldName]);
  assert.deepEqual((await rename(account.id,'Seotud')).rows,[]);
  assert.deepEqual((await rename(keep.id,'Aegunud nimi')).rows,[]);
  assert.deepEqual((await rename(keep.id,'Näidis')).rows,[{display_name:'Parandatud'}]);

  assert.deepEqual((await db.query('select display_name,role,roster_id from hunt_participants where id=$1',[historical.id])).rows,[{display_name:'Näidis',role:'driver',roster_id:null}]);
 }finally{await db.close();}
});
