-- O mínimo do Supabase para provar as migrações em um banco vazio de teste.
create role anon nologin; create role authenticated nologin; create role service_role nologin;
create schema auth; create schema extensions; create extension pgcrypto schema extensions;
create table auth.users (id uuid primary key, raw_app_meta_data jsonb not null default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth, extensions, public to anon, authenticated, service_role;
create table public.push_queue (user_id uuid not null, id text not null, at timestamptz not null, message jsonb not null, primary key (user_id, id));
