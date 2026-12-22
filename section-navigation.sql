begin;
alter table private.site_sections add column if not exists sort_order integer;
alter table private.operations_config add column if not exists default_section text not null default 'home';
update private.site_sections set sort_order=coalesce(array_position(array['home','advice','will','dreams','auctions','frequencies','movies','series','news'],key),100)
 where sort_order is null;
alter table private.site_sections alter column sort_order set default 100;
alter table private.site_sections alter column sort_order set not null;
update private.operations_config c set default_section=coalesce(
 (select key from private.site_sections where key=c.default_section and visible),
 (select key from private.site_sections where visible order by (key='movies') desc,sort_order,key limit 1)
) where exists(select 1 from private.site_sections where visible);

create or replace function private.site_operations(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
<<ops>>
declare
 who text; section_key text:=p_data->>'key'; why text:=trim(p_data->>'reason');
 ordered jsonb:=p_data->'order'; chosen text:=p_data->>'default_section';
 previous_default text; next_default text; total integer;
begin
 if p_action='sections' then return (select jsonb_object_agg(key,visible) from private.site_sections); end if;
 if p_action='navigation' then
  return jsonb_build_object(
   'sections',(select jsonb_object_agg(key,visible) from private.site_sections),
   'order',(select coalesce(jsonb_agg(key order by sort_order,key),'[]'::jsonb) from private.site_sections where visible),
   'default_section',(select default_section from private.operations_config where id));
 end if;
 if auth.uid() is null or not coalesce(private.advice_admin(),false) then raise exception 'OWNER_REQUIRED'; end if;
 if p_action='health' then return jsonb_build_object('database','reachable','checked_at',clock_timestamp(),'monitor_status',(select monitor_status from private.operations_config where id)); end if;
 if p_action='settings' then
  return jsonb_build_object('sections',(select jsonb_agg(to_jsonb(s) order by sort_order,key) from private.site_sections s),
   'default_section',(select default_section from private.operations_config where id),
   'alert_email',(select alert_email from private.operations_config where id),
   'monitor_status',(select monitor_status from private.operations_config where id),
   'monitor_provider',(select monitor_provider from private.operations_config where id));
 end if;
 if p_action not in ('set_section','set_navigation') then raise exception 'ACTION_INVALID'; end if;
 if why is null or length(why) not between 5 and 500 then raise exception 'VALIDATION_REQUIRED'; end if;
 select default_section into previous_default from private.operations_config where id for update;
 select coalesce(a.handle,u.email,auth.uid()::text) into who from auth.users u left join public.advice_profiles a on a.user_id=u.id where u.id=auth.uid();
 if p_action='set_section' then
  if jsonb_typeof(p_data->'visible') is distinct from 'boolean' then raise exception 'VALIDATION_REQUIRED'; end if;
  if not exists(select 1 from private.site_sections where key=section_key) then raise exception 'SECTION_INVALID'; end if;
  if not (p_data->>'visible')::boolean and not exists(select 1 from private.site_sections where visible and key<>section_key) then raise exception 'LAST_VISIBLE_SECTION'; end if;
  update private.site_sections set visible=(p_data->>'visible')::boolean,updated_at=now(),updated_by=auth.uid(),reason=why where key=section_key;
  if not exists(select 1 from private.site_sections where key=previous_default and visible) then
   update private.operations_config set default_section=(select key from private.site_sections where visible order by sort_order,key limit 1) where id;
  end if;
  insert into private.editor_events(actor,actor_name,action,kind,target_id,details)
   values(auth.uid(),who,case when (p_data->>'visible')::boolean then 'section_restored' else 'section_hidden' end,'site_section',section_key,
    jsonb_build_object('reason',why,'visible',p_data->'visible'));
 else
  if jsonb_typeof(ordered) is distinct from 'array' then raise exception 'ORDER_INVALID'; end if;
  select count(*) into total from private.site_sections;
  if jsonb_array_length(ordered)<>total or
   (select count(distinct value) from jsonb_array_elements_text(ordered))<>total or
   exists(select 1 from jsonb_array_elements_text(ordered) x(value) where not exists(select 1 from private.site_sections s where s.key=x.value))
   then raise exception 'ORDER_INVALID'; end if;
  if not exists(select 1 from private.site_sections where key=chosen and visible) then raise exception 'DEFAULT_HIDDEN'; end if;
  update private.site_sections s set sort_order=x.ordinality::integer from jsonb_array_elements_text(ordered) with ordinality x(value,ordinality) where s.key=x.value;
  update private.operations_config set default_section=chosen where id;
  insert into private.editor_events(actor,actor_name,action,kind,target_id,details)
   values(auth.uid(),who,'navigation_updated','site_section','navigation',jsonb_build_object('reason',why,'order',ordered,'default_section',chosen));
 end if;
 return jsonb_build_object('ok',true);
end;
$$;
revoke all on function private.site_operations(text,jsonb) from public;
grant execute on function private.site_operations(text,jsonb) to anon,authenticated;
notify pgrst,'reload schema';
commit;
