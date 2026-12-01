import { describe, expect, it } from 'vitest';
import { shouldBlockPull } from '../src/ui/no-pull-refresh';

describe('pull-to-refresh guard', () => {
  it('holds back a downward pull when the page is already at the top', () => {
    expect(shouldBlockPull(40, 0, false, 1)).toBe(true);
  });
  it('leaves a normal scroll up alone while the page is still scrolled down', () => {
    expect(shouldBlockPull(40, 300, false, 1)).toBe(false);
  });
  it('leaves scrolling down the page alone', () => {
    expect(shouldBlockPull(-40, 0, false, 1)).toBe(false);
    expect(shouldBlockPull(0, 0, false, 1)).toBe(false);
  });
  it('lets a box inside the page (notes, side panel) scroll back up', () => {
    expect(shouldBlockPull(40, 0, true, 1)).toBe(false);
  });
  it('leaves pinch-zoom alone', () => {
    expect(shouldBlockPull(40, 0, false, 2)).toBe(false);
  });
});
