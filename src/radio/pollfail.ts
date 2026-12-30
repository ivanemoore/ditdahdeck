/**
 * How a failed poll is logged (the radios that poll over text CAT: Yaesu, Kenwood, QMX, truSDX). The FT-710 answers "?;" to a query that arrives while it's still acting on a command
 * (a new frequency, power or mode, or going into transmit), so one failure on its own is a note; it's an error once
 * three polls in a row have failed (a radio that's really stopped answering), then again once a minute or so; the
 * rest stay in the CAT log as notes (counted there).
 */
export function pollFailLevel(failsInARow: number): 'info' | 'err' {
  return failsInARow === 3 || (failsInARow > 3 && failsInARow % 120 === 0) ? 'err' : 'info';
}
