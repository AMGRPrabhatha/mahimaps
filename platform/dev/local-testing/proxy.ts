import {NextResponse,type NextRequest} from 'next/server';
export async function refresh(request:NextRequest){void request;const response=NextResponse.next();response.headers.set('Cache-Control','private,no-store');response.headers.set('X-Robots-Tag','noindex,nofollow');return response}
