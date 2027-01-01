// The error-report offer (src/diag.ts): noise is ignored, paths that name the user are shortened, the issue link
// carries the error and nothing else.
import assert from 'node:assert/strict';
import { isBrowserNotice, isNoise, issueUrl, scrubPaths } from '../src/diag';
assert.ok(isNoise('Failed to fetch') && isNoise('ResizeObserver loop completed with undelivered notifications.') && isNoise('Script error.'), 'network and browser noise ignored');
assert.ok(!isNoise("Cannot read properties of undefined (reading 'value')"), 'a real bug is offered');
assert.ok(isBrowserNotice('ResizeObserver loop completed with undelivered notifications.') && !isBrowserNotice('Failed to fetch'), 'the ResizeObserver notice isn\'t kept in the error list (Jan 2027 report)');
assert.equal(scrubPaths('at file:///Users/ivan/Apps/DitDahDeck.app/x.js:1'), 'at file://~/Apps/DitDahDeck.app/x.js:1');
assert.equal(scrubPaths('C:\\Users\\Ivan\\AppData\\x.js'), '~\\AppData\\x.js');
const u = new URL(issueUrl({ t: '2027-01-01T00:00:00Z', where: 'uncaught', msg: 'boom', stack: 'Error: boom\n at /home/ivan/x.js:3' }, '1.1.0', 'electron'));
assert.equal(u.origin + u.pathname, 'https://github.com/ivanemoore/ditdahdeck/issues/new');
assert.equal(u.searchParams.get('title'), 'Error: boom');
const body = u.searchParams.get('body')!;
assert.ok(body.includes('DitDahDeck 1.1.0 · electron') && body.includes('at ~/x.js:3') && !body.includes('ivan'), `the body has the version and error, no user name (${body})`);
console.log('PASS  error report: noise ignored, paths scrubbed, the issue carries the error only');
