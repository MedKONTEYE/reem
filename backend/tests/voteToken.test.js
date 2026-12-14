import { describe, expect, it } from 'vitest';
import {
  buildReceiptCode,
  deriveVoteHashes,
  generateVoteToken,
  hmacSha256,
  safeEqual,
} from '../src/utils/voteToken.js';

const KEYS = {
  tokenKey: 'unit-test-token-key-0123456789abcdef',
  ballotKey: 'unit-test-ballot-key-0123456789abcd',
};

describe('Primitives du scrutin', () => {
  it('génère des jetons de 256 bits non répétables', () => {
    const tokens = new Set(Array.from({ length: 500 }, () => generateVoteToken()));
    expect(tokens.size).toBe(500);
    for (const token of tokens) {
      expect(token).toHaveLength(43); // 32 octets en base64url
    }
  });

  it('dérive deux empreintes distinctes pour un même jeton', () => {
    const token = generateVoteToken();
    const { tokenHash, ballotDigest } = deriveVoteHashes(token, KEYS);
    expect(tokenHash).toHaveLength(64);
    expect(ballotDigest).toHaveLength(64);
    expect(tokenHash).not.toBe(ballotDigest);
    // Le jeton en clair n'apparaît jamais dans une empreinte.
    expect(tokenHash).not.toContain(token);
    expect(ballotDigest).not.toContain(token);
  });

  it('est déterministe (permet la vérification sans stocker le jeton)', () => {
    const token = generateVoteToken();
    expect(deriveVoteHashes(token, KEYS)).toEqual(deriveVoteHashes(token, KEYS));
  });

  it('rend la jointure jetons/bulletins impossible avec des clés distinctes', () => {
    const token = generateVoteToken();
    const { tokenHash } = deriveVoteHashes(token, KEYS);
    // Même valeur, mais calculée avec la clé « bulletin » : le résultat diffère.
    const withBallotKey = hmacSha256(KEYS.ballotKey, `token:${token}`);
    expect(withBallotKey).not.toBe(tokenHash);
  });

  it('refuse un jeton trop court', () => {
    expect(() => deriveVoteHashes('trop-court', KEYS)).toThrow();
  });

  it('produit un code de vérification lisible de 16 caractères', () => {
    const { ballotDigest } = deriveVoteHashes(generateVoteToken(), KEYS);
    const code = buildReceiptCode(ballotDigest);
    expect(code).toMatch(/^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/);
  });

  it('compare à temps constant', () => {
    expect(safeEqual('abc123', 'abc123')).toBe(true);
    expect(safeEqual('abc123', 'abc124')).toBe(false);
    expect(safeEqual('abc', 'abcdef')).toBe(false);
  });
});
