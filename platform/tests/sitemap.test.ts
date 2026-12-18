import {it,expect,vi,afterEach} from 'vitest';
vi.mock('@mahimaps/core/content.ts',()=>({entries:async()=>[]}));
import sitemap from '../apps/customer/app/sitemap';
afterEach(()=>vi.unstubAllEnvs());
it('includes the Shared Taxi canonical route in the enabled public sitemap',async()=>{vi.stubEnv('INDEXING_ENABLED','true');vi.stubEnv('NEXT_PUBLIC_SITE_URL','https://www.mahimaps.com');expect((await sitemap()).some(row=>row.url==='https://www.mahimaps.com/shared-taxi')).toBe(true)});
it('keeps local and staging sitemap entries disabled when indexing is disabled',async()=>{vi.stubEnv('INDEXING_ENABLED','false');expect(await sitemap()).toEqual([])});
