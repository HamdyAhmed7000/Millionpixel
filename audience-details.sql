begin;
create table if not exists private.reading_activity(
 day date not null,path text not null,visitor_hash text not null,
 seconds integer not null default 0 check(seconds>=0),
 last_ping timestamptz not null default now(),active boolean not null default true,
 primary key(day,path,visitor_hash)
);
alter table private.reading_activity enable row level security;
revoke all on private.reading_activity from public,anon,authenticated;

create or replace function private.record_reading_time(p_path text,p_visitor uuid,p_active boolean)
returns void language plpgsql security definer set search_path='' as $$
declare ts timestamptz:=clock_timestamp(); d date:=(ts at time zone 'Africa/Cairo')::date;
 h text:=md5(p_visitor::text||d::text);
begin
 if p_visitor is null or p_path is null or length(p_path)>100 then return; end if;
 if not exists(select 1 from private.page_traffic where day=d and path=p_path and visitor_hash=h) then return; end if;
 insert into private.reading_activity(day,path,visitor_hash,last_ping,active)
 values(d,p_path,h,ts,coalesce(p_active,false))
 on conflict(day,path,visitor_hash) do update set
 seconds=private.reading_activity.seconds+case when private.reading_activity.active
  then greatest(0,least(60,floor(extract(epoch from ts-private.reading_activity.last_ping))::integer)) else 0 end,
 last_ping=ts,active=coalesce(p_active,false);
end; $$;
revoke all on function private.record_reading_time(text,uuid,boolean) from public;
grant execute on function private.record_reading_time(text,uuid,boolean) to anon,authenticated;
create or replace function public.record_reading_time(p_path text,p_visitor uuid,p_active boolean)
returns void language sql security invoker set search_path='' return private.record_reading_time(p_path,p_visitor,p_active);
revoke all on function public.record_reading_time(text,uuid,boolean) from public;
grant execute on function public.record_reading_time(text,uuid,boolean) to anon,authenticated;

create or replace function private.admin_audience_details(p_day date,p_days integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d date:=coalesce(p_day,(now() at time zone 'Africa/Cairo')::date);
 n integer:=case when p_days in(7,28,90) then p_days else 7 end;
 f date; base jsonb; extra jsonb;
begin
 if auth.uid() is null or not coalesce(private.advice_admin(),false) then raise exception 'OWNER_REQUIRED'; end if;
 f:=d-n+1;
 base:=private.admin_audience(d,n);
 with t as(select * from private.page_traffic where day between f and d),
 browsers as(select distinct on(day,visitor_hash) day,visitor_hash,device,member_state
 from t order by day,visitor_hash,last_seen desc),
 breakdown as(
 select 'device' as kind,device as key,day,count(*) as value from browsers group by device,day
 union all select 'member',member_state,day,count(*) from browsers group by member_state,day
 union all select 'language',case when path='/' or path like '/ar/%' then 'ar' when path like '/en/%' then 'en' else 'unknown' end,day,sum(views) from t group by 2,day
 union all select 'source',source,day,sum(views) from t group by source,day
 union all select 'page',path,day,sum(views) from t group by path,day
 ), grouped as(select kind,key,jsonb_agg(jsonb_build_object('day',day,'value',value) order by day) as points,sum(value) as total
 from breakdown group by kind,key),
 current_pages as(select path,count(*) as viewers from private.online_browsers where last_seen>=now()-interval '5 minutes' group by path order by count(*) desc limit 8),
 reading as(select day,sum(seconds) as seconds from private.reading_activity where day between f and d group by day)
 select jsonb_build_object(
 'accounts',(select count(*) from auth.users where not coalesce(is_anonymous,false) and (created_at at time zone 'Africa/Cairo')::date<=d),
 'previous',jsonb_build_object(
  'views',(select coalesce(sum(views),0) from private.page_traffic where day between f-n and f-1),
  'visitors',(select count(distinct (day,visitor_hash)) from private.page_traffic where day between f-n and f-1),
  'registrations',(select count(*) from auth.users where not coalesce(is_anonymous,false) and (created_at at time zone 'Africa/Cairo')::date between f-n and f-1),
  'seconds',(select coalesce(sum(seconds),0) from private.reading_activity where day between f-n and f-1)),
 'reading',(select coalesce(jsonb_agg(to_jsonb(r) order by r.day),'[]') from reading r),
 'reading_pages',(select coalesce(jsonb_agg(to_jsonb(r) order by r.seconds desc),'[]') from
  (select path,sum(seconds) seconds from private.reading_activity where day between f and d group by path order by sum(seconds) desc limit 20) r),
 'live_pages',(select coalesce(jsonb_agg(to_jsonb(r) order by r.viewers desc),'[]') from current_pages r),
 'recent_hours',(select jsonb_agg(to_jsonb(r) order by r.stamp) from
  (select s as stamp,coalesce(h.views,0) as views
   from generate_series(date_trunc('hour',now())-interval '47 hours',date_trunc('hour',now()),interval '1 hour') s
   left join private.traffic_hourly h on h.day=(s at time zone 'Africa/Cairo')::date and h.hour=extract(hour from s at time zone 'Africa/Cairo')::integer) r),
 'breakdowns',(select coalesce(jsonb_agg(to_jsonb(r)),'[]') from grouped r)
 ) into extra;
 return base||extra;
end; $$;
revoke all on function private.admin_audience_details(date,integer) from public,anon;
grant execute on function private.admin_audience_details(date,integer) to authenticated;
create or replace function public.admin_audience_details(p_day date default null,p_days integer default 7)
returns jsonb language sql security invoker set search_path='' return private.admin_audience_details(p_day,p_days);
revoke all on function public.admin_audience_details(date,integer) from public,anon;
grant execute on function public.admin_audience_details(date,integer) to authenticated;
notify pgrst,'reload schema';
commit;
