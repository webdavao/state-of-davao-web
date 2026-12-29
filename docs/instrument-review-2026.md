# Instrument review: `2026.json` against the survey-methodology literature

A review of `backend/schema/2026.json` (46 questions, 8 sections, one 6-row
matrix, four open-text items) against published survey-methodology research and
against the two standards that most closely govern this kind of study: the
[ACM SIGSOFT Empirical Standard for Questionnaire Surveys](https://www2.sigsoft.org/EmpiricalStandards/docs/standards?standard=QuestionnaireSurveys)
and the [AAPOR Task Force report on non-probability sampling](https://aapor.org/wp-content/uploads/2022/11/NPS_TF_Report_Final_7_revised_FNL_6_22_13-1.pdf).

Full citations are in [Sources](#sources). Findings are ranked by how much they
move the numbers the report will print.

## Verdict

The instrument is well above the standard of the developer surveys it is
modelled on. Every survey-writing rule the project follows is
one the literature actually supports, and the schema keeps almost all of them.
Against the SIGSOFT essential attributes it passes on instrument design,
optionality, missing-data handling and questionnaire disclosure; the gaps that
remain are in *reporting* (response-rate and generalisability discussion), which
is a report-writing task, not a schema one.

The problems that are left fall into three groups:

1. **One structural flaw**: `heard_about` is required and last, so the only
   variable that can diagnose self-selection is observed only for people who did
   not break off. This is the most consequential finding in the review.
2. **Response-option list order.** The survey-writing rules mandate randomising unordered
   lists. Nothing in the codebase implements it. Alphabetical community lists
   plus a three-pick cap means some headline percentages are partly an artefact
   of list order.
3. **Missing escapes and missing "not working" options** on seven lists, against
   the project's own rule that every non-trivial list needs a way out.

## Status: applied in `2026.2`

Everything in this document has been applied to the live instrument, on an
explicit decision to accept the cost. **See [What changed, and what it
costs](#what-changed-and-what-it-costs) at the end before reading a
year-over-year comparison out of this edition.**

The findings below are kept in their original form — as findings, with the
evidence, and with their "do this" still written in the future tense. The
reasoning is what has to survive into 2027; the diff does not. What was
actually done about each is listed once, at the end, rather than repeated
inline where it would go stale.

### The freeze constraint, and why it was overridden

`"status": "open"` — the edition was live (commit `30fefc5`) when these changes
landed. The survey-writing rules and `README.md` both say to stop rewording once responses
exist, and they are right to: a reworded stem produces movement
indistinguishable from real change, and keys preserve linkage but not
comparability.

Three classes of change, and all three were made:

| Class | Safe mid-field? | Why |
|---|---|---|
| Prose that is not a measurement stem (section descriptions, landing copy) | **Yes** | Changes no answer's meaning |
| Adding an option to an existing list | **Marginal** | Analysable, because `schema_hash` and `schema_snapshots` distinguish before from after — that is exactly what they exist for — but the denominator shifts mid-field and every affected result needs a footnote |
| Rewording a stem, reordering sections, moving a question, turning on shuffling | **No** | Comparability within the edition is broken; the split is recorded but not repairable |

The mechanism that makes this recoverable at all is the one already in the
schema: every response carries `schema_hash`, and `schema_snapshots` archives
the instrument behind each hash. So the 2026 data is analysable as two cohorts
rather than one, and `tools/export.mjs` decodes each response against the
revision it actually saw. What it cannot do is make the two cohorts
comparable.

---

## 1. `heard_about` is required, and it is last

**What the research says.** Self-selection, not drop-off, is the binding
constraint on what a voluntary open survey can claim
([Bethlehem](https://publica.org.au/wp-content/uploads/Bethlehem-Selection-Bias-in-web-surveys.pdf);
[AAPOR NPS Task Force](https://academic.oup.com/jssam/article/1/2/90/941418)) —
and recruitment source is the only measured handle on it. Breakoff, meanwhile,
concentrates early and at topic boundaries
([Peytchev, *Survey Breakoff*](https://academic.oup.com/poq/article-abstract/73/1/74/1868871);
[Chen, Cernat, Shlomo & Eckman 2022](https://journals.sagepub.com/doi/full/10.1177/14707853211068008)),
so a last-section item is missing precisely for the respondents whose behaviour
differs from completers'.

**What the schema does.** `heard_about` sits in `conclusion`, the eighth of eight
sections, behind 43 other questions. It is `required: true` — which guarantees
it is never blank *among submitters* and guarantees nothing at all about
everyone else. Compounding it: nothing is sent to the server until submit, so a
breakoff produces no row. The recruitment-source distribution the report will
publish is the recruitment-source distribution *of finishers*.

That matters concretely. If webDavao's own channel converts at 70% and a
one-off social-media link converts at 25%, the published "how people found us"
chart overstates webDavao and understates the reach the survey actually had —
and the bias-detection variable is itself biased in the same direction as the
bias it exists to detect.

**Do.** Move `heard_about` into the `consent` section, immediately after the
consent item, for 2027. It is a low-burden single-choice question, it primes
nothing that follows except `communities` (see finding 3), and asking it first
is standard practice. Keep it required there — a required question on step one,
before any investment, is the cheapest place in the instrument to put one.

**Meanwhile, for the 2026 report.** `step_viewed` and `step_completed` in
`frontend/src/lib/analytics/events.ts` give a per-section funnel. That funnel is
the substitute evidence: publish it, and state in the limitations section that
recruitment source is known only for completers. The SIGSOFT standard treats
"acknowledge generalisability threats" as essential and explicitly rules
*demanding a response rate from an open public survey* an invalid criticism — so
an honest funnel plus a stated limitation is a complete answer, not an apology.

## 2. No randomisation is implemented, and the lists are alphabetical

**What the research says.** Visually presented option lists produce primacy
effects: respondents satisfice by taking the first acceptable option.
[Krosnick & Alwin](https://academic.oup.com/poq/article/72/5/914/1832496) put the
shift at 5–15 percentage points in self-administered modes, and
[Galesic, Tourangeau, Couper & Conrad's eye-tracking work](https://pmc.ncbi.nlm.nih.gov/articles/PMC3022327/)
shows respondents spend disproportionate time on the first few options and
frequently stop reading before the end. Capping selections makes it worse: with
"pick up to 3", a satisficing respondent stops at three and the three they stop
at are the three nearest the top.

**What the schema does.** The survey-writing rules say "Randomise unordered lists
only." `grep -ri randomi` across the repository returns exactly that line. There
is no `shuffle` flag in `survey-schema.ts`, and neither choice field component
reorders anything. Every list renders in authored order.

Three places where this is not cosmetic:

- **`communities` and `heard_about`** list seven Davao communities
  alphabetically. "AWS User Group Davao" is first in both. Community
  participation figures are the single most politically live number this report
  will print, and the ordering systematically advantages whoever sorts first.
- **`job_priorities`**, `maxSelect: 3`, unrandomised: "Compensation and
  benefits" and "Work-life balance" occupy positions 1 and 2. A published
  "developers here care most about pay and work-life balance" is partly
  measurement of the list.
- **`desired_community_support`**, `maxSelect: 3`, unrandomised: "Hands-on
  workshops" first. This one feeds directly into what organisers plan next.

**Do (2027).** Add an optional `shuffle: true` to the question schema, honoured
only where the list is genuinely unordered — the three above, plus
`learned_to_code`, `platform_features`, `ai_purposes`, `ai_tools`. Never on
`years_coding_total`, `experience_years`, `monthly_salary_php`, `company_size`,
`event_attendance`, `age_range`, or either `scale`: shuffling an ordered scale
destroys the signal, exactly as the survey-writing rules say.

Two implementation notes. Pin any "none of these" / "prefer not to say" / write-in
option to the bottom rather than letting it float — a shuffled escape hatch reads
as a real option in the middle of the list. And you do **not** need to record the
order each respondent saw: randomisation removes the systematic component in
aggregate without any per-respondent data, so this costs nothing against the
anonymity promise.

**Do not** turn it on mid-field. Early and late responses would no longer be
drawn from the same instrument.

## 3. Missing escapes, against the project's own rule

The survey-writing rules: "Every non-trivial list needs an escape … A list with no way out
produces a false answer, not a blank." Ten lists honour it. Seven do not:

| Question | Escape | Who has no home |
|---|---|---|
| `languages` | `allowOther` only | A UI/UX designer or technical writer — both offered in `primary_role` — who wrote no code this year. Also anyone whose only markup is HTML/CSS, which is not on the list |
| `css_tooling` | `allowOther` only | Backend, mobile, data and DevOps respondents. A Spring Boot developer touched no CSS tooling; "none" is a real and common answer here |
| `learned_to_code` | `allowOther` only | Low risk — the list is broad |
| `ai_tools` | `allowOther` only, gated | Someone who answered `ai_used: yes` about a tool they cannot name |
| `ai_purposes` | `allowOther` only, gated | Low risk — `non_code` absorbs most |
| `job_priorities` | `allowOther`, cap 3 | Someone not job-hunting on any axis |
| `desired_community_support` | `allowOther`, cap 3 | Someone content with what exists |

`languages` and `css_tooling` are the ones that matter. Both are `required:
false`, so the respondent *can* skip — but then a blank means either "none" or
"skipped", and those are not the same finding. This is precisely the ambiguity
the `schema_snapshots` design exists to prevent at the *question* level; the same
argument applies at the option level.

**Do.** Add `{"key": "none", "label": "None of these"}` to `languages` and
`css_tooling`. Both are pure additions and both are analysable across the
boundary via `schema_hash`, so this is the one change here worth considering
mid-field — with a footnote on those two questions in the report. The rest are
2027.

Separately, add **HTML/CSS** and **SQL** to the `languages` options for 2027.
Their absence in a *web* survey aimed partly at students and WordPress
practitioners is the most likely source of confused write-ins; check the `other`
column before finalising the 2027 list, which is exactly what
the survey-writing rules say write-ins are for.

## 4. "I am not currently working" is offered inconsistently

Five questions in `work_career` and `ai` carry a `not_working` option:
`work_arrangement`, `employer_location`, `company_size`, `ai_policy`, and
`monthly_salary_php` (as `not_earning`). Two do not:

- **`job_satisfaction`** — a 1–5 scale, no escape. `employment_status` already
  offers `unemployed_looking` and `unemployed_not_looking`, so the instrument
  knows these people exist and then asks them to rate a job they do not have.
  They will skip, and the skip is indistinguishable from a refusal by someone
  who *is* employed. Given that this is one of only two scale items and a
  headline number, that ambiguity is expensive.
- **`industry`** — no `not_working`, though `freelance_multi` is offered.

**Do (2027).** A `not_working` option on `job_satisfaction` is awkward on a
scale widget; the cleaner fix is `showWhen` on `employment_status`, matching how
the AI block is already gated. But see finding 6 before adding more gates.

## 5. Both scales are endpoint-labelled only

**What the research says.** Fully labelled scales beat endpoint-only ones on
reliability and validity — [Krosnick & Berent 1993, reviewed in Krosnick &
Fabrigar 1997](https://surveypractice.org/article/2956-should-i-label-all-scale-points-or-just-the-endpointsfor-attitudinal-questions),
with [Menold et al. 2014](https://www.ssoar.info/ssoar/bitstream/handle/document/83714/ssoar-smr-2020-1-menold-Rating-Scale_Labeling_in_Online_Surveys.pdf?sequence=1)
finding the gap widens for respondents with less formal education. When only the
ends carry words, each respondent has to invent meanings for 2, 3 and 4, and
they invent different ones.

**What the schema does.** `job_satisfaction` (Very dissatisfied → Very
satisfied) and `community_health_rating` (Struggling → Thriving) both label
endpoints only.

Note that this is a *lesser* concern than it looks, because the schema already
gets the harder thing right: both are **item-specific**, not agree/disagree.
[Saris, Revilla, Krosnick & Shaeffer 2010](https://ojs.ub.uni-konstanz.de/srm/article/view/2682)
show item-specific formats have materially higher measurement quality, and
agree/disagree batteries invite acquiescence. The instrument avoids them
completely. That is the bigger win and it is already banked.

**Do (2027).** Label all five points on both. `community_health_rating` is the
harder one to word — Struggling / Getting by / Steady / Growing / Thriving is a
reasonable start, but pretest it: an unevenly spaced verbal scale is worse than
an unlabelled one.

## 6. The AI gate suppresses affirmative answers downstream

**What the research says.** [Kreuter, McCulloch, Presser & Tourangeau
2011](https://journals.sagepub.com/doi/abs/10.1177/0049124110392342), confirmed
against administrative records by
[Eckman et al. 2014](https://academic.oup.com/poq/article-abstract/78/3/721/1843708),
found *motivated underreporting*: when respondents learn that answering a filter
"no" skips a battery, they answer "no". Interleafed filters collect fewer yeses
than grouped ones, and the difference is error, not preference.

**What the schema does.** `ai_used` gates four questions (`ai_tool_usage`,
`ai_tools`, `ai_purposes`, `ai_policy`, `ai_review_practice` — five). The gate is
on step four of eight, and the branch is visible: answer "No" and the step
collapses.

This is a real risk to the AI-adoption headline, and it is the same mechanism
Stack Overflow's own methodology has been criticised for — its
[2025 AI questions drew roughly a third the response rate of the rest of the
instrument](https://survey.stackoverflow.co/2025/methodology/), which makes the
reported adoption and distrust figures hard to interpret.

Two things reduce the concern here. Filter-driven underreporting is strongest
where the filtered-in path is long and burdensome, and this one is five short
closed questions. And `ai_review_practice` already carries a `no_code` escape,
which catches part of the population the gate would otherwise mislabel.

**Do (2027).** Keep the gate — the alternative is showing five irrelevant
questions to non-users, which has its own cost. But make the branch less visible
as a shortcut: the honest version of this is to *not* signal that "No" is
cheaper. Do not add a progress hint that quantifies what "No" skips. If the AI
adoption number turns out to be the report's most-quoted figure, consider
ungating `ai_tool_usage` for 2027 and adding a "Never" option to it, so adoption
is measured by one question rather than inferred from a filter.

## 7. Section order and where quality degrades

**What the research says.** [Galesic & Bosnjak
2009](https://academic.oup.com/poq/article-abstract/73/2/349/1939196) manipulated
both stated and actual position and found questions asked later in a web
questionnaire get shorter response times, higher item nonresponse, **shorter
answers to open-ended questions**, and less variability in grids.

**What the schema does.**

| # | Section | Questions | Open text |
|---|---|---|---|
| 1 | consent | 1 | |
| 2 | about_you | 7 | |
| 3 | tech_stack | 9 | |
| 4 | ai | 6 | |
| 5 | work_career | 8 | |
| 6 | community | 10 | **3** |
| 7 | demographics | 2 | |
| 8 | conclusion | 3 | 1 |

Short section first, tech early, demographics late: all three rules kept, and
the one-question consent step is a good opening — breakoff concentrates at the
start, and step one costs nothing.

The problem is section 6. `community` is the largest section, carries three of
the four open-text items, and sits at position six of eight — the point where
Galesic & Bosnjak's degradation bites hardest and where it bites open-text
answers specifically. "What is the single biggest challenge for web developers in
Davao City today?" and "What would make you stay in Davao, or what would make you
leave?" are the questions most likely to produce quotable material for the
report, and they are placed where respondents have the least left.

The survey-writing rules say "sections carrying the findings you care about should not be
last." Sixth of eight, with three free-text items, is close enough to last to
count.

**Do (2027).** Swap `community` and `work_career`:

```
consent → about_you → tech_stack → ai → community → work_career → demographics → conclusion
```

This buys three things. The open-text items move up eight questions. The
community rating stops being preceded by the salary question, which removes a
plausible priming path (a respondent who has just recorded a disappointing
salary band rating their community's health minutes later). And what moves later
is `work_career`, eight closed items with a refusal option on the sensitive one —
closed items degrade far less than open text under respondent fatigue.

The ordering *within* `community` is already correct and should be preserved:
`community_health_rating` comes before `event_barriers` and the open-text
diagnostics. That is the general-before-specific rule from
[Schuman & Presser](https://us.sagepub.com/en-us/nam/questions-and-answers-in-attitude-surveys/book4010),
whose abortion-item experiments showed a 12.6-point shift from exactly this kind
of ordering, and it is asymmetric: the general item moves, the specific one does
not. Getting this right is worth more than most of the rest of this document.

One residual: `communities` (section 6) lists the same seven organisations as
`heard_about` (section 8). Asking someone which communities they follow, then
asking where they heard about the survey, invites them to reconcile the two.
Moving `heard_about` to the front (finding 1) fixes this too — the priming then
runs from a factual recall question into an affiliation question, which is the
harmless direction.

## 8. Stated length is probably an overstatement

**What the research says.** Galesic & Bosnjak manipulated stated length at 10,
20 and 30 minutes: the longer the stated figure, the fewer respondents started
*and* the fewer completed. Crawford, Couper & Lamias found the same, and
[Yan, Conrad, Tourangeau & Couper
2011](https://academic.oup.com/ijpor) found the mirror risk — understating the
promised duration raises breakoff when reality overruns it. So the target is
accuracy, and if you must err, err slightly high.

**What the schema does.** `ESTIMATED_TIME = '15 minutes'` in `site.ts` and "It
takes about 15 minutes." in the consent description — consistent, which is the
important part and which the code comment on `ESTIMATED_TIME` correctly
protects.

But 46 questions of which 41 are closed, one matrix of six rows, and four
open-text items is on the order of 10–11 minutes at conventional per-item
timings. 15 looks like a conservative round-up, and per Galesic & Bosnjak it is
costing starts at the top of the funnel.

**Do (now, safely).** `survey_submitted` already carries `duration_ms`. Take the
median across real submissions, discard the long idle tail, and set
`ESTIMATED_TIME` to that rounded up to the nearest five minutes. This is landing
copy, not a measurement stem — changing it mid-field affects who starts, not
what any answer means. Update both places or neither; two numbers discredit
both, as the comment in `site.ts` already says.

## 9. The consent item asserts understanding of a purpose it does not state

The consent stem reads "I understand the purpose of this survey and consent to
my anonymous answers being used in the State of Davao Web 2026 report." The
section `description` above it is entirely about privacy: anonymity, aggregation,
optionality, the separate email field, the length. The purpose itself lives in
`LANDING.intro` in `site.ts`, on a different route.

Anyone arriving directly at `/survey` — from a shared link, a bookmark, a
restored draft — consents to understanding something they were never shown. As
informed consent that is thin, and the SIGSOFT standard lists addressing
research ethics among its desirable attributes.

**Do (now, safely).** Add one sentence of purpose to the `lead.body` of the
consent question, or to the head of the section `description`. Something close to
the landing intro: what the survey is, who runs it, what gets published. This
changes no measurement — it is the framing around a required boolean, not a
stem whose wording determines an answer's meaning — so it is safe mid-field, and
it is the highest-value thing on this list that can be done today.

While there: `age_range` offers "Under 18". The instrument therefore anticipates
minors, and neither the consent copy nor the schema says anything about them.
For a low-risk anonymous community survey this is defensible, but it should be a
decision rather than an oversight. Either state that respondents under 18 should
have a parent's or guardian's agreement, or decide deliberately that the risk
profile does not warrant it and note why.

## 10. The matrix

`frontend_frameworks` is 6 rows × 5 columns, `multiple: false`, optional. This
is the State of JS "would use again / would not / want to learn / not interested
/ never heard of it" design, and importing it is the right call: the awareness
column doubles as the escape hatch, which is what makes the grid answerable by
someone who has heard of two of the six.

The concerns from the grid literature —
[Tourangeau, Couper & Conrad](https://pmc.ncbi.nlm.nih.gov/articles/PMC4172361/)
on straightlining, [Liu & Cernat 2018](https://journals.sagepub.com/doi/10.1177/0894439316674459)
on item nonresponse being higher for matrices than item-by-item, especially on
mobile — are addressed as far as a matrix can be. It is optional, there is
exactly one of them, six rows is short, and the survey-writing rules' 44px whole-cell tap
target handles the WCAG 2.2 SC 2.5.8 problem that makes mobile grids worst.

Two notes rather than findings:

- **Check for non-differentiation before trusting it.** The survey-writing rules already say
  this. Concretely: flag any response where all six rows share a column, and
  report how many there were. On a six-row grid a straight column is cheap and
  common, and a report that quietly includes them overstates whatever column
  happens to be leftmost.
- **`use_again` is mildly double-barrelled** — it conflates current use with
  future intent, so someone who used React two years ago and would happily use it
  again has no clean cell. Inherited from State of JS, and probably not worth
  fixing given how well understood the resulting numbers are, but worth knowing
  when the report words the finding. Say "would use again", not "uses".

## 11. Smaller things

- **`ai_tool_usage` has no reference period.** Everything else in the instrument
  says "in the past year" — the schema is unusually disciplined about this, and
  the rule against "regularly" / "typically" is well founded (vague quantifiers
  mean different frequencies to different respondents and the difference is
  invisible in the data). This one asks "How often do you use AI tools in your
  development work?" with no anchor. The frequency options carry it, so the
  damage is small. 2027: "In the past year, how often…".
- **Authoring scaffolding in labels.** The survey-writing rules ban it in titles; a few
  option labels carry it: "The technologies I'll be working with (Tech Stack)",
  "1-10 employees (Startup / Small Business)", "1,001+ employees (Large
  Enterprise)". The parentheticals restate the label. 2027.
- **Terminal periods are inconsistent.** `job_seeking_status` and
  `event_barriers` end their options with full stops; nothing else does. Cosmetic,
  2027.
- **Em-dash rule is kept.** The only `—` in the schema are in `employer_location`
  labels, where the survey-writing rules explicitly exempt them as separators.
- **Open-text answer boxes.** [Smyth, Dillman, Christian & McBride
  2009](https://academic.oup.com/poq/article-abstract/73/2/325/1938934) found
  larger answer boxes improved response quality substantially among late
  responders, and that motivating instructions in the stem help. `biggest_challenge`
  already does the second part well ("One sentence is fine. Specific beats
  general."). Worth checking the rendered `long_text` box is generously sized —
  a three-row textarea signals "three rows".
- **Gender identity.** The single item (man / woman / non-binary / prefer not to
  say / write-in) will not reliably identify trans respondents;
  [GenIUSS](https://williamsinstitute.law.ucla.edu/publications/geniuss-trans-pop-based-survey/)
  and the [NASEM panel](https://www.ncbi.nlm.nih.gov/books/NBK581040/) recommend
  a two-step measure for that purpose. **Do not adopt it here.** In a
  single-city community of this size, a two-step measure creates cells of one or
  two people that are trivially re-identifiable in any cross-tab, and the
  current item — short list, explicit refusal, write-in, optional — is what the
  NASEM panel recommends when identification of gender minorities is not the
  study's purpose. This is the right call already; the note exists so it does not
  get "fixed" later.

## 12. What the schema cannot fix: the open dataset

`CLOSING.next` promises "the anonymised dataset compiled from your answers",
published openly. `backend/README.md` covers the collection-level risks thoroughly —
no IP, no timestamps on `report_subscribers`, no joins, no export of that
collection. It does not cover **record-level re-identification in the released
microdata**, which is a different problem with a different literature.

The mechanism: no single answer identifies anyone, but the combination does.
[Sweeney's result](https://spdp.di.unimi.it/papers/tkde_k-anonymity.pdf) is the
canonical illustration — 87% of the US population is uniquely identified by ZIP
code, birth date and sex alone. This instrument collects, per respondent:
`age_range` × `gender_identity` × `primary_role` × `experience_years` ×
`company_size` × `industry` × `employer_location` × `monthly_salary_php`. In a
city-scale community where a few hundred people will answer, "woman, 35–44,
engineering manager, agriculture/agritech, 51–200 employees, Davao-based" is
very likely a single identifiable person — and her salary band is attached to
the row.

The free-text fields make it worse: `biggest_challenge`, `stay_or_leave`,
`hiring_challenge` and `final_thoughts` invite exactly the kind of situated
detail ("as the only backend dev at a Davao agritech startup…") that identifies
the author to anyone in the scene.

This is not hypothetical harm. It is a salary figure attached to a nameable
person, in a small professional community, published under a promise of
anonymity. The promise is load-bearing for the data quality too — assurances of
anonymity measurably increase disclosure on sensitive items, so a breach damages
next year's salary data along with this year's trust.

**Do, before anything is published:**

1. **Suppress or coarsen quasi-identifier combinations below a threshold.**
   Pick *k* (5 is the usual floor) and check every cross-tab you intend to
   publish, and every row of the released dataset, against it. Coarsen first
   (collapse `industry` to a handful of buckets, `age_range` to three, drop
   `employer_location` granularity), suppress only what coarsening cannot save.
   [Templ et al.'s `sdcMicro`](https://www.jstatsoft.org/article/view/v067i04/934)
   does this and is the standard tool.
2. **Do not release free text verbatim in the dataset.** Code it into
   categories, or release only quotes that have been individually reviewed and,
   where needed, redacted — with the redaction visible.
3. **Say what you did.** A short methodology note on the disclosure controls
   applied is part of the anonymity promise being credible rather than merely
   asserted, and it is what the AAPOR transparency guidance asks for.

Consider writing rule 1 and 2 into `backend/README.md` alongside the existing
export rule, since that file already carries the "raw database is never
published" rule and this is the same family of constraint.

## 13. Two things worth defending against future "improvements"

**The refusal options are not clutter.** `monthly_salary_php`, `age_range` and
`gender_identity` all carry "Prefer not to say" *and* stay skippable. This is
correct: bracketed ranges plus an explicit refusal are the standard mitigation
for income nonresponse, and the help text on `monthly_salary_php` ("pay is the
one figure nobody here can look up anywhere") is a good, short justification of
exactly the kind the survey-writing rules reserve for questions that need one. Equally
correct is the absence of "don't know" from non-sensitive questions —
[Krosnick et al. 2002](https://academic.oup.com/poq/article/66/3/371/1836194)
found no-opinion options invite satisficing without reducing non-attitudes, and
skippable is the better instrument. Both halves of this are deliberate and both
should survive.

**Almost nothing is required, and that is the right trade.** Forced answering
raises item response at the cost of dropout and answer quality: Décieux and
colleagues found dropout of 35% versus 9% between forced and unforced variants,
with more respondents self-reporting dishonest answers under force
([Sischka, Décieux et al. 2022](https://journals.sagepub.com/doi/abs/10.1177/0894439320907067)).
Two required items out of 46 is close to optimal. The one caveat is finding 1:
the second required item is in the wrong place, not the wrong number.

## 14. Before 2027 opens

`README.md` step 3 already says to pretest with people thinking aloud. Worth
making concrete, because it is the highest-yield item here and the one most
likely to get skipped: [Willis](https://www.hkr.se/contentassets/9ed7b1b3997e4bf4baa8d4eceed5cd87/gordonwillis.pdf/)
and the [GESIS guidelines](https://www.gesis.org/fileadmin/admin/Dateikatalog/pdf/guidelines/cognitive_pretesting_lenzner_neuert_otto_2016.pdf)
converge on 8–12 participants per round across 1–3 rounds, and are explicit that
several small rounds beat one large one.

For this instrument, recruit across the split the survey is trying to measure —
at least one student, one freelancer, one agency employee, one person working
remotely for a foreign employer, one non-coding role (design or QA). Watch
specifically for:

- Whether the `frontend_frameworks` matrix columns mean the same thing to
  everyone, particularly `use_again` for tools someone used two years ago.
- Whether `languages` and `css_tooling` have anywhere to go for the non-coding
  and non-frontend roles (finding 3).
- Whether five unlabelled scale points mean the same thing to different people
  (finding 5).
- Actual completion time, timed (finding 8).
- Whether anyone hesitates at the consent step over what the survey is *for*
  (finding 9).

---

## Sources

**Standards and sampling**

- [ACM SIGSOFT Empirical Standards — Questionnaire Surveys](https://www2.sigsoft.org/EmpiricalStandards/docs/standards?standard=QuestionnaireSurveys); Ralph et al., *Empirical Standards for Software Engineering Research*, [arXiv:2010.03525](https://arxiv.org/abs/2010.03525)
- Baltes & Ralph (2022), *Sampling in Software Engineering Research: A Critical Review and Guidelines*, EMSE 27:94 — [Springer](https://link.springer.com/article/10.1007/s10664-021-10072-8), [arXiv](https://arxiv.org/pdf/2002.07764)
- Wagner, Mendez, Felderer, Graziotin & Kalinowski (2020), *Challenges in Survey Research*, in *Contemporary Empirical Methods in SE* — [arXiv](https://arxiv.org/pdf/1908.05899)
- Baker et al. (2013), *Summary Report of the AAPOR Task Force on Non-probability Sampling*, JSSAM 1(2) — [Oxford](https://academic.oup.com/jssam/article/1/2/90/941418), [full report](https://aapor.org/wp-content/uploads/2022/11/NPS_TF_Report_Final_7_revised_FNL_6_22_13-1.pdf)
- Bethlehem, *Selection Bias in Web Surveys* — [PDF](https://publica.org.au/wp-content/uploads/Bethlehem-Selection-Bias-in-web-surveys.pdf)

**Length, progress and breakoff**

- Galesic & Bosnjak (2009), *Effects of Questionnaire Length on Participation and Indicators of Response Quality in a Web Survey*, POQ 73(2):349–360 — [Oxford](https://academic.oup.com/poq/article-abstract/73/2/349/1939196)
- Villar, Callegaro & Yang (2013), *Where Am I? A Meta-Analysis of Experiments on the Effects of Progress Indicators for Web Surveys*, SSCR 31(6) — [SAGE](https://journals.sagepub.com/doi/10.1177/0894439313497468)
- Yan, Conrad, Tourangeau & Couper (2011), *Should I Stay or Should I Go: The Effects of Progress Feedback, Promised Task Duration, and Length of Questionnaire on Completing Web Surveys*, IJPOR 23:131–147
- Peytchev (2009), *Survey Breakoff*, POQ 73(1):74–97 — [Oxford](https://academic.oup.com/poq/article-abstract/73/1/74/1868871)
- Chen, Cernat, Shlomo & Eckman (2022), *Impact of question topics and filter question formats on web survey breakoffs* — [SAGE](https://journals.sagepub.com/doi/full/10.1177/14707853211068008)
- Mavletova & Couper (2014), *Mobile Web Survey Design: Scrolling versus Paging*, JSSAM 2(4):498–518 — [Oxford](https://academic.oup.com/jssam/article/2/4/498/2937094)

**Question and option design**

- Krosnick, Holbrook et al. (2002), *The Impact of "No Opinion" Response Options on Data Quality*, POQ 66(3):371–403 — [Oxford](https://academic.oup.com/poq/article/66/3/371/1836194)
- Saris, Revilla, Krosnick & Shaeffer (2010), *Comparing Questions with Agree/Disagree Response Options to Questions with Item-Specific Response Options*, SRM 4(1):61–79 — [SRM](https://ojs.ub.uni-konstanz.de/srm/article/view/2682)
- Smyth, Dillman, Christian & Stern (2006), *Comparing Check-All and Forced-Choice Question Formats in Web Surveys*, POQ 70(1):66–77 — [Oxford](https://academic.oup.com/poq/article-abstract/70/1/66/1891521)
- Smyth, Dillman, Christian & McBride (2009), *Open-Ended Questions in Web Surveys*, POQ 73(2):325–337 — [Oxford](https://academic.oup.com/poq/article-abstract/73/2/325/1938934)
- Krosnick & Fabrigar on scale labelling, summarised in [Survey Practice](https://surveypractice.org/article/2956-should-i-label-all-scale-points-or-just-the-endpointsfor-attitudinal-questions); Menold et al., *Rating-Scale Labeling in Online Surveys* — [SSOAR](https://www.ssoar.info/ssoar/bitstream/handle/document/83714/ssoar-smr-2020-1-menold-Rating-Scale_Labeling_in_Online_Surveys.pdf?sequence=1); [GESIS rating-scale guidelines](https://www.gesis.org/fileadmin/admin/Dateikatalog/pdf/guidelines/design_rating_scales_questionnaires_menold_bogner_2016.pdf)
- Wanous, Reichers & Hudy (1997), *Overall Job Satisfaction: How Good Are Single-Item Measures?*, JAP 82:247–251 — single-item satisfaction correlates ~.67 with multi-item scales, which is the justification for `job_satisfaction` being one question

**Order, filters and grids**

- Schuman & Presser, *Questions and Answers in Attitude Surveys* — [SAGE](https://us.sagepub.com/en-us/nam/questions-and-answers-in-attitude-surveys/book4010)
- Krosnick & Alwin, response order effects; Galesic, Tourangeau, Couper & Conrad (2008), *Eye-Tracking Data: New Insights on Response Order Effects* — [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC3022327/); [Completion Time and Response Order Effects in Web Surveys, POQ 72(5)](https://academic.oup.com/poq/article/72/5/914/1832496)
- Kreuter, McCulloch, Presser & Tourangeau (2011), *The Effects of Asking Filter Questions in Interleafed Versus Grouped Format*, SMR 40(1):88–104 — [SAGE](https://journals.sagepub.com/doi/abs/10.1177/0049124110392342); Eckman et al. (2014), *Assessing the Mechanisms of Misreporting to Filter Questions*, POQ 78(3) — [Oxford](https://academic.oup.com/poq/article-abstract/78/3/721/1843708)
- Couper, Tourangeau, Conrad & Zhang, *The Design of Grids in Web Surveys* — [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC4172361/); Liu & Cernat (2018), *Item-by-item Versus Matrix Questions*, SSCR — [SAGE](https://journals.sagepub.com/doi/10.1177/0894439316674459)
- Teclaw, Price & Osatuke (2012), *Demographic Question Placement*, JBP — [Springer](https://link.springer.com/article/10.1007/s10869-011-9249-y). Note the finding cuts against folklore: demographics-first raised demographic item response without harming the rest. The schema's demographics-late choice is defensible but the evidence for it is weaker than usually assumed

**Forced answering and anonymity**

- Sischka, Décieux, Mergener, Neufang & Schmidt (2022), *The Impact of Forced Answering and Reactance on Answering Behavior in Online Surveys*, SSCR — [SAGE](https://journals.sagepub.com/doi/abs/10.1177/0894439320907067); [Sischka et al. 2017 preprint](https://orbilu.uni.lu/bitstream/10993/30228/1/Sischka%20et%20al.%20(2017)%20-%20The%20influence%20of%20Forced%20Answering%20on%20response%20behavior%20in%20Online%20Surveys.pdf)
- Lelkes, Krosnick, Marx, Judd & Park (2012), *Complete anonymity compromises the accuracy of self-reports*, JESP — [Stanford PDF](https://web.stanford.edu/dept/communication/faculty/krosnick/docs/2012/Anonymity%20JESP%20FINAL%20June%202012.pdf). A genuine counterweight to the assumption that anonymity is unambiguously good for data quality: it does raise reporting of socially undesirable attributes, but it also raised non-differentiation, an indicator of satisficing, and did not improve factual accuracy. It does not change the ethical case for anonymity here, and it does not change the disclosure argument for salary. It does mean the straightlining check in finding 10 is not optional

**Disclosure control**

- Samarati & Sweeney, *Protecting respondents' identities in microdata release* — [PDF](https://spdp.di.unimi.it/papers/tkde_k-anonymity.pdf)
- Templ, Kowarik & Meindl, *Statistical Disclosure Control for Micro-Data Using the R Package sdcMicro*, JSS 67(4) — [JSS](https://www.jstatsoft.org/article/view/v067i04/934)
- [Measuring Risk of Re-Identification in Microdata](https://academic.oup.com/jrsssa/article/185/4/1644/7069388), JRSS-A 185(4)

**Comparable instruments**

- [Stack Overflow Developer Survey 2025 methodology](https://survey.stackoverflow.co/2025/methodology/) — including its own account of sample/population mismatch and weighting
- [State of JS 2020: Common Criticisms](https://dev.to/sachagreif/state-of-js-2020-common-criticisms-23id) and [David East, *Sampling bias, FDR, and The State of JS*](https://davidea.st/articles/sampling-bias-fdr-state-of-js/) — the source of the matrix design used in `frontend_frameworks`, and of the critique of it
- [Linux Foundation, *DEI in Open Source* (2021)](https://www.linuxfoundation.org/research/the-2021-linux-foundation-report-on-diversity-equity-and-inclusion-in-open-source) — n≈7,000, treats respondent anonymity as a precondition for honest answers on demographics and inclusion
- [*The State of Diversity and Inclusion in Apache: A Pulse Check*](https://arxiv.org/abs/2303.16344) — two cross-sectional community surveys (n=624, n=432), a close analogue for repeated community measurement at this scale

---

## What changed, and what it costs

Applied in `2026.2`, mid-field, on an explicit decision. Responses split into
two cohorts at that point, distinguishable by `schema_hash`.

### Read this before quoting a 2026 number

- **Anything below marked "reworded" or "reordered" is not comparable within
  2026.** Early and late responses answered different instruments. Report those
  questions by cohort, or report the later cohort only and say so.
- **The shuffled questions are comparable across the split in aggregate, but
  the early cohort carries a primacy bias the later one does not.** For
  `communities`, `heard_about`, `job_priorities` and
  `desired_community_support`, the pre-`2026.2` responses over-count whichever
  options sorted first. Do not pool them without noting it.
- **`heard_about` moved from the last section to the first.** Post-split
  responses have it from everyone who started; pre-split responses have it only
  from people who finished. That is an improvement in the data and a break in
  the series, both.
- **Drafts in progress were discarded**, because `version` changed and
  `lib/draft.ts` drops a draft on a version change. That is the correct
  behaviour — the draft was answers to a different instrument — but it cost
  some part-finished responses.

### The changes

**Structure**

- `heard_about` moved to the consent section, immediately after the consent
  item, and its `help` now says why it is asked first (finding 1).
- `community` and `work_career` swapped, so the three open-text items move
  eight questions earlier and the community rating is no longer preceded by the
  salary question (finding 7).
- `job_satisfaction` gated with `showWhen: {employment_status, notEquals:
  [unemployed_looking, unemployed_not_looking]}`. This needed `notEquals` and
  list-valued matching, which did not exist; both validators now have them
  (finding 4).

**Response options**

- `shuffle: true` on 15 unordered lists, with `pin: true` holding escapes at the
  end and the write-in always last. Never on an ordered list, and on the matrix
  it reorders rows only (finding 2).
- `none` added to `languages` and `css_tooling`, so a non-coding or non-frontend
  respondent has somewhere to go and a blank stops meaning two things
  (finding 3).
- `html_css` and `sql` added to `languages`; `github_pages` to
  `deployment_targets`; `not_working` to `industry` (findings 3, 4).
- Both scales fully labelled via `scale.labels`, and each point now announces
  its word rather than its number to a screen reader (finding 5).
- `community_health_rating`'s middle labels (Getting by / Steady / Growing) are
  a first attempt and have not been pretested. They are the thing most worth
  cognitive-interviewing before 2027.

**Wording**

- Purpose added to the consent section, which previously asked respondents to
  confirm they understood a purpose stated only on a page they may not have
  seen (finding 9).
- `ai_tool_usage` given the reference period every other question already had
  (finding 11).
- Authoring scaffolding out of option labels ("(Tech Stack)", "(Startup / Small
  Business)"), sentence case applied to role and industry labels, terminal full
  stops normalised away (finding 11).

**Not changed**

- **`ESTIMATED_TIME` stays at 15 minutes.** The estimate looks roughly 40% high
  and that costs starts, but the fix needs the median of
  `survey_submitted.duration_ms` from real submissions, not a recount of the
  questions. Do it with data.
- **The AI gate stays.** Ungating `ai_tool_usage` and adding a "Never" option
  would measure adoption in one question instead of inferring it from a filter,
  but it duplicates `ai_used` and is a 2027 decision (finding 6).
- **Gender identity stays a single item.** A two-step measure would be
  methodologically better and would create cells of one or two people in a
  community this size (finding 11).
- **Multi-select "none" is not exclusive.** Nothing stops a respondent ticking
  both "None of these" and three languages. Five questions already had this
  before the review and it is not one of the review's findings; it wants an
  `exclusive` flag in both validators and the two choice components.

### Added after the review: web3 options

Three option keys, added mid-field once it emerged that Davao DeFi Community is
an active local community and handles web3. Purely additive, no key removed, no
stem reworded — the mildest class of mid-field change, and `version` was
deliberately **not** bumped so that in-progress drafts survive: every key a
draft holds is still valid, and discarding them would cost real responses to
fix nothing.

- `communities` and `heard_about`: `davao_defi`. This was the actual defect. The
  two lists are meant to be exhaustive of the local scene, and a missing
  organisation forced anyone who follows them into "None of these" or a
  write-in. On `heard_about` that is worse than untidy: the question exists to
  diagnose who the survey reached, so an uncatalogued recruiter is the one
  omission it cannot absorb.
- `industry`: `blockchain_web3`. Single-choice, so the absence did not produce a
  blank — it pushed people into "Finance or fintech", which is a wrong answer
  rather than a missing one.
- `languages`: `solidity`. Weakest of the three, added because that question is
  a "which have you worked with" checklist where completeness is the point.

Deliberately **not** added: `want_to_learn` (a `solidity` option landed there
by mistake in the first pass and was removed), `primary_role`,
`backend_frameworks`, `deployment_targets`, and any new question or section.
The line is whether the option's *absence* forces a wrong answer. On an
interest list it does not — `allowOther` and a three-pick cap already make it
non-exhaustive — and a smart-contract entry under "server-side or full-stack
frameworks" is a category error. A web3 *section* remains the wrong shape
entirely: at this sample size a gated branch would return cells of two or
three, which the small-cell rule suppresses, so it would cost completion for
numbers that cannot be published.

**At analysis time**, fold the pre-change write-ins into the new keys. Anyone
who typed a variant of Davao DeFi into `heard_about__other` or
`communities__other` before this landed belongs in `davao_defi`; `schema_hash`
marks where the split falls.

### Added after the review: the AI tool list, grounded in 2026

`ai_tools` listed seven products and had gone stale: no CLI agent, no agentic
IDE beyond Cursor and Windsurf, and nothing outside the three US labs. On the
section whose numbers get quoted most, that is a measurement problem rather
than an omission. Seven options became fourteen.

**Why a checklist justifies this where `want_to_learn` did not.** The test used
for the web3 additions — does the option's absence force a *wrong* answer —
reads differently here. A multi-select carries **one** write-in slot, so a
respondent using Claude Code, Cline and DeepSeek can name one of the three and
the other two vanish. On a single-choice question the write-in is sufficient.
On a checklist in a fast-moving category it systematically under-measures.

**The list is picked from published adoption data, not from recall.** An
earlier pass was assembled from memory and got several calls wrong: it invented
a Gemini CLI entry that appears in no survey, added Amazon Q on no figure at
all, and left out Antigravity and JetBrains AI as "uncertain" when both poll
higher than OpenAI Codex, which it had included. The rule now is that a tool
earns a line if it appears in Stack Overflow 2026's scored set, or reaches ~5%
in the JetBrains AI Pulse survey, or has a specific regional argument.

| tool | evidence |
|---|---|
| GitHub Copilot | 29% JetBrains workplace adoption; 68% Stack Overflow |
| ChatGPT | 28% JetBrains; 82% Stack Overflow |
| Cursor | 18% JetBrains; 17.9% Stack Overflow, its first year in the survey |
| Claude Code | 18% JetBrains, up ~6x in eight months; 9.7% Stack Overflow |
| JetBrains AI Assistant / Junie | 9% and 5% JetBrains |
| Gemini / Gemini Code Assist | 8% JetBrains |
| Claude, the chat app | 7% JetBrains, counted separately from Claude Code |
| Google Antigravity | 6% JetBrains |
| Windsurf | ~5% JetBrains |
| OpenAI Codex | 3% JetBrains |
| Cline | in Stack Overflow's scored set; ~5M installs, 58k stars |
| Replit Agent / Lovable / Bolt / v0 | Replit Agent is in Stack Overflow's scored set; grouped as one line because the category matters more than the vendor |
| DeepSeek | regional rather than global: reported in routine use by Southeast Asian and Philippine developers, and the cheapest frontier-class option, which matters more here than in the surveys above |
| Qwen / Qwen Code | same regional argument, plus Apache-2.0 and runnable on 16GB of RAM. Kept as its own line rather than merged with DeepSeek: two lines can always be combined at analysis time, and a merged one can never be split |

**One existing label changed**, which is the worse class of mid-field edit and
was still right: `claude` now reads "Claude (the chat app)". Beside "Claude
Code" in a shuffled list a bare "Claude" is ambiguous, and the JetBrains survey
splits the two for the same reason. Pre-change `claude` ticks include Claude
Code users, so that option's early count is an over-count rather than merely a
different one.

**A note on the cut, since it is not "everything in the surveys".** At n≈250
with k=5, a tool ticked by fewer than about 2% of respondents produces a
suppressed cell: burden paid, nothing publishable gained. So the bar is a tool
plausibly reaching five people *in Davao*, which is why local knowledge counts
as evidence alongside the surveys — Kiro is here because organisers report
hearing about it locally, and that is a better signal for this population than
a global percentage.

Still out: **Roo Code**, archived May 2026; **Devin**, at enterprise pricing
against local salaries; **Warp**, **Google Jules**, **Factory AI**, **Manus**,
**Tabnine**, **Trae** and **Grok**, none of which has either a published figure
near the cut or a local signal. That list is a judgement, not a finding — if
any of them is in visible use here, it belongs in, on the same grounds Kiro
got in. `allowOther` catches the rest, and the write-ins are what should settle
the 2027 list.

Eighteen options is long for a checklist. It is defensible because the list is
shuffled, single-column and made of short product names, so it is scanned
rather than read — but it is at the limit, and 2027 should cut from the bottom
using this edition's actual counts rather than add again.

**Analysis rule, and it matters more here than anywhere else in this file:**
report AI-tool shares from the **post-change cohort only**, filtering on
`schema_hash`. A tool added mid-field is structurally undercounted against one
present from the start. For `davao_defi` that distorts a minor count; here it
would distort the section's headline.

Sources: [Stack Overflow Developer Survey
2026](https://survey.stackoverflow.co/2026), [JetBrains, *Which AI Coding Tools
Do Developers Actually Use at
Work?*](https://blog.jetbrains.com/research/2026/04/which-ai-coding-tools-do-developers-actually-use-at-work/)
(AI Pulse, January 2026, 10,000+ professional developers).

### The disclosure work

Finding 12 was not a schema change. `tools/export.mjs` is the answer to it: it
is now the only supported way data leaves the database, it enforces
k-anonymity, holds open text back for human review, and writes a report saying
what it could not fix. See `tools/README.md`.

Running it against a realistic 220-response simulation confirms the finding
that prompted it: **a record-level table of this survey is not publishable.**
Across twenty-odd categorical columns essentially every respondent is unique,
and no amount of generalising the declared quasi-identifiers changes that. The
publishable deliverable is `aggregates.csv` — one-way counts with small cells
suppressed — plus whatever open text a human has read and cleared.

That is a real constraint on the report, and it is better to know it now than
after publishing.
