# HemoSim web pilot

Global standing facts (PHI wall, Dropbox as file backbone, no Google Drive,
writing style, handoff convention) live in `~/.claude/CLAUDE.md`. This file
covers only what is specific to this repo.

## Handoff

This workstream's handoff is `_handoffs/hemosim.md`. Read it before starting.

## What this repo is

The HTML pilot for the HemoSim hemodynamics curriculum. Static site: one page per
module (n1 through n8), plus topic subpages (n7-t1 through n7-t4), a shared
style.css, two banner SVGs, and an img directory of extracted slide graphics.

Target: hemosim.org. No hard deadline: September 2026 was a soft target, per
Neal on 2026-09-12.

## This repo is public and it is the live prototype

Public on GitHub since 2026-09-21, and served by GitHub Pages from the root of
`main` at https://hemosim.org/ since 2026-12-23 (the `CNAME` file sets this, and the
old address https://nchaisso.github.io/hemosim-web/ forwards there). DNS for the
domain is managed in Neal's Wix account until the registration is transferred. Every push to `main` is
visible to anyone at once and republishes the site within about a minute. Treat
a push as publication. `README.md` is written for an outside reader who knows
nothing about the project: it does not name the four source authorities, does
not mention Dropbox, and credits "the HemoSim authors" without names. Neal edits
it on GitHub at times, so pull before editing it.

## What this repo is not

Not the content library. The source documents, extracted slide decks, PDFs of
primary literature, and module edit drafts live in Dropbox at
/Claude/CCM/Fellowship/Hemosim. Do not copy binaries into this repo. When content
is needed, read it from Dropbox and bring the text here.

## Audience and tone

MD and PhD level learners. Academic register, no hype, no simplification that
sacrifices mechanistic accuracy. Content is layered by expertise: Novice,
Core, Expert. The middle tier was called "Informed" until 2026-09-13, when Neal
renamed it "Core" for every visible label. File names (i1 to i17), CSS class
names and the content repo's internal notes keep the old word. Depth is progressive, in onion layers, so a reader can
stop at any level and still have a correct model.

## Pedagogical frame

Every module in the N1-N8 modules works the Assess, hypothesize, test rubric. Present the physiologic
problem, force a prediction, then test it. Do not lead with the answer.

That rubric and the ACT method belong to the Novice pathway. Do not present either
as how the whole site works, on the home page or in any other site-wide copy (Neal,
2026-12-23). The site-wide message is: the modules are built to be read in order because each
builds on the last, but not strictly like a book (a reader may follow a link from
a Novice module into the Core module that goes deeper, then return, and should
not simply skip around), Core builds on Novice, and the goal is that every critical
care, pulmonary and critical care, and cardiology physician understands the
concepts in both pathways by the end of fellowship, since they are the
fundamental heart-lung physiology of those specialties.

The Informed (I) and Expert (E) pathways do not. They are hemodynamic physiology
rather than the steps of shock assessment, they assume the Novice pathway has
been read, and they are pitched at a respected critical care physician: detailed,
concrete, thorough in preference to brief. Full standard in the content repo,
`_Claude Context/02`, under "Depth and voice by tier".

## Source of truth

Physiology claims trace to primary sources. The named authorities for this
curriculum are Jon Emile Kenny, Eduardo Kattan, Sheldon Magder, and Michael
Pinsky. If a claim cannot be sourced, flag it rather than asserting it.

## Conventions

Hand-written HTML and CSS. No build step and no framework. Keep pages
self-contained and readable. Use venous return curve rather than Guyton curve and cardiac function curve rather than Starling curve. Use Pms rather than MSFP when possible. Avoid overuse of the word "honest" or using ";".   Preserve existing class names and structure when
editing; do not refactor markup wholesale without asking.

Use RAP throughout, never Pra or PRA, including inside figure captions.

**No page carries an attribution footer.** The italic `div.attrib` line that used
to sit under the reference list ("Figures imported from the source decks...") is
removed from every page as of 2026-08-04 and must not be reintroduced on new
ones. Per-figure attribution still belongs in the figure's own caption, which is
where the sourcing rules in the content repo's file 02 apply. The `.attrib` rule
is left in style.css unused rather than deleted, so an old page pasted in does
not render unstyled.

## What is published and what is held back

As of 2026-12-23 only the Novice pathway is on `main`, and so on the site. The
Core pages (i1 to i17) live on the `core-draft` branch and are edited there. They
return to `main` only when Neal releases them. On `main`, the Core and Expert
cards and every "Module C" cross-reference in a Novice page point to
`construction.html`. When a Core page is released, repoint its cross-references.
Never run `git rm i*.html`: the pattern also matches `index.html`.

Every page carries the same header: the HemoSim brand linking to `index.html`,
the menu (`details.modmenu`, which replaced the stepper pills on 2026-12-23 and
lists Home, the Novice modules with the N7 topics, and the Disclaimer), and the
Feedback link (`a.fb`). Every page ends with the one-line disclaimer footer and
`site.js`, which closes the menu and loads the GoatCounter visit counter (account
`hemosim`, added 2026-12-23). The feedback form on `feedback.html` is a Tally embed. New pages must include all of these, and a
new module must be added to the menu on every page. `disclaimer.html` is Neal's
to approve: do not change its wording without asking. `team.html` is linked from the home page only, at
Neal's request.

## Working agreement

Commit in small, described increments. Before any change that touches more than
three files, say what you intend to do and wait for confirmation.

## Interactive questions

Draft only, on the `questions-draft` branch. They are not on `main` and not on the
site, and they go there only when Neal releases them (2026-12-28).

- Questions are insertions. They never require a change to module text, and module
  text is never edited to suit a question (Neal, 2026-12-28). Where a question and
  the module do not line up, change the question.
- They teach and do not obstruct. Nothing is gated, scored, stored or sent. No
  confidence rating and no free-text answers (Neal, 2026-12-23).
- Each question is a `div.ask` written as plain HTML in its page and enhanced by
  `questions.js`, so every answer and explanation still reads as text without the
  script. The formats and their markup are described at the top of `questions.js`.
- From N2 on, a module opens with one question on the module before it
  ("Looking back at ...").
- Item writing: one concept per question, a stem that can be answered before the
  options are read, three plausible options unless a fourth is a real
  misconception, an explanation for every option, no absolute terms, no "all of
  the above", options of similar length, and the position of the answer varied.
- `data-verdict="off"` shows the answer and the reasons without calling the
  reader's own choice right or wrong. Use it for multi-part exercises where more
  than one combination can be defended.
- The tracings in "Read the tracing" questions are schematics drawn by
  `questions.js`, not recordings.
