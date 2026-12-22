begin;
create table if not exists private.insight_visitors(
 visitor_hash text primary key, first_day date not null, last_day date not null
);
create table if not exists private.insight_days(
 visitor_hash text not null, day date not null, primary key(visitor_hash,day)
);
create table if not exists private.insight_steps(
 session_hash text not null, visitor_hash text not null, step integer not null,
 path text not null, visited_at timestamptz not null default now(),
 primary key(session_hash,step)
);
create index if not exists insight_steps_visitor on private.insight_steps(visitor_hash);
create index if not exists insight_steps_time on private.insight_steps(visited_at);
create table if not exists private.insight_heat(
 day date not null,path text not null,device text not null,x smallint not null,y smallint not null,
 clicks bigint not null default 0,primary key(day,path,device,x,y)
);
create table if not exists private.insight_limits(
 session_hash text not null,day date not null,clicks integer not null default 0,primary key(session_hash,day)
);
create table if not exists private.insight_maintenance(id boolean primary key default true,day date not null);
create table if not exists private.seo_imports(
 id uuid primary key default gen_random_uuid(),created_at timestamptz not null default now(),
 start_day date not null,end_day date not null,dimension text not null,rows jsonb not null
);
alter table private.insight_visitors enable row level security;
alter table private.insight_days enable row level security;
alter table private.insight_steps enable row level security;
alter table private.insight_heat enable row level security;
alter table private.insight_limits enable row level security;
alter table private.insight_maintenance enable row level security;
alter table private.seo_imports enable row level security;
revoke all on private.insight_visitors,private.insight_days,private.insight_steps,private.insight_heat,
 private.insight_limits,private.insight_maintenance,private.seo_imports from public,anon,authenticated;

create or replace function private.record_insight(
 p_action text,p_visitor uuid,p_session uuid,p_daily uuid,p_path text,p_device text,p_x integer,p_y integer
) returns void language plpgsql security definer set search_path='' as $$
declare ts timestamptz:=clock_timestamp(); d date:=(ts at time zone 'Africa/Cairo')::date;
 v text:=md5(p_visitor::text); s text:=md5(p_session::text); next_step integer; cnt integer;
begin
 if p_visitor is null then return; end if;
 if p_action='forget' then
  delete from private.insight_steps where visitor_hash=v;
  delete from private.insight_days where visitor_hash=v;
  delete from private.insight_visitors where visitor_hash=v;
  return;
 end if;
 if p_session is null or p_daily is null or p_path is null or length(p_path)>100 then return; end if;
 if not exists(select 1 from private.page_traffic where day=d and path=p_path and visitor_hash=md5(p_daily::text||d::text)) then return; end if;
 -- Prune old optional analytics once per day, using a non-blocking lock.
 if pg_try_advisory_xact_lock(783451629) then
  if not exists(select 1 from private.insight_maintenance where id and day=d) then
   delete from private.insight_steps where visited_at<ts-interval '180 days';
   delete from private.insight_days where day<d-180;
   delete from private.insight_visitors where last_day<d-180;
   delete from private.insight_heat where day<d-180;
   delete from private.insight_limits where day<d-180;
   insert into private.insight_maintenance(id,day) values(true,d) on conflict(id) do update set day=excluded.day;
  end if;
 end if;
 if p_action='visit' then
  perform pg_advisory_xact_lock(hashtextextended(s,1));
  insert into private.insight_visitors(visitor_hash,first_day,last_day) values(v,d,d)
   on conflict(visitor_hash) do update set last_day=greatest(private.insight_visitors.last_day,excluded.last_day);
  insert into private.insight_days(visitor_hash,day) values(v,d) on conflict do nothing;
  select coalesce(max(step),0)+1 into next_step from private.insight_steps where session_hash=s;
  if next_step<=60 and not exists(select 1 from private.insight_steps where session_hash=s and step=next_step-1 and path=p_path and visited_at>ts-interval '10 seconds') then
   insert into private.insight_steps(session_hash,visitor_hash,step,path,visited_at) values(s,v,next_step,p_path,ts);
  end if;
 elsif p_action='click' and p_x between 0 and 11 and p_y between 0 and 11 and p_device in('desktop','mobile','tablet','unknown') then
  if not exists(select 1 from private.insight_visitors where visitor_hash=v and last_day=d) then return; end if;
  insert into private.insight_limits(session_hash,day,clicks) values(s,d,1)
   on conflict(session_hash,day) do update set clicks=private.insight_limits.clicks+1 returning clicks into cnt;
  if cnt>500 then return; end if;
  insert into private.insight_heat(day,path,device,x,y,clicks) values(d,p_path,p_device,p_x,p_y,1)
   on conflict(day,path,device,x,y) do update set clicks=private.insight_heat.clicks+1;
 end if;
end; $$;
revoke all on function private.record_insight(text,uuid,uuid,uuid,text,text,integer,integer) from public;
grant execute on function private.record_insight(text,uuid,uuid,uuid,text,text,integer,integer) to anon,authenticated;
create or replace function public.record_insight(p_action text,p_visitor uuid,p_session uuid,p_daily uuid,p_path text,p_device text,p_x integer,p_y integer)
returns void language sql security invoker set search_path='' return private.record_insight(p_action,p_visitor,p_session,p_daily,p_path,p_device,p_x,p_y);
revoke all on function public.record_insight(text,uuid,uuid,uuid,text,text,integer,integer) from public;
grant execute on function public.record_insight(text,uuid,uuid,uuid,text,text,integer,integer) to anon,authenticated;

