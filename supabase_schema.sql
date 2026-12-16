-- ClSend Supabase Schema (PostgreSQL + Realtime + RLS)
-- Chạy file này trong Supabase Dashboard -> SQL Editor

create table if not exists public.clsend_documents (
  path text primary key,
  collection_path text not null,
  doc_id text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_clsend_documents_collection_path
  on public.clsend_documents (collection_path);

create index if not exists idx_clsend_documents_data_gin
  on public.clsend_documents using gin (data);

create or replace function public.set_clsend_documents_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_clsend_documents_updated_at on public.clsend_documents;
create trigger trg_clsend_documents_updated_at
  before update on public.clsend_documents
  for each row
  execute function public.set_clsend_documents_updated_at();

alter table public.clsend_documents enable row level security;

drop policy if exists "clsend_documents_read_all" on public.clsend_documents;
create policy "clsend_documents_read_all"
  on public.clsend_documents
  for select
  to anon, authenticated
  using (true);

drop policy if exists "clsend_documents_insert_all" on public.clsend_documents;
create policy "clsend_documents_insert_all"
  on public.clsend_documents
  for insert
  to anon, authenticated
  with check (true);

drop policy if exists "clsend_documents_update_all" on public.clsend_documents;
create policy "clsend_documents_update_all"
  on public.clsend_documents
  for update
  to anon, authenticated
  using (true)
  with check (true);

drop policy if exists "clsend_documents_delete_all" on public.clsend_documents;
create policy "clsend_documents_delete_all"
  on public.clsend_documents
  for delete
  to anon, authenticated
  using (true);

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'clsend_documents'
  ) then
    alter publication supabase_realtime add table public.clsend_documents;
  end if;
end;
$$;
