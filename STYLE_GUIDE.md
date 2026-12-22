# ROD Studio — House Style Guide

This guide is the written form of what ROD Studio learned from the exemplar Record of Discussion
(*RoD – India Sports Expo – Event Planning and Execution Committee Meeting, 8 December 2026*) and from the
meeting inputs that surround it: the verbatim Hinglish transcript of 18 December 2026, the 45-slide
3rd Steering Committee deck, the Finance meeting deck and twelve pages of handwritten notes.

The same rules live in code in [`shared/styleGuide.ts`](shared/styleGuide.ts) (for the AI) and
[`shared/exemplar.ts`](shared/exemplar.ts) (the reference document itself). They are applied by the
PDF and Word exporters in [`server/export/`](server/export/).

---

## 1. What a Record of Discussion is

A Record of Discussion (RoD) is the Department's formal, third-person record of what a committee or
sub-committee transacted. It is **not** a transcript. It distils presentations, deliberations, advice
and directions into numbered, agenda-ordered paragraphs of formal Indian administrative English,
closing with a vote of thanks and a table of participants.

## 2. Anatomy of the exemplar

| # | Part | What it does |
|---|------|--------------|
| 1 | **Header block** | Six centred bold lines: Department · Ministry · Event/Programme · Committee or meeting name · `Date: 8th December 2026` (ordinal superscript) · `Mode: Virtual Meeting`. No separate title, no document number. |
| 2 | **Paragraph 1 — Opening** | "A virtual meeting of the *Committee* for *Event* was held on *08 December 2026* under the chairpersonship of *Shri …, designation*. The meeting was convened to review/deliberate upon/consider *purposes*." |
| 3 | **Paragraphs 2…N−2 — Deliberations** | One paragraph per agenda item/theme in the order taken up. Each opens with a substantive past-tense verb ("The Committee reviewed…", "The Chairperson directed…") and carries a bold key-topic phrase at first mention. |
| 4 | **Directions paragraph (optional)** | "Before concluding the meeting, the Chairperson reiterated the following key directions:" followed by roman-numeral sub-items `i., ii., iii., iv.` — each one to three sentences. |
| 5 | **Concluding paragraph** | "The meeting concluded with a vote of thanks by *name, designation*." |
| 6 | **Divider & participants** | Centred `*********`, centred bold heading **List of Participants**, and a three-column table: `S. No.` · `Name` · `Designation /Organisation`. The Chairperson's designation carries `(Chairperson)` on a second line. |

The exemplar's eleven paragraphs cover: opening → logo → macro-level outreach plan → curtain raiser
event → curtain raiser programme → international roadshows → domestic roadshow → brochures and media
kits → Steering Committee cadence → funding requirement → directions (4 sub-items) → vote of thanks.
Note what is bold: `logo`, `macro-level outreach plan`, `curtain raiser event,`, `international roadshows`,
`domestic roadshow`, `brochures, publicity collaterals and media/delegate kits`, `Steering Committee`,
`funding requirement`. Paragraph 1, the directions lead-in and the vote of thanks carry **no** bold.

## 3. Document format (measured from the exemplar PDF)

- **Page**: Letter, 8.5 in × 11 in (612 × 792 pt).
- **Margins**: ≈ 0.90 in left, 0.85 in right, 0.72 in top, 0.83 in bottom.
- **Typeface**: Arial 12 pt throughout. Bold is used for the header block, table header, paragraph
  numbers and key-topic words. The ordinal suffix in the header date (`th`) is superscript 8 pt regular.
  The PDF export uses the Arial-metric standard Helvetica faces (pure JavaScript, no font files);
  the Word export names Arial.
- **Header block**: six centred bold lines, 15.85 pt leading, no space between lines, one blank line
  before paragraph 1.
- **Body paragraphs**: justified, exact 14.9 pt leading, one full blank line (14.9 pt) between
  paragraphs. Bold number at x = 64.8 pt; text block at x = 81.9 pt (17.1 pt hanging indent),
  right edge 550.6 pt.
- **Sub-items**: `i.`, `ii.`, `iii.` … with a hanging indent — numerals right-aligned at ≈ 97 pt,
  text at 100.8 pt, justified, no extra space between items.
