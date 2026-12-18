-- Dedicated, consent-based traveller feedback. Do not seed this table.
begin;

-- PostgreSQL 15/16 do not provide pg_c_utf8. Prefer a deterministic Unicode
-- classifier when ICU exists, with a platform-independent C fallback otherwise.
do $feedback_locale$
begin
    if exists (
        select 1 from pg_catalog.pg_collation c
        join pg_catalog.pg_namespace n on n.oid=c.collnamespace
        where n.nspname='pg_catalog' and c.collname='und-x-icu'
          and c.collprovider='i' and c.collisdeterministic and c.collencoding=-1
    ) then
        execute 'create collation private.feedback_unicode from pg_catalog."und-x-icu"';
    else
        execute 'create collation private.feedback_unicode from pg_catalog."C"';
    end if;
end;
$feedback_locale$;

create table private.customer_feedback (
    id uuid primary key default gen_random_uuid(),
    customer_id uuid not null unique references public.profiles(id) on delete cascade,
    public_name text not null check (char_length(public_name) between 2 and 40),
    comment text not null check (char_length(comment) between 20 and 700),
    rating smallint not null check (rating between 1 and 5),
    status text not null default 'pending'
        check (status in ('pending','approved','rejected','unpublished','withdrawn')),
    consented_at timestamptz not null,
    revision integer not null default 1 check (revision >= 1),
    submitted_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    published_at timestamptz,
    check ((status = 'approved') = (published_at is not null))
);
alter table private.customer_feedback enable row level security;
revoke all on private.customer_feedback from public, anon, authenticated, service_role;

create index feedback_moderation_queue on private.customer_feedback(status, updated_at desc, id desc);
create index feedback_approved_order on private.customer_feedback(published_at desc, id desc)
    where status = 'approved';

