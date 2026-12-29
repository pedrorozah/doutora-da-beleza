// Regression suite in an ephemeral PostgreSQL (PGlite), using mock Supabase
// auth/storage schemas. Never point this suite at a live Supabase database.
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const db = new PGlite();
const owner = '10000000-0000-4000-8000-000000000001';
const a = '10000000-0000-4000-8000-000000000002';
const b = '10000000-0000-4000-8000-000000000003';
const directory = process.env.MIGRATIONS_DIR || resolve('supabase/migrations');
const q = (sql, args = []) => db.query(sql, args);
const check = async (name, fn) => { await fn(); console.log('PASS', name); };
async function asUser(id, fn) {
  await db.exec("set role authenticated");
  await q("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  try { return await fn(); } finally { await db.exec('reset role'); }
}
async function rejection(fn, pattern) {
  await assert.rejects(fn, pattern);
}
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema storage;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth,storage to anon,authenticated,service_role;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid default gen_random_uuid() primary key,bucket_id text,name text,unique(bucket_id,name));
    alter table storage.objects enable row level security;
  `);
  for(const f of ['001_initial_schema.sql','002_api_grants_and_security.sql']) await db.exec(await readFile(resolve(directory,f),'utf8'));
  await q("insert into auth.users(id,email,email_confirmed_at) values($1,'owner@example.test',now())",[owner]);
  await q("insert into public.procedures(name,duration,price) values('Legado',60,10000)");
  await db.exec(await readFile(resolve(directory,'003_customer_booking_reviews_categories.sql'),'utf8'));
  await q("insert into auth.users(id,email,email_confirmed_at) values($1,'a@example.test',now()),($2,'b@example.test',now())",[a,b]);
  await check('existing owner preserved; new customers not staff',async()=>{
    const p=await q("select id,role from profiles order by id");
    assert.deepEqual(p.rows.map(r=>r.role),['owner','customer','customer']);
    await asUser(a,async()=>{
      const r=await q("select public.is_active_member() as active");
      assert.equal(r.rows[0].active,false);
      assert.equal((await q("select id from clients")).rows.length,0);
      await rejection(()=>q("insert into procedure_categories(name) values('Forbidden')"),/row-level security/);
      await rejection(()=>q("select public.book_customer_appointment($1,'A','11999999999','','2027-01-01T09:00',array[1]::bigint[],'',null)",[a]),/permission denied/);
    });
  });
  let procedure, category;
  const photos = ['before','after'].map(stage=>({name:stage+'.jpg',mime:'image/jpeg',storage_path:'procedures/test/'+stage+'.jpg',public_url:'https://example.test/'+stage+'.jpg'}));
  await q("insert into storage.objects(bucket_id,name) values('clinic-media',$1),('clinic-media',$2)",photos.map(x=>x.storage_path));
  await check('category CRUD and atomic procedure registration require two photos',async()=>{
    await asUser(owner,async()=>{
      category=(await q("insert into procedure_categories(name) values('Teste') returning id")).rows[0].id;
      await q("update procedure_categories set name='Teste atualizado' where id=$1",[category]);
      const values={name:'Procedimento de teste',description:'',category_id:category,duration:60,price:10000,promo_price:0,return_days:0,is_featured:false,active:true};
      const save=(data,before,after)=>q("select public.save_categorized_procedure(null,$1::jsonb,$2::jsonb,$3::jsonb) as result",[JSON.stringify(data),before?JSON.stringify(before):null,after?JSON.stringify(after):null]);
      await rejection(()=>save({...values,category_id:null},photos[0],photos[1]),/categoria/);
      await rejection(()=>save(values,photos[0],null),/duas fotos/);
      const r=await save(values,photos[0],photos[1]);procedure=r.rows[0].result.id;
      assert.equal((await q("select stage from procedure_photos where procedure_id=$1 order by position",[procedure])).rows.map(x=>x.stage).join(','),'before,after');
      await rejection(()=>q("delete from procedure_categories where id=$1",[category]),/foreign key/);
      const spare=(await q("insert into procedure_categories(name) values('Temporária') returning id")).rows[0].id;
      await q("delete from procedure_categories where id=$1",[spare]);
      await rejection(()=>q("insert into procedures(name,duration) values('Bypass',60)"),/permission denied/);
    });
    assert.equal((await q("select count(*)::int as n from procedures where name='Procedimento de teste'")).rows[0].n,1);
  });
  const day=new Date(Date.now()+9*86400000).toISOString().slice(0,10);
  await q("update settings set value=jsonb_set(value,'{days}','[0,1,2,3,4,5,6]') where id=1");
  const book=(user,time,replacement=null)=>q("select public.book_customer_appointment($1,'Cliente','11999999999','',$2,array[$3]::bigint[],'',$4) as result",[user,day+'T'+time,procedure,replacement]);
  let id, other;
  await check('only one pending appointment, explicit replacement, conflict preserves old',async()=>{
    id=(await book(a,'09:00')).rows[0].result.appointment_id;
    other=(await book(b,'10:15')).rows[0].result.appointment_id;
    await rejection(()=>book(a,'11:30'),/REPLACE_REQUIRED/);
    await rejection(()=>book(a,'10:15',id),/SLOT_TAKEN/);
    assert.equal((await q("select start_at from appointments where id=$1",[id])).rows[0].start_at,day+'T09:00');
    const replacement=(await book(a,'14:00',id)).rows[0].result;
    assert.equal(replacement.replaced,true);assert.equal(replacement.appointment_id,id);
    assert.equal((await q("select count(*)::int as n from appointments where customer_user_id=$1 and status='agendado'",[a])).rows[0].n,1);
    assert.equal((await q("select start_at from appointments where id=$1",[id])).rows[0].start_at,day+'T14:00');
    const client=(await q("select client_id from appointments where id=$1",[id])).rows[0].client_id;
    await rejection(()=>q("insert into appointments(client_id,customer_user_id,procedure_id,procedure_name,start_at,end_at,duration) values($1,$2,$3,'Duplicate',$4,$5,60)",[client,a,procedure,day+'T15:15',day+'T16:15']),/one_pending_per_customer|duplicate key/);
  });
  const review=(user,appt,token=null)=>q("select public.submit_appointment_review($1,$2,$3,5,'Ótimo atendimento',false,'[]'::jsonb)",[user,appt,token]);
  await check('unique individual review only for completed appointment and owner account',async()=>{
    await rejection(()=>review(a,id),/NO_PENDING_REVIEW/);
    await q("update appointments set status='concluido' where id=$1",[id]);
    const token=(await q("select review_token from appointments where id=$1",[id])).rows[0].review_token;
    assert.ok(token);
    await rejection(()=>review(b,id,token),/NO_PENDING_REVIEW/);
    await rejection(()=>review(b,other),/NO_PENDING_REVIEW/);
    await review(a,id,token);
    await rejection(()=>review(a,id,token),/NO_PENDING_REVIEW/);
    const t=(await q("select procedure_name,approved,customer_user_id from testimonials where appointment_id=$1",[id])).rows[0];
    assert.equal(t.procedure_name,'Procedimento de teste');assert.equal(t.approved,false);assert.equal(t.customer_user_id,a);
  });
  await check('manual legacy appointment requires the individual link; no phone-based claim',async()=>{
    const client=(await q("insert into clients(name,phone) values('Legada','11999999999') returning id")).rows[0].id;
    const row=(await q("insert into appointments(client_id,procedure_id,procedure_name,start_at,end_at,duration,status) values($1,$2,'Manual',$3,$4,30,'concluido') returning id,review_token",[client,procedure,day+'T16:00',day+'T16:30'])).rows[0];
    await rejection(()=>review(a,row.id),/NO_PENDING_REVIEW/);
    await review(a,row.id,row.review_token);
    await rejection(()=>review(b,row.id,row.review_token),/NO_PENDING_REVIEW/);
    assert.equal((await q("select public from storage.buckets where id='clinic-review-media'")).rows[0].public,false);
  });
  console.log('All migration and business-rule regression checks passed.');
} finally { await db.close(); }
