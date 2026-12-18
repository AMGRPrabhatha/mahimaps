// Webpack alias used exclusively by scripts/local-testing.mjs, never a production import.
import {cookies} from 'next/headers';
import {localQuery,type LocalQuery,type Result} from './query';
import {projectSharedPublicCms} from './public-cms.mjs';
declare const __MAHI_LOCAL_SECRET__:string;
export class AppError extends Error{constructor(message:string,public status=400){super(message)}}
async function execute(value:LocalQuery|Record<string,unknown>):Promise<Result>{const jar=await cookies();const response=await fetch('http://127.0.0.1:3003/__local-testing/query',{method:'POST',headers:{'Content-Type':'application/json','x-mahimaps-local-secret':__MAHI_LOCAL_SECRET__,cookie:jar.toString()},body:JSON.stringify(value),cache:'no-store'});const result=await response.json();if(!response.ok)throw new AppError(result.error,response.status);return projectSharedPublicCms(value.table,result)}
export const configured=()=>true;
export async function db(){return {from:(table:string)=>localQuery(table,execute),rpc:(name:string,args:Record<string,unknown>={})=>execute({operation:'rpc',name,args}),auth:{getUser:()=>execute({operation:'user'})}}}
export async function user(){const client=await db();const result=await client.auth.getUser();const data=result.data as {user:{id:string}|null};if(!data.user)throw new AppError('Please sign in to your local test account.',401);return {client,user:data.user}}
export const privileged=()=>{throw new AppError('Production privilege is unavailable in local testing.',403)};
export const admin=privileged;
export const captcha=privileged;
export const rateLimit=privileged;
export const sameOrigin=privileged;
export const rpc=privileged;
export const failure=(e:unknown)=>Response.json({error:e instanceof Error?e.message:'Local-only operation unavailable'},{status:400});
