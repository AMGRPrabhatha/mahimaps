begin;
alter function public.record_payment(jsonb,uuid) rename to record_payment_legacy;
revoke execute on function public.record_payment_legacy(jsonb,uuid) from public,anon,authenticated;
create function public.record_payment(p jsonb,idem uuid) returns uuid language plpgsql security definer set search_path='' as $$declare result uuid;stored public.payments;begin
 perform private.require_role(array['owner','finance']::public.admin_role[]);
 result:=public.record_payment_legacy(p,idem);select * into strict stored from public.payments where id=result;
 if stored.booking_id is distinct from(p->>'booking_id')::uuid or stored.amount_minor is distinct from(p->>'amount_minor')::bigint or stored.currency is distinct from p->>'currency' or stored.kind is distinct from p->>'kind' or stored.method is distinct from p->>'method' or stored.reference is distinct from p->>'reference' then raise exception 'Idempotency key already belongs to a different payment';end if;return result;
end $$;
alter function public.record_payout(jsonb,uuid) rename to record_payout_legacy;
revoke execute on function public.record_payout_legacy(jsonb,uuid) from public,anon,authenticated;
create function public.record_payout(p jsonb,idem uuid) returns uuid language plpgsql security definer set search_path='' as $$declare result uuid;stored public.driver_payouts;begin
 perform private.require_role(array['owner','finance']::public.admin_role[]);
 result:=public.record_payout_legacy(p,idem);select * into strict stored from public.driver_payouts where id=result;
 if stored.trip_id is distinct from(p->>'trip_id')::uuid or stored.amount_minor is distinct from(p->>'amount_minor')::bigint or stored.currency is distinct from p->>'currency' or stored.reference is distinct from p->>'reference' then raise exception 'Idempotency key already belongs to a different payout';end if;return result;
end $$;
revoke execute on function public.record_payment(jsonb,uuid),public.record_payout(jsonb,uuid) from public,anon;
grant execute on function public.record_payment(jsonb,uuid),public.record_payout(jsonb,uuid) to authenticated;
commit;
