import { isIndexable, normalizePath } from './seo';

describe('seo', () => {
  it('normalizes paths', () => {
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('/tanitim/?utm_source=ig')).toBe('/tanitim');
    expect(normalizePath('/register#plans')).toBe('/register');
  });

  it('indexes only public pages', () => {
    expect(isIndexable('/')).toBe(true);
    expect(isIndexable('/tanitim')).toBe(true);
    expect(isIndexable('/portal/login')).toBe(true);
    expect(isIndexable('/overview')).toBe(false);
    expect(isIndexable('/clients')).toBe(false);
    expect(isIndexable('/portal/home')).toBe(false);
    expect(isIndexable('/verify-email')).toBe(false);
  });
});
