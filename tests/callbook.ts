// Callbook parsers with intercepted network calls (bodies captured from the live services / their docs).
import { lookupCall, baseCall, clearCallbookSession } from '../src/lookup/callbook';
let failed = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) failed++; };
const g = globalThis as any;
const store: Record<string, string> = {};
g.localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } };
const calls: { url: string; init?: any }[] = [];
let route: (url: string, init?: any) => { status: number; body: string } = () => ({ status: 404, body: '' });
g.fetch = async (url: string, init?: any) => { calls.push({ url, init }); const r = route(url, init); return { status: r.status, ok: r.status < 300, text: async () => r.body }; };
const none = { qrzUser: '', qrzPass: '', hamqthUser: '', hamqthPass: '', hamqthKey: '' };

ok(baseCall('') === '' && baseCall('/') === '', 'no call: empty, not undefined (Jan 2027: the activation strip crashed with the callsign cleared)');
ok(baseCall('K7STY/P') === 'K7STY' && baseCall('VE3/K7STY') === 'K7STY' && baseCall('W1AW/7') === 'W1AW', 'base call strips prefixes/suffixes');

route = () => ({ status: 200, body: '{"call": "K7STY", "home_call": "K7STY", "name": "Ivan E Moore, II", "qth": "Chandler", "grid": "DM43CF", "latitude": 33.235041, "longitude": -111.807191, "country": "United States of America"}' });
let r = await lookupCall('K7STY', 'spothole', 'none', none, false);
ok(r.ok && r.info.name === 'Ivan E Moore, II' && r.info.qth === 'Chandler' && r.info.grid === 'DM43cf' && r.info.lat! > 33, 'Spothole lookup');

route = () => ({ status: 200, body: '{"hamdb":{"version":"1","callsign":{"call":"W1AW","class":"","expires":"02/26/2031","status":"A","grid":"FN31pr","lat":"41.7146626","lon":"-72.7284655","fname":"","mi":"","name":"ARRL HQ OPERATORS CLUB","suffix":"","addr1":"225 MAIN ST","addr2":"NEWINGTON","state":"CT","zip":"06111","country":"United States"},"messages":{"status":"OK"}}}' });
r = await lookupCall('W1AW', 'hamdb', 'none', none, false);
ok(r.ok && r.info.name === 'ARRL HQ OPERATORS CLUB' && r.info.qth === 'Newington, CT' && r.info.state === 'CT' && r.info.grid === 'FN31pr', 'HamDB lookup');
route = () => ({ status: 200, body: '{"hamdb":{"version":"1","callsign":{"call":"NOT_FOUND"},"messages":{"status":"NOT_FOUND"}}}' });
r = await lookupCall('ZZ9ZZZ', 'hamdb', 'none', none, false);
ok(!r.ok && r.notFound === true, 'HamDB not found');

route = () => ({ status: 200, body: '{"status":"VALID","type":"CLUB","current":{"callsign":"W1AW","operClass":""},"name":"ARRL HQ OPERATORS CLUB","address":{"line1":"225 MAIN ST","line2":"NEWINGTON, CT 06111","attn":""},"location":{"latitude":"41.714707","longitude":"-72.728411","gridsquare":"FN31pr"}}' });
r = await lookupCall('W1AW', 'callook', 'none', none, false);
ok(r.ok && r.info.qth === 'Newington, CT' && r.info.state === 'CT' && r.info.grid === 'FN31pr', 'Callook lookup');

