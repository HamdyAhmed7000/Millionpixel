-- Audience breakdowns start when the updated tracker is deployed.
begin;
alter table private.page_traffic add column if not exists device text not null default 'unknown';
alter table private.page_traffic add column if not exists member_state text not null default 'unknown';
create table if not exists private.traffic_hourly(
 day date not null, hour smallint not null check(hour between 0 and 23), views bigint not null default 0,
 primary key(day,hour)
);
create table if not exists private.traffic_member_days(
 day date not null, member_hash text not null, primary key(day,member_hash)
);
create index if not exists traffic_member_history on private.traffic_member_days(member_hash,day);
alter table private.traffic_hourly enable row level security;
alter table private.traffic_member_days enable row level security;
revoke all on private.traffic_hourly,private.traffic_member_days from public,anon,authenticated;

create or replace function private.record_visit_audience(p_path text,p_visitor uuid,p_source text,p_host text,p_device text)
returns void language plpgsql security definer set search_path='' as $$
declare ts timestamptz:=clock_timestamp(); d date:=(ts at time zone 'Africa/Cairo')::date;
 h smallint:=extract(hour from ts at time zone 'Africa/Cairo'); vh text:=md5(p_visitor::text||d::text);
 before_views integer; after_views integer; member_id uuid:=auth.uid();
begin
 if p_visitor is null or p_path is null or length(p_path)>100 then return; end if;
 perform pg_advisory_xact_lock(hashtextextended(d::text||':'||p_path||':'||vh,0));
 select views into before_views from private.page_traffic where day=d and path=p_path and visitor_hash=vh;
 perform private.record_visit_attributed(p_path,p_visitor,p_source,p_host);
 select views into after_views from private.page_traffic where day=d and path=p_path and visitor_hash=vh;
 if after_views is null or after_views<=coalesce(before_views,0) then return; end if;
 update private.page_traffic set device=case when p_device in('desktop','mobile','tablet') then p_device else 'unknown' end,
 member_state=case when member_id is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then 'guest' else 'member' end
 where day=d and path=p_path and visitor_hash=vh;
 insert into private.traffic_hourly(day,hour,views) values(d,h,1)
 on conflict(day,hour) do update set views=private.traffic_hourly.views+1;
 if member_id is not null and not coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then
  insert into private.traffic_member_days(day,member_hash) values(d,md5(member_id::text)) on conflict do nothing;
 end if;
end; $$;
revoke all on function private.record_visit_audience(text,uuid,text,text,text) from public;
grant execute on function private.record_visit_audience(text,uuid,text,text,text) to anon,authenticated;
create or replace function public.record_visit_audience(p_path text,p_visitor uuid,p_source text,p_host text,p_device text)
returns void language sql security invoker set search_path='' return private.record_visit_audience(p_path,p_visitor,p_source,p_host,p_device);
revoke all on function public.record_visit_audience(text,uuid,text,text,text) from public;
grant execute on function public.record_visit_audience(text,uuid,text,text,text) to anon,authenticated;

create or replace function private.admin_audience(p_day date,p_days integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare d date:=coalesce(p_day,(clock_timestamp() at time zone 'Africa/Cairo')::date);
 first_day date; result jsonb;
begin
 if auth.uid() is null or not coalesce(private.advice_admin(),false) then raise exception 'OWNER_REQUIRED'; end if;
 first_day:=d-case when p_days in(7,28,90) then p_days-1 else 6 end;
 with traffic as (select * from private.page_traffic where day between first_day and d),
 daily as (
  select x::date as day,coalesce(sum(t.views),0) views,count(distinct t.visitor_hash) visitors
  from generate_series(first_day,d,interval '1 day') x left join traffic t on t.day=x::date group by x
 ), browsers as (
  select distinct on(day,visitor_hash) day,visitor_hash,device,member_state from traffic order by day,visitor_hash,last_seen desc
 ), langs as (
  select case when path='/' or path like '/ar/%' then 'ar' when path like '/en/%' then 'en' else 'unknown' end lang,sum(views) views from traffic group by 1
 ), member_period as (
  select member_hash,count(*) active_days from private.traffic_member_days where day between first_day and d group by member_hash
 ), cohorts as (
  select case when exists(select 1 from private.traffic_member_days h where h.member_hash=m.member_hash and h.day<first_day)
    then 'returning' else 'first_seen' end cohort,count(*) members from member_period m group by 1
 )
 select jsonb_build_object(
  'from',first_day,'to',d,
  'online',(select count(*) from private.online_browsers where last_seen>=now()-interval '5 minutes'),
  'daily',(select coalesce(jsonb_agg(to_jsonb(r) order by r.day),'[]') from (
   select a.*, (select count(*) from auth.users u where not coalesce(u.is_anonymous,false) and (u.created_at at time zone 'Africa/Cairo')::date=a.day) registrations from daily a
  ) r),
  'devices',(select coalesce(jsonb_agg(to_jsonb(r) order by r.visitors desc),'[]') from(select device,count(*) visitors from browsers group by device) r),
  'members',(select coalesce(jsonb_agg(to_jsonb(r) order by r.visitors desc),'[]') from(select member_state,count(*) visitors from browsers group by member_state) r),
  'languages',(select coalesce(jsonb_agg(to_jsonb(r) order by r.views desc),'[]') from langs r),
  'sources',(select coalesce(jsonb_agg(to_jsonb(r) order by r.views desc),'[]') from(select source,sum(views) views from traffic group by source) r),
  'pages',(select coalesce(jsonb_agg(to_jsonb(r) order by r.views desc),'[]') from(select path,sum(views) views,count(distinct visitor_hash) browser_days from traffic group by path order by sum(views) desc,path limit 20) r),
  'hours',(select coalesce(jsonb_agg(to_jsonb(r) order by r.hour),'[]') from(select hour,sum(views) views from private.traffic_hourly where day between first_day and d group by hour) r),
  'cohorts',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from cohorts r)
 ) into result; return result;
end; $$;
revoke all on function private.admin_audience(date,integer) from public,anon;
grant execute on function private.admin_audience(date,integer) to authenticated;
create or replace function public.admin_audience(p_day date default null,p_days integer default 7)
returns jsonb language sql security invoker set search_path='' return private.admin_audience(p_day,p_days);
revoke all on function public.admin_audience(date,integer) from public,anon;
grant execute on function public.admin_audience(date,integer) to authenticated;
notify pgrst,'reload schema';
commit;
