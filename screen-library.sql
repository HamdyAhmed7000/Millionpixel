-- Run after cinema-pages.sql and site-operations.sql.
begin;
alter table private.cinema_posts add column if not exists english_title text not null default '';
alter table private.cinema_posts add column if not exists release_year integer check(release_year between 1888 and 2100);
alter table private.cinema_posts add column if not exists display_order integer check(display_order>=0);
create table if not exists private.screen_series(
 id uuid primary key default gen_random_uuid(),lang text not null check(lang in('ar','en')),
 title text not null check(length(title) between 3 and 180),english_title text not null default '' check(length(english_title)<=180),
 release_year integer check(release_year between 1888 and 2100),excerpt text not null default '' check(length(excerpt)<=500),
 cover text not null default '',cover_credit text not null default '',
 seasons jsonb not null default '[]' check(jsonb_typeof(seasons)='array'),
 status text not null default 'draft' check(status in('draft','published','archived')),display_order integer check(display_order>=0),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),published_at timestamptz,updated_by text not null
);
create index if not exists cinema_movie_order on private.cinema_posts(display_order,release_year,published_at desc) where kind='movie' and status='published';
create index if not exists screen_series_order on private.screen_series(lang,display_order,release_year,published_at desc) where status='published';
alter table private.screen_series enable row level security;
revoke all on private.screen_series from public,anon,authenticated;
alter table private.site_sections drop constraint if exists site_sections_key_check;
alter table private.site_sections add constraint site_sections_key_check check(key in('home','advice','will','dreams','auctions','frequencies','movies','news','series'));
insert into private.site_sections(key) values('series') on conflict do nothing;
create or replace function private.screen_library(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
#variable_conflict use_variable
<<lib>>
declare actor uuid:=auth.uid(); k text:=coalesce(p_data->>'kind','movie'); lng text:=coalesce(p_data->>'lang','ar');
 pg integer:=greatest(0,least(10000,coalesce((p_data->>'page')::int,0))); q text:=left(coalesce(p_data->>'q',''),80);
 target uuid:=nullif(p_data->>'id','')::uuid; y integer:=nullif(p_data->>'release_year','')::int;
 ord integer:=nullif(p_data->>'display_order','')::int; ss jsonb:=coalesce(p_data->'seasons','[]'); result jsonb; who text; reason text:=trim(p_data->>'reason'); saved jsonb; s private.screen_series;
begin
 if k not in('movie','series') or lng not in('ar','en') then raise exception 'INVALID_KIND';end if;
 perform private.require_section(case when k='movie' then 'movies' else 'series' end);
 if p_action='feed' then
  if k='movie' then
   select coalesce(jsonb_agg(z.item order by z.display_order nulls last,z.release_year nulls last,z.published_at desc,z.id),'[]') into result from(
    select p.id,p.display_order,p.release_year,p.published_at,private.cinema_public(p)||jsonb_build_object('english_title',p.english_title,'release_year',p.release_year) item
    from private.cinema_posts p where p.kind='movie' and p.status='published' and p.lang=lng and (q='' or p.title ilike '%'||q||'%' or p.english_title ilike '%'||q||'%' or p.excerpt ilike '%'||q||'%')
    order by p.display_order nulls last,p.release_year nulls last,p.published_at desc,p.id limit 13 offset pg*12) z;
  else
   select coalesce(jsonb_agg(to_jsonb(z)-'seasons'-'updated_by'-'display_order' order by z.display_order nulls last,z.release_year nulls last,z.published_at desc,z.id),'[]') into result from(
    select * from private.screen_series p where p.status='published' and p.lang=lng and (q='' or p.title ilike '%'||q||'%' or p.english_title ilike '%'||q||'%')
    order by p.display_order nulls last,p.release_year nulls last,p.published_at desc,p.id limit 13 offset pg*12) z;
  end if;return jsonb_build_object('items',result);
 end if;
 if p_action='article' and k='movie' then
  select private.cinema_public(p)||jsonb_build_object('english_title',p.english_title,'release_year',p.release_year,'body',p.body,'chapters',p.chapters,'sources',p.sources) into result
  from private.cinema_posts p where p.id=target and p.status='published' and p.kind='movie' and p.lang=lng;
  if not found then raise exception 'POST_NOT_FOUND';end if;return result;
 end if;
 if p_action='article' and k='series' then
  select * into s from private.screen_series where id=target and status='published' and screen_series.lang=lng;
  if not found then raise exception 'POST_NOT_FOUND';end if;return to_jsonb(s)-'updated_by'-'display_order';
 end if;
 if actor is null or not coalesce(private.advice_admin(),false) then raise exception 'OWNER_REQUIRED';end if;
 select coalesce(a.handle,u.email,actor::text) into who from auth.users u left join public.advice_profiles a on a.user_id=u.id where u.id=actor;
 if p_action='order_list' then
  if k='movie' then
   select coalesce(jsonb_agg(to_jsonb(z) order by z.display_order nulls last,z.release_year nulls last,z.title,z.id),'[]') into result from(
    select id,title,english_title,release_year,display_order,lang,status from private.cinema_posts where kind='movie' and (q='' or title ilike '%'||q||'%' or english_title ilike '%'||q||'%') order by display_order nulls last,release_year nulls last,title,id limit 51 offset pg*50) z;
  else
   select coalesce(jsonb_agg(to_jsonb(z) order by z.display_order nulls last,z.release_year nulls last,z.title,z.id),'[]') into result from(
    select id,title,english_title,release_year,display_order,lang,status from private.screen_series where q='' or title ilike '%'||q||'%' or english_title ilike '%'||q||'%' order by display_order nulls last,release_year nulls last,title,id limit 51 offset pg*50) z;
  end if;return jsonb_build_object('items',result);
 end if;
 if p_action='admin_list' and k='series' then
  select coalesce(jsonb_agg(to_jsonb(z) order by z.updated_at desc,z.id),'[]') into result from(
   select * from private.screen_series where (q='' or title ilike '%'||q||'%' or english_title ilike '%'||q||'%') and (coalesce(p_data->>'status','')='' or status=p_data->>'status') order by updated_at desc,id limit 21 offset pg*20)z;
  return jsonb_build_object('items',result);
 end if;
 if reason is null or length(reason) not between 5 and 500 then raise exception 'REASON_REQUIRED';end if;
 if y is not null and y not between 1888 and 2100 or ord is not null and ord<0 then raise exception 'METADATA_INVALID';end if;
 if p_action='order_save' then
  if k='movie' then update private.cinema_posts set display_order=ord where id=target and kind='movie';
  else update private.screen_series set display_order=ord where id=target;end if;
  if not found then raise exception 'POST_NOT_FOUND';end if;
 elsif p_action='save' and k='movie' then
  saved:=private.cinema_api('save',p_data||jsonb_build_object('kind','movie'));
  target:=(saved->>'id')::uuid;
  update private.cinema_posts set english_title=left(trim(coalesce(p_data->>'english_title','')),180),release_year=y where id=target;
  return saved;
 elsif p_action='save' and k='series' then
  if jsonb_typeof(ss)<>'array' or jsonb_array_length(ss)>100 or length(ss::text)>1000000 then raise exception 'SEASONS_INVALID';end if;
  if exists(select 1 from jsonb_array_elements(ss) a where jsonb_typeof(a)<>'object' or length(trim(coalesce(a->>'title',''))) not between 1 and 100 or jsonb_typeof(a->'episodes') is distinct from 'array') then raise exception 'SEASONS_INVALID';end if;
  if exists(select 1 from jsonb_array_elements(ss) a cross join lateral jsonb_array_elements(a->'episodes') e where jsonb_typeof(e)<>'object' or length(trim(coalesce(e->>'title',''))) not between 1 and 100 or length(coalesce(e->>'body',''))>12000) then raise exception 'EPISODES_INVALID';end if;
  if coalesce(p_data->>'status','') not in('draft','published') or length(trim(coalesce(p_data->>'title',''))) not between 3 and 180 or length(coalesce(p_data->>'excerpt',''))>500 then raise exception 'VALIDATION_REQUIRED';end if;
  if coalesce(p_data->>'cover','')<>'' and p_data->>'cover' !~ '^https://[^[:space:]]+$' then raise exception 'COVER_INVALID';end if;
  if p_data->>'status'='published' and (length(trim(coalesce(p_data->>'excerpt','')))<10 or coalesce(p_data->>'cover','')='' or jsonb_array_length(ss)=0 or exists(select 1 from jsonb_array_elements(ss) a where jsonb_array_length(a->'episodes')=0) or exists(select 1 from jsonb_array_elements(ss) a cross join lateral jsonb_array_elements(a->'episodes') e where length(trim(coalesce(e->>'body','')))<20)) then raise exception 'PUBLISH_DETAILS_REQUIRED';end if;
  if target is null then insert into private.screen_series(lang,title,updated_by) values(lng,trim(p_data->>'title'),who) returning id into target;end if;
  update private.screen_series set lang=lng,title=trim(p_data->>'title'),english_title=left(trim(coalesce(p_data->>'english_title','')),180),release_year=y,excerpt=trim(coalesce(p_data->>'excerpt','')),cover=coalesce(p_data->>'cover',''),cover_credit=left(coalesce(p_data->>'cover_credit',''),300),seasons=ss,status=p_data->>'status',updated_by=who,updated_at=now(),published_at=case when p_data->>'status'='published' then coalesce(published_at,now()) else published_at end where id=target;
  if not found then raise exception 'POST_NOT_FOUND';end if;
 elsif p_action in('archive','restore') and k='series' then
  update private.screen_series set status=case when p_action='archive' then 'archived' else 'draft' end,updated_by=who,updated_at=now() where id=target;
  if not found then raise exception 'POST_NOT_FOUND';end if;
 else raise exception 'ACTION_INVALID';end if;
 insert into private.editor_events(actor,actor_name,action,kind,target_id,details) values(actor,who,p_action,case when k='movie' then 'movie_story' else 'series_story' end,target::text,jsonb_build_object('reason',reason,'display_order',ord));
 return jsonb_build_object('ok',true,'id',target);
end;$$;
revoke all on function private.screen_library(text,jsonb) from public;
grant execute on function private.screen_library(text,jsonb) to anon,authenticated;
create or replace function public.screen_library(p_action text,p_data jsonb default '{}') returns jsonb language sql security invoker set search_path='' return private.screen_library(p_action,p_data);
revoke all on function public.screen_library(text,jsonb) from public;
grant execute on function public.screen_library(text,jsonb) to anon,authenticated;
-- Track the new section and its story pages alongside existing traffic.
create or replace function private.record_page_visit(p_path text,p_visitor uuid) returns void language plpgsql security definer set search_path='' as $$
declare today date:=(clock_timestamp() at time zone 'Africa/Cairo')::date;section text;begin
 if p_visitor is null or p_path is null or length(p_path)>100 then return;end if;
 if p_path<>'/' and p_path !~ '^/(ar|en)/(advice|comedy-will|dreams|auctions|frequencies|movie-stories|series-stories|latest-news)/?$' then
  if p_path !~ '^/(ar|en)/(frequencies|movie-stories|series-stories|latest-news)/[0-9a-f-]{36}$' then return;end if;
  section:=split_part(p_path,'/',3);
  if section='frequencies' then
   if not exists(select 1 from private.frequency_articles where id::text=split_part(p_path,'/',4) and status='published') then return;end if;
  elsif section='series-stories' then
   if not exists(select 1 from private.screen_series where id::text=split_part(p_path,'/',4) and status='published') then return;end if;
  elsif not exists(select 1 from private.cinema_posts where id::text=split_part(p_path,'/',4) and status='published' and kind=case when section='movie-stories' then 'movie' else 'news' end) then return;end if;
 end if;
 insert into private.page_traffic(day,path,visitor_hash) values(today,p_path,md5(p_visitor::text||today::text)) on conflict(day,path,visitor_hash) do update set views=page_traffic.views+1,last_seen=now() where page_traffic.last_seen<now()-interval '10 seconds';
end;$$;
create or replace function private.browser_heartbeat(p_path text,p_visitor uuid) returns void language plpgsql security definer set search_path='' as $$begin
 if p_visitor is null or p_path is null or length(p_path)>100 or p_path ~ '/admin' then return;end if;
 if p_path<>'/' and p_path !~ '^/(ar|en)/(advice|dreams|auctions|comedy-will|frequencies|movie-stories|series-stories|latest-news)(/[0-9a-f-]{36})?/?$' then return;end if;
 insert into private.online_browsers(visitor_hash,path) values(md5(p_visitor::text||(clock_timestamp() at time zone 'Africa/Cairo')::date::text),p_path) on conflict(visitor_hash) do update set last_seen=now(),path=excluded.path;
end;$$;

notify pgrst,'reload schema';
commit;
