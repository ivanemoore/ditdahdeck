// Where you may transmit: the band's allocation in your IARU region (region.ts), and your licence (Settings → Station →
// Licence). A US class adds the FCC Part 97.301/97.305 segments: CW anywhere in your segments, data (FT8, RTTY, PSK…)
// only in the CW/data segments, phone only in the phone segments. Canada, the UK, New Zealand, Australia and Japan regulate bands, not
// modes (their band plans are voluntary): those licences check which bands the class may use. Germany and South Africa
// too; India's Restricted grade also limits the modes (phone only on HF, no Morse). Elsewhere, until someone
// writes it up, the check is your region's band edges.
import { bandOf } from './bands';
import { allocation, currentRegion } from './region';

type UsLicence = 'tech' | 'general' | 'extra';
export type Licence = UsLicence | 'CA-basic' | 'CA-honours' | 'CA-advanced' | 'GB-foundation' | 'GB-intermediate' | 'GB-full' | 'NZ-new' | 'NZ-general'
  | 'AU-foundation' | 'AU-standard' | 'AU-advanced' | 'JP-1' | 'JP-2' | 'JP-3' | 'JP-4' | 'DE-N' | 'DE-E' | 'DE-A' | 'ZA-B' | 'ZA-A'
  | 'IN-restricted' | 'IN-general' | 'BR-C' | 'BR-B' | 'BR-A' | 'FR' | 'FR-3' | 'IT-A' | 'ES' | 'NL-N' | 'NL-F' | 'PL-3' | 'PL-1' | 'PL-1x'
  | 'BE-C' | 'BE-B' | 'BE-A' | 'AT-3' | 'AT-1' | 'CH-HB3' | 'CH-HB9' | 'SE-entry' | 'SE' | 'DK-D' | 'DK-B' | 'DK-A' | 'FI-basic' | 'FI-general';
interface OtherLicence { name: string; who: string; /** Bands below this are off limits (Canada's Basic: above 30 MHz only). */ minHz?: number; /** Ranges off limits. */ notHz?: [number, number][]; /** Only these ranges (Hz), where the licence lists its frequencies. */ onlyHz?: [number, number][]; /** No Morse (Japan's 4th class). */ noCw?: boolean; /** Phone only below this (India's Restricted grade on HF). */ phoneOnlyBelowHz?: number; why?: string; maxW?: number }
/** Germany's bands from 23 cm up (Klassen E and A). */
const DE_MICRO: [number, number][] = [[1240e6, 1300e6], [2320e6, 2450e6], [3400e6, 3475e6], [5650e6, 5850e6], [10e9, 10.5e9], [24e9, 24.25e9], [47e9, 47.2e9], [76e9, 81e9],
  [122.25e9, 123e9], [134e9, 141e9], [241e9, 250e9]];
/** Brazil: everything from 6 m up is open to every class (Ato 926/2024, Table I); the region's band edges still apply. */
const BR_UP: [number, number][] = [[50e6, 300e9]];
/** Europe's bands from 23 cm up (France, Spain). */
const EU_MICRO: [number, number][] = [[1240e6, 1300e6], [2300e6, 2450e6], [5650e6, 5850e6], [10e9, 10.5e9], [24e9, 24.25e9], [47e9, 47.2e9], [76e9, 81.5e9], [122.25e9, 123e9], [134e9, 141e9], [241e9, 250e9]];
/** Denmark's bands (BEK 1423/2025 bilag 4), for categories A and B. */
const DK_ALL: [number, number][] = [[135.7e3, 137.8e3], [472e3, 479e3], [1.81e6, 2e6], [3.5e6, 3.8e6], [5.25e6, 5.45e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6],
  [18.068e6, 18.168e6], [21e6, 21.45e6], [24.89e6, 24.99e6], [28e6, 29.7e6], [50e6, 52e6], [69.8875e6, 70.0625e6], [70.0875e6, 70.5125e6], [144e6, 146e6], [432e6, 438e6], [1240e6, 300e9]];
/** Finland's bands (Traficom's summary of regulation 4, 15 Aug 2025). */
const FI_ALL: [number, number][] = [[135.7e3, 137.8e3], [472e3, 479e3], [1.81e6, 2e6], [3.5e6, 3.8e6], [5.3515e6, 5.3665e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6],
  [18.068e6, 18.168e6], [21e6, 21.45e6], [24.89e6, 24.99e6], [28e6, 29.7e6], [50e6, 52e6], [70e6, 70.3e6], [144e6, 146e6], [432e6, 438e6], [1240e6, 1300e6], [2300e6, 300e9]];
