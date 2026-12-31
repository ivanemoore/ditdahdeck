// Trip planner: every program Spothole can place is offered, and the programs button names what's picked.
import { TRIP_PROGRAMS, progLabel } from '../src/tripprogs';
let fails = 0;
const ok = (c: unknown, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) fails++; };
ok(['POTA', 'SOTA', 'WWFF', 'Towers', 'WLOTA', 'ARLHS', 'WCA', 'PPOTA'].every((p) => TRIP_PROGRAMS.includes(p)), 'trip planner offers the new programs as well as POTA/SOTA/WWFF');
ok(!TRIP_PROGRAMS.includes('BOTA') && !TRIP_PROGRAMS.includes('USI') && !TRIP_PROGRAMS.includes('HEMA'), 'not the ones Spothole has no places for (BOTA, USI, HEMA)');
ok(progLabel(['POTA', 'SOTA']) === 'POTA, SOTA', 'two picked are named');
ok(progLabel([]) === 'No programs' && progLabel(TRIP_PROGRAMS) === 'All programs' && progLabel(TRIP_PROGRAMS.slice(0, 6)) === '6 programs', 'none, all, many');
if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log('All trip program tests passed');
