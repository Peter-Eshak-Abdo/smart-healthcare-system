import { describe, expect, it } from 'vitest';
import { isPathWithinPortal, pathInThisSite, safeNextPath } from '../../lib/auth/portal';
import { verifyPickupTokenSignatureLocally } from '../../lib/crypto/jwks';
import { escapeCsvCell, toCsvRow } from '../../lib/security/csv';

describe('150-point security hardening (web-admin)', () => {
  it('SEC-28: blocks open redirects and portal prefix collisions', () => {
    expect(safeNextPath('https://evil.example')).toBeNull();
    expect(safeNextPath('//evil.example/path')).toBeNull();
    expect(safeNextPath('/\\evil.example')).toBeNull();
    for (const gap of ['\t', '\n', '\r', '\0']) expect(safeNextPath(`/${gap}/evil.example`)).toBeNull();
    expect(safeNextPath('/login')).toBeNull();
    expect(safeNextPath('/en/register?foo=1')).toBeNull();
    expect(safeNextPath('/doctor/patients/123')).toBe('/doctor/patients/123');

    // Prevent /er from matching /error
    expect(isPathWithinPortal('/error', '/er')).toBe(false);
    expect(isPathWithinPortal('/er', '/er')).toBe(true);
    expect(isPathWithinPortal('/er/cases/1', '/er')).toBe(true);
  });

  it('SEC-28b: a way back from an address can only lead to a page of this site (CodeQL #26)', () => {
    for (const bad of [
      null, '', 'patient', 'https://evil.example', '//evil.example', '///evil.example', '/\\evil.example', '/\t/evil.example', 'javascript:alert(1)',
      '/javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', '/%2f%2fevil.example', '/@evil.example', '/patient//evil.example', '/.evil.example', '/login',
    ]) expect(pathInThisSite(bad), String(bad)).toBeNull();
    expect(pathInThisSite('/patient/orders/ab-12')).toBe('/ar/patient/orders/ab-12');
    expect(pathInThisSite('/en/patient?x=//evil.example#y')).toBe('/en/patient');
    expect(pathInThisSite('/en')).toBe('/en/');
    expect(pathInThisSite('/')).toBe('/ar/');
    expect(pathInThisSite('/entrance')).toBe('/ar/entrance');
    expect(pathInThisSite('/patient/')).toBe('/ar/patient/');

    // CodeQL js/redos: a long address that fits almost to its end must be refused at once.
    const start = performance.now();
    expect(pathInThisSite(`/${'-'.repeat(50_000)}!`)).toBeNull();
    expect(performance.now() - start).toBeLessThan(200);
  });

  it('SEC-20: escapes spreadsheet formula prefixes in CSV cells', () => {
    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
    expect(escapeCsvCell('+SUM(A1)')).toBe("'+SUM(A1)");
    expect(escapeCsvCell('-cmd')).toBe("'-cmd");
    expect(escapeCsvCell('@foo')).toBe("'@foo");
    expect(toCsvRow(['ok', 'a,b', '"q"'])).toBe('ok,"a,b","""q"""');
  });

  it('SEC-30: rejects malformed, non-Ed25519, or zeroed JWKS keys safely without throwing', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'EdDSA', kid: 'k1' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 60 })).toString('base64url');
    const sig = Buffer.alloc(64, 1).toString('base64url');
    const token = `SH1.${header}.${payload}.${sig}`;

    expect((await verifyPickupTokenSignatureLocally(token, [{ kid: 'k1', kty: 'RSA', crv: 'Ed25519', x: 'AAAA' }])).status).toBe('invalid');
    expect((await verifyPickupTokenSignatureLocally(token, [{ kid: 'k1', kty: 'OKP', crv: 'P-256', x: 'AAAA' }])).status).toBe('invalid');
    expect((await verifyPickupTokenSignatureLocally(token, [{ kid: 'k1', kty: 'OKP', crv: 'Ed25519', x: '%%%bad%%%' }])).status).toBe('invalid');
    expect((await verifyPickupTokenSignatureLocally(token, [{ kid: 'k1', kty: 'OKP', crv: 'Ed25519', x: Buffer.alloc(32, 0).toString('base64url') }])).status).toBe('invalid');
  });
});
