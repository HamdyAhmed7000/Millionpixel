-- Run after screen-library.sql. Movie numbers identify published story records.
begin;
alter table private.cinema_posts add column if not exists movie_number bigint;
alter table private.cinema_posts add column if not exists pin_slot integer;
create sequence if not exists private.movie_publication_number_seq;
revoke all on sequence private.movie_publication_number_seq from public,anon,authenticated;

-- Preserve the publication chronology of existing stories. Drafts receive a number on first publication.
do $$ declare r record; highest bigint; begin
 select max(movie_number) into highest from private.cinema_posts;
 if highest is null then perform setval('private.movie_publication_number_seq',1,false);
 else perform setval('private.movie_publication_number_seq',highest,true); end if;
 for r in select id from private.cinema_posts where kind='movie' and movie_number is null
   and (published_at is not null or status='published') order by coalesce(published_at,created_at),created_at,id loop
  update private.cinema_posts set movie_number=nextval('private.movie_publication_number_seq') where id=r.id;
 end loop;
end; $$;
create unique index if not exists cinema_movie_number_unique on private.cinema_posts(movie_number) where movie_number is not null;
alter table private.cinema_posts drop constraint if exists cinema_movie_pin_valid;
alter table private.cinema_posts add constraint cinema_movie_pin_valid check(pin_slot is null or (kind='movie' and status='published' and pin_slot between 1 and 3));
create unique index if not exists cinema_movie_pin_slot_unique on private.cinema_posts(lang,pin_slot) where kind='movie' and status='published' and pin_slot is not null;

create or replace function private.movie_editorial_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.movie_number is not null and new.movie_number is distinct from old.movie_number then raise exception 'MOVIE_NUMBER_IMMUTABLE'; end if;
 if new.kind='movie' and new.status='published' and new.movie_number is null then new.movie_number:=nextval('private.movie_publication_number_seq'); end if;
 if new.kind<>'movie' or new.status<>'published' then new.pin_slot:=null; end if;
 return new;
end; $$;
revoke all on function private.movie_editorial_guard() from public,anon,authenticated;
drop trigger if exists movie_editorial_guard on private.cinema_posts;
create trigger movie_editorial_guard before insert or update on private.cinema_posts for each row execute function private.movie_editorial_guard();

create or replace function private.movie_editorial(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
#variable_conflict use_variable
<<ed>>
declare lng text:=coalesce(p_data->>'lang','ar'); q text:=left(coalesce(p_data->>'q',''),80);
 pg integer:=greatest(0,least(10000,coalesce((p_data->>'page')::int,0)));
 target uuid:=nullif(p_data->>'id','')::uuid; ord integer:=nullif(p_data->>'display_order','')::int;
 slot integer:=nullif(p_data->>'pin_slot','')::int; reason text:=trim(p_data->>'reason');
 actor uuid:=auth.uid(); who text; items jsonb; pins jsonb;
begin
 if lng not in ('ar','en') then raise exception 'LANG_INVALID'; end if;
 if p_action='feed' then
  perform private.require_section('movies');
  select coalesce(jsonb_agg(z.item order by z.pin_slot nulls last,z.display_order nulls last,z.published_at desc,z.id),'[]') into items from (
   select p.id,p.pin_slot,p.display_order,p.published_at,private.cinema_public(p)||jsonb_build_object('english_title',p.english_title,'release_year',p.release_year,'featured_slot',p.pin_slot) item
   from private.cinema_posts p where p.kind='movie' and p.status='published' and p.lang=lng
    and (q='' or p.title ilike '%'||q||'%' or p.english_title ilike '%'||q||'%' or p.excerpt ilike '%'||q||'%')
   order by p.pin_slot nulls last,p.display_order nulls last,p.published_at desc,p.id limit 13 offset pg*12
  ) z; return jsonb_build_object('items',items);
 end if;
 if actor is null or not coalesce(private.advice_admin(),false) then raise exception 'OWNER_REQUIRED'; end if;
 if p_action='list' then
  select coalesce(jsonb_agg(to_jsonb(z) order by z.pin_slot,z.id),'[]') into pins from (
   select id,title,english_title,release_year,movie_number,display_order,pin_slot,lang from private.cinema_posts
   where kind='movie' and status='published' and lang=lng and pin_slot is not null order by pin_slot
  ) z;
  select coalesce(jsonb_agg(to_jsonb(z) order by z.display_order nulls last,z.published_at desc,z.id),'[]') into items from (
   select id,title,english_title,release_year,movie_number,display_order,pin_slot,lang,published_at from private.cinema_posts
   where kind='movie' and status='published' and lang=lng and pin_slot is null
    and (q='' or title ilike '%'||q||'%' or english_title ilike '%'||q||'%' or movie_number::text=q)
   order by display_order nulls last,published_at desc,id limit 51 offset pg*50
  ) z; return jsonb_build_object('items',items,'pinned',pins);
 end if;
 if p_action<>'save' then raise exception 'ACTION_INVALID'; end if;
 if reason is null or length(reason) not between 5 and 500 or ord<0 or slot not between 1 and 3 then raise exception 'VALIDATION_REQUIRED'; end if;
 perform pg_advisory_xact_lock(hashtextextended('celltalk_movie_pins_'||lng,0));
 if not exists(select 1 from private.cinema_posts p where p.id=target and p.kind='movie' and p.status='published' and p.lang=lng) then raise exception 'POST_NOT_FOUND'; end if;
 if slot is not null and exists(select 1 from private.cinema_posts p where p.kind='movie' and p.status='published' and p.lang=lng and p.pin_slot=slot and p.id<>target) then raise exception 'PIN_OCCUPIED'; end if;
 update private.cinema_posts set display_order=ord,pin_slot=slot where id=target;
 select coalesce(a.handle,u.email,actor::text) into who from auth.users u left join public.advice_profiles a on a.user_id=u.id where u.id=actor;
 insert into private.editor_events(actor,actor_name,action,kind,target_id,details) values(actor,who,'movie_editorial_save','movie_story',target::text,jsonb_build_object('reason',reason,'display_order',ord,'pin_slot',slot));
 return jsonb_build_object('ok',true);
end; $$;
revoke all on function private.movie_editorial(text,jsonb) from public;
grant execute on function private.movie_editorial(text,jsonb) to anon,authenticated;
create or replace function public.movie_editorial(p_action text,p_data jsonb default '{}') returns jsonb language sql security invoker set search_path='' return private.movie_editorial(p_action,p_data);
revoke all on function public.movie_editorial(text,jsonb) from public;
grant execute on function public.movie_editorial(text,jsonb) to anon,authenticated;
notify pgrst,'reload schema';
commit;