- **Divider**: centred `*********`; below it the centred bold heading "List of Participants".
- **Participants table**: 6.35 in wide (columns 10.8 % / 35.46 % / 53.74 % — 0.69 in / 2.25 in / 3.41 in),
  thin single black borders, header row bold and centred, S. No. centred, Name and Designation
  left-aligned, 5.4 pt cell padding, rows vertically centred, 15.9 pt line pitch inside cells.
- **Colour**: black on white. No shading, letterhead, logos or watermark.

Both exporters follow these measurements: page breaks fall at the same points as the exemplar for the
reference document (3 pages, table starting on page 3).

## 4. Writing conventions

1. **Third person, past tense, formal Indian administrative English.** Never "I", "we", "you", "our"
   or direct speech.
2. **Attribute every view** to the body or office that expressed it: "The Committee reviewed…",
   "The Chairperson directed…", "It was suggested…", "FICCI presented…", "It was informed that…".
3. **Separate decisions from discussion.** Use *directed / decided / approved / advised / emphasised /
   observed / noted* for outcomes and *was presented / was proposed / was discussed / was informed*
   for inputs. Never record a proposal as an approval.
4. **Bold one short key-topic phrase (2–6 words)** at first mention in each substantive paragraph,
   with `**double asterisks**` in the editor. Bold nothing else; no italics, headings, bullets or
   markdown inside paragraphs. Never bold in paragraph 1, the directions lead-in or the vote of thanks.
5. **Keep the order of business**: opening → action taken → each agenda item in turn → concluding
   directions → vote of thanks.
6. **One theme per paragraph**, typically 70–160 words. Merge fragmented remarks on the same theme;
   split unrelated themes.
7. **Dates**: `08 December 2026` in the body; `8th December 2026` in the header. Ranges such as
   "January 2027", "April/May 2027", "July/August".
8. **Money**: Indian numbering and units — "₹7.50 crore", "₹46.57 crore (including GST)", "₹42 lakh",
   "Rs 3–3.5 crore" where the source uses Rs. Always state GST status when the source does.
9. **Names**: "Shri" for men, "Ms." for women, with designation at first mention; thereafter the office
   ("the Chairperson", "the Joint Secretary", "the Secretary"). "Hon'ble Minister's Office" with a
   capital O.
10. **Exact proper nouns**: India Sports Expo 2027, Steering Committee, Sub-Committee, National Sports
    Development Fund (NSDF), Sports Authority of India (SAI), FICCI, KPMG, SGEPC, Bharat Mandapam,
    TaiSPO, FIBO, SportAccord, HFA Show.
11. **Institutions and programmes** are "organised", "constituted", "operationalised"; meetings are
    "convened", "held", "chaired" or held "under the chairpersonship of".
12. **Tentative material stays tentative**: "was under consideration", "subject to confirmation",
    "was proposed", "may be explored", "it was suggested that…". Never fill gaps with invented facts,
    figures, dates or names.
13. **Close with a vote of thanks** naming the person and designation.
14. **Participants table**: everyone who attended or was represented, with designation/organisation;
    mark the Chairperson with "(Chairperson)".

## 5. Vocabulary — prefer / instead of

| Write | Not |
|-------|-----|
| deliberated upon | discussed about |
| was presented / was placed before the Committee | was shown |
| the Chairperson directed that… | the Chair said to… |
| the Committee advised that… | the Committee said that… |
| it was suggested that… | someone suggested… |
| it was informed that… | they told that… |
| it was agreed that… | everyone agreed… |
| at the earliest / at the earliest feasible date | as soon as possible / ASAP |
| sufficiently in advance / well in advance | before time |
| keeping in view / in view of | because of / seeing |
| with due regularity / every fortnight | regularly / twice a month |
| was requested to / was directed to | was told to |
| in principle | basically |
| on an immediate basis / immediately | right now |
| the possibility of… was discussed | maybe we can |
| was under consideration | is being thought about |

## 6. Spelling & usage

- **British/Indian spelling**: organised, emphasised, recognised, finalised, mobilisation, utilisation,
  operationalisation, programme (an event), colour, favour, honour, centre, theatre, licence (noun).
- **Administrative words**: fortnight, chairpersonship, Hon'ble, roadshow, roadshows, sub-committee,
  Sub-Committee.

## 7. Abbreviations seen in the inputs

