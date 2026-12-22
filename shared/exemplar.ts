import type { RodDoc } from './types';

/**
 * The reference Record of Discussion (RoD) — "Event Planning and Execution Committee Meeting,
 * 8th December 2026" — reproduced from the exemplar PDF in the source folder.
 * It is used as the gold-standard few-shot reference for drafting and as the fixture for
 * layout tests (DOCX / PDF export must reproduce this document faithfully).
 */
export const EXEMPLAR_ROD: RodDoc = {
  header: {
    department: 'Department of Sports',
    ministry: 'Ministry of Youth Affairs and Sports',
    event: 'India Sports Expo 2027',
    committee: 'Event Planning and Execution Committee Meeting',
    date: '8th December 2026',
    mode: 'Virtual Meeting',
  },
  paragraphs: [
    {
      id: 'p1',
      text:
        'A virtual meeting of the Event Planning and Execution Committee for India Sports Expo 2027 was held on 08 December 2026 under the chairpersonship of Shri R. Vineel Krishna, Joint Secretary, Department of Sports. The meeting was convened to review the preparatory roadmap for the Expo and deliberate upon the branding and logo, curtain raiser, domestic and international outreach, exhibitor and buyer mobilisation, media and communication arrangements, and related administrative and financial matters.',
    },
    {
      id: 'p2',
      text:
        'The Committee reviewed the **logo** options presented and noted that the overall visual identity required further refinement to better reflect the scale and positioning of India Sports Expo. The Committee emphasised the need for a clearer design concept, suitable tagline options and a more balanced colour palette, while ensuring that the event name remains prominent and easily recognisable. Accordingly, it was requested to develop two to three revised logo variants and submit the shortlisted designs to the Secretary and the Hon\u2019ble Minister for final consideration at the earliest.',
    },
    {
      id: 'p3',
      text:
        'The **macro-level outreach plan** for the Expo was presented. The proposed sequence comprised the curtain raiser, followed by international and domestic roadshows, participation in marquee events, and thereafter the main India Sports Expo 2027. The broad timeline envisaged completion of international outreach by April/May 2027 and domestic roadshows by June 2027, with July/August as a fallback period for any activity that may be deferred.',
    },
    {
      id: 'p4',
      text:
        'The Committee discussed the proposed **curtain raiser event,** which is intended to be held in January 2027. Taj Palace, New Delhi, had been explored as the preferred venue in view of the stature of the proposed event; however, availability of dates was limited, with 16 January 2027 indicated as the only available date between 10 and 30 January. The committee advised that an earlier date be explored, preferably on a working day, and that availability at Taj Palace as well as alternative venues, including ITC, be checked. The committee emphasised that the curtain raiser should be organised at the earliest feasible date and directed that the Minister\u2019s Office be consulted immediately to identify suitable dates. It was further observed that invitations to foreign missions and other stakeholders should be issued sufficiently in advance, keeping in view the year-end closure of embassies.',
    },
    {
      id: 'p5',
      text:
        'The Committee reviewed the draft programme of the curtain raiser event and emphasised that the event should be concise, business-oriented and focused on substantive stakeholder engagement. It was suggested that the event be organised in the afternoon, with a programme of approximately two hours, followed by a high-tea networking session. The possibility of organising one or two focused panel discussions prior to the arrival of the Chief Guest was also discussed to facilitate stakeholder engagement and participation. The Chairperson stressed that the event should be structured to ensure meaningful participation and avoid any impression of under-utilisation of the venue. It was further decided that media interactions would be conducted through a designated podium area for media bytes rather than a separate press conference, with detailed arrangements to be finalised in consultation with the Minister\u2019s Office.',
    },
    {
      id: 'p6',
      text:
        'The international outreach strategy was reviewed, covering **international roadshows** and participation in leading international marquee sports events. The Chairperson directed that outreach efforts should focus on key target markets, including Taiwan, Japan, the United States, Europe and Vietnam, and be completed by April/May 2027 to ensure adequate lead time for stakeholder mobilisation. The Committee discussed participation in events such as ISPO Beijing, SPOIS Hamburg, FIBO Cologne, HFA Show Las Vegas, TaiSPO Taipei and Sports Accord Baku. The Chairperson suggested examining the suitability of Sportel, given its participation from broadcasters and other commercial stakeholders. The Committee advised that the suitability of these platforms be assessed and additional international events focused on sports footwear and sports apparel be identified. It was further agreed that, where a dedicated roadshow or exhibition presence is not feasible, targeted outreach may be undertaken through deployed delegations and dissemination of promotional material to prospective stakeholders.',
    },
    {
      id: 'p7',
      text:
        'The proposed **domestic roadshow** calendar covering various regions of the country was deliberated upon. The cities/locations discussed included Jalandhar, Meerut, Bengaluru, Chennai, Mumbai, Hyderabad, Ahmedabad, Kolkata, Bhubaneswar and Guwahati. It was suggested that the final list of cities be placed before the Steering Committee for confirmation.',
    },
    {
      id: 'p8',
      text:
        'The draft **brochures, publicity collaterals and media/delegate kits** were reviewed. The committee observed that the brochure designs required improvement in terms of readability and colour contrast, and that international-standard communication material should give priority to legibility and ease of reading. The media kit should similarly comprise useful and functional items, and samples of the proposed media kit may be submitted for consideration.',
    },
    {
      id: 'p9',
      text:
        'The Chairperson further directed that meetings of the **Steering Committee** be held every fortnight, with due regularity, up to March 2027. The matters discussed by the Sub-Committee were to be included in the agenda of the next Steering Committee meeting.',
    },
    {
      id: 'p10',
      text:
        'The Committee discussed the immediate **funding requirement** for preparatory activities. It was informed that the budget heads under the relevant head were expected to be created only by February 2027 and that an interim arrangement may therefore be required for immediate expenditure, including expenses relating to the curtain raiser and venue-related payments. The possibility of temporarily meeting such requirements from the National Sports Development Fund (NSDF), with the amount to be adjusted/recovered once the relevant budget heads are operational, was discussed.',
    },
    {
      id: 'p11',
      text: 'Before concluding the meeting, the Chairperson reiterated the following key directions:',
      subItems: [
        'India Sports Expo is envisioned as a premier global sports expo, bringing together sports goods, equipment, infrastructure, fitness and allied sectors on a single platform. The Expo should be positioned and branded accordingly to reflect its scale, comprehensive scope and international ambition.',
        'Strict adherence to financial and procurement procedures shall be ensured. All estimates, approvals, sanctions and tendering requirements should be completed well in advance, with curtain raiser approvals accorded priority, to enable smooth execution and avoid audit observations.',
        'Preparatory work for the Expo should be expedited in view of the limited time available, with all activities taken forward in a coordinated and time-bound manner.',
        'A clear work distribution matrix should be prepared, with responsibilities assigned across the Ministry, SAI and other stakeholders, and officers designated to respective work verticals with clearly defined roles and responsibilities.',
      ],
    },
    {
      id: 'p12',
      text:
        'The meeting concluded with a vote of thanks by Shri R. Vineel Krishna, Joint Secretary, Department of Sports.',
    },
  ],
  participants: [
    { sno: 1, name: 'Shri R. Vineel Krishna', designation: 'Joint Secretary, Department of Sports (Chairperson)' },
    { sno: 2, name: 'Shri K.M. Harilal', designation: 'Director, Department of Sports' },
    { sno: 3, name: 'Ms. Manjushree Dayanand', designation: 'Deputy Director General, Sports Authority of India' },
    { sno: 4, name: 'Shri Pradeep Kumar', designation: 'Under Secretary, Department of Sports' },
    { sno: 5, name: 'Ms. Antra Madaan', designation: 'Assistant Director, Department of Sports' },
    { sno: 6, name: 'Shri Amit Kakkar', designation: 'FICCI' },
    { sno: 7, name: 'Shri Anirban Chatterjee', designation: 'FICCI' },
    { sno: 8, name: 'Shri Pranav Yadav', designation: 'FICCI' },
    { sno: 9, name: 'Shri Harvinder', designation: 'FICCI' },
    { sno: 10, name: 'Shri Phani Penumarti', designation: 'KPMG India' },
    { sno: 11, name: 'Shri Jatin Chopra', designation: 'SGM PMU' },
  ],
  meta: { generatedBy: 'reference', sources: ['RoD - Event Planning and Execution Committee Meeting, 8 December 2026'] },
};

const ROMAN = ['i.', 'ii.', 'iii.', 'iv.', 'v.', 'vi.', 'vii.', 'viii.', 'ix.', 'x.', 'xi.', 'xii.', 'xiii.', 'xiv.', 'xv.'];

/** Plain-text rendering of the exemplar, used inside the drafting prompt as a few-shot reference. */
export function exemplarToText(): string {
  const h = EXEMPLAR_ROD.header;
  const lines: string[] = [
    h.department,
    h.ministry,
    h.event,
    h.committee,
    `Date: ${h.date}`,
    `Mode: ${h.mode}`,
    '',
  ];
  EXEMPLAR_ROD.paragraphs.forEach((p, i) => {
    lines.push(`${i + 1} ${p.text.replace(/\*\*/g, '')}`);
    p.subItems?.forEach((s, j) => lines.push(`    ${ROMAN[j]} ${s.replace(/\*\*/g, '')}`));
    lines.push('');
  });
  lines.push('*********');
  lines.push('');
  lines.push('List of Participants');
  EXEMPLAR_ROD.participants.forEach((p) => lines.push(`${p.sno} | ${p.name} | ${p.designation}`));
  return lines.join('\n');
}

export { ROMAN };
