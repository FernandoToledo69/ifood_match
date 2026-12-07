begin;

create table if not exists public.demo_users (
  id text primary key check (id in ('lucas', 'marina')),
  name text not null,
  identifier text not null unique check (identifier like '%@ifoodmatch.demo')
);
create table if not exists public.demo_preferences (
  user_id text references public.demo_users(id) not null,
  category text not null check (category in ('Italiana','Japonesa','Hambúrguer','Nordestina','Vegetariana')),
  rating integer not null check (rating between 1 and 5),
  primary key (user_id, category)
);
create table if not exists public.demo_restaurants (
  id text primary key, category text not null,
  rating numeric not null check (rating between 0 and 5),
  details jsonb not null
);
create table if not exists public.demo_invites (
  id uuid primary key default gen_random_uuid(),
  from_user text not null references public.demo_users(id),
  to_user text not null references public.demo_users(id),
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create unique index if not exists demo_one_pending_pair
  on public.demo_invites(least(from_user,to_user),greatest(from_user,to_user)) where status='pending';
create table if not exists public.demo_matches (
  id uuid primary key,
  invite_id uuid not null unique references public.demo_invites(id),
  compatibility integer not null check (compatibility between 0 and 100),
  similarity numeric not null check (similarity between 0 and 100),
  mutual_preference numeric not null check (mutual_preference between 0 and 100),
  restaurant_quality numeric not null check (restaurant_quality between 0 and 100),
  algorithm_version text not null check (algorithm_version='preferences-v1'),
  created_at timestamptz not null default now()
);
create table if not exists public.demo_recommendations (
  id uuid primary key,
  match_id uuid not null references public.demo_matches(id),
  restaurant_id text not null references public.demo_restaurants(id),
  score integer not null check (score between 0 and 100),
  reason text not null,
  unique(match_id,restaurant_id)
);

insert into public.demo_users values
  ('lucas','Lucas','lucas@ifoodmatch.demo'),('marina','Marina','marina@ifoodmatch.demo')
on conflict do nothing;
insert into public.demo_preferences values
  ('lucas','Italiana',5),('lucas','Japonesa',5),('lucas','Hambúrguer',4),('lucas','Nordestina',5),('lucas','Vegetariana',2),
  ('marina','Italiana',5),('marina','Japonesa',4),('marina','Hambúrguer',4),('marina','Nordestina',5),('marina','Vegetariana',2)
on conflict (user_id,category) do update set rating=excluded.rating;
insert into public.demo_restaurants values
  ('match-pasta','Italiana',4.9,'{"id":"match-pasta","name":"La Pasta","category":"Italiana","image":"pasta","rating":4.9,"price":82,"distance":"1,3 km","dining":true,"deliveryTime":"30-40 min","deliveryFee":0,"description":"Massas frescas e receitas italianas em uma cantina fictícia para compartilhar."}'),
  ('match-nordestina','Nordestina',4.8,'{"id":"match-nordestina","name":"Casa Nordestina","category":"Nordestina","image":"quintal","rating":4.8,"price":64,"distance":"0,9 km","dining":true,"deliveryTime":"30-45 min","deliveryFee":0,"description":"Baião de dois e hospitalidade à mesa. Restaurante fictício inspirado na cozinha do Nordeste."}'),
  ('match-burger','Hambúrguer',4.7,'{"id":"match-burger","name":"Burger House","category":"Hambúrguer","image":"burger","rating":4.7,"price":56,"distance":"1,7 km","dining":true,"deliveryTime":"25-35 min","deliveryFee":0,"description":"Hambúrgueres artesanais em um ambiente descontraído e fictício."}')
on conflict do nothing;

create or replace function public.demo_match_snapshot() returns jsonb
language sql stable set search_path=public,pg_temp as $$
select jsonb_build_object(
  'version',1,
  'users',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'identifier',identifier) order by id),'[]') from public.demo_users),
  'preferences',(select coalesce(jsonb_agg(jsonb_build_object('userId',user_id,'category',category,'rating',rating) order by user_id,category),'[]') from public.demo_preferences),
  'restaurants',(select coalesce(jsonb_agg(details || jsonb_build_object('id',id,'category',category,'rating',rating) order by id),'[]') from public.demo_restaurants),
  'invites',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'from',from_user,'to',to_user,'status',status,'createdAt',created_at,'updatedAt',updated_at) order by created_at,id),'[]') from public.demo_invites),
  'matches',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'inviteId',invite_id,'compatibility',compatibility,'similarity',similarity,'mutualPreference',mutual_preference,'restaurantQuality',restaurant_quality,'algorithmVersion',algorithm_version,'createdAt',created_at) order by created_at,id),'[]') from public.demo_matches),
  'recommendations',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'matchId',match_id,'restaurantId',restaurant_id,'score',score,'reason',reason) order by id),'[]') from public.demo_recommendations)
)
$$;

