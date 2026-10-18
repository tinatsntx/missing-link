import type { BrowserContext } from '@playwright/test';

/** Local test clocks move normally, anchored to day one; production clocks are untouched. */
export async function dayOne(context: BrowserContext) {
  await context.addInitScript(() => {
    const NativeDate = Date;
    const offset = NativeDate.now() - NativeDate.parse('2026-10-06T18:00:00Z');
    globalThis.Date = new Proxy(NativeDate, {
      construct(target, args) { return Reflect.construct(target, args.length ? args : [NativeDate.now() - offset]); },
      get(target, key, receiver) { return key === 'now' ? () => NativeDate.now() - offset : Reflect.get(target, key, receiver); },
    });
  });
}
