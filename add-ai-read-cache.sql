-- Remembers the result of an AI contract read for the same person and the exact same file, so re-uploading it costs nothing.
-- Only the extracted fields are kept (the same details that end up on the deal), never the document; rows older than 30 days are removed daily.
-- Safe to re-run. Run in the Supabase SQL editor.
create table if not exists public.ai_read_cache (
  user_id    uuid not null,
  file_hash  text not null,
  version    text not null,           -- model + prompt version; changing either starts fresh
  result     jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, file_hash, version)
);
create index if not exists idx_ai_read_cache_created on public.ai_read_cache (created_at);
alter table public.ai_read_cache enable row level security;
revoke all on table public.ai_read_cache from anon, authenticated;
