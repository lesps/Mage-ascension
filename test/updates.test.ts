import { describe, it, expect, vi } from 'vitest';
import { Updates } from '../src/ui/Updates';

describe('updates', () => {
  it('waits for the app to say the moment is calm before reloading', () => {
    const u = new Updates();
    const reload = vi.fn();
    const calm = vi.fn();
    u.listen(calm);
    u.ready(reload);
    expect(calm).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
    expect(u.waiting).toBe(true);
    expect(u.applyNow()).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
    expect(u.waiting).toBe(false);
  });

  it('tells a late listener about an update that already arrived', () => {
    const u = new Updates();
    u.ready(() => {});
    const calm = vi.fn();
    u.listen(calm);
    expect(calm).toHaveBeenCalledOnce();
  });

  it('does nothing when no update is waiting', () => {
    expect(new Updates().applyNow()).toBe(false);
  });
});
