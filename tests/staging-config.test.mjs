import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadConfigFromFile} from 'vite';

const production=JSON.parse(readFileSync(new URL('../src/backend-config.json',import.meta.url)));
const fake={JAHIKAART_STAGING_REF:'abcdefghijklmnopqrst',JAHIKAART_STAGING_PUBLISHABLE_KEY:'sb_publishable_fake',JAHIKAART_STAGING_ORIGIN:'https://staging.example.test'};
async function staging(values){
 const old={};
 for(const k of Object.keys(fake)){old[k]=process.env[k];process.env[k]=values[k]??'';}
 try{return (await loadConfigFromFile({command:'build',mode:'staging'})).config;}
 finally{for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
}

test('staging stops without a separate project, browser key and origin',async()=>{
 await assert.rejects(staging({}),/eraldi Supabase/);
 await assert.rejects(staging({...fake,JAHIKAART_STAGING_REF:new URL(production.url).hostname.split('.')[0]}),/Tootmisprojekt ei ole lubatud/);
 await assert.rejects(staging({...fake,JAHIKAART_STAGING_PUBLISHABLE_KEY:production.publishableKey}),/avalikku Supabase/);
 await assert.rejects(staging({...fake,JAHIKAART_STAGING_PUBLISHABLE_KEY:'sb_secret_not-a-browser-key'}),/avalikku Supabase/);
 await assert.rejects(staging({...fake,JAHIKAART_STAGING_ORIGIN:'https://jaht.parnjoe.ee'}),/eraldi HTTPS-päritolu/);
});

test('staging points every browser client at the synthetic project and emits a separate artifact',async()=>{
 const cfg=await staging(fake);
 assert.equal(cfg.build.outDir,'dist-staging');
 assert.equal(JSON.parse(cfg.define['import.meta.env.VITE_SUPABASE_URL']),'https://abcdefghijklmnopqrst.supabase.co');
 assert.equal(JSON.parse(cfg.define['import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY']),fake.JAHIKAART_STAGING_PUBLISHABLE_KEY);
 assert.equal(JSON.parse(cfg.define['import.meta.env.VITE_SUPABASE_ANON_KEY']),'');
 assert.equal(JSON.parse(cfg.define['import.meta.env.VITE_JAHIKAART_STAGING_ORIGIN']),fake.JAHIKAART_STAGING_ORIGIN);
 for(const path of ['./backend-config.json','../backend-config.json']){
  const alias=cfg.resolve.alias.find(a=>a.find.test(path));
  assert.deepEqual(JSON.parse(readFileSync(alias.replacement)),{url:'',publishableKey:''});
 }
 const regular=(await loadConfigFromFile({command:'build',mode:'production'})).config;
 assert.equal(regular.build.outDir,undefined);
 assert.equal(regular.resolve,undefined);
});
