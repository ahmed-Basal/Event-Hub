import { EGYPT_HUB_PRESETS, haversineDistanceKm } from '@/utils/geo';
import { resolveMediaUrl } from '@/utils/mediaUrl';

describe('geo utilities', () => {
  it('computes accurate Haversine distance between Cairo Downtown and Smart Village', () => {
    const km = haversineDistanceKm(30.0444, 31.2357, 30.0715, 31.0211);
    expect(km).toBeGreaterThan(18);
    expect(km).toBeLessThan(24);
  });

  it('includes 6 valid Egyptian tech hub presets', () => {
    expect(EGYPT_HUB_PRESETS).toHaveLength(6);
    for (const hub of EGYPT_HUB_PRESETS) {
      expect(hub.latitude).toBeGreaterThan(22);
      expect(hub.latitude).toBeLessThan(32);
      expect(hub.longitude).toBeGreaterThan(25);
      expect(hub.longitude).toBeLessThan(35);
    }
  });
});

describe('resolveMediaUrl', () => {
  it('keeps absolute http(s) URLs untouched', () => {
    expect(resolveMediaUrl('https://res.cloudinary.com/demo/image.jpg')).toBe(
      'https://res.cloudinary.com/demo/image.jpg'
    );
  });

  it('rewrites Next.js BFF /api/proxy paths directly to backend API URL', () => {
    const resolved = resolveMediaUrl('/api/proxy/profiles/photos/abc123/image');
    expect(resolved).toMatch(/\/api\/profiles\/photos\/abc123\/image$/);
  });

  it('returns null for empty values', () => {
    expect(resolveMediaUrl(null)).toBeNull();
    expect(resolveMediaUrl('   ')).toBeNull();
  });
});