const OTHER: Record<Exclude<Licence, UsLicence>, OtherLicence> = {
  'CA-basic': { name: 'Canada Basic', who: 'a Canadian Basic operator', minHz: 30e6, why: 'Basic qualification alone is for bands above 30 MHz (Basic with Honours, Morse or Advanced opens HF)' },
  'CA-honours': { name: 'Canada Basic with Honours', who: 'a Canadian Basic with Honours operator' },
  'CA-advanced': { name: 'Canada Advanced', who: 'a Canadian Advanced operator' },
  'GB-foundation': { name: 'UK Foundation', who: 'a UK Foundation licensee', maxW: 25 },
  'GB-intermediate': { name: 'UK Intermediate', who: 'a UK Intermediate licensee', maxW: 100 },
  'GB-full': { name: 'UK Full', who: 'a UK Full licensee', maxW: 1000 },
  'NZ-new': { name: 'New Zealand (first 3 months)', who: 'a new New Zealand operator', notHz: [[5e6, 25e6]], why: 'HF between 5 and 25 MHz opens after 3 months and 50 logged contacts' },
  'NZ-general': { name: 'New Zealand General', who: 'a New Zealand operator' },
  // Australia: the ACMA's Amateur Stations Class Licence 2023, Schedule 2 tables A, B and C (from 19 Feb 2024).
  'AU-foundation': { name: 'Australia Foundation', who: 'an Australian Foundation operator', maxW: 10, why: 'Foundation has 80 m (3.5–3.7), 40 m, 15 m, 10 m, 2 m and 70 cm',
    onlyHz: [[3.5e6, 3.7e6], [7e6, 7.3e6], [21e6, 21.45e6], [28e6, 29.7e6], [144e6, 148e6], [430e6, 450e6]] },
  'AU-standard': { name: 'Australia Standard', who: 'an Australian Standard operator', maxW: 100, why: 'Standard adds 20 m, 6 m and microwave bands to Foundation\'s',
    onlyHz: [[3.5e6, 3.7e6], [7e6, 7.3e6], [14e6, 14.35e6], [21e6, 21.45e6], [28e6, 29.7e6], [50e6, 54e6], [144e6, 148e6], [430e6, 450e6], [1240e6, 1300e6], [2400e6, 2450e6], [5650e6, 5850e6]] },
  'AU-advanced': { name: 'Australia Advanced', who: 'an Australian Advanced operator', maxW: 400, why: 'Australia\'s 160 m is 1.8–1.875 MHz and 80 m is 3.5–3.7 and 3.776–3.8 MHz',
    onlyHz: [[135.7e3, 137.8e3], [472e3, 479e3], [1.8e6, 1.875e6], [3.5e6, 3.7e6], [3.776e6, 3.8e6], [7e6, 7.3e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [18.068e6, 18.168e6], [21e6, 21.45e6],
      [24.89e6, 24.99e6], [28e6, 29.7e6], [50e6, 54e6], [144e6, 148e6], [430e6, 450e6], [1240e6, 1300e6], [2300e6, 2302e6], [2400e6, 2450e6], [3300e6, 3600e6], [5650e6, 5850e6], [10e9, 10.5e9], [24e9, 24.25e9]] },
  // Japan (MIC): the operator class sets the power and, for 3rd and 4th class, which bands.
  'JP-1': { name: 'Japan 1st class', who: 'a Japanese 1st class operator', maxW: 1000 },
  'JP-2': { name: 'Japan 2nd class', who: 'a Japanese 2nd class operator', maxW: 200 },
  'JP-3': { name: 'Japan 3rd class', who: 'a Japanese 3rd class operator', maxW: 50, notHz: [[8e6, 18e6]], why: '3rd class is for frequencies below 8 MHz and from 18 MHz up (not 30 m or 20 m)' },
  // Germany (BNetzA): AFuV Anlage 1, as amended from 24 June 2024 (Klasse N new). Power is per band; the highest is used.
  'DE-N': { name: 'Germany Klasse N', who: 'a Klasse N operator', maxW: 10, why: 'Klasse N has 10 m, 2 m and 70 cm (10 W ERP on 10 m, 6.1 W ERP on 2 m and 70 cm)',
    onlyHz: [[28e6, 29.7e6], [144e6, 146e6], [430e6, 440e6]] },
  'DE-E': { name: 'Germany Klasse E', who: 'a Klasse E operator', maxW: 100, why: 'Klasse E has 160 m, 80 m, 15 m, 10 m, 2 m, 70 cm and 23 cm up (no 60, 40, 30, 20, 17, 12 or 6 m)',
    onlyHz: [[1.81e6, 2e6], [3.5e6, 3.8e6], [21e6, 21.45e6], [28e6, 29.7e6], [144e6, 146e6], [430e6, 440e6], ...DE_MICRO] },
  'DE-A': { name: 'Germany Klasse A', who: 'a Klasse A operator', maxW: 750, why: 'Germany\'s 60 m is 5351.5–5366.5 kHz, 40 m 7.0–7.2 MHz and 6 m 50–52 MHz',
    onlyHz: [[135.7e3, 137.8e3], [472e3, 479e3], [1.81e6, 2e6], [3.5e6, 3.8e6], [5.3515e6, 5.3665e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [18.068e6, 18.168e6],
      [21e6, 21.45e6], [24.89e6, 24.99e6], [28e6, 29.7e6], [50e6, 52e6], [70.15e6, 70.21e6] /* a yearly allowance by Verfügung, not in Anlage 1 */, [144e6, 146e6], [430e6, 440e6], ...DE_MICRO] },
  // South Africa (ICASA): Radio Frequency Spectrum Regulations, Annexure I (amended 2021). Class B (ZU) is the young
  // operators' licence: 100 W on 80 m, 40 m, two parts of 10 m, 2 m and 70 cm.
  'ZA-B': { name: 'South Africa Class B (ZU)', who: 'a Class B (ZU) operator', maxW: 100, why: 'Class B has 80 m, 40 m, 10 m (28.05–28.15 and 28.3–28.5 MHz), 2 m and 70 cm',
    onlyHz: [[3.5e6, 3.8e6], [7e6, 7.2e6], [28.05e6, 28.15e6], [28.3e6, 28.5e6], [144e6, 146e6], [430e6, 440e6]] },
  'ZA-A': { name: 'South Africa Class A', who: 'a South African Class A operator', maxW: 1000, why: 'South Africa\'s 80 m is 3.5–3.8 MHz and 40 m 7.0–7.2 MHz',
    onlyHz: [[135.7e3, 137.8e3], [472e3, 479e3], [1.81e6, 2e6], [3.5e6, 3.8e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [18.068e6, 18.168e6], [21e6, 21.45e6],
      [24.89e6, 24.99e6], [28e6, 30e6], [50e6, 54e6], [70e6, 70.3e6], [144e6, 146e6], [430e6, 440e6], [1240e6, 1300e6], [2300e6, 2450e6], [5650e6, 5850e6], [10e9, 10.5e9], [24e9, 24.25e9]] },
  // India (WPC): the authorised bands, power and emissions for the two grades. Restricted: phone only on HF (A3E, J3E…)
  // at 50 W, FM and data on 6 m, 2 m and 70 cm at 10 W, no Morse (old Grade II licensees may use it: leave it unset).
  'IN-restricted': { name: 'India Restricted', who: 'an Indian Restricted grade operator', maxW: 50, noCw: true, phoneOnlyBelowHz: 30e6,
    why: 'Restricted grade is phone only on HF (no 30 m), FM and data on 6 m, 2 m and 70 cm, and no Morse',
    onlyHz: [[1.8e6, 1.825e6], [3.5e6, 3.7e6], [3.89e6, 3.9e6], [7e6, 7.2e6], [14e6, 14.35e6], [18.068e6, 18.168e6], [21e6, 21.45e6], [24.89e6, 24.99e6], [28e6, 29.7e6],
      [50e6, 54e6], [144e6, 146e6], [434e6, 438e6]] },
  'IN-general': { name: 'India General', who: 'an Indian General grade operator', maxW: 400, why: 'India\'s 160 m is 1.8–1.825 MHz and 80 m 3.5–3.7 and 3.89–3.9 MHz',
    onlyHz: [[1.8e6, 1.825e6], [3.5e6, 3.7e6], [3.89e6, 3.9e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [18.068e6, 18.168e6], [21e6, 21.45e6], [24.89e6, 24.99e6],
      [28e6, 29.7e6], [50e6, 54e6], [144e6, 146e6], [434e6, 438e6], [5725e6, 5840e6]] },
  // Brazil (Anatel): Ato nº 926/2024, Table I (which bands each class has) and the class power limits (average power at
  // the transmitter: C 100 W, B 1,000 W, A 1,500 W).
  'BR-C': { name: 'Brazil Classe C', who: 'a Classe C operator', maxW: 100, why: 'Classe C has 160 m to 1.85 MHz, 80 m to 3.8 MHz, 40 m to 7.047 MHz, 15 m to 21.15 MHz, 12 m, 10 m and 6 m up (no 60, 30, 20 or 17 m)',
    onlyHz: [[135.7e3, 137.8e3], [472e3, 479e3], [1.8e6, 1.85e6], [3.5e6, 3.8e6], [7e6, 7.047e6], [21e6, 21.15e6], [24.89e6, 24.99e6], [28e6, 29.7e6], ...BR_UP] },
  'BR-B': { name: 'Brazil Classe B', who: 'a Classe B operator', maxW: 1000, why: 'Classe B adds the rest of 40 m and 15 m to 21.3 MHz (no 60, 30, 20 or 17 m; 160 m to 1.85 and 80 m to 3.8 MHz)',
    onlyHz: [[135.7e3, 137.8e3], [472e3, 479e3], [1.8e6, 1.85e6], [3.5e6, 3.8e6], [7e6, 7.3e6], [21e6, 21.3e6], [24.89e6, 24.99e6], [28e6, 29.7e6], ...BR_UP] },
  'BR-A': { name: 'Brazil Classe A', who: 'a Classe A operator', maxW: 1500, why: 'Classe A has every band' },
  // France (ARCEP decision 2019-1412): one certificate now (the old classes 1 and 2), 500 W below 28 MHz, 250 W on 10 m,
  // 120 W above 29.7 MHz (the highest is used); class 3 (the old novice class, still held) is 2 m only at 10 W.
  'FR': { name: 'France', who: 'a French operator', maxW: 500, why: 'France\'s 160 m is 1.81–1.85 MHz, 80 m 3.5–3.8 MHz, 40 m 7.0–7.2 MHz and 6 m 50–52 MHz (500 W below 28 MHz, 250 W on 10 m, 120 W above)',
    onlyHz: [[135.7e3, 137.8e3], [472e3, 479e3], [1.81e6, 1.85e6], [3.5e6, 3.8e6], [5.3515e6, 5.3665e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [18.068e6, 18.168e6],
      [21e6, 21.45e6], [24.89e6, 24.99e6], [28e6, 29.7e6], [50e6, 52e6], [144e6, 146e6], [430e6, 440e6], ...EU_MICRO] },
  'FR-3': { name: 'France class 3 (old novice)', who: 'a French class 3 operator', maxW: 10, why: 'class 3 is 2 m only (144–146 MHz, 10 W)', onlyHz: [[144e6, 146e6]] },
  // Italy (Codice delle comunicazioni elettroniche, allegato 26, and the national frequency plan): one class A, 500 W PEP.
  // 160 m is 1830–1850 kHz in Italy. (A class N for new operators is in the law; its bands aren't set yet.)
  'IT-A': { name: 'Italy classe A', who: 'an Italian operator', maxW: 500, why: 'Italy\'s 160 m is 1.83–1.85 MHz, 80 m 3.5–3.8 MHz and 40 m 7.0–7.2 MHz',
    onlyHz: [[135.7e3, 137.8e3], [472e3, 479e3], [1.83e6, 1.85e6], [3.5e6, 3.8e6], [5.3515e6, 5.3665e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [18.068e6, 18.168e6],
      [21e6, 21.45e6], [24.89e6, 24.99e6], [28e6, 29.7e6], [50e6, 52e6], [144e6, 146e6], [430e6, 440e6], ...EU_MICRO] },
  // Spain (Orden IET/1311/2013, Anexo I): one class, 1 kW PEP on HF. 160 m above 1.85 MHz only by a yearly
  // authorisation (it has been renewed each year), 6 m 50–52 MHz (IR-55).
  'ES': { name: 'Spain', who: 'a Spanish operator', maxW: 1000, why: 'Spain\'s 80 m is 3.5–3.8 MHz, 40 m 7.0–7.2 MHz and 6 m 50–52 MHz',
    onlyHz: [[135.7e3, 137.8e3], [472e3, 479e3], [1.81e6, 2e6], [3.5e6, 3.8e6], [5.3515e6, 5.3665e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [18.068e6, 18.168e6],
      [21e6, 21.45e6], [24.89e6, 24.99e6], [28e6, 29.7e6], [50e6, 52e6], [144e6, 146e6], [430e6, 440e6], ...EU_MICRO] },
  // Netherlands (RDI, Regeling gebruik van frequentieruimte zonder vergunning en zonder meldingsplicht 2015): N since
  // the 2021 review has all of 40 m and 10 m and, from 2024, all of 20 m at 100 W PEP, and 2 m and 70 cm at 25 W. F: 400 W.
  'NL-N': { name: 'Netherlands N (novice)', who: 'an N-registration holder', maxW: 100, why: 'N has 40 m, 20 m and 10 m (100 W PEP), 2 m and 70 cm (25 W)',
    onlyHz: [[7e6, 7.2e6], [14e6, 14.35e6], [28e6, 29.7e6], [144e6, 146e6], [430e6, 440e6]] },
  'NL-F': { name: 'Netherlands F (full)', who: 'an F-registration holder', maxW: 400, why: 'F has every band' },
  // Poland (UKE; Rozporządzenie Ministra Cyfryzacji 2026, poz. 406): category 3 (class C or D certificate) is 100 W on
  // the bands it lists; category 1 (class A or B) is 500 W on every band, 1500 W with the additional permit.
  'PL-3': { name: 'Poland category 3 (class C)', who: 'a category 3 operator', maxW: 100, why: 'category 3 has 160 m, 80 m, 40 m, 30 m, 20 m, 17 m, 15 m, 12 m, 10 m, 2 m, 70 cm and 3 cm (no 60 m or 6 m)',
    onlyHz: [[1.81e6, 2e6], [3.5e6, 3.8e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [18.068e6, 18.168e6], [21e6, 21.45e6], [24.89e6, 24.99e6], [28e6, 29.7e6],
      [144e6, 146e6], [430e6, 440e6], [10e9, 10.5e9]] },
  'PL-1': { name: 'Poland category 1 (class A)', who: 'a category 1 operator', maxW: 500, why: 'category 1 has every band at 500 W' },
  'PL-1x': { name: 'Poland category 1 + additional permit', who: 'a category 1 operator with the additional permit', maxW: 1500, why: 'the additional permit allows up to 1500 W' },
  // Belgium (BIPT, as the UBA publishes it): ON3 (class C) 25 W, ON2 (class B) 100 W on HF and 6 m, 50 W on 2 m and
  // 70 cm; class A (ON1, ON4–ON9) 1500 W on most bands.
  'BE-C': { name: 'Belgium ON3 (class C)', who: 'an ON3 operator', maxW: 25, why: 'ON3 has 80, 40, 30, 20, 15 and 10 m at 25 W, and 2 m and 70 cm at 50 W (no 160, 17, 12 or 6 m)',
    onlyHz: [[3.5e6, 3.8e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [21e6, 21.45e6], [28e6, 29.7e6], [144e6, 146e6], [430e6, 440e6]] },
  'BE-B': { name: 'Belgium ON2 (class B)', who: 'an ON2 operator', maxW: 100, why: 'ON2 has 160 m to 10 m and 6 m at 100 W, and 2 m and 70 cm at 50 W (no 60 m or 4 m)',
    onlyHz: [[1.81e6, 2e6], [3.5e6, 3.8e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [18.068e6, 18.168e6], [21e6, 21.45e6], [24.89e6, 24.99e6], [28e6, 29.7e6],
      [50e6, 52e6], [144e6, 146e6], [430e6, 440e6]] },
  'BE-A': { name: 'Belgium class A (ON4–ON9)', who: 'a Belgian class A operator', maxW: 1500, why: 'Belgium\'s 6 m is 50–52 MHz (200 W) and 4 m 70.1125–70.4125 MHz (50 W)',
    onlyHz: [[135.7e3, 137.8e3], [472e3, 479e3], [1.81e6, 2e6], [3.5e6, 3.8e6], [5.3515e6, 5.3665e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [18.068e6, 18.168e6],
      [21e6, 21.45e6], [24.89e6, 24.99e6], [28e6, 29.7e6], [50e6, 52e6], [70.1125e6, 70.4125e6], [144e6, 146e6], [430e6, 440e6], ...EU_MICRO] },
  // Austria (AFV § 8; Frequenznutzungsverordnung Anlage 4, 2023): class 3 is 2 m and 70 cm only; class 1 every band
  // (400 W, 1 kW on request after a year on 80 to 10 m: the higher figure is used).
  'AT-3': { name: 'Austria class 3', who: 'a class 3 operator', maxW: 100, why: 'class 3 is 2 m and 70 cm only', onlyHz: [[144e6, 146e6], [430e6, 440e6]] },
  'AT-1': { name: 'Austria class 1', who: 'an Austrian class 1 operator', maxW: 1000, why: 'class 1 has every band (400 W, or 1 kW where granted)' },
  // Switzerland (BAKOM, OUUS Art. 6): HB3 (novice) 100 W on 160, 80, 15 and 10 m and 50 W on 2 m and 70 cm; HB9 1000 W.
  'CH-HB3': { name: 'Switzerland HB3 (novice)', who: 'an HB3 operator', maxW: 100, why: 'HB3 has 160, 80, 15 and 10 m at 100 W, and 2 m and 70 cm at 50 W',
    onlyHz: [[1.81e6, 2e6], [3.5e6, 3.8e6], [21e6, 21.45e6], [28e6, 29.7e6], [144e6, 146e6], [430e6, 440e6]] },
  'CH-HB9': { name: 'Switzerland HB9', who: 'an HB9 operator', maxW: 1000, why: 'HB9 has every band' },
  // Sweden (PTS, PTSFS 2025:1): the entry certificate (instegscertifikat) is 25 W on 40, 20, 15, 10, 6 and 2 m; the
  // full certificate 200 W PEP on most bands (70 cm is 432–438 MHz in Sweden).
  'SE-entry': { name: 'Sweden entry certificate', who: 'an entry-certificate holder', maxW: 25, why: 'the entry certificate has 40, 20, 15, 10, 6 and 2 m at 25 W',
    onlyHz: [[7e6, 7.2e6], [14e6, 14.35e6], [21e6, 21.45e6], [28e6, 29.7e6], [50e6, 52e6], [144e6, 146e6]] },
  'SE': { name: 'Sweden', who: 'a Swedish operator', maxW: 200, why: 'Sweden\'s 70 cm is 432–438 MHz, 6 m 50–52 MHz (200 W PEP on most bands)',
    onlyHz: [[135.7e3, 137.8e3], [472e3, 479e3], [1.81e6, 2e6], [3.5e6, 3.8e6], [5.3515e6, 5.3665e6], [7e6, 7.2e6], [10.1e6, 10.15e6], [14e6, 14.35e6], [18.068e6, 18.168e6],
      [21e6, 21.45e6], [24.89e6, 24.99e6], [28e6, 29.7e6], [50e6, 52e6], [144e6, 146e6], [432e6, 438e6], [1240e6, 1300e6], [2300e6, 300e9]] },
  // Denmark (Digitaliseringsstyrelsen, BEK nr. 1423 of 25 Nov 2025, bilag 4): category D is 6 m up (50 W; 4 m 25 W);
  // B 100 W and A 1000 W on every band (160 m above 1.85 MHz at 10 W; 60 m 5250–5450 kHz).
  'DK-D': { name: 'Denmark category D', who: 'a category D operator', maxW: 50, why: 'category D is 6 m and up (50 W; 25 W on 4 m)',
    onlyHz: [[50e6, 52e6], [69.8875e6, 70.0625e6], [70.0875e6, 70.5125e6], [144e6, 146e6], [432e6, 438e6], [1240e6, 300e9]] },
  'DK-B': { name: 'Denmark category B', who: 'a category B operator', maxW: 100, why: 'category B has every band at 100 W (10 W above 1.85 MHz on 160 m)',
    onlyHz: [...DK_ALL] },
  'DK-A': { name: 'Denmark category A', who: 'a category A operator', maxW: 1000, why: 'Denmark\'s 70 cm is 432–438 MHz and 60 m 5250–5450 kHz',
    onlyHz: [...DK_ALL] },
  // Finland (Traficom, radio frequency regulation 4 and its summary of 15 Aug 2025): both classes have every band; the
  // basic class is 120 W below 30 MHz (30 W above, 120 W SSB), the general class 1500 W. 70 cm is 432–438 MHz.
  'FI-basic': { name: 'Finland basic class', who: 'a basic-class operator', maxW: 120, why: 'the basic class is 120 W below 30 MHz, 30 W above (120 W with SSB)', onlyHz: [...FI_ALL] },
  'FI-general': { name: 'Finland general class', who: 'a general-class operator', maxW: 1500, why: 'Finland\'s 6 m is 50–52 MHz, 4 m 70–70.3 MHz and 70 cm 432–438 MHz', onlyHz: [...FI_ALL] },
  'JP-4': { name: 'Japan 4th class', who: 'a Japanese 4th class operator', maxW: 10, noCw: true, notHz: [[8e6, 18.2e6]], why: '4th class has no 30 m, 20 m or 17 m (10 W on HF, 20 W above 30 MHz), and no Morse' },
};
/** The licences offered in Settings → Station, by country. */
export const LICENCE_CHOICES: { country: string; ids: Licence[] }[] = [
  { country: 'United States', ids: ['tech', 'general', 'extra'] },
  { country: 'Canada', ids: ['CA-basic', 'CA-honours', 'CA-advanced'] },
  { country: 'United Kingdom', ids: ['GB-foundation', 'GB-intermediate', 'GB-full'] },
  { country: 'New Zealand', ids: ['NZ-new', 'NZ-general'] },
  { country: 'Australia', ids: ['AU-foundation', 'AU-standard', 'AU-advanced'] },
  { country: 'Japan', ids: ['JP-4', 'JP-3', 'JP-2', 'JP-1'] },
  { country: 'Germany', ids: ['DE-N', 'DE-E', 'DE-A'] },
  { country: 'South Africa', ids: ['ZA-B', 'ZA-A'] },
  { country: 'India', ids: ['IN-restricted', 'IN-general'] },
  { country: 'Brazil', ids: ['BR-C', 'BR-B', 'BR-A'] },
  { country: 'France', ids: ['FR-3', 'FR'] },
  { country: 'Italy', ids: ['IT-A'] },
  { country: 'Spain', ids: ['ES'] },
  { country: 'Netherlands', ids: ['NL-N', 'NL-F'] },
  { country: 'Poland', ids: ['PL-3', 'PL-1', 'PL-1x'] },
  { country: 'Belgium', ids: ['BE-C', 'BE-B', 'BE-A'] },
  { country: 'Austria', ids: ['AT-3', 'AT-1'] },
  { country: 'Switzerland', ids: ['CH-HB3', 'CH-HB9'] },
  { country: 'Sweden', ids: ['SE-entry', 'SE'] },
  { country: 'Denmark', ids: ['DK-D', 'DK-B', 'DK-A'] },
  { country: 'Finland', ids: ['FI-basic', 'FI-general'] },
];
export const isUsLicence = (l: string | undefined): l is UsLicence => l === 'tech' || l === 'general' || l === 'extra';
/** A licence's power limit (W), where the licence sets one we know. */
export const licenceMaxW = (l: Licence | undefined | '') => (l && !isUsLicence(l) ? OTHER[l]?.maxW : undefined);

/**
 * US stations in Hawaii, Alaska west of 130° W and the Pacific territories (ITU Region 2 west of 130° W or south of
 * 20° N), and those in Regions 1 and 3, may also use phone on 7.075–7.100 MHz (General and above; § 97.307(f)(11)).
 */
let usPacific = false;
export function setPrivilegeLocation(lat: number | null, lon: number | null) {
  usPacific = currentRegion() !== 2 || (lat !== null && lon !== null && (lon < -130 || lat < 20));
}
export type TxKind = 'cw' | 'data' | 'phone';
type Seg = [lo: number, hi: number, kinds: string]; // kinds: c = CW, d = data, p = phone
const k = (n: number) => n * 1000;
// kHz. Each band's segments for the class; a band missing = no privileges there.
const US: Record<UsLicence, Record<string, Seg[]>> = {
  extra: {
    '160': [[1800, 2000, 'cdp']], '80': [[3500, 3600, 'cd'], [3600, 4000, 'cp']], '60': [[5330.5, 5406.5, 'cdp']],
    '40': [[7000, 7125, 'cd'], [7125, 7300, 'cp']], '30': [[10100, 10150, 'cd']], '20': [[14000, 14150, 'cd'], [14150, 14350, 'cp']],
    '17': [[18068, 18110, 'cd'], [18110, 18168, 'cp']], '15': [[21000, 21200, 'cd'], [21200, 21450, 'cp']],
    '12': [[24890, 24930, 'cd'], [24930, 24990, 'cp']], '10': [[28000, 28300, 'cd'], [28300, 29700, 'cp']],
    '6': [[50000, 50100, 'c'], [50100, 54000, 'cdp']], '2': [[144000, 144100, 'c'], [144100, 148000, 'cdp']],
    '1.25': [[222000, 225000, 'cdp']], '70c': [[420000, 450000, 'cdp']],
  },
  general: {
    '160': [[1800, 2000, 'cdp']], '80': [[3525, 3600, 'cd'], [3800, 4000, 'cp']], '60': [[5330.5, 5406.5, 'cdp']],
    '40': [[7025, 7125, 'cd'], [7175, 7300, 'cp']], '30': [[10100, 10150, 'cd']], '20': [[14025, 14150, 'cd'], [14225, 14350, 'cp']],
    '17': [[18068, 18110, 'cd'], [18110, 18168, 'cp']], '15': [[21025, 21200, 'cd'], [21275, 21450, 'cp']],
    '12': [[24890, 24930, 'cd'], [24930, 24990, 'cp']], '10': [[28000, 28300, 'cd'], [28300, 29700, 'cp']],
    '6': [[50000, 50100, 'c'], [50100, 54000, 'cdp']], '2': [[144000, 144100, 'c'], [144100, 148000, 'cdp']],
    '1.25': [[222000, 225000, 'cdp']], '70c': [[420000, 450000, 'cdp']],
  },
  tech: {
    '80': [[3525, 3600, 'c']], '40': [[7025, 7125, 'c']], '15': [[21025, 21200, 'c']],
    '10': [[28000, 28300, 'cd'], [28300, 28500, 'cp']],
    '6': [[50000, 50100, 'c'], [50100, 54000, 'cdp']], '2': [[144000, 144100, 'c'], [144100, 148000, 'cdp']],
    '1.25': [[222000, 225000, 'cdp']], '70c': [[420000, 450000, 'cdp']],
  },
};
const CLASS_NAME: Record<UsLicence, string> = { tech: 'Technician', general: 'General', extra: 'Amateur Extra' };
/** A class's US segments on a band, with the Pacific 40 m phone allowance where it applies. */
function usSegs(l: UsLicence, band: string): Seg[] | undefined {
  const segs = US[l][band];
  if (!segs || band !== '40' || l === 'tech' || !usPacific) return segs;
  return [...segs, [7075, 7100, 'p']];
}
const KIND_NAME: Record<TxKind, string> = { cw: 'CW', data: 'data (digital modes)', phone: 'phone' };
const mhz = (hz: number) => (hz / 1e6).toFixed(3).replace(/0$/, '');

/** The frequencies a transmission covers: the dial for CW, the passband on the sideband side for SSB and data. */
export function txSpan(dialHz: number, mode: string): [number, number] {
  if (mode.startsWith('CW')) return [dialHz, dialHz];
  if (mode === 'LSB' || mode === 'DATA-L') return [dialHz - 2800, dialHz];
  if (mode === 'AM' || mode.startsWith('FM')) return [dialHz - 3000, dialHz + 3000];
  return [dialHz, dialHz + 2800];
}
/** CW, data or phone, from the radio's mode and whether a digital mode is sending. */
export function txKindOf(mode: string, digital: boolean): TxKind {
  if (mode.startsWith('CW')) return 'cw';
  if (digital || mode.startsWith('DATA') || mode === 'RTTY' || mode === 'PKT') return 'data';
  return 'phone';
}

/**
 * Why transmitting here would be outside your privileges, or null if it's fine. Without a licence class only the
 * band's allocation in your region is checked.
 */
export function privilegeProblem(licence: Licence | undefined | '', dialHz: number, mode: string, kind: TxKind): string | null {
  if (!dialHz) return null;
  const [lo, hi] = txSpan(dialHz, mode);
  const band = bandOf(dialHz);
  if (!band) return `${mhz(dialHz)} MHz isn't in an amateur band.`;
  const a = allocation(band.name);
  if (!a) return `${band.name} m isn't an amateur band in your IARU region (Settings → Station → Region).`;
  if (lo < a.lo || hi > a.hi) return `${mhz(dialHz)} MHz ${mode} goes outside the ${band.name} m band in your IARU region (${mhz(a.lo)}–${mhz(a.hi)} MHz).`;
  if (!licence) return null;
  if (!isUsLicence(licence)) {
    const o = OTHER[licence];
    if (!o) return null;
    if (o.minHz && lo < o.minHz) return `${band.name} m isn't open to ${o.who}: ${o.why ?? ''}.`;
    if (o.notHz?.some(([a, b]) => hi > a && lo < b)) return `${band.name} m isn't open to ${o.who}${licence === 'NZ-new' ? ' yet' : ''}: ${o.why ?? ''}.`;
    if (o.onlyHz && !o.onlyHz.some(([a, b]) => lo >= a && hi <= b)) {
      const al = allocation(band.name)!;
      const here = o.onlyHz.filter(([a, b]) => b > al.lo && a < al.hi);
      return here.length ? `${mhz(dialHz)} MHz is outside ${o.who}'s part of ${band.name} m (${here.map(([a, b]) => `${mhz(a)}–${mhz(b)}`).join(', ')} MHz).` : `${band.name} m isn't open to ${o.who}: ${o.why ?? ''}.`;
    }
    if (o.noCw && kind === 'cw') return `${o.who[0].toUpperCase()}${o.who.slice(1)} may not send Morse: ${o.why ?? ''}.`;
    if (o.phoneOnlyBelowHz && kind !== 'phone' && lo < o.phoneOnlyBelowHz) return `${o.who[0].toUpperCase()}${o.who.slice(1)} may only use phone on ${band.name} m: ${o.why ?? ''}.`;
    return null;
  }
  const segs = usSegs(licence, band.name);
  const who = `a US ${CLASS_NAME[licence]}`;
  if (!segs) return `${who} has no privileges on ${band.name} m.`;
  const c = kind === 'cw' ? 'c' : kind === 'data' ? 'd' : 'p';
  const fits = segs.filter((s) => s[2].includes(c));
  if (fits.some(([sl, sh]) => lo >= k(sl) && hi <= k(sh))) return null;
  const where = fits.length ? ` (${fits.map(([sl, sh]) => `${mhz(k(sl))}–${mhz(k(sh))}`).join(', ')} MHz)` : '';
  return fits.length
    ? `${mhz(dialHz)} MHz is outside ${who}'s ${KIND_NAME[kind]} privileges on ${band.name} m${where}.`
    : `${who} has no ${KIND_NAME[kind]} privileges on ${band.name} m.`;
}

/**
 * Could you answer this spot? Why not (the same reason as for transmitting there), or null. The spot's mode gives the
 * kind (CW, phone or data) and the sideband: LSB below 10 MHz for phone, USB for data. Unknown modes aren't judged.
 */
export function spotPrivilegeProblem(licence: Licence | undefined | '', sp: { freqHz: number; mode: string }): string | null {
  const m = (sp.mode || '').toUpperCase();
  if (!m || m === 'OTHER') return null;
  const phone = ['SSB', 'USB', 'LSB', 'AM', 'FM', 'PHONE', 'DV'].includes(m);
  const kind: TxKind = m === 'CW' ? 'cw' : phone ? 'phone' : 'data';
  const radioMode = kind === 'cw' ? 'CW' : m === 'AM' ? 'AM' : m === 'FM' ? 'FM' : m === 'LSB' || (phone && m !== 'USB' && sp.freqHz < 10e6 && !(sp.freqHz >= 5.33e6 && sp.freqHz <= 5.41e6)) ? 'LSB' : 'USB';
  return privilegeProblem(licence, sp.freqHz, radioMode, kind);
}

/**
 * Where on this band you may transmit this kind of signal (Hz), for the band map: your licence class's segments, or
 * with no class set, the whole band in your region. Plus the band's edges in your region.
 */
export function privilegeRanges(licence: Licence | undefined | '', bandName: string, kind: TxKind): { edges: [number, number] | null; ok: [number, number][] } {
  const a = allocation(bandName);
  if (!a) return { edges: null, ok: [] };
  if (!licence) return { edges: [a.lo, a.hi], ok: [[a.lo, a.hi]] };
  if (!isUsLicence(licence)) {
    const o = OTHER[licence];
    if (o && ((o.minHz && a.lo < o.minHz) || o.notHz?.some(([x, y]) => a.hi > x && a.lo < y) || (o.noCw && kind === 'cw') || (o.phoneOnlyBelowHz && kind !== 'phone' && a.lo < o.phoneOnlyBelowHz))) return { edges: [a.lo, a.hi], ok: [] };
    if (o?.onlyHz) return { edges: [a.lo, a.hi], ok: o.onlyHz.map(([x, y]) => [Math.max(x, a.lo), Math.min(y, a.hi)] as [number, number]).filter(([x, y]) => y > x) };
    return { edges: [a.lo, a.hi], ok: [[a.lo, a.hi]] };
  }
  const c = kind === 'cw' ? 'c' : kind === 'data' ? 'd' : 'p';
  const ok = (usSegs(licence, bandName) ?? []).filter((s) => s[2].includes(c)).map(([lo, hi]) => [Math.max(k(lo), a.lo), Math.min(k(hi), a.hi)] as [number, number]).filter(([lo, hi]) => hi > lo);
  // Neighbouring segments that both allow it read as one.
  const merged: [number, number][] = [];
  for (const r of ok.sort((x, y) => x[0] - y[0])) { const last = merged.at(-1); if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]); else merged.push([...r]); }
  return { edges: [a.lo, a.hi], ok: merged };
}
export const KIND_LABEL: Record<TxKind, string> = { cw: 'CW', data: 'data', phone: 'phone' };
export const licenceName = (l: Licence) => (isUsLicence(l) ? `US ${CLASS_NAME[l]}` : OTHER[l]?.name ?? l);

/** A spot saying the station listens elsewhere ("UP 5", "QSX 7.195", "split"): you'd answer on another frequency. */
export const isSplitSpot = (comment: string | undefined) => /\b(UP\s*\d*|QSX\b|SPLIT|LSN|LISTENING)\b/i.test(comment ?? '');
/**
 * Could you answer this spot, given that the station listens elsewhere? A split spot (UP, QSX…) is fine when you may
 * transmit that mode somewhere on its band: 'split'. Otherwise the reason it's outside your privileges, or null.
 */
export function spotAnswerable(licence: Licence | undefined | '', sp: { freqHz: number; mode: string; comment?: string }): { why: string | null; split: boolean } {
  const why = spotPrivilegeProblem(licence, sp);
  if (!why || !isSplitSpot(sp.comment)) return { why, split: false };
  const band = bandOf(sp.freqHz);
  const m = (sp.mode || '').toUpperCase();
  const kind: TxKind = m === 'CW' ? 'cw' : ['SSB', 'USB', 'LSB', 'AM', 'FM', 'PHONE', 'DV'].includes(m) ? 'phone' : 'data';
  return band && privilegeRanges(licence, band.name, kind).ok.length ? { why: null, split: true } : { why, split: false };
}
