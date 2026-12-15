import { describe, expect, it } from 'vitest';
import { resolveTarget, resolveStaticPath } from './serve.mjs';

const TARGET = 'http://localhost:11522';
const DIST = '/tmp/thebrain-dedup-dist';

describe('resolveTarget', () => {
  it('forwards /api paths unchanged', () => {
    expect(resolveTarget(TARGET, '/api/app/state', null)).toBe(`${TARGET}/api/app/state`);
  });

  it('forwards /api/v2 paths unchanged', () => {
    expect(resolveTarget(TARGET, '/api/v2/brains', null)).toBe(`${TARGET}/api/v2/brains`);
  });

  it('preserves the query string', () => {
    expect(resolveTarget(TARGET, '/api/search/brain-x', '?queryText=foo&maxResults=10')).toBe(
      `${TARGET}/api/search/brain-x?queryText=foo&maxResults=10`
    );
  });

  it('returns null for non-API paths', () => {
    expect(resolveTarget(TARGET, '/assets/index.js', null)).toBeNull();
    expect(resolveTarget(TARGET, '/', null)).toBeNull();
  });
});

describe('resolveStaticPath', () => {
  it('maps an asset under dist', () => {
    expect(resolveStaticPath(DIST, '/assets/index-Dg4.js')).toBe(`${DIST}/assets/index-Dg4.js`);
  });

  it('maps root to index.html', () => {
    expect(resolveStaticPath(DIST, '/')).toBe(`${DIST}/index.html`);
  });

  it('rejects path traversal', () => {
    expect(resolveStaticPath(DIST, '/../package.json')).toBeNull();
    expect(resolveStaticPath(DIST, '/assets/../../etc/passwd')).toBeNull();
  });
});
