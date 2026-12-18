begin;
create function public.save_redirect(old_path text, new_path text) returns uuid language plpgsql security definer set search_path='' as $$ declare result_id uuid; begin
 perform private.require_role(array['owner','content']::public.admin_role[]);
 perform pg_advisory_xact_lock(720002);
 if old_path !~ '^/[A-Za-z0-9/_-]*$' or new_path !~ '^/[A-Za-z0-9/_-]*$' or old_path like '//%' or new_path like '//%' or old_path=new_path then raise exception 'Use distinct relative page paths'; end if;
 if old_path ~ '^/(api|account|auth|login)(/|$)' or new_path ~ '^/(api|account|auth|login)(/|$)' then raise exception 'Private paths cannot be redirected'; end if;
 if exists(select 1 from public.redirects where source=new_path or destination=old_path) then raise exception 'Redirect chains and loops are not permitted'; end if;
 insert into public.redirects(source,destination) values(old_path,new_path) on conflict(source) do update set destination=excluded.destination returning id into result_id;return result_id;
end $$;
revoke execute on function public.save_redirect(text,text) from public,anon;
grant execute on function public.save_redirect(text,text) to authenticated;
commit;
