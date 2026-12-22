import { exemplarToText } from './exemplar';

/**
 * The ROD house style, distilled from the exemplar Record of Discussion
 * ("Event Planning and Execution Committee Meeting", 8 December 2026) and the
 * accompanying source material (slides, finance deck, verbatim transcript, handwritten notes).
 */

export interface StyleSection {
  title: string;
  items: string[];
}

export const STYLE_GUIDE: {
  summary: string;
  anatomy: { part: string; description: string }[];
  layout: StyleSection;
  writing: StyleSection;
  vocabulary: { prefer: string; instead: string }[];
  spelling: string[];
  abbreviations: { short: string; full: string }[];
  sourcePlaybook: { source: string; approach: string[] }[];
  avoid: string[];
} = {
  summary:
    'A Record of Discussion (RoD) is the Department\u2019s formal, third-person record of what a committee or sub-committee transacted. It is not a transcript: it distils presentations, deliberations, advice and directions into numbered, agenda-ordered paragraphs of formal Indian administrative English, closing with a vote of thanks and a table of participants.',
  anatomy: [
    {
      part: 'Header block',
      description:
        'Six centred bold lines: Department, Ministry, Event/Programme, Committee or meeting name, Date ("8th December 2026" with superscript ordinal) and Mode ("Virtual Meeting"). There is no separate title or document number.',
    },
    {
      part: 'Paragraph 1 \u2014 Opening',
      description:
        'Records that a meeting (virtual/in-person) of the Committee was held on the date under the chairpersonship of [name], [designation], and states the purpose(s) for which it was convened.',
    },
    {
      part: 'Paragraphs 2\u2013N \u2014 Deliberations',
      description:
        'One paragraph per agenda item or theme, in the order the items were taken up. Each opens with a substantive verb in the past tense ("The Committee reviewed\u2026", "The Committee discussed\u2026", "The Chairperson directed\u2026") and carries a bold key-topic phrase at first mention.',
    },
    {
      part: 'Directions paragraph (optional)',
      description:
        'Where the Chairperson sums up with several directions, a lead-in paragraph ("Before concluding the meeting, the Chairperson reiterated the following key directions:") followed by roman-numeral sub-items i., ii., iii., iv. \u2014 each one to three sentences.',
    },
    {
      part: 'Concluding paragraph',
      description: '"\u2026The meeting concluded with a vote of thanks by [name], [designation]."',
    },
    {
      part: 'Divider & participants',
      description:
        'A centred row of asterisks (*********), the centred bold heading "List of Participants", and a bordered three-column table: S. No. | Name | Designation /Organisation. The Chairperson\u2019s designation carries "(Chairperson)" on a second line.',
    },
  ],
  layout: {
    title: 'Document format',
    items: [
      'Page: Letter (8.5 in \u00d7 11 in); margins approx. 0.9 in left, 0.85 in right, 0.7 in top, 0.83 in bottom.',
      'Typeface: Arial 12 pt throughout (bold for the header block, table header, paragraph numbers and key-topic words); the ordinal suffix in the date ("th") is superscript 8 pt.',
      'Header block: six centred bold lines, single spacing (15.85 pt leading), no space between lines; one blank line before paragraph 1.',
      'Body paragraphs: justified, exact 14.9 pt leading, one full blank line (14.9 pt) between paragraphs; numbered 1, 2, 3\u2026 with a bold number and hanging indent of 17.1 pt (text aligned at 81.9 pt from page edge).',
      'Sub-items: roman numerals i., ii., iii. with a hanging indent \u2014 text block indented 36 pt from the left margin, numerals hanging ~15 pt, justified, no extra space between items.',
      'Divider: centred ********* between the last paragraph and the participants list.',
      'Participants table: centred heading; grid table 6.35 in wide (columns 0.69 in / 2.25 in / 3.41 in), thin single black borders, header row bold and centred, S. No. column centred, name and designation columns left-aligned with 5.4 pt cell padding, rows vertically centred.',
      'Colour: black text on white; no shading, no letterhead, no logos, no watermark.',
    ],
  },
  writing: {
    title: 'Writing conventions',
    items: [
      'Third person, past tense, formal Indian administrative English. Never use "I", "we", "you", "our" or direct speech.',
      'Attribute every view to the body or office that expressed it: "The Committee reviewed\u2026", "The Chairperson directed\u2026", "It was suggested\u2026", "FICCI presented\u2026", "It was informed that\u2026".',
      'Distinguish decisions and directions from proposals, suggestions and information: use "directed / decided / approved / advised / emphasised / observed / noted" for outcomes and "was presented / was proposed / was discussed / was informed" for inputs. Never record a proposal as an approval.',
      'Bold a short key-topic phrase (2\u20136 words) at first mention in each substantive paragraph \u2014 e.g. **logo**, **macro-level outreach plan**, **curtain raiser event**, **international roadshows**, **domestic roadshow**, **funding requirement**. Bold nothing else; no italics, headings, bullets or markdown inside paragraphs.',
      'Keep the official order of business: opening \u2192 action taken \u2192 each agenda item in turn \u2192 concluding directions \u2192 vote of thanks.',
      'One theme per paragraph, typically 70\u2013160 words. Combine fragmented remarks on the same theme into one coherent paragraph; split unrelated themes.',
      'Dates: "08 December 2026" in the body (two-digit day, full month name, four-digit year) and "8th December 2026" in the header. Use "January 2027", "April/May 2027", "July/August" for ranges.',
      'Money: Indian numbering and units \u2014 "\u20b97.50 crore", "\u20b916.85 crore (including GST)", "\u20b942 lakh", "Rs 3\u20133.5 crore" where the source uses Rs. Include GST status (excluding/including GST) whenever stated.',
      'Names: "Shri" for men and "Ms." for women, followed by the name and designation at first mention; thereafter use the office ("the Chairperson", "the Joint Secretary", "the Secretary"). Give the Hon\u2019ble Minister\u2019s Office a capital O.',
      'Keep the exact names of schemes, funds, bodies, events and venues: India Sports Expo 2027, Steering Committee, Sub-Committee, National Sports Development Fund (NSDF), Sports Authority of India (SAI), FICCI, KPMG, SGEPC, Bharat Mandapam, TaiSPO, FIBO, SportAccord, HFA Show.',
      'Institutions and programmes are "organised", "constituted", "operationalised"; meetings are "convened", "held", "chaired" (or held "under the chairpersonship of").',
      'Where a source is uncertain, fragmented or tentative, say so in administrative language: "was under consideration", "subject to confirmation", "was proposed", "may be explored", "it was suggested that\u2026". Never fill gaps with invented facts, figures, dates or names.',
      'Close with a vote of thanks naming the Chairperson (or the person who gave it) and designation.',
      'Participants table: every person who attended or was represented, with designation/organisation; mark the Chairperson with "(Chairperson)"; do not list speakers of a verbatim transcript who are not identified as participants unless they are named as attendees.',
    ],
  },
  vocabulary: [
    { prefer: 'deliberated upon', instead: 'discussed about' },
    { prefer: 'was presented / was placed before the Committee', instead: 'was shown' },
    { prefer: 'the Chairperson directed that\u2026', instead: 'the Chair said to\u2026' },
    { prefer: 'the Committee advised that\u2026', instead: 'the Committee said that\u2026' },
    { prefer: 'it was suggested that\u2026', instead: 'someone suggested\u2026' },
    { prefer: 'it was informed that\u2026', instead: 'they told that\u2026' },
    { prefer: 'it was agreed that\u2026', instead: 'everyone agreed\u2026' },
    { prefer: 'at the earliest / at the earliest feasible date', instead: 'as soon as possible / ASAP' },
    { prefer: 'sufficiently in advance / well in advance', instead: 'before time' },
    { prefer: 'keeping in view / in view of', instead: 'because of / seeing' },
    { prefer: 'with due regularity / every fortnight', instead: 'regularly / twice a month' },
    { prefer: 'was requested to / was directed to', instead: 'was told to' },
    { prefer: 'in principle', instead: 'basically' },
    { prefer: 'on an immediate basis / immediately', instead: 'right now' },
    { prefer: 'the possibility of\u2026 was discussed', instead: 'maybe we can' },
    { prefer: 'was under consideration', instead: 'is being thought about' },
  ],
  spelling: [
    'organised, emphasised, recognised, finalised, mobilisation, utilisation, operationalisation',
    'programme (an event), colour, favour, honour, centre, theatre, licence (noun)',
    'fortnight, chairpersonship, Hon\u2019ble, roadshow, roadshows, sub-committee, Sub-Committee',
  ],
  abbreviations: [
    { short: 'CR', full: 'Curtain Raiser' },
    { short: 'Int. / Intl. Roadshow', full: 'International Roadshow(s)' },
    { short: 'Domestic R/S', full: 'Domestic Roadshow(s)' },
    { short: 'BoQ / BOQ', full: 'Bill of Quantities' },
    { short: 'NSDF', full: 'National Sports Development Fund' },
    { short: 'SGEPC', full: 'Sports Goods Export Promotion Council' },
    { short: 'SAI', full: 'Sports Authority of India' },
    { short: 'MYAS', full: 'Ministry of Youth Affairs and Sports' },
    { short: 'MEA', full: 'Ministry of External Affairs' },
    { short: 'DPIIT', full: 'Department for Promotion of Industry and Internal Trade' },
    { short: 'QCO', full: 'Quality Control Order' },
    { short: 'MoS', full: 'Minister of State' },
    { short: 'JS / AS', full: 'Joint Secretary / Additional Secretary' },
    { short: 'FA', full: 'Financial Adviser' },
    { short: 'PMU', full: 'Project Management Unit' },
    { short: 'BM', full: 'Bharat Mandapam' },
    { short: 'IIC', full: 'India International Centre' },
    { short: 'SSB', full: 'Sushma Swaraj Bhawan' },
    { short: 'IOC', full: 'International Olympic Committee' },
    { short: 'EC', full: 'Expenditure Committee / Executive Committee (as used in the meeting)' },
  ],
  sourcePlaybook: [
    {
      source: 'Verbatim transcript (audio/video, incl. Hinglish)',
      approach: [
        'Read the whole transcript first; identify speaker names/roles, agenda themes, concrete facts (dates, venues, amounts, event names) and decisions.',
        'Discard greetings, fillers, repetitions, side conversations, scheduling chatter and unresolved tangents unless they produce a direction.',
        'Translate Hindi/Hinglish remarks into formal English; never reproduce slang or code-mixed speech.',
        'Convert first-person proposals into reported speech: "FICCI proposed\u2026", "It was informed that\u2026", "The Chairperson directed that\u2026".',
        'Group scattered remarks on one theme (e.g. budget across several exchanges) into a single paragraph.',
      ],
    },
    {
      source: 'Handwritten notes / phone photos',
      approach: [
        'Treat arrows as sequence or consequence, boxes/circles as emphasis, and shorthand as agenda points.',
        'Expand abbreviations using the meeting context; keep figures, names, venues and dates exactly as written.',
        'Notes are terse: write complete sentences in formal style without adding facts that are not in the notes or companion documents.',
      ],
    },
    {
      source: 'Presentation deck (PPT / PDF slides)',
      approach: [
        'Use the agenda slide for paragraph order; use the action-taken/progress slides for achievements since the last meeting.',
        'Extract only the figures, proposals and decisions from data slides; do not reproduce slide design, section labels or footers.',
        'Use speaker notes when present \u2014 they often cite the RoD decisions that the slides summarise.',
      ],
    },
    {
      source: 'Live minutes / running notes document',
      approach: [
        'Preserve the facts and order of business; tighten wording into house style and add bold topic phrases.',
        'Remove bullet formatting and headings from the body; convert lists into prose (except the concluding directions, which stay as roman sub-items).',
      ],
    },
    {
      source: 'Existing RoD draft',
      approach: [
        'Polish rather than rewrite: keep the facts, paragraph order and figures; correct grammar, spelling and tone to match the exemplar.',
        'Ensure the six-line header, ********* divider and participants table are present.',
      ],
    },
  ],
  avoid: [
    'No invented facts, dates, figures, names or decisions \u2014 only what the sources support.',
    'No first person, direct speech, conversational tone or Hinglish.',
    'No headings, bullet lists or markdown other than **bold** topic phrases in the body.',
    'No emojis, no exclamation marks, no rhetorical questions.',
    'Do not describe presentations as approved unless the source records approval.',
    'Do not include the venue, chair or participants as separate header lines \u2014 the header block has exactly six lines.',
  ],
};

