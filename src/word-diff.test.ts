// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { markSpans, wordDiff } from './word-diff';

describe('wordDiff', () => {
  it('marks only the words an edited prompt line changed', { timeout: 30_000 }, () => {
    const spans = wordDiff(['Offer a full refund within 30 days.'], ['Offer a full refund within 14 days.']);
    expect(spans?.old[0].map(([a, b]) => 'Offer a full refund within 30 days.'.slice(a, b))).toEqual(['30']);
    expect(spans?.new[0].map(([a, b]) => 'Offer a full refund within 14 days.'.slice(a, b))).toEqual(['14']);
  });

  it('matches a sentence that moved to the next line of a reflowed paragraph', { timeout: 30_000 }, () => {
    const spans = wordDiff(['Keep answers short.', 'Never promise a date.'], ['Keep answers short. Never promise', 'a delivery date.']);
    const added = ['Keep answers short. Never promise', 'a delivery date.'].flatMap((line, i) => spans?.new[i].map(([a, b]) => line.slice(a, b)) ?? []);
    expect(added).toEqual(['delivery']);
  });

  it('leaves a rewritten line unmarked', { timeout: 30_000 }, () => {
    expect(wordDiff(['const a = 1;'], ['return fetchAll(users);'])).toBeNull();
  });
});

describe('markSpans', () => {
  it('bolds a change that crosses syntax highlighting without changing the text', { timeout: 30_000 }, () => {
    const cell = document.createElement('span');
    cell.innerHTML = '<span class="pl-k">const</span> limit = <span class="pl-c1">30</span>;';
    markSpans(cell, [[14, 16]]);
    expect(cell.textContent).toBe('const limit = 30;');
    expect([...cell.querySelectorAll('.aigh-word')].map((el) => el.textContent)).toEqual(['30']);
    expect(cell.querySelector('.pl-c1 .aigh-word')).not.toBeNull();
  });
});
