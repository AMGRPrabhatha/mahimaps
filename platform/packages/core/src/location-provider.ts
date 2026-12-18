import 'server-only';
import { z } from 'zod';
import { towns } from './validation';
export interface LocationSuggestion {
    label: string;
    attribution?: string;
}
export interface LocationProvider {
    suggest(query: string, signal?: AbortSignal): Promise<LocationSuggestion[]>;
}
/** A deployment may supply its own authorized mapping adapter. Addresses are never logged here. */
export function locationProvider(): LocationProvider { const endpoint = process.env.LOCATION_AUTOCOMPLETE_URL; if (!endpoint)
    return { async suggest(query) { return towns.filter(t => t.toLowerCase().includes(query.toLowerCase())).slice(0, 8).map(label => ({ label })); } }; const url = new URL(endpoint); if (url.protocol !== 'https:')
    throw new Error('Location adapter requires HTTPS'); return { async suggest(query, signal) { const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(process.env.LOCATION_AUTOCOMPLETE_TOKEN ? { Authorization: 'Bearer ' + process.env.LOCATION_AUTOCOMPLETE_TOKEN } : {}) }, body: JSON.stringify({ query, region: 'LK' }), cache: 'no-store', signal }); if (!response.ok)
        throw new Error('Location suggestions unavailable'); return z.object({ suggestions: z.array(z.object({ label: z.string().min(1).max(100), attribution: z.string().max(300).optional() })).max(10) }).parse(await response.json()).suggestions; } }; }
