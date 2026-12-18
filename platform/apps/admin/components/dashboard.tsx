import {admin} from '@mahimaps/core/server.ts';
import {DashboardView,type DashboardData} from './dashboard-view';
export async function DashboardAnalytics({from,to,financeOnly=false}:{from?:string;to?:string;financeOnly?:boolean}){
 const{client,role}=await admin();const{data,error}=await client.rpc('dashboard_analytics',{start_date:from||null,end_date:to||null});if(error)throw error;
 const result:DashboardData={...data};
 if(!financeOnly&&['owner','operations','support'].includes(role)){
  const {data:requests,error:requestError}=await client.from('ride_requests').select('id,reference,customer_id,pickup_town,destination_town,travel_date,passenger_count,status,profiles(full_name)').order('created_at',{ascending:false}).limit(5);if(requestError)throw requestError;
  result.requests=(requests||[]).map(r=>({...r,customer_name:(r.profiles as unknown as {full_name:string})?.full_name}));
  const {data:bookings,error:bookingError}=await client.from('trip_bookings').select('id,created_at,trips(kind)').order('created_at',{ascending:false}).limit(500);if(bookingError)throw bookingError;
  result.trend=(bookings||[]).map(b=>({...b,trip_kind:(b.trips as unknown as {kind:string})?.kind}));
  if(['owner','operations'].includes(role)){const start=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Colombo'});const{data:trips,error:tripError}=await client.from('trips').select('id,reference,kind,status,departure_at,drivers(full_name)').gte('departure_at',start+'T00:00:00+05:30').not('status','in','(completed,cancelled)').order('departure_at').limit(10);if(tripError)throw tripError;result.trips=(trips||[]).map(t=>({...t,driver_name:(t.drivers as unknown as {full_name:string})?.full_name}));}
 }
 if(!financeOnly&&['owner','finance'].includes(role)){const{data:payments,error:paymentError}=await client.from('payments').select('created_at,kind,amount_minor,currency').order('created_at',{ascending:false}).limit(500);if(paymentError)throw paymentError;result.payments=payments||[];if(!result.trend){const{data:bookings,error:bookingError}=await client.from('trip_bookings').select('id,created_at,trips(kind)').order('created_at',{ascending:false}).limit(500);if(bookingError)throw bookingError;result.trend=(bookings||[]).map(b=>({...b,trip_kind:(b.trips as unknown as {kind:string})?.kind}));}}
 return <DashboardView data={result} role={role} from={from} to={to} financeOnly={financeOnly}/>;
}
