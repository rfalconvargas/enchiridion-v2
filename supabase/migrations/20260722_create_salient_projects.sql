create table if not exists public.salient_projects (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  project jsonb not null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.salient_projects enable row level security;
grant select, insert, update, delete on table public.salient_projects to authenticated;

create policy "Users can read their own Salient projects"
on public.salient_projects for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can create their own Salient projects"
on public.salient_projects for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can update their own Salient projects"
on public.salient_projects for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users can delete their own Salient projects"
on public.salient_projects for delete to authenticated
using ((select auth.uid()) = user_id);
