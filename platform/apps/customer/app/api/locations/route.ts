import { z } from 'zod';
import { locationProvider } from '@mahimaps/core/location-provider.ts';
import { rateLimit, failure } from '@mahimaps/core/server.ts';
export async function GET(r: Request) { try {
    const query = z.string().min(2).max(100).parse(new URL(r.url).searchParams.get('q'));
    if (process.env.LOCATION_AUTOCOMPLETE_URL)
        await rateLimit(r, 'locations', 120);
    const suggestions = await locationProvider().suggest(query, AbortSignal.timeout(4000));
    return Response.json({ suggestions }, { headers: { 'Cache-Control': 'no-store' } });
}
catch (e) {
    return failure(e);
} }