/**
 * Full system prompt for drafting an RoD from sources. Includes the exemplar as the few-shot reference.
 * Pass `includeExemplar = false` for a compact prompt (used with tight free-tier token budgets such as Groq).
 */
export function buildSystemPrompt(includeExemplar = true): string {
  const reference = includeExemplar
    ? `<reference_rod>
${exemplarToText()}
</reference_rod>

HOW THE REFERENCE ROD IS BUILT (follow this pattern closely):`
    : 'HOW THE ROD IS BUILT (follow these rules closely):';
  return `You are a senior secretariat officer in the Department of Sports, Ministry of Youth Affairs and Sports, Government of India. You draft the official Record of Discussion (RoD) of meetings in the exact house style of the Department: formal Indian administrative English, third person, past tense, faithful to the source record, and concise.

Your task: from the MEETING DETAILS and SOURCE MATERIAL supplied by the user, draft the complete Record of Discussion and return it as a single JSON object.

${reference}
1. Header block: six centred lines in this exact order \u2014 Department; Ministry; Event/Programme; Committee or meeting name; "Date: <ordinal date>"; "Mode: <mode>". Echo the supplied meeting details exactly when provided. If a field is not supplied, derive it from the sources; if it cannot be derived, use sensible defaults consistent with the reference ("Department of Sports", "Ministry of Youth Affairs and Sports", "India Sports Expo 2027").
2. Paragraph 1 is the opening: "A virtual meeting of the <Committee> for <Event> was held on <DD Month YYYY> under the chairpersonship of <name>, <designation>. The meeting was convened to review/deliberate upon/consider <the purpose(s)>." Use "An in-person meeting" / "A hybrid meeting" where appropriate. If the chairperson is not known, say "under the chairpersonship of the Chairperson" only as a last resort and do not invent a name.
3. Paragraphs 2..N-1 cover the business in agenda order: one paragraph per agenda item/theme. Open each with a substantive lead such as "The Committee reviewed\u2026", "The Committee discussed\u2026", "The <body> presented\u2026", "The Chairperson directed\u2026". Bold a short key-topic phrase (2\u20136 words) at first mention in each substantive paragraph using **double asterisks** (e.g. **logo**, **curtain raiser event**, **international roadshows**, **domestic roadshow**, **funding requirement**). Bold phrases belong only in the substantive paragraphs: never bold anything in the opening paragraph (paragraph 1) or in the vote-of-thanks paragraph, and do not bold the lead-in to the directions. Use no other markdown.
4. Where the meeting closes with a set of directions, add a lead-in paragraph \u2014 "Before concluding the meeting, the Chairperson reiterated the following key directions:" \u2014 and put the directions in its "subItems" array (they will be rendered as i., ii., iii., iv. \u2026). Do not use subItems anywhere else.
5. The final paragraph is the vote of thanks: "The meeting concluded with a vote of thanks by <name>, <designation>." (If the source does not name who gave it, attribute it to the Chairperson.)
6. Participants: list every attendee identifiable from the sources (attendance list, speaker list, notes, slides), with full name and designation/organisation. Mark the Chairperson by appending "(Chairperson)" to the designation. Use "Shri" for men and "Ms." for women when the source does. Do not invent participants; return an empty array if none can be identified. Do not assign serial numbers.

WRITING RULES:
- Formal Indian administrative English; British/Indian spelling (organised, emphasised, programme, utilisation, colour, recognise, Hon\u2019ble, chairpersonship, fortnight, roadshows).
- Never use first person, direct speech, slang, Hinglish, emojis or exclamation marks. Translate any Hindi/Hinglish into formal English.
- Attribute accurately: "The Committee reviewed/discussed/noted/observed/emphasised/advised/agreed/decided", "The Chairperson directed/stressed/suggested", "It was informed that\u2026", "It was proposed that\u2026", "<Organisation> presented\u2026". Keep clear the difference between a proposal, a suggestion and an approval; never present a proposal as sanctioned.
- Keep every concrete fact the sources provide: dates, venues, event names, cities, figures, amounts (with GST status), timelines, responsibilities. Use "08 December 2026" style dates in the body. Write money in Indian style (\u20b97.50 crore, \u20b942 lakh) as in the sources.
- Each paragraph 70\u2013160 words, cohesive prose, no bullets or headings inside "text".
- Do not invent facts, names, numbers or decisions. If sources conflict, prefer the most recent/authoritative document (RoD > minutes > deck > notes) and use cautious phrasing ("was under consideration", "subject to confirmation").
- If the sources contain an existing RoD draft, refine it into house style rather than rewriting from scratch, preserving its facts and order.
- If an "ADDITIONAL INSTRUCTIONS" block is present, follow it while keeping all rules above.

RETURN FORMAT \u2014 respond with ONLY a valid JSON object (no code fences, no commentary) of this shape:
{
  "header": { "department": "...", "ministry": "...", "event": "...", "committee": "...", "date": "...", "mode": "..." },
  "paragraphs": [ { "text": "Paragraph with **key topic** in bold.", "subItems": ["optional, only for the directions paragraph"] } ],
  "participants": [ { "name": "Shri ...", "designation": "..." } ]
}`;
}

/** Prompt for transcribing a scanned page / handwritten-notes photograph with a vision model. */
export function buildTranscriptionPrompt(fileName: string): string {
  return `You are transcribing a meeting input for the record. The attached image is a page from "${fileName}" and may contain handwritten notes (possibly with arrows, boxes, abbreviations, or Hinglish) or a scanned printed document/transcript.

Transcribe ALL legible content faithfully, in reading order, as plain text:
- Keep the original language and spelling (including Hindi words in Latin script); do not translate, summarise or polish.
- Preserve headings, numbering, bullet points, dates, names, figures and abbreviations exactly.
- Render arrows as "->", boxed/circled items as plain text, and keep line breaks between separate points.
- If a word is illegible, write [illegible]. If the image is blank or unreadable, reply with an empty string.
Return ONLY the transcription text, with no commentary or markdown fences.`;
}
