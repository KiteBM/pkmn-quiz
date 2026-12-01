-- Pokémon Quiz: database schema for Supabase.
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to re-run: everything uses "if not exists" / "create or replace".

-- ---------------------------------------------------------------------------
-- Profiles: public display name per account (shown on the leaderboard)
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null
    check (char_length(username) between 3 and 20 and username ~ '^[A-Za-z0-9_.-]+$'),
  created_at timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(username));

alter table public.profiles enable row level security;

drop policy if exists "profiles are readable by everyone" on public.profiles;
create policy "profiles are readable by everyone"
  on public.profiles for select
  using (true);

-- Create the profile automatically when someone registers.
-- The username is passed from the app as sign-up metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, new.raw_user_meta_data ->> 'username');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Highscores: one row per user and quiz configuration (same key format as
-- the localStorage highscores: {gen1..gen9|all}:{mode}:{hard|normal}:{exact|fuzzy})
-- ---------------------------------------------------------------------------
create table if not exists public.highscores (
  user_id uuid not null references public.profiles (id) on delete cascade,
  key text not null
    check (key ~ '^(gen[1-9]|all):(casual|timeTrial|training):(hard|normal):(exact|fuzzy)$'),
  outcome text not null
    check (outcome in ('completed', 'timedOut', 'gaveUp', 'finished')),
  time_ms integer check (time_ms >= 0),
  solved_count integer not null check (solved_count >= 0),
  total integer not null check (total > 0),
  achieved_at timestamptz not null default now(),
  primary key (user_id, key),
  check (solved_count <= total),
  check (outcome <> 'completed' or solved_count = total)
);

alter table public.highscores enable row level security;

drop policy if exists "highscores are readable by everyone" on public.highscores;
create policy "highscores are readable by everyone"
  on public.highscores for select
  using (true);

drop policy if exists "users insert their own highscores" on public.highscores;
create policy "users insert their own highscores"
  on public.highscores for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "users update their own highscores" on public.highscores;
create policy "users update their own highscores"
  on public.highscores for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "users delete their own highscores" on public.highscores;
create policy "users delete their own highscores"
  on public.highscores for delete
  to authenticated
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Leaderboard: ranked highscores per key, with usernames.
-- Order: completed runs first (fastest time first), then by solved count.
-- ---------------------------------------------------------------------------
create or replace view public.leaderboard
with (security_invoker = true) as
select
  h.key,
  h.user_id,
  p.username,
  h.outcome,
  h.time_ms,
  h.solved_count,
  h.total,
  h.achieved_at,
  rank() over (
    partition by h.key
    order by (h.outcome = 'completed') desc, h.time_ms asc nulls last, h.solved_count desc
  ) as rank
from public.highscores h
join public.profiles p on p.id = h.user_id;

-- ---------------------------------------------------------------------------
-- Grants (the project has "grant API access to new tables automatically" off,
-- so we state explicitly what the API roles may do).
-- RLS above still decides which rows they may touch.
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.highscores, public.leaderboard to anon, authenticated;
grant insert, update, delete on public.highscores to authenticated;

-- ---------------------------------------------------------------------------
-- Account deletion: lets a logged-in user delete their own account.
-- Deleting the auth user cascades to profiles and then to highscores.
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Never let a highscore get worse: an update only takes effect if the new
-- result is better (same rules as isBetter() in src/utils/highscore.ts).
-- Protects against stale devices/tabs uploading an older, worse result.
-- ---------------------------------------------------------------------------
create or replace function public.keep_better_highscore()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  new_done boolean := (new.outcome = 'completed');
  old_done boolean := (old.outcome = 'completed');
  better boolean;
begin
  if new_done and not old_done then
    better := true;
  elsif old_done and not new_done then
    better := false;
  elsif new_done then
    better := new.time_ms is not null and old.time_ms is not null and new.time_ms < old.time_ms;
  else
    better := new.solved_count > old.solved_count;
  end if;

  if better then
    return new;
  end if;
  return old; -- keep the existing, better row unchanged
end;
$$;

drop trigger if exists highscores_keep_better on public.highscores;
create trigger highscores_keep_better
  before update on public.highscores
  for each row execute function public.keep_better_highscore();
