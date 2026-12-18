import {revalidatePath} from 'next/cache';import {validBearer} from '@mahimaps/core/signatures.ts';
export async function POST(r:Request){if(!validBearer(r.headers.get('authorization'),process.env.REVALIDATION_SECRET))return Response.json({error:'Unauthorized'},{status:401});revalidatePath('/','layout');return Response.json({revalidated:true})}
