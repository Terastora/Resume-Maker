import { describe, expect, it } from 'vitest';
import { parsePageRange } from '../../src/export/pageRange';

describe('page range', () => {
  it('reads single pages, ranges and lists', () => {
    expect(parsePageRange('', 3)).toBeUndefined();
    expect(parsePageRange('2', 3)).toEqual([2]);
    expect(parsePageRange('3, 1-2, 2', 3)).toEqual([1, 2, 3]);
  });
  it('rejects anything outside the document', () => {
    for (const bad of ['0', '4', '2-1', '1-9', 'a', '1,', '1--2']) expect(parsePageRange(bad, 3)).toBeNull();
  });
});
