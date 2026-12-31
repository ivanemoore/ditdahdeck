// When to offer the radio's time-out timer.
import assert from 'node:assert/strict';
import { totShouldAsk } from '../src/ui/totoffer';
const now = 1e12;
assert.equal(totShouldAsk({}, now), true, 'never asked: ask');
assert.equal(totShouldAsk({ totOffer: 'never' }, now), false, "Don't ask: never");
assert.equal(totShouldAsk({ totOffer: now - 86_400_000 }, now), false, 'Not now: not again for a week');
assert.equal(totShouldAsk({ totOffer: now - 8 * 86_400_000 }, now), true, 'a week later: ask again');
console.log('PASS  time-out timer offer: when to ask');