create or replace function public.demo_send_invite(p_from text,p_to text) returns uuid
language plpgsql set search_path=public,pg_temp as $$
declare existing public.demo_invites; result uuid;
begin
  if p_from=p_to then raise exception 'Não é possível convidar o próprio perfil.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(p_from,p_to)||'|'||greatest(p_from,p_to),0));
  select * into existing from public.demo_invites
    where status='pending' and least(from_user,to_user)=least(p_from,p_to) and greatest(from_user,to_user)=greatest(p_from,p_to);
  if found then
    if existing.from_user<>p_from then raise exception 'Você já recebeu um convite desta pessoa.'; end if;
    return existing.id;
  end if;
  insert into public.demo_invites(from_user,to_user) values(p_from,p_to) returning id into result;
  return result;
end;
$$;

create or replace function public.demo_respond_invite(p_id uuid,p_actor text,p_status text,p_match jsonb,p_recommendations jsonb) returns uuid
language plpgsql set search_path=public,pg_temp as $$
declare invitation public.demo_invites; recommendation jsonb;
begin
  if p_status not in ('accepted','rejected','cancelled') then raise exception 'Resposta inválida.'; end if;
  select * into invitation from public.demo_invites where id=p_id for update;
  if not found then raise exception 'Convite não encontrado.'; end if;
  if p_actor<>(case when p_status='cancelled' then invitation.from_user else invitation.to_user end) then
    raise exception 'Somente o perfil responsável pode responder a este convite.';
  end if;
  if invitation.status=p_status then return p_id; end if;
  if invitation.status<>'pending' then raise exception 'Este convite já foi respondido ou cancelado.'; end if;
  if p_status='accepted' then
    if p_match is null or (p_match->>'inviteId')::uuid is distinct from p_id then raise exception 'Resultado do match inválido.'; end if;
    insert into public.demo_matches(id,invite_id,compatibility,similarity,mutual_preference,restaurant_quality,algorithm_version,created_at)
    values((p_match->>'id')::uuid,p_id,(p_match->>'compatibility')::integer,(p_match->>'similarity')::numeric,
      (p_match->>'mutualPreference')::numeric,(p_match->>'restaurantQuality')::numeric,p_match->>'algorithmVersion',(p_match->>'createdAt')::timestamptz);
    for recommendation in select value from jsonb_array_elements(p_recommendations) loop
      if (recommendation->>'matchId')::uuid<>(p_match->>'id')::uuid then raise exception 'Referência de recomendação inválida.'; end if;
      insert into public.demo_recommendations(id,match_id,restaurant_id,score,reason)
      values((recommendation->>'id')::uuid,(recommendation->>'matchId')::uuid,recommendation->>'restaurantId',(recommendation->>'score')::integer,recommendation->>'reason');
    end loop;
  end if;
  update public.demo_invites set status=p_status,updated_at=now() where id=p_id;
  return p_id;
end;
$$;

do $$
declare table_name text;
begin
  foreach table_name in array array['demo_users','demo_preferences','demo_restaurants','demo_invites','demo_matches','demo_recommendations'] loop
    execute format('alter table public.%I enable row level security',table_name);
    execute format('revoke all on public.%I from anon,authenticated',table_name);
    execute format('grant all on public.%I to service_role',table_name);
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=table_name) then
      execute format('alter publication supabase_realtime add table public.%I',table_name);
    end if;
  end loop;
end;
$$;
revoke all on function public.demo_match_snapshot() from public,anon,authenticated;
revoke all on function public.demo_send_invite(text,text) from public,anon,authenticated;
revoke all on function public.demo_respond_invite(uuid,text,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.demo_match_snapshot() to service_role;
grant execute on function public.demo_send_invite(text,text) to service_role;
grant execute on function public.demo_respond_invite(uuid,text,text,jsonb,jsonb) to service_role;

commit;
