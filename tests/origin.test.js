import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeOrigin, isOriginAllowed } from '../server/origin.js';

test('normalizes origins and ignores paths and trailing slashes', () => {
  assert.equal(normalizeOrigin('https://citylife-rp.vercel.app/'), 'https://citylife-rp.vercel.app');
  assert.equal(normalizeOrigin('https://citylife-rp.vercel.app/some/path'), 'https://citylife-rp.vercel.app');
  assert.equal(normalizeOrigin('citylife-rp.vercel.app'), 'https://citylife-rp.vercel.app');
});

test('does not allow a different host or malformed origin', () => {
  const allow = ['https://citylife-rp.vercel.app'];
  assert.equal(isOriginAllowed('https://citylife-rp.vercel.app', allow), true);
  assert.equal(isOriginAllowed('https://evil.example', allow), false);
  assert.equal(normalizeOrigin('not a url %%'), '');
});
