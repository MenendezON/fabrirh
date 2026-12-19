import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import fs from "node:fs";
const db = new PGlite({ extensions: { pgcrypto } });
try {
  await db.exec(`create role anon;create role authenticated;create schema auth;create schema vault;create table vault.decrypted_secrets(name text,decrypted_secret text);
insert into vault.decrypted_secrets values('hcm_bank_key',repeat('x',32));
create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid')::uuid $$;
create function auth.jwt() returns jsonb language sql as $$ select '{"aal":"aal2"}'::jsonb $$;
create function mfa_ok() returns boolean language sql as $$ select true $$;
create function has_role(_user_id uuid,_role text) returns boolean language sql as $$ select current_setting('test.role')='drh' $$;
create function has_permission(text,text) returns boolean language sql as $$ select true $$;
create function has_permission_on(text,text,uuid) returns boolean language sql as $$ select true $$;
create function get_my_permissions() returns table(resource text,action text,scope text) language sql as $$
 select r,a,'all' from unnest(array['employees','contracts','compensation','assignments','documents','referentials','sensitive_data','dashboards']) r cross join unnest(array['view','edit']) a $$;
create function my_employee_id() returns uuid language sql as $$ select auth.uid() $$;
create function is_confidential_document_type(uuid) returns boolean language sql as $$ select false $$;
create domain employee_status as text;create domain contract_type as text;
create table employees(id uuid primary key default gen_random_uuid(),manager_id uuid,matricule text unique,last_name text,first_names text,gender text,birth_date date,archived_at date);
create table contracts(id uuid default gen_random_uuid(),employee_id uuid,type text,start_date date,end_date date,duration_months int,previous_contract_id uuid,terminated_on date,archived_at date);
create table exits(employee_id uuid,exit_date date,reason_id uuid,archived_at date);
create table assignments(employee_id uuid,start_date date,end_date date,org_unit_id uuid,job_title_id uuid,category_id uuid,status text,archived_at date);
create table org_units(id uuid,type text,name text,archived_at date);
create table categories(id uuid,code text,archived_at date);
create table job_titles(id uuid,name text,archived_at date);
create table sites(id uuid,name text,archived_at date);
create table employee_sites(employee_id uuid,site_id uuid,is_primary boolean);
create table exit_reasons(id uuid,name text,archived_at date);
create table compensation(employee_id uuid,contract_id uuid,effective_date date,net_monthly_salary_fcfa numeric,created_at date,archived_at date);
create table document_types(id uuid, archived_at date);create table documents(id uuid primary key,employee_id uuid,document_type_id uuid,file_name text,storage_path text,archived_at date);
create view v_employee_current as select id employee_id,true is_active from employees;
set test.uid='00000000-0000-4000-8000-000000000001';set test.role='drh';`);
  for (let i = 0; i < 2; i++)
    await db.exec(fs.readFileSync("docs/sql-manuel/18-hcm.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/tests/hcm.sql", "utf8"));
  console.log("OK");
} catch (e) {
  console.log(e.message, e.where, e.detail, e.position, e.internalQuery);
  process.exitCode = 1;
} finally {
  await db.close();
}
