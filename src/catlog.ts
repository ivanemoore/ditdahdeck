// Which CAT commands the log may hide as repeated polls. Polls sent again within a minute are hidden (their replies
// too) unless "Show polls" is on, so the log keeps what matters. Keying is never a poll: TX0; / TX1; / TX2; (Yaesu,
// Kenwood data TX) and RX; (Kenwood, truSDX) always show, so a diagnostics report shows every key and un-key. Until
// Jan 2027 they matched the poll pattern, and a TX0 within a minute of the last one went missing from the log.
// ("TX;" stays a poll: it's the FT-710's transmit-state query, asked every second; on Kenwood it keys, and its RX;
// un-key still shows.)
export const isPttCommand = (text: string) => /^(TX[0-2]|RX);$/.test(text.trim());
export const isPollRequest = (text: string) =>
  !isPttCommand(text) && (/^FE FE [0-9A-F]{2} E0 [0-9A-F]{2}( [0-9A-F]{2})? FD$/.test(text) || /^[A-Z]{2}[0-9]?;$/.test(text.trim()));
