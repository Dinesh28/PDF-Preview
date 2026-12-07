import { describe, expect, it } from 'vitest';
import {
  configurationHash,
  stableHash,
} from '../services/scribeOcrService';

describe('OCR configuration', () => {
  it('is deterministic for fixed recognition settings', () => {
    const config = {
      languages: ['eng'],
      dpi: 300,
      modeAdv: 'combined' as const,
      preprocessingVersion: 'fixed-v1' as const,
      scribeVersion: '0.18.3',
      languageModelVersion: 'eng-fast-4.0',
    };

    expect(configurationHash(config)).toBe(configurationHash(config));
  });

  it('creates stable identifiers for OCR configuration and page words', () => {
    expect(stableHash('document:p1:w3')).toBe(stableHash('document:p1:w3'));
    expect(stableHash('document:p1:w3')).not.toBe(stableHash('document:p1:w4'));
  });
});
