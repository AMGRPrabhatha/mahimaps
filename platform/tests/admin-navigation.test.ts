import {describe,it,expect} from 'vitest';
import {modules} from '../packages/core/src/modules';
import {adminModules,categories,categoryFor,contentPath,recordPath} from '../apps/admin/components/admin-navigation';
describe('admin category access and canonical presentation',()=>{
 it('keeps every original module in exactly one of eight primary categories',()=>{expect(categories).toHaveLength(8);for(const key of Object.keys(modules)){expect(categories.filter(c=>c.items.includes(key)),key).toHaveLength(1);expect(adminModules[key]).toBe(modules[key])}});
 it('retains permissions and categories for deep-linked lifecycle and CMS records',()=>{expect(categoryFor('quotations').key).toBe('bookings');expect(categoryFor('private-trips').key).toBe('bookings');expect(categoryFor('seo-management').key).toBe('content');expect(categoryFor('delivery-logs').key).toBe('settings');expect(adminModules['integration-settings'].roles).toEqual(['owner']);expect(adminModules['hero-content'].roles).toEqual(modules['website-settings'].roles);expect(adminModules.finance.roles).toEqual(modules['payments'].roles)});
 it('uses public authoritative canonical path rules, including service aliases and homepage',()=>{expect(contentPath({kind:'page',slug:'home'})).toBe('/');expect(contentPath({kind:'service',slug:'shared-taxi'})).toBe('/shared-taxi');expect(contentPath({kind:'tour',slug:'coastal'})).toBe('/tours/coastal');expect(contentPath({kind:'faq',slug:'payment'})).toBe('/faq/payment')});
});

it('opens a trip from a mixed Fleet list in its own workspace',()=>{expect(recordPath('shared-trips',{id:'sample',kind:'private'})).toBe('/private-trips?record=sample');expect(recordPath('shared-trips',{id:'sample',kind:'shared'})).toBe('/shared-trips?record=sample');});
