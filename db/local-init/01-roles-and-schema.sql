-- Local mirror of db/bootstrap/supabase-shared-project.sql.
-- Runs once, as the superuser, when the docker volume is first created.

create role ir_owner   login password 'ir_owner_dev'   connection limit 3;
create role ir_runtime login password 'ir_runtime_dev' connection limit 10;

create schema incident_review authorization ir_owner;
grant usage on schema incident_review to ir_runtime;

alter role ir_owner   set search_path = incident_review;
alter role ir_runtime set search_path = incident_review;
alter role ir_runtime set statement_timeout = '5s';
alter role ir_runtime set idle_in_transaction_session_timeout = '10s';

-- Stand-in for the other app sharing the hosted project. The isolation check
-- (npm run db:check-isolation) must fail to read it as either demo role.
create table public.linqsync_stand_in (id int primary key, secret text not null);
insert into public.linqsync_stand_in values (1, 'not for the demo');
