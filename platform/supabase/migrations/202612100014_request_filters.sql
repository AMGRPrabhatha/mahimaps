begin;
alter table public.ride_requests add column passenger_count integer generated always as(adults+children) stored;
create index request_filter_combinations on public.ride_requests(travel_date,passenger_count,flexible,status);
commit;