create or replace function private.admin_insights(p_days integer,p_path text,p_device text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d date:=(now() at time zone 'Africa/Cairo')::date; f date; result jsonb;
begin
 if auth.uid() is null or not coalesce(private.advice_admin(),false) then raise exception 'OWNER_REQUIRED'; end if;
 f:=d-(case when p_days in(7,28,90) then p_days else 28 end)+1;
 with eligible as(select visitor_hash,first_day from private.insight_visitors where first_day between f and d),
 retention as(
  select n as offset_days,count(e.visitor_hash) filter(where e.first_day+n<=d) as eligible,
   count(e.visitor_hash) filter(where e.first_day+n<=d and exists(select 1 from private.insight_days a where a.visitor_hash=e.visitor_hash and a.day=e.first_day+n)) as returned
  from (values(1),(7),(30)) offsets(n) left join eligible e on true group by n
 ), recent as(
  select session_hash,max(visited_at) as last_at,jsonb_agg(jsonb_build_object('path',path,'at',visited_at) order by step) as steps
  from private.insight_steps where visited_at>=(f::timestamp at time zone 'Africa/Cairo') group by session_hash order by max(visited_at) desc limit 20
 ), paths as(
  select path,sum(clicks) as clicks from private.insight_heat where day between f and d group by path order by sum(clicks) desc limit 100
 ), cells as(
  select x,y,sum(clicks) as clicks from private.insight_heat where day between f and d and path=p_path
   and (p_device='all' or device=p_device) group by x,y
 )
 select jsonb_build_object('from',f,'to',d,
  'visitors',(select count(*) from eligible),
  'retention',(select jsonb_agg(to_jsonb(r) order by r.offset_days) from retention r),
  'journeys',(select coalesce(jsonb_agg(jsonb_build_object('last_at',last_at,'steps',steps) order by last_at desc),'[]') from recent),
  'paths',(select coalesce(jsonb_agg(to_jsonb(r) order by r.clicks desc),'[]') from paths r),
  'cells',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from cells r)) into result;
 return result;
end; $$;
revoke all on function private.admin_insights(integer,text,text) from public,anon;
grant execute on function private.admin_insights(integer,text,text) to authenticated;
create or replace function public.admin_insights(p_days integer default 28,p_path text default '',p_device text default 'all')
returns jsonb language sql security invoker set search_path='' return private.admin_insights(p_days,p_path,p_device);
revoke all on function public.admin_insights(integer,text,text) from public,anon;
grant execute on function public.admin_insights(integer,text,text) to authenticated;

create or replace function private.admin_seo(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; a jsonb:=p_data->'rows'; sd date; ed date; dim text:=p_data->>'dimension';
begin
 if auth.uid() is null or not coalesce(private.advice_admin(),false) then raise exception 'OWNER_REQUIRED'; end if;
 if p_action='import' then
  sd:=(p_data->>'start')::date; ed:=(p_data->>'end')::date;
  if sd is null or ed is null or sd>ed or ed>(now() at time zone 'UTC')::date or dim not in('pages','queries')
   or jsonb_typeof(a)<>'array' or jsonb_array_length(a) not between 1 and 5000 then raise exception 'INVALID_IMPORT'; end if;
  if exists(select 1 from jsonb_array_elements(a) r where length(coalesce(r->>'key','')) not between 1 and 500
    or coalesce((r->>'clicks')::numeric,-1)<0 or coalesce((r->>'impressions')::numeric,-1)<0
    or coalesce((r->>'position')::numeric,-1)<0
    or (dim='pages' and (r->>'key') !~ '^https://(www[.])?celltalk[.]info(/|$)')) then raise exception 'INVALID_ROWS'; end if;
  insert into private.seo_imports(start_day,end_day,dimension,rows) values(sd,ed,dim,a);
 elsif p_action<>'read' then raise exception 'INVALID_ACTION'; end if;
 with content as(
  select id,title,excerpt,cover,coalesce(body,'')||' '||coalesce(chapters::text,'') as body,lang,case when kind='movie' then 'movie-stories' else 'latest-news' end as route from private.cinema_posts where status='published'
  union all select id,title,excerpt,cover,body,lang,'frequencies' from private.frequency_articles where status='published'
  union all select id,title,excerpt,cover,seasons::text,lang,'series-stories' from private.screen_series where status='published'
 ), flags as(
  select id,title,'/'||lang||'/'||route||'/'||id::text as path,
   (length(trim(title)) between 25 and 70) as title_ok,
   (length(trim(coalesce(excerpt,''))) between 70 and 160) as description_ok,
   (coalesce(cover,'') ~ '^https://') as cover_ok,
   (length(trim(coalesce(body,'')))>=200) as body_ok
  from content
 ), checks as(
  select *,title_ok::integer+description_ok::integer+cover_ok::integer+body_ok::integer as passed from flags
 )
 select jsonb_build_object(
  'audit',(select coalesce(jsonb_agg(to_jsonb(r) order by r.passed,r.title),'[]') from
   (select * from checks order by passed,title limit 500) r),
  'total',(select count(*) from checks),
  'imports',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'start',start_day,'end',end_day,'dimension',dimension,'rows',rows) order by created_at desc),'[]')
   from (select * from private.seo_imports order by created_at desc limit 10) i)
 ) into result;
 return result;
end; $$;
revoke all on function private.admin_seo(text,jsonb) from public,anon;
grant execute on function private.admin_seo(text,jsonb) to authenticated;
create or replace function public.admin_seo(p_action text,p_data jsonb default '{}')
returns jsonb language sql security invoker set search_path='' return private.admin_seo(p_action,p_data);
revoke all on function public.admin_seo(text,jsonb) from public,anon;
grant execute on function public.admin_seo(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
