-- A7 Movie Studio database setup. Run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  role text not null default 'viewer' check (role in ('admin','viewer')),
  created_at timestamptz not null default now()
);

create table if not exists public.films (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '',
  release_date date,
  video_path text not null,
  poster_path text,
  duration_seconds integer not null check (duration_seconds >= 60),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create or replace function public.is_a7_admin()
returns boolean language sql stable security definer
set search_path = public
as $$ select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin'); $$;

create or replace function public.handle_new_a7_user()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  insert into public.profiles(id, username, role)
  values(new.id, coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1)), 'viewer')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_a7_auth_user_created on auth.users;
create trigger on_a7_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_a7_user();

alter table public.profiles enable row level security;
alter table public.films enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles for select to authenticated
using (id = auth.uid() or public.is_a7_admin());

drop policy if exists "Admins can manage profiles" on public.profiles;
create policy "Admins can manage profiles" on public.profiles for update to authenticated
using (public.is_a7_admin()) with check (public.is_a7_admin());

drop policy if exists "Authenticated users can read films" on public.films;
create policy "Authenticated users can read films" on public.films for select to authenticated using (true);

drop policy if exists "Admins can add films" on public.films;
create policy "Admins can add films" on public.films for insert to authenticated
with check (public.is_a7_admin() and created_by = auth.uid() and duration_seconds >= 60);

drop policy if exists "Admins can update films" on public.films;
create policy "Admins can update films" on public.films for update to authenticated
using (public.is_a7_admin()) with check (public.is_a7_admin());

drop policy if exists "Admins can delete films" on public.films;
create policy "Admins can delete films" on public.films for delete to authenticated
using (public.is_a7_admin());

-- Create a PRIVATE Storage bucket named film-assets in the Supabase dashboard.
-- Then run the policies below.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('film-assets','film-assets',false,2147483648,array['video/mp4','video/webm','video/quicktime','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false;

drop policy if exists "Signed-in users can read film assets" on storage.objects;
create policy "Signed-in users can read film assets" on storage.objects for select to authenticated
using (bucket_id = 'film-assets');

drop policy if exists "Admins can upload film assets" on storage.objects;
create policy "Admins can upload film assets" on storage.objects for insert to authenticated
with check (bucket_id = 'film-assets' and public.is_a7_admin());

drop policy if exists "Admins can update film assets" on storage.objects;
create policy "Admins can update film assets" on storage.objects for update to authenticated
using (bucket_id = 'film-assets' and public.is_a7_admin())
with check (bucket_id = 'film-assets' and public.is_a7_admin());

drop policy if exists "Admins can delete film assets" on storage.objects;
create policy "Admins can delete film assets" on storage.objects for delete to authenticated
using (bucket_id = 'film-assets' and public.is_a7_admin());

-- After creating the first user in Supabase Auth, promote ONLY that user:
-- update public.profiles set role='admin' where username='YOUR_ADMIN_USERNAME';
