import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { HomeDestinations } from '../apps/customer/components/home-destinations';
import type { Content } from '../packages/core/src/content';

vi.mock('next/link', () => ({
    default: ({ children, ...attributes }: { children: ReactNode }) => createElement('a', attributes, children),
}));
vi.mock('next/image', () => ({
    default: ({ src, alt }: { src: string; alt: string }) => createElement('img', { src, alt }),
}));

const place = (slug: string, patch: Partial<Content> = {}): Content => ({
    kind: 'destination', slug, title: 'Authored ' + slug, summary: 'An authored summary', body: [], metadata: {}, ...patch,
});
const render = (items: Content[]) => renderToStaticMarkup(createElement(HomeDestinations, {
    title: 'A CMS heading', description: 'A CMS description', items,
}));

describe('Home destination index with sparse or authored CMS data', () => {
    it('retains the CMS heading and provides a real help route without inventing destinations', () => {
        const result = render([]);
        expect(result).toContain('A CMS heading');
        expect(result).toContain('A CMS description');
        expect(result).toContain('href="/destinations"');
        expect(result).toContain('href="/contact"');
        expect(result).not.toContain('href="/destinations/');
    });

    it('renders one featured destination without phantom rows or a broken empty image', () => {
        const result = render([place('only-place')]);
        expect(result).toContain('href="/destinations/only-place"');
        expect(result).toContain('data-single="true"');
        expect(result).not.toContain('More Sri Lanka destinations');
        expect(result).not.toContain('<img');
    });

    it('honors supplied CMS ordering, photo/alt and links, including places without photos', () => {
        const result = render([
            place('first-place', { image_url: '/assets/images/destination-ella.webp', image_alt: 'An editorial caption' }),
            place('second-place', { image_url: '  ' }),
            place('third-place'),
        ]);
        expect(result).toContain('alt="An editorial caption"');
        expect(result.match(/<img /g)).toHaveLength(1);
        expect(result).toContain('More Sri Lanka destinations');
        expect(result.match(/href="\/destinations\/[^"]+"/g)).toEqual([
            'href="/destinations/first-place"', 'href="/destinations/second-place"', 'href="/destinations/third-place"',
        ]);
    });
});
