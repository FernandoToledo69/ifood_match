-- Execute depois de match-demo.sql.
-- Isola convites, matches e recomendações por sessão de demonstração,
-- para que cada avaliador tenha o próprio Lucas e a própria Marina.
-- Remove convites, matches e recomendações fictícios criados antes desta migration.
begin;

create table if not exists public.demo_sessions (
  id uuid primary key,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

delete from public.demo_recommendations;
delete from public.demo_matches;
delete from public.demo_invites;

alter table public.demo_invites
  add column if not exists session_id uuid not null references public.demo_sessions(id) on delete cascade;

alter table public.demo_matches drop constraint if exists demo_matches_invite_id_fkey;
alter table public.demo_matches
  add constraint demo_matches_invite_id_fkey foreign key (invite_id) references public.demo_invites(id) on delete cascade;
alter table public.demo_recommendations drop constraint if exists demo_recommendations_match_id_fkey;
alter table public.demo_recommendations
  add constraint demo_recommendations_match_id_fkey foreign key (match_id) references public.demo_matches(id) on delete cascade;

drop index if exists public.demo_one_pending_pair;
create unique index if not exists demo_one_pending_pair_per_session
  on public.demo_invites(session_id, least(from_user,to_user), greatest(from_user,to_user)) where status='pending';
create index if not exists demo_invites_session on public.demo_invites(session_id);
create index if not exists demo_sessions_last_seen on public.demo_sessions(last_seen_at);

drop function if exists public.demo_match_snapshot();
drop function if exists public.demo_send_invite(text,text);
drop function if exists public.demo_respond_invite(uuid,text,text,jsonb,jsonb);

create or replace function public.demo_touch_session(p_session uuid) returns void
language plpgsql set search_path=public,pg_temp as $$
begin
  if p_session is null then raise exception 'Sessão de demonstração inválida.'; end if;
  delete from public.demo_sessions where last_seen_at < now() - interval '7 days';
  insert into public.demo_sessions(id) values (p_session)
    on conflict (id) do update set last_seen_at = now();
end;
$$;

create or replace function public.demo_match_snapshot(p_session uuid) returns jsonb
language sql stable set search_path=public,pg_temp as $$
with invites as (
  select * from public.demo_invites where session_id = p_session
), matches as (
  select m.* from public.demo_matches m join invites i on i.id = m.invite_id
), recommendations as (
  select r.* from public.demo_recommendations r join matches m on m.id = r.match_id
)
select jsonb_build_object(
  'version',1,
  'users',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'identifier',identifier) order by id),'[]') from public.demo_users),
  'preferences',(select coalesce(jsonb_agg(jsonb_build_object('userId',user_id,'category',category,'rating',rating) order by user_id,category),'[]') from public.demo_preferences),
  'restaurants',(select coalesce(jsonb_agg(details || jsonb_build_object('id',id,'category',category,'rating',rating) order by id),'[]') from public.demo_restaurants),
  'invites',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'from',from_user,'to',to_user,'status',status,'createdAt',created_at,'updatedAt',updated_at) order by created_at,id),'[]') from invites),
  'matches',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'inviteId',invite_id,'compatibility',compatibility,'similarity',similarity,'mutualPreference',mutual_preference,'restaurantQuality',restaurant_quality,'algorithmVersion',algorithm_version,'createdAt',created_at) order by created_at,id),'[]') from matches),
  'recommendations',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'matchId',match_id,'restaurantId',restaurant_id,'score',score,'reason',reason) order by id),'[]') from recommendations)
)
$$;

create or replace function public.demo_send_invite(p_session uuid,p_from text,p_to text) returns uuid
language plpgsql set search_path=public,pg_temp as $$
declare existing public.demo_invites; result uuid;
begin
  if p_from=p_to then raise exception 'Não é possível convidar o próprio perfil.'; end if;
  perform public.demo_touch_session(p_session);
  perform pg_advisory_xact_lock(hashtextextended(p_session::text||'|'||least(p_from,p_to)||'|'||greatest(p_from,p_to),0));
  if (select count(*) from public.demo_invites where session_id=p_session) >= 50 then
    raise exception 'Limite de convites desta demonstração atingido. Reinicie a demonstração.';
  end if;
  select * into existing from public.demo_invites
    where session_id=p_session and status='pending'
      and least(from_user,to_user)=least(p_from,p_to) and greatest(from_user,to_user)=greatest(p_from,p_to);
  if found then
    if existing.from_user<>p_from then raise exception 'Você já recebeu um convite desta pessoa.'; end if;
    return existing.id;
  end if;
  insert into public.demo_invites(session_id,from_user,to_user) values(p_session,p_from,p_to) returning id into result;
  return result;
end;
$$;

create or replace function public.demo_respond_invite(p_session uuid,p_id uuid,p_actor text,p_status text,p_match jsonb,p_recommendations jsonb) returns uuid
language plpgsql set search_path=public,pg_temp as $$
declare invitation public.demo_invites; recommendation jsonb;
begin
  if p_status not in ('accepted','rejected','cancelled') then raise exception 'Resposta inválida.'; end if;
  select * into invitation from public.demo_invites where id=p_id and session_id=p_session for update;
  if not found then raise exception 'Convite não encontrado.'; end if;
  perform public.demo_touch_session(p_session);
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

create or replace function public.demo_reset_session(p_session uuid) returns void
language plpgsql set search_path=public,pg_temp as $$
begin
  if p_session is null then raise exception 'Sessão de demonstração inválida.'; end if;
  delete from public.demo_sessions where id=p_session;
end;
$$;

alter table public.demo_sessions enable row level security;
revoke all on public.demo_sessions from anon,authenticated;
grant all on public.demo_sessions to service_role;

revoke all on function public.demo_touch_session(uuid) from public,anon,authenticated;
revoke all on function public.demo_match_snapshot(uuid) from public,anon,authenticated;
revoke all on function public.demo_send_invite(uuid,text,text) from public,anon,authenticated;
revoke all on function public.demo_respond_invite(uuid,uuid,text,text,jsonb,jsonb) from public,anon,authenticated;
revoke all on function public.demo_reset_session(uuid) from public,anon,authenticated;
grant execute on function public.demo_touch_session(uuid) to service_role;
grant execute on function public.demo_match_snapshot(uuid) to service_role;
grant execute on function public.demo_send_invite(uuid,text,text) to service_role;
grant execute on function public.demo_respond_invite(uuid,uuid,text,text,jsonb,jsonb) to service_role;
grant execute on function public.demo_reset_session(uuid) to service_role;

commit;
