import type { MeetingDetails, RodDoc, SourceItem } from '../../shared/types';
import { uid } from '../../shared/format';
import { EXEMPLAR_ROD, exemplarToText } from '../../shared/exemplar';
import { normalizeRod } from '../../shared/format';

export const SAMPLE_DETAILS: MeetingDetails = {
  department: 'Department of Sports',
  ministry: 'Ministry of Youth Affairs and Sports',
  event: 'India Sports Expo 2027',
  committee: 'Event Planning and Execution Committee Meeting',
  dateISO: '2026-12-08',
  mode: 'Virtual Meeting',
  venue: '',
  chairName: 'Shri R. Vineel Krishna',
  chairDesignation: 'Joint Secretary, Department of Sports',
  extraInstructions: '',
};

const SAMPLE_NOTES = `Handwritten notes – 18 Dec meeting (transcribed)
- CR 19 Jan 2027 (tentative) — Taj Palace dates limited; working day prefer karo; ITC / other options bhi check; Minister's Office se confirm.
- Logo: 2–3 revised variants, tagline options, balanced colour palette; Secretary + Hon'ble Minister ko bhejo.
- Event flow: concise, business-oriented, ~2 hours, afternoon; high-tea + networking; 1–2 focused panel discussions before Chief Guest arrival; media bytes podium pe hi, separate press conference nahi.
- Intl outreach: 8 roadshows + ISPO Beijing / SPOIS Hamburg; target April–May 2027.
- Domestic: 5 metro cities (Jalandhar, Meerut, Bengaluru, Chennai, Mumbai, Hyderabad, Ahmedabad, Kolkata, Bhubaneswar, Guwahati me se shortlist); Steering Committee se confirm.
- Brochure / media kit: readability + colour contrast; useful functional items.
- Steering Committee har fortnight, March 2027 tak; Sub-Committee points next agenda.
- Funding: Stage 01 BOQ ₹46.57 Cr (incl. GST); initial ~₹7.50 Cr; NSDF interim (₹42 lakh?) — heads Feb 2027 me banenge.
- KPMG knowledge partner: no advance, NeGD rates. SGEPC export promotion partner.
- Vote of thanks: JS (Sports) Shri R. Vineel Krishna.`;

const SAMPLE_DECK = `3rd Steering Committee Meeting – India Sports Expo 2027
15 December 2026 | Bharat Mandapam, New Delhi
Event: India Sports Expo 2027, 5–7 October 2027, Bharat Mandapam, New Delhi

Agenda
- Logo & branding: options reviewed; 2–3 refined variants to be developed; tagline options and a balanced colour palette; event name to remain prominent; shortlist to Secretary and Hon'ble Minister.
- Curtain Raiser: 19 January 2027 tentatively considered; venues explored include Bharat Mandapam, IHC and Ambedkar Bhawan; 1–2 panel discussions; media bytes at a designated podium; no separate press conference.
- International roadshows (8): HFA Las Vegas, SPOEX Seoul, FIBO Cologne, SportAccord Baku, TaiSPO Taipei, China Sport Show Chengdu, SPORTEC Tokyo, Vietnam Sport Show Ho Chi Minh City; marquee events: ISPO Beijing, SPOIS Hamburg; to be completed by April/May 2027.
- Domestic roadshows: proposed across five metro cities; cities discussed include Jalandhar, Meerut, Bengaluru, Chennai, Mumbai, Hyderabad, Ahmedabad, Kolkata, Bhubaneswar and Guwahati.
- Brochures, publicity collaterals and media/delegate kits: readability and colour contrast to be improved; international-standard, legible material; useful and functional items.
- Steering Committee meetings every fortnight with due regularity up to March 2027; Sub-Committee matters to be included in the next agenda.
- Budget & procurement: signed BOQ baseline ₹46.57 crore (including GST); initial requirement optimised to ₹7.50 crore (proposed); budget heads expected only by February 2027; interim arrangement from NSDF (about ₹42 lakh) to be explored.
- Partnerships: SGEPC proposed as Export Promotion Partner; FICCI may appoint KPMG as knowledge partner — no advance; NeGD rates to be followed.
- Vote of thanks: Shri R. Vineel Krishna, Joint Secretary (Sports).`;

export function sampleSources(): SourceItem[] {
  const ex = exemplarToText();
  return [
    {
      id: uid('s'),
      name: 'RoD – Event Planning & Execution Committee (8 Dec 2026).pdf',
      kind: 'pdf',
      text: ex,
      chars: ex.length,
      pages: 3,
      status: 'ready',
    },
    {
      id: uid('s'),
      name: 'Handwritten notes – 18 Dec 2026 (transcribed).jpeg',
      kind: 'text',
      text: SAMPLE_NOTES,
      chars: SAMPLE_NOTES.length,
      status: 'ready',
      pasted: true,
    },
    {
      id: uid('s'),
      name: '3rd Steering Committee deck – key points.txt',
      kind: 'text',
      text: SAMPLE_DECK,
      chars: SAMPLE_DECK.length,
      slides: 45,
      status: 'ready',
      pasted: true,
    },
  ];
}

export function sampleRod(): RodDoc {
  const base = normalizeRod(JSON.parse(JSON.stringify(EXEMPLAR_ROD)));
  return {
    ...base,
    meta: {
      generatedBy: 'sample',
      sources: ['RoD – Event Planning & Execution Committee (8 Dec 2026).pdf'],
      createdAt: new Date().toISOString(),
      notes: 'Reference exemplar RoD from the Department of Sports, 8 December 2026.',
    },
  };
}