| Short | Full |
|-------|------|
| CR | Curtain Raiser |
| Int. / Intl. Roadshow | International Roadshow(s) |
| Domestic R/S | Domestic Roadshow(s) |
| BoQ / BOQ | Bill of Quantities |
| NSDF | National Sports Development Fund |
| SGEPC | Sports Goods Export Promotion Council |
| SAI | Sports Authority of India |
| MYAS | Ministry of Youth Affairs and Sports |
| MEA | Ministry of External Affairs |
| DPIIT | Department for Promotion of Industry and Internal Trade |
| QCO | Quality Control Order |
| MoS | Minister of State |
| JS / AS | Joint Secretary / Additional Secretary |
| FA | Financial Adviser |
| PMU | Project Management Unit |
| BM | Bharat Mandapam |
| IIC | India International Centre |
| SSB | Sushma Swaraj Bhawan |
| IOC | International Olympic Committee |

## 8. Reading each type of source

**Verbatim transcript (audio/video, including Hinglish)**
- Read the whole transcript first; identify speakers and roles, agenda themes, concrete facts (dates,
  venues, amounts, event names) and decisions.
- Discard greetings, fillers, repetitions, side conversations, scheduling chatter and unresolved
  tangents unless they produce a direction.
- Translate Hindi/Hinglish into formal English; never reproduce slang or code-mixed speech.
- Convert first-person proposals into reported speech.
- Group scattered remarks on one theme (for example budget across several exchanges) into one paragraph.

**Handwritten notes / phone photos**
- Treat arrows as sequence or consequence, boxes and circles as emphasis, shorthand as agenda points.
- Expand abbreviations from context; keep figures, names, venues and dates exactly as written.
- Notes are terse: write complete sentences without adding facts that are not in the notes or
  companion documents.

**Presentation deck (PPT / PDF slides)**
- Use the agenda slide for paragraph order and progress slides for action taken.
- Extract only figures, proposals and decisions; ignore slide design, section labels and footers.
- Use speaker notes when present.

**Live minutes / running notes**
- Preserve facts and order of business; tighten wording into house style and add bold topic phrases.
- Remove bullet formatting and headings from the body; convert lists into prose except the concluding
  directions, which stay as roman sub-items.

**Existing RoD draft**
- Polish rather than rewrite: keep facts, paragraph order and figures; correct grammar, spelling and
  tone to match the exemplar.
- Ensure the six-line header, `*********` divider and participants table are present.

## 9. Never

- Invent facts, dates, figures, names or decisions.
- Use first person, direct speech, conversational tone or Hinglish.
- Add headings, bullet lists or markdown other than `**bold**` topic phrases in the body.
- Use emojis, exclamation marks or rhetorical questions.
- Describe a presentation as approved unless the source records approval.
- Put the venue, chairperson or participants in the header block — it has exactly six lines.

## 10. How ROD Studio applies the guide

1. **Drafting** sends the exemplar text, the rules above and your sources to the chosen model and
   asks for a JSON object: `{ header, paragraphs[{ text, subItems? }], participants[{ name, designation }] }`.
   On Groq's free tier (8K tokens per minute), the exemplar is dropped from the prompt and all sources
   share 12,000 characters, so the rules above carry the format.
2. **Normalising** (`shared/format.ts`) repairs loose model output: strips stray list markers, attaches
   roman sub-items to a preceding lead-in ending in ":", renumbers participants, and overlays the
   meeting details you entered.
3. **Refining** sends the current JSON with a revision instruction and preserves every fact, figure,
   name and paragraph order unless the instruction says otherwise. You approve each change before it
   is applied, and a warning lists any figure that would be lost.
4. **Offline compose** works without any AI: if a source already contains a RoD (divider or
   "List of Participants"), it is reformatted into the house structure; otherwise notes and transcripts
   are cleaned and grouped into plain paragraphs for you to edit.
5. **Reviewing** (`shared/review.ts`) lists figures, names and meeting dates that cannot be traced to the
   sources, and departures from this guide. It never changes the text.
6. **Export** renders the same `RodDoc` to a measured PDF (Arial-metric Helvetica, exact leading,
   table geometry) and to Word (Arial 12 pt, superscript date ordinal, table borders), plus a
   plain-text copy and browser print.
