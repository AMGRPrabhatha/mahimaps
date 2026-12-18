import { configuredIntakeEmail, configuredIntakeSmokeMail, intakeSmokeMessage, isIntakeEmailTemplate, renderIntakeEmail, singleMailbox, type IntakeEmailPayload } from './intake-email';
export type DeliveryJob={id:string;recipient:string;template:string;channel:'email'|'sms';payload:{title?:string;href?:string}&IntakeEmailPayload};
export type DeliveryResult={ok:boolean;code:string;reference?:string;status?:string};
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function emailTemplate(title:string,href:string){return {subject:'Your MahiMaps journey update',text:`${title}\n\nSign in to review details: ${href}\n\nMahiMaps — Your local Sri Lanka travel team.`,html:`<div style="font:16px Arial;max-width:580px;margin:auto;color:#14251f"><div style="background:#123e35;color:white;padding:28px;font-size:26px">MahiMaps</div><div style="padding:28px"><h1 style="font-size:22px">Your journey update</h1><p>${escape(title)}</p><p><a style="color:#123e35" href="${escape(href)}">Sign in to review details</a></p><p>Warm wishes,<br/>The MahiMaps team</p></div></div>`}}
export function configuredChannels(env:NodeJS.ProcessEnv=process.env){const result:('email'|'sms')[]=[];if(env.RESEND_API_KEY&&env.EMAIL_FROM&&env.OPERATIONS_EMAIL)result.push('email');if(env.SMS_NOTIFICATIONS_ENABLED==='true'&&env.TWILIO_ACCOUNT_SID&&env.TWILIO_AUTH_TOKEN&&env.TWILIO_MESSAGING_SERVICE_SID&&env.SMS_ALLOWED_PREFIXES)result.push('sms');return result}
async function sendResend(job: DeliveryJob, body: Record<string, unknown>, env: NodeJS.ProcessEnv,
    transport: typeof fetch, intake = false): Promise<DeliveryResult> {
    const response = await transport('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': 'mahimaps-' + job.id },
        body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
        if (intake && response.status === 409) {
            const error = await response.json().catch(() => null) as { name?: string } | null;
            if (error?.name === 'concurrent_idempotent_requests') return { ok: false, code: 'retry_email_concurrent' };
            if (error?.name === 'invalid_idempotent_request') return { ok: false, code: 'ambiguous_email_payload_changed' };
        }
        return { ok: false, code: (response.status >= 400 && response.status < 500 && response.status !== 429 ? 'permanent_' : 'retry_') + 'email_' + response.status };
    }
    const data = await response.json() as { id?: unknown };
    if (typeof data.id !== 'string' || !data.id) return { ok: false, code: 'retry_email_unconfirmed' };
    return { ok: true, code: 'accepted', reference: data.id, status: 'accepted' };
}
export async function deliver(job:DeliveryJob,env:NodeJS.ProcessEnv=process.env,transport:typeof fetch=fetch):Promise<DeliveryResult>{
 if(isIntakeEmailTemplate(job.template)){
  if(job.channel!=='email'||env.INTAKE_EMAIL_ENABLED!=='true'||!configuredIntakeEmail(env))return{ok:false,code:'configuration_missing'};
  if(job.payload?.smoke_test===true)return{ok:false,code:'permanent_invalid_intake_email'};
  const ops=job.template==='intake_operations_email',to=ops?env.OPERATIONS_EMAIL:job.recipient;
  const body=renderIntakeEmail(job.template,job.payload,env);
  if(!body||!singleMailbox(to)||ops&&job.recipient!=='@operations')return{ok:false,code:'permanent_invalid_intake_email'};
  try{return await sendResend(job,{...body,from:env.EMAIL_FROM,to,reply_to:env.EMAIL_REPLY_TO},env,transport,true)}
  catch{return{ok:false,code:'retry_email_transport'}}
 }
 const ops=job.template==='operations',origin=ops?env.NEXT_PUBLIC_ADMIN_URL:env.NEXT_PUBLIC_SITE_URL;const path=job.payload.href||'/';if(!origin||!path.startsWith('/')||path.startsWith('//')||/[\\\r\n]/.test(path))return{ok:false,code:'permanent_invalid_link'};const href=new URL(path,origin).toString(),title=String(job.payload.title||'Your MahiMaps journey update');try{if(job.channel==='sms'){if(!configuredChannels(env).includes('sms'))return{ok:false,code:'configuration_missing'};const prefixes=(env.SMS_ALLOWED_PREFIXES||'').split(',').map(s=>s.trim()).filter(Boolean);if(!/^\+[1-9]\d{6,14}$/.test(job.recipient)||!prefixes.some(p=>job.recipient.startsWith(p)))return{ok:false,code:'permanent_country_not_permitted'};const response=await transport(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,{method:'POST',headers:{Authorization:'Basic '+Buffer.from(env.TWILIO_ACCOUNT_SID+':'+env.TWILIO_AUTH_TOKEN).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({To:job.recipient,MessagingServiceSid:env.TWILIO_MESSAGING_SERVICE_SID!,Body:`MahiMaps: ${title}\nReview securely: ${href}`,StatusCallback:new URL('/api/sms-status',env.NEXT_PUBLIC_ADMIN_URL).toString()}),signal:AbortSignal.timeout(10000)});if(!response.ok)return{ok:false,code:(response.status>=500?'ambiguous_':'permanent_')+'sms_'+response.status};const data=await response.json();return{ok:true,code:'accepted',reference:data.sid,status:data.status||'accepted'}}if(!configuredChannels(env).includes('email'))return{ok:false,code:'configuration_missing'};return await sendResend(job,{...emailTemplate(title,href),subject:ops?'MahiMaps operations update':'Your MahiMaps journey update',from:env.EMAIL_FROM,to:job.recipient==='@operations'?env.OPERATIONS_EMAIL:job.recipient,reply_to:env.EMAIL_REPLY_TO},env,transport)}catch{return{ok:false,code:job.channel==='sms'?'ambiguous_sms_transport':'retry_email_transport'}}}

export async function deliverIntakeSmoke(job: DeliveryJob, env: NodeJS.ProcessEnv, transport: typeof fetch = fetch): Promise<DeliveryResult> {
    const scope = configuredIntakeSmokeMail(env);
    if (!scope) return { ok: false, code: 'configuration_missing' };
    const message = intakeSmokeMessage(job, scope);
    if (!message) return { ok: false, code: 'permanent_invalid_intake_email' };
    try {
        return await sendResend(job, { ...message, from: env.EMAIL_FROM, reply_to: scope.operations }, env, transport, true);
    } catch {
        return { ok: false, code: 'retry_email_transport' };
    }
}