// QRZ: login then lookup; expired session triggers one re-login
clearCallbookSession(); calls.length = 0;
let sessions = 0;
route = (url) => {
  if (url.includes('username=')) { sessions++; return { status: 200, body: `<?xml version="1.0"?><QRZDatabase version="1.34"><Session><Key>KEY${sessions}</Key><Count>1</Count></Session></QRZDatabase>` }; }
  if (url.includes('s=KEY1')) return { status: 200, body: '<?xml version="1.0"?><QRZDatabase><Session><Error>Session Timeout</Error></Session></QRZDatabase>' };
  return { status: 200, body: '<?xml version="1.0" ?><QRZDatabase version="1.34"><Callsign><call>AA7BQ</call><fname>FRED L</fname><name>LLOYD</name><addr1>8711 E PINNACLE PEAK RD 193</addr1><addr2>SCOTTSDALE</addr2><state>AZ</state><zip>85255</zip><country>United States</country><lat>34.23456</lat><lon>-112.34356</lon><grid>DM32af</grid><county>Maricopa</county></Callsign><Session><Key>KEY2</Key></Session></QRZDatabase>' };
};
r = await lookupCall('AA7BQ', 'qrz', 'none', { ...none, qrzUser: 'K7STY', qrzPass: 'secret' }, false);
ok(r.ok && r.info.name === 'FRED L LLOYD' && r.info.qth === 'Scottsdale, AZ' && r.info.grid === 'DM32af' && r.info.county === 'Maricopa', 'QRZ lookup');
ok(sessions === 2 && calls[0].url.startsWith('https://xmldata.qrz.com/xml/current/?username=K7STY;password=secret;agent=DitDahDeck'), 'QRZ re-login after session timeout');
route = () => ({ status: 200, body: '<QRZDatabase><Session><Error>Invalid username and/or password</Error></Session></QRZDatabase>' });
clearCallbookSession();
r = await lookupCall('AA7BQ', 'qrz', 'none', { ...none, qrzUser: 'x', qrzPass: 'y' }, false);
ok(!r.ok && /Invalid username/.test(r.error), 'QRZ bad password message');

// HamQTH v2: token login, Bearer header, documented fields
clearCallbookSession(); calls.length = 0;
route = (url, init) => {
  if (url.endsWith('/api/v2/login')) return JSON.parse(init.body).password === 'pw' ? { status: 200, body: '{"token":"tok123","expiresIn":3600}' } : { status: 401, body: '' };
  if (init?.headers?.Authorization !== 'Bearer tok123' && init?.headers?.Authorization !== 'Bearer hqk_abc') return { status: 401, body: '' };
  if (url.includes('/ZZ9ZZZ')) return { status: 404, body: '{"title":"Not found"}' };
  return { status: 200, body: '{"callsign":"OK2CQR","nick":"Petr","name":"Petr Hlozek","qth":"Hradec Kralove","country":"Czech Republic","location":{"lat":50.2,"lon":15.8,"grid":"JO70sf"},"address":{"name":"Petr Hlozek","city":"Hradec Kralove"},"region":{"usState":"","usCounty":""}}' };
};
r = await lookupCall('OK2CQR', 'hamqth', 'none', { ...none, hamqthUser: 'K7STY', hamqthPass: 'pw' }, false);
ok(r.ok && r.info.name === 'Petr Hlozek' && r.info.qth === 'Hradec Kralove' && r.info.grid === 'JO70sf' && r.info.country === 'Czech Republic', 'HamQTH v2 lookup');
ok(calls[1].url === 'https://www.hamqth.com/api/v2/callbook/OK2CQR?app=DitDahDeck', 'HamQTH callbook URL + app name');
r = await lookupCall('OK2CQR', 'hamqth', 'none', { ...none, hamqthKey: 'hqk_abc' }, false);
ok(r.ok, 'HamQTH API key works without login');
r = await lookupCall('ZZ9ZZZ', 'hamqth', 'none', { ...none, hamqthKey: 'hqk_abc' }, false);
ok(!r.ok && r.notFound === true, 'HamQTH not found');

// Fallback + cache
route = (url) => url.includes('hamdb') ? { status: 200, body: '{"hamdb":{"callsign":{"call":"NOT_FOUND"},"messages":{"status":"NOT_FOUND"}}}' }
  : { status: 200, body: '{"call":"G4ABC","name":"Graham","qth":"Oxford","country":"England","grid":"IO91ir"}' };
r = await lookupCall('G4ABC', 'hamdb', 'spothole', none);
ok(r.ok && r.info.source === 'Spothole' && r.info.name === 'Graham', 'falls back when primary has no record');
calls.length = 0;
r = await lookupCall('G4ABC/P', 'hamdb', 'spothole', none);
ok(r.ok && calls.length === 0, 'second lookup served from cache (portable suffix ignored)');

console.log(failed ? `\n${failed} FAILED` : '\nAll callbook tests passed');
g.process.exit(failed ? 1 : 0);
