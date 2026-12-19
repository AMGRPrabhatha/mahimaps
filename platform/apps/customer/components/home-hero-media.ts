export const homeHeroVideo = '/assets/videos/home-hero-waves-shore.mp4';
export const defaultHomeHeroPoster = '/assets/images/home-hero-waves-shore.webp';

export function resolveHomeHeroPoster(configuredImage?: string | null): string {
    const image = configuredImage?.trim();
    // The old bundled surfer still may be stored by earlier Home settings or imports.
    return !image || image === '/assets/images/surfing-sunset.jpg' ? defaultHomeHeroPoster : image;
}
