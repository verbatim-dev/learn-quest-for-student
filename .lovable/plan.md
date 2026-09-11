# Finish the pending verification round

Three fixes were saved last session but never re-tested: shuffled answer options, the corrected full-syllabus report label, and the cleaned-up symbols in the downloaded PDF. This round confirms they hold in a real run, and fixes anything that doesn't.

## What will be checked

1. **Fresh exam quest end to end** — pick an exam, subject and grade, play through all questions, reach the final report. Confirm the questions still name their syllabus unit and no errors appear.
2. **Answer shuffling** — confirm correct answers are spread across the four option slots instead of always the first one.
3. **Downloaded report** — download the study report, read its text, and confirm: one heading only, correct round label ("Full syllabus sweep" where applicable), and clean readable text with no stray symbols.
4. **Timed practice paper + answer key** — start a practice paper, confirm the countdown runs, finish it, download the printable answer key, and confirm the key's answers match what the game showed.
5. **Study map and weekly planner** — after finishing, return to the main screen and confirm both sections reflect the round just played.

Anything that fails gets fixed in the same round, then re-checked.

## Technical notes

- Verification runs through Playwright against the local dev server; downloaded PDFs are validated with `pdftotext`.
- Test scripts live under `/tmp/browser/lq/` and are not part of the app.
- Known selector details to reuse: allow ~6s for state hydration before filling the setup form; answer buttons are matched via `button:has(span.w-8)`; the coverage choice needs an exact-name match for "Full syllabus".
- Product changes, if needed, are expected only in `src/routes/index.tsx` (report/answer-key generation, planner render conditions) and possibly `src/lib/questions.functions.ts`.
- Closing checks: `bunx tsgo --noEmit` and a clean build log.