create function private.feedback_trim(value text) returns text
language sql immutable set search_path='' as $$
    -- Match ECMAScript trim (used by the customer UI), including unbroken spaces.
    select btrim(value, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF');
$$;

-- Unicode Decimal_Number (Nd) ranges. Explicit to prevent the C fallback
-- from accepting numeric Unicode lookalikes or missing common non-ASCII phone digits.
create function private.feedback_decimal_pattern() returns text
language sql immutable set search_path='' as $$
    select '[0-9٠-٩۰-۹߀-߉०-९০-৯੦-੯૦-૯୦-୯௦-௯౦-౯೦-೯൦-൯෦-෯๐-๙໐-໙༠-༩၀-၉႐-႙០-៩᠐-᠙᥆-᥏᧐-᧙᪀-᪉᪐-᪙᭐-᭙᮰-᮹᱀-᱉᱐-᱙꘠-꘩꣐-꣙꤀-꤉꧐-꧙꧰-꧹꩐-꩙꯰-꯹０-９𐒠-𐒩𐴰-𐴹𐵀-𐵉𑁦-𑁯𑃰-𑃹𑄶-𑄿𑇐-𑇙𑋰-𑋹𑑐-𑑙𑓐-𑓙𑙐-𑙙𑛀-𑛉𑛐-𑛣𑜰-𑜹𑣠-𑣩𑥐-𑥙𑯰-𑯹𑱐-𑱙𑵐-𑵙𑶠-𑶩𑷠-𑷩𑽐-𑽙𖄰-𖄹𖩠-𖩩𖫀-𖫉𖭐-𖭙𖵰-𖵹𜳰-𜳹𝟎-𝟿𞅀-𞅉𞋰-𞋹𞓰-𞓹𞗱-𞗺𞥐-𞥙🯰-🯹]'::text;
$$;

-- ICU, when available, includes other scripts through alpha; the explicit
-- letter and combining ranges guarantee Latin, Tamil and Sinhala even without ICU.
create function private.feedback_label_eligible(value text) returns boolean
language sql immutable set search_path='' as $$
    select char_length(value) between 2 and 40
       and (value collate private.feedback_unicode) ~ '^[[:alpha:]À-ÖØ-öø-ɏḀ-ỿஃஅ-ஊஎ-ஐஒ-கஙசஜஞடணதந-பம-ஹௐඅ-ඖක-නඳ-රලව-ෆ̀-ͯ᪰-᫝᫠-᫫᷀-᷿ஂா-ூெ-ைொ-்ௗඁ-ඃ්ා-ුූෘ-ෟෲෳ .’''-]+$'
       and (value collate private.feedback_unicode) ~ '[[:alpha:]À-ÖØ-öø-ɏḀ-ỿஃஅ-ஊஎ-ஐஒ-கஙசஜஞடணதந-பம-ஹௐඅ-ඖක-නඳ-රලව-ෆ]'
       and (value collate pg_catalog."C") !~ private.feedback_decimal_pattern();
$$;

create function private.feedback_profile_ready(profile public.profiles) returns boolean
language sql immutable set search_path='' as $$
    select coalesce(length(private.feedback_trim((profile).full_name)) > 0, false)
        and (nullif(private.feedback_trim((profile).email),'') is not null
          or nullif(private.feedback_trim((profile).phone),'') is not null)
        and (profile).deletion_requested_at is null;
$$;

create function private.feedback_audit(feedback_uuid uuid, event text) returns void
language sql security definer set search_path='' as $$
    insert into public.audit_logs(actor_id, action, table_name, record_id)
    values (auth.uid(), event, 'customer_feedback', feedback_uuid::text);
$$;

create function public.customer_feedback_snapshot() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
    owner_id uuid := auth.uid();
    is_ready boolean := false;
    is_deletion_pending boolean := false;
    feedback jsonb;
begin
    if owner_id is null then
        raise exception 'Please sign in to continue.' using errcode='42501';
    end if;
    select private.feedback_profile_ready(p), p.deletion_requested_at is not null
      into is_ready, is_deletion_pending from public.profiles p where p.id=owner_id;
    select jsonb_build_object(
        'public_name', f.public_name, 'comment', f.comment, 'rating', f.rating,
        'status', f.status, 'revision', f.revision, 'submitted_at', f.submitted_at,
        'updated_at', f.updated_at, 'published_at', f.published_at
    ) into feedback from private.customer_feedback f where f.customer_id=owner_id;
    return jsonb_build_object('ready', coalesce(is_ready,false),
        'deletion_pending', coalesce(is_deletion_pending,false), 'feedback', feedback);
end;
$$;

create function public.submit_customer_feedback(p jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
    owner_id uuid := auth.uid();
    profile public.profiles%rowtype;
    display_label text;
    review_text text;
    stars smallint;
    prior private.customer_feedback%rowtype;
    record_uuid uuid;
    event_time timestamptz;
begin
    if owner_id is null then
        raise exception 'Please sign in to continue.' using errcode='42501';
    end if;
    -- Serialize submissions and keep the same lock order as profile deletion.
    select * into profile from public.profiles where id=owner_id for update;
    if not found or not private.feedback_profile_ready(profile) then
        raise exception 'Complete your profile before sending feedback. Feedback is unavailable while deletion is pending.';
    end if;
    if jsonb_typeof(p) is distinct from 'object'
       or (p - array['public_name','comment','rating','consent']) is distinct from '{}'::jsonb then
        raise exception 'Check the feedback fields and try again.';
    end if;
    if p->'consent' is distinct from 'true'::jsonb then
        raise exception 'Confirm that your rating, feedback and display name may be published.';
    end if;
    if jsonb_typeof(p->'public_name') is distinct from 'string' then
        raise exception 'Enter a short public display name.';
    end if;
    display_label := private.feedback_trim(p->>'public_name');
    if not private.feedback_label_eligible(display_label) then
        raise exception 'Use 2–40 characters: letters, spaces, periods, apostrophes or hyphens. Do not include contact details.';
    end if;
    if jsonb_typeof(p->'comment') is distinct from 'string' then
        raise exception 'Enter 20–700 characters of feedback.';
    end if;
    review_text := private.feedback_trim(p->>'comment');
    if char_length(review_text) not between 20 and 700 then
        raise exception 'Enter 20–700 characters of feedback.';
    end if;
    if (review_text collate private.feedback_unicode) ~*
       ('([@<>]|[[:alpha:]][[:alnum:]+.-]*://|www[.]|[[:alnum:]][[:alnum:].-]*[.](com|net|org|lk|io|co|me|app|info)([^[:alpha:]]|$)|'
          || private.feedback_decimal_pattern()
          || '([[:space:]()+.-]*' || private.feedback_decimal_pattern() || '){6,})') then
        raise exception 'Remove contact details, links and markup from your feedback.';
    end if;
    if jsonb_typeof(p->'rating') is distinct from 'number'
       or p->'rating' not in ('1'::jsonb,'2'::jsonb,'3'::jsonb,'4'::jsonb,'5'::jsonb) then
        raise exception 'Choose a whole-star rating from 1 to 5.';
    end if;
    stars := (p->>'rating')::numeric::smallint;
    select * into prior from private.customer_feedback where customer_id=owner_id for update;
    event_time := clock_timestamp();
    if found then
        if prior.status in ('pending','approved') then
            raise exception 'An active review already exists. Withdraw it before sending another.';
        end if;
        update private.customer_feedback set public_name=display_label, comment=review_text, rating=stars,
            status='pending', consented_at=event_time, revision=prior.revision+1,
            submitted_at=event_time, updated_at=event_time, published_at=null
         where id=prior.id returning id into record_uuid;
    else
        insert into private.customer_feedback(customer_id,public_name,comment,rating,consented_at,submitted_at,updated_at)
        values(owner_id,display_label,review_text,stars,event_time,event_time,event_time) returning id into record_uuid;
    end if;
    perform private.feedback_audit(record_uuid,'submit_feedback');
end;
$$;

create function public.withdraw_customer_feedback(expected_revision integer) returns void
language plpgsql security definer set search_path='' as $$
declare
    owner_id uuid := auth.uid();
    record_uuid uuid;
begin
    if owner_id is null then
        raise exception 'Please sign in to continue.' using errcode='42501';
    end if;
    update private.customer_feedback set status='withdrawn', updated_at=clock_timestamp(), published_at=null
     where customer_id=owner_id and revision=expected_revision and status in ('pending','approved')
     returning id into record_uuid;
    if not found then
        raise exception 'Feedback changed or is already unavailable. Refresh and try again.';
    end if;
    perform private.feedback_audit(record_uuid,'withdraw_feedback');
end;
$$;

create function public.moderate_customer_feedback(feedback_uuid uuid, expected_revision integer, decision text)
returns void language plpgsql security definer set search_path='' as $$
declare
    new_status text;
    required_status text;
    owner_id uuid;
    record_uuid uuid;
    event_time timestamptz;
begin
    perform private.require_role(array['owner','content']::public.admin_role[]);
    case decision
        when 'approve' then new_status := 'approved'; required_status := 'pending';
        when 'reject' then new_status := 'rejected'; required_status := 'pending';
        when 'unpublish' then new_status := 'unpublished'; required_status := 'approved';
        else raise exception 'Choose a valid feedback decision.';
    end case;
    select f.customer_id into owner_id from private.customer_feedback f where f.id=feedback_uuid;
    -- Match submit/deletion lock order. A deletion request cannot leave feedback public.
    perform 1 from public.profiles where id=owner_id and deletion_requested_at is null for update;
    if not found then
        raise exception 'Feedback changed or is already unavailable. Refresh and try again.';
    end if;
    event_time := clock_timestamp();
    update private.customer_feedback set status=new_status, updated_at=event_time,
        published_at=case when new_status='approved' then event_time else null end
     where id=feedback_uuid and revision=expected_revision and status=required_status returning id into record_uuid;
    if not found then
        raise exception 'Feedback changed or is already unavailable. Refresh and try again.';
    end if;
    perform private.feedback_audit(record_uuid,decision||'_feedback');
end;
$$;

create function public.admin_customer_feedback(status_filter text default 'pending', page_number integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
    perform private.require_role(array['owner','content']::public.admin_role[]);
    if status_filter is null or status_filter not in ('all','pending','approved','rejected','unpublished','withdrawn')
       or page_number is null or page_number < 1 then
        raise exception 'Choose a valid feedback filter and page.';
    end if;
    with eligible as (
        select f.id, f.public_name, f.comment, f.rating, f.status, f.revision,
               f.submitted_at, f.updated_at, f.published_at
          from private.customer_feedback f
         where status_filter='all' or f.status=status_filter
    ), visible as (
        select * from eligible order by updated_at desc, id desc
         limit 20 offset ((page_number::bigint - 1) * 20)
    )
    select jsonb_build_object(
        'rows', coalesce((select jsonb_agg(to_jsonb(v) order by v.updated_at desc,v.id desc) from visible v),'[]'::jsonb),
        'count', (select count(*) from eligible)
    ) into result;
    return result;
end;
$$;

create function public.published_customer_feedback(page_number integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
    if page_number is null or page_number < 1 then
        raise exception 'Choose a valid feedback page.';
    end if;
    with eligible as (
        select f.id, f.public_name, f.comment, f.rating, f.published_at
          from private.customer_feedback f join public.profiles p on p.id=f.customer_id
         where f.status='approved' and f.consented_at is not null and p.deletion_requested_at is null
    ), visible as (
        select * from eligible order by published_at desc, id desc
         limit 6 offset ((page_number::bigint - 1) * 6)
    )
    select jsonb_build_object(
        'rows', coalesce((select jsonb_agg(jsonb_build_object(
            'id',v.id,'public_name',v.public_name,'comment',v.comment,'rating',v.rating
        ) order by v.published_at desc,v.id desc) from visible v),'[]'::jsonb),
        'count', (select count(*) from eligible)
    ) into result;
    return result;
end;
$$;

create function private.withdraw_feedback_for_deletion() returns trigger
language plpgsql security definer set search_path='' as $$
declare record_uuid uuid;
begin
    update private.customer_feedback set status='withdrawn', updated_at=clock_timestamp(), published_at=null
     where customer_id=new.id and status in ('pending','approved') returning id into record_uuid;
    if found then
        perform private.feedback_audit(record_uuid,'withdraw_feedback_for_deletion');
    end if;
    return new;
end;
$$;
create trigger feedback_withdrawal_on_deletion_request after update of deletion_requested_at on public.profiles
    for each row when (new.deletion_requested_at is not null and old.deletion_requested_at is distinct from new.deletion_requested_at)
    execute function private.withdraw_feedback_for_deletion();

revoke all on function private.feedback_trim(text), private.feedback_decimal_pattern(),
    private.feedback_label_eligible(text), private.feedback_profile_ready(public.profiles),
    private.feedback_audit(uuid,text), private.withdraw_feedback_for_deletion()
    from public, anon, authenticated, service_role;
revoke all on function public.customer_feedback_snapshot(), public.submit_customer_feedback(jsonb),
    public.withdraw_customer_feedback(integer), public.moderate_customer_feedback(uuid,integer,text),
    public.admin_customer_feedback(text,integer), public.published_customer_feedback(integer)
    from public, anon, authenticated, service_role;
grant execute on function public.customer_feedback_snapshot(), public.submit_customer_feedback(jsonb),
    public.withdraw_customer_feedback(integer), public.moderate_customer_feedback(uuid,integer,text),
    public.admin_customer_feedback(text,integer) to authenticated;
grant execute on function public.published_customer_feedback(integer) to anon, authenticated;

commit;
