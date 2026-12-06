import { it } from 'vitest';

// Opt-in. `npm test` skips it. Run with BENCH=1 so a multi-million triangle STL is not built every time.
it.skipIf(!process.env.BENCH)('large-model timings', async () => {
  await import('../scripts/bench-large');
}, 600000);
