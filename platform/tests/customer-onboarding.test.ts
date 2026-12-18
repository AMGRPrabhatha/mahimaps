import { describe, expect, it } from 'vitest';
import { customerProfileSetupPath, customerReturnPath, hasCustomerFullName } from '../packages/core/src/customer-onboarding';
import { customerProfileCompletionSchema } from '../packages/core/src/validation';

describe('Customer name onboarding', () => {
    it('keeps the original local booking query and request anchor', () => {
        const destination = '/private-transfers?source=vehicle#request';
        const gate = new URL(customerProfileSetupPath(destination), 'https://customer.example.test');
        expect(gate.pathname).toBe('/account/complete-profile');
        expect(gate.searchParams.get('next')).toBe(destination);
        expect(customerReturnPath(gate.searchParams.get('next'))).toBe(destination);
    });

    it.each(['https://outside.example.test/', '//outside.example.test/', '/api/requests', '/auth/callback', '/account/complete-profile', '/login'])(
        'falls back safely for a disallowed return target %s', target => {
            expect(customerReturnPath(target)).toBe('/account');
        },
    );

    it('trims a Unicode name, rejects missing or invalid names, and accepts no other profile fields', () => {
        expect(customerProfileCompletionSchema.parse({ full_name: '  පරීක්ෂණ මගියා  ' })).toEqual({ full_name: 'පරීක්ෂණ මගියා' });
        for (const full_name of ['', '   ', 'A'.repeat(151), 'First\nLast']) {
            expect(customerProfileCompletionSchema.safeParse({ full_name }).success).toBe(false);
        }
        expect(customerProfileCompletionSchema.safeParse({ full_name: 'Test Customer', phone: '+94770000123' }).success).toBe(false);
        expect(hasCustomerFullName('   ')).toBe(false);
        expect(hasCustomerFullName('Existing Name')).toBe(true);
    });
});
