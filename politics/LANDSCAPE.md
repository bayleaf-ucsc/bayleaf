# University AI infrastructure landscape

Last updated: 2026-12-10

## Intent

This document tracks how universities and university systems provide, procure,
build, and govern generative AI. It records what each institution offers, who can
use it, why it was adopted, what it costs, and what rules govern it.

The document is a factual registry, not a ranking or recommendation. It includes
commercial deployments, institution-built systems, shared public infrastructure,
partial adoption, and organized refusal.

Coverage is selective. The entries represent different technical, financial,
pedagogical, and governance arrangements across regions. Each entry requires public
evidence of a specific service, procurement, policy, or governance action.

Sources are scanned weekly. The document is updated monthly. Each institution is an
independent research unit.

## What this document tracks

The document uses the following facets when evidence is available. Institutional and
cross-institutional records apply only the fields relevant to their subject.

- **Status and dates:** Proposed, pilot, active, renewed, suspended, or ended;
  announcement, launch, and contract dates.
- **Adoption:** The product or system, model providers, hosting arrangement, and
  whether the institution bought, built, bundled, or joined it through a consortium.
- **Scope:** Campuses and eligible populations, whether use is optional, and whether
  advanced access differs by role or course.
- **Rationale:** The institution's stated reasons, attributed rather than treated as
  demonstrated outcomes.
- **Cost and procurement:** Contract value, duration, procurement method, funding
  source, renewal terms, license count, usage charges, and implementation costs.
- **Governance:** Decision-making bodies; faculty, student, staff, librarian, union,
  privacy, security, and accessibility participation; review and appeal processes.
- **Allowed and foreseeable use:** The highest data classification the institution
  permits, prohibited uses, exceptions, and the highest sensitivity reasonably likely
  to enter the service during ordinary use.
- **Data practices:** Data category, actor, purpose, retention period, storage
  location, deletion, training use, human access, processing region, subprocessors,
  contractual terms, user choice, and technical controls.
- **Pedagogy:** Instructor control, student visibility into instructions, course
  integration, assessment policy, and required or optional training.
- **Model policy:** Published restrictions or preferences concerning open weights,
  model scale, energy use, or vendor diversity. This field is omitted when an
  institution publishes no specific policy.
- **Model development:** Pretraining, continued pretraining, supervised fine-tuning,
  preference tuning, distillation, or adapter training performed or commissioned by
  the institution. Retrieval, indexing, prompting, tool integration, quantization,
  and hosting are recorded separately and are not called model training.
- **Agent skills:** Public `SKILL.md` packages, registries, authoring guidance,
  contribution rules, review, evaluation, maintenance, and compatibility with the
  [Agent Skills specification](https://agentskills.io/home). Human AI literacy,
  custom chatbots, prompts, MCP servers, and similarly named software concepts do not
  count unless the institution publishes a skill package or format-specific guidance.
- **Evaluation:** Activation and use, outcomes, published studies, audits, and
  evidence of benefit or harm.
- **Disputes and gaps:** Organized opposition, contradictory accounts, missing
  records, and claims that remain unverified.
- **Collective action:** Activist, labor, and accountability guides; their publishers,
  constituencies, political analysis, targets, leverage, tactics, evidence methods,
  sample demands, enforcement mechanisms, and documented outcomes. Publication of a
  guide is not evidence that an institution adopted it or that its tactics succeeded.

`Not disclosed` means the relevant source was found but did not publish the fact.
`Unknown` means no authoritative source establishing the fact has yet been found.
`Not applicable` means the field does not fit the arrangement. Estimates are labeled
and kept separate from contract values.

### Data-handling terms

The first question is whether campus content is used to train or fine-tune a model.
The record then covers other uses that a no-training term may still permit.

The following terms are recorded separately:

- **No training:** The provider does not use submitted content to train models. The
  provider may still retain and permit access to that content.
- **Retention period:** The documented interval before stored content is deleted.
- **Zero data retention (ZDR):** The inference provider does not persist prompts or
  completions. Request metadata may still be retained.
- **End-to-end encryption (E2EE):** Content is encrypted by the client and decrypted
  only at the intended endpoint. The term is incomplete without identifying that
  endpoint and who controls it.
- **Zero operator access (ZOA):** Operators lack a technical path to plaintext content.
  [AWS's Mantle design](https://aws.amazon.com/blogs/machine-learning/exploring-the-zero-operator-access-design-of-mantle/)
  uses attested code, isolated execution, and restricted administrative access. This
  document distinguishes a ZOA posture from a hardware-attested guarantee.
- **Negotiated protection:** A contract, data-processing agreement, or institutionally
  configured setting supplies the protection. Public product terms alone are recorded
  separately.

Each `Allowed use and data practices` entry records the permitted maximum data class,
foreseeable content class, retention period, training use, other uses, operator access,
contractual basis, and ZDR or ZOA status. Missing facts remain `not disclosed` or
`unknown`.

For each use of data, the record identifies the actor and purpose where possible:

| Actor | Purposes tracked |
|---|---|
| Model provider | Inference, abuse monitoring, policy enforcement, support, debugging, model evaluation, product improvement, and model training |
| Interface or hosting provider | Conversation history, file storage, retrieval, personalization, telemetry, support, and product development |
| Institution | Administration, security, adoption measurement, use-case characterization, service evaluation, disciplinary review, and records compliance |
| Researchers | Human-subjects research, service evaluation, educational research, publication, and dataset creation |
| Agent or interface developer | Harness engineering, debugging, evaluation, telemetry, and product improvement |
| Tool providers | Search, browsing, code execution, storage, connectors, and other tool-specific processing |

Content and metadata are recorded separately. Aggregate, de-identified, pseudonymous,
and anonymous data are also separate categories. The record states whether a use is
required to provide the service, enabled by default, optional, subject to consent, or
conducted under a research protocol when that information is public.

Permitted use does not describe all data likely to enter a conversational system.
[What We Tell AI](https://www.whatwetellai.com/) collects accounts of people discussing
health, relationships, family, employment, finances, identity, and personal crises with
chatbots. [Offramps](https://blog.bayleaf.dev/p/offramps) describes the same transition
from routine assistance to sensitive disclosure in a university service. The tracker
therefore records **foreseeable content** separately from **permitted content**. A
general-purpose campus chatbot may foreseeably receive an institution's highest data
classification even when policy prohibits that use. This is a risk assumption, not an
authorization to process that data.

### Evidence standard

Sources are preferred in this order:

1. Executed contracts, tender notices, budgets, board minutes, and public records.
2. Adopted policies, governance documents, technical documentation, and official
   institutional service pages.
3. Institutional or government announcements.
4. Independent reporting, especially when it supplies records or documents conflict.
5. Vendor announcements and marketing material.

Material claims link to evidence near the claim. Vendor descriptions of privacy,
educational value, or adoption are attributed to the vendor. Reviews that find no
material change still update the record's `Last verified` date.

Activist and labor guides are primary sources for their publishers' analysis,
demands, and proposed tactics. Claims about institutional conduct or campaign
outcomes still require the underlying records or independent corroboration.

Institutional records use public-facing sources. Repository-internal documentation may
support research but is not cited as evidence for an institution.

### Update procedure

An update to one institutional record consists of:

1. Rechecking every linked source in the current record.
2. Searching institutional news, service, policy, governance, procurement, and budget
   pages for changes since `Last verified`.
3. Searching independent reporting for contracts, disputes, and implementation data
   absent from institutional sources.
4. Updating only claims supported by the collected evidence.
5. Recording unresolved contradictions and unavailable fields under `Open questions`.
6. Editing the revised record with Lauren Tan's MIT-licensed pstack
   [`unslop`](https://github.com/cursor/plugins/blob/99559f2f52047978602ef365589275831e76af07/pstack/skills/unslop/SKILL.md)
   method. Cut promotional wording, vague attribution, filler, and repeated conclusions.
   Preserve facts, uncertainty, citations, and named responsibility. Copyright (c)
   2026 Lauren Tan.
7. Updating `Last verified`, including when no material change is found.

## Institutions and systems

### North America

#### Arizona State University, United States

**Last verified:** 2026-12-10<br>
**Status:** Active; faculty renewal described as automatic in August 2026<br>
**Form:** Institution-wide commercial service with metered access tiers

**Adoption and scope.** ASU was OpenAI's first announced university partner in
January 2024. Its current [ChatGPT Edu service page](https://ai.asu.edu/ai-tools/chatgpt-edu)
lists no-cost access for students, faculty, and staff, requested through the
Self-Subscription Portal or ServiceNow. The page no longer states the earlier
September 1, 2026 end date. Faculty and staff access ends with ASU employment;
student access continues between semesters while enrolled and ends at graduation or
30 days after enrolled status lapses. A School of Life Sciences
[teaching page](https://tlc.sols.asu.edu/technology/asu-provided-ai-tools-teaching)
updated in August 2026 still gives the September 2026 date; the central page is
treated as current.

**Rationale and pedagogy.** ASU's
[January 2024 announcement](https://news.asu.edu/20240118-university-news-new-collaboration-openai-charts-future-ai-higher-education)
invited faculty and staff proposals in student success, research, and organizational
processes. The service page now presents ChatGPT Edu as a general assistant with
OpenAI agent features, including ChatGPT Work and Codex, and custom GPTs. ASU says
new custom GPT creation ended October 26, 2026 and custom GPTs retire on February 28,
2027, while it decides how plugins will be approved and supported. The page lists
"Skills" as an OpenAI plugin feature; it does not establish Agent Skills packages. The
service is optional; course policy remains separate.

**Cost and procurement.** The university does not publish the current price.
[Contracts obtained through public-records requests](https://www.insidehighered.com/news/tech-innovation/artificial-intelligence/2026/03/27/faculty-push-back-against-openai-deals)
were reported at $300,000 for the first one-year contract (expired December 2024),
$216,260 for the second (expired September 2025), and $2.1 million for the third
(expiring September 2026). University Senate
[minutes for August 31, 2026](https://usenate.asu.edu/sites/g/files/litvpz3301/files/agenda-minutes/Minutes_SM%231_8.31.26..pdf)
record the Provost saying that ChatGPT is free to all faculty and that renewal is
automatic. The minutes give no amount or term and do not address students or staff.
Use is metered in monthly credits: employees receive 8,000, students none unless
granted upgraded access (8,000), and upgraded employee access 12,000.

**Allowed use and data practices.** ASU's service page permits unregulated sensitive,
internal, public, and FERPA data and says output keeps the sensitivity of its input.
ASU says workspace data is retained for 180 days and deleted 90 days after account
inactivity, and says conversations and files are not used to train OpenAI models. The
protection comes from an enterprise agreement. The service is not ZDR. No public
source reviewed establishes ZOA or a technical block on submitting data outside the
approved classes. With FERPA data permitted, student records are both permitted and
foreseeable content.

**Open questions.** The record does not establish activation, monthly active use,
total eligible population or price under the current agreement, student and staff
renewal terms, procurement method, or independent educational outcomes. Reported
2025 usage figures attributed to Bloomberg could not be opened.

#### California State University, United States

**Last verified:** 2026-12-10<br>
**Status:** Active; renewed in May 2026 for three years<br>
**Form:** Public university system-wide single-vendor license

**Adoption and scope.** CSU launched a system-wide ChatGPT Edu initiative in 2025
across its 22 universities. The original 18-month agreement made 500,000 licenses
available. The [current CSU FAQ](https://genai.calstate.edu/about/frequently-asked-questions)
says the renewal expands potential access to 675,000 users and includes access for
students for one year after graduation. Other alumni, auxiliary staff, and
continuing-education students are excluded. Faculty participation and classroom use
are voluntary. A CSU spokesperson told SFGATE, in an
[August 2026 report republished by GovTech](https://www.govtech.com/education/higher-ed/students-faculty-mixed-on-ai-as-csu-system-continues-to-invest),
that at least 250,000 accounts had been activated by the end of spring 2026.

**Rationale.** CSU names equitable access, student success, workforce preparation,
privacy, continuity, and lower price as its principal reasons. It says the nearest
competing offer cost $8 per user per month, while the renewed OpenAI agreement costs
$1.60 per user. The FAQ does not specify whether that figure is per month, but the
reported total implies that it is.

**Cost and procurement.** The
[executed 2025 agreement and order form](https://drive.google.com/file/d/1bwrlUaBBJivVAGvIm3C2XGolPfQG5Z8d/view?usp=sharing)
(contract C-CSUCO-00007875), linked from CalMatters' reporting, set a first term of
40,000 users for $1,920,000 (January 1 to June 30, 2025) and a second of 500,000 users
for $15,000,000 (July 1, 2025 to June 30, 2026).
[LAist](https://laist.com/news/education/csu-renews-openai-contract-chatgpt-artificial-intelligence)
and [EdSource](https://edsource.org/2026/cal-state-renews-controversial-system-wide-contract-with-openai/758919)
report that the renewal costs $13 million annually for three years, can be cancelled
annually with notice, and is funded with system-wide resources. A CSU San Bernardino
[campus page](https://www.csusb.edu/faculty-center-for-excellence/instructional-design-and-academic-technologies-idat/chatgpt)
dates the renewal to July 2026 and the term through July 2029; the renewal contract
itself was not found. CSU says it evaluated multiple vendors and selected the
least costly. No reviewed source establishes whether a competitive solicitation was
held.

**Governance.** CSU identifies a system-wide Generative AI Advisory Committee and
subcommittees for teaching and learning, privacy and security, and productivity. The
system says these bodies unanimously recommended renewal and that faculty retain
authority over their courses. Faculty and student critics reported that the initial
contract was announced without prior consultation they considered adequate.
[CalMatters documented the dispute](https://calmatters.org/education/2026/05/california-state-university-open-ai-chatgpt-contract/).

California's [AB 2392](https://leginfo.legislature.ca.gov/faces/billTextClient.xhtml?bill_id=202520260AB2392),
[chaptered September 30, 2026](https://leginfo.legislature.ca.gov/faces/billStatusClient.xhtml?bill_id=202520260AB2392),
requires CSU and the community colleges to convene an intersegmental working group on
generative AI procurement standards and training, to train users of procured systems,
and to keep training records for four years. Until standards are adopted, CSU must
report to the Legislature within 60 days of executing a system-wide generative AI
contract, including the selection process, competing systems considered, and vendor
data practices. Whether the May 2026 renewal triggers that report is unresolved.

**Allowed use and data practices.** The executed 2025 agreement bars OpenAI from
training on customer content, requires encryption in transit and at rest, lets CSU
request an annual SOC 2 Type 2 report, and commits OpenAI to United States storage at
rest "to the extent possible." Its data-processing addendum permits processing for
trust and safety monitoring and retains ChatGPT Enterprise customer data for the
agreement term unless the order form says otherwise; whether that clause governs
ChatGPT Edu is not stated. CSU says individual conversations are not monitored and
that it collects basic adoption statistics. CalMatters reports a default of no
training use with a user opt-in to share data. Configured retention and whether the
renewal keeps the 2025 terms are not public. The arrangement is not ZDR. No public
source reviewed establishes ZOA.

**Evaluation and dispute.** More than 94,000 people responded to a system survey. As
of April 2026, reported completion of voluntary training was 0.7% among students and
16% among faculty. Faculty delivered a petition in January 2026 urging cancellation;
SFGATE reported 4,072 signatures by late August and no reply from the system. CSU
renewed during budget cuts that EdSource puts at $144 million and says future work
will emphasize measurable impact and long-term sustainability. In November 2026 the
CSU Academic Senate
[asked](https://edsource.org/2026/cal-state-limits-ai-use/770514) that ChatGPT Edu be
reoriented toward non-teaching work and that learning effects be studied before
further classroom rollout. The California Faculty Association, which includes AI
guardrails among open bargaining issues, has
[scheduled an indefinite strike](https://www.calfac.org/faculty-strike-set-to-begin-february-1)
from February 1, 2027. See the
[collective action log](#refusals-labor-agreements-and-procurement-challenges-2025-to-2026). Reports differ on
campus count (22 or 23) and on renewal timing (May or July 2026).

#### Equitable AI Alliance, California, United States

**Last verified:** 2026-12-10<br>
**Status:** Active regional collaboration; grant announced November 2024; SDCCD
subaward extended to June 30, 2027<br>
**Form:** Intersegmental partnership across SDSU, UC San Diego, and SDCCD

**Scope and rationale.** The [California Education Learning Lab project record](https://calearninglab.org/project/equitable-ai-alliance-empowering-students-through-equitable-ai-education/)
identifies San Diego State University, UC San Diego, and the San Diego Community
College District as partners in AI needs assessment, literacy education, and access
to internal AI tools. The [October 2, 2026 My Robot Teacher episode](https://calearninglab.org/myrobotteacher/ep-20/)
and its [transcript](https://calearninglab.substack.com/p/my-robot-teacher-episode-20-transcript)
explain the transfer-student rationale: access and training should not depend on
whether students enter through a community college, CSU, or UC campus. These sources
identify UC San Diego, not UC Santa Cruz, as the UC partner. No authoritative source
reviewed establishes UCSC participation.

**Funding and procurement.** Learning Lab lists a $1.5 million grant for the whole
project. SDSU's [November 2024 announcement, republished by SDCCD](https://www.sdccd.edu/departments/communications/newscenter/articles/2024/equitable-ai-alliance.aspx)
describes two further years of collaboration. SDSU's [alliance page](https://aaai.sdsu.edu/initiatives/equitable-ai-alliance)
also proposes joint negotiation with AI vendors over pricing and accessible
products. [April 2025 reporting by Abby Sourwine](https://insider.govtech.com/california/news/san-diego-area-colleges-band-together-on-ai)
describes the collaboration and vendor negotiation, but the reviewed sources do not
identify an executed alliance-wide license, price, or realized discount. The alliance
is not the same arrangement as CSU's system-wide ChatGPT Edu contract. An SDCCD board
agenda for October 15, 2026, seen through a
[third-party contract extraction](https://civiciq.com/public-contract/san-diego-community-college-district-district-office-ca-san-diego-state-university-research-foundation-other-2026-10-13-fd6a96),
asks ratification of a time-only amendment extending the SDSU Research Foundation
subaward to SDCCD (performance from March 4, 2025) through June 30, 2027 without
changing its amount. The original agenda and the vote were not reviewed. A
[March 2025 CSU announcement](https://www.calstate.edu/csu-system/news/Pages/Growing-AI-Education-Across-the-CSU.aspx)
says SDSU and SDCCD would gain TritonGPT access while developing their own chatbots;
deployment and terms are unconfirmed.

**Shared curriculum and pedagogy.** SDSU supplies the AAAI micro-credential foundation.
In the episode, Michelle Fischthal describes local customization of policy and links;
David Goldberg reports integration into SDSU's first-year seminar and says the course
supports informed decisions not to use AI. Dan Suchy describes UCSD's version as
launching in Fall 2026, rather than establishing a completed rollout. SDSU's
[current course page](https://aaai.sdsu.edu/initiatives/micro-credential) lists CSU-wide
student and employee enrollment and adaptations at UCSD, SDCCD, MiraCosta, and UCSF.
Those additional course adapters are not thereby established as grant partners.
The page estimates two to four hours; Goldberg estimates four or five hours for
badging in the interview and describes a shorter audit option. Completion time
therefore varies by source and version.

**Needs assessment and faculty development.** SDSU's [survey page](https://aaai.sdsu.edu/initiatives/ai-survey)
publishes the instrument and links a quantitative dashboard. It reports 7,811 student
responses in Fall 2023, 12,166 student/employee responses in Fall 2024, and 16,396 in
Fall 2025 at SDSU. These are SDSU counts, not alliance-wide totals. The instrument
covers demographics, use, attitudes, training needs, and future expectations, with
optional qualitative responses. In the episode, Fischthal describes SDCCD's
faculty-led peer training, post-workshop surveys, and expanded ethics and sustainability
content in response to student concerns. Participants describe cross-campus workshops,
a virtual innovation hub, and weekly coordination. Reported survey trends are not
causal evidence that the course improved learning or employment outcomes.

**Shared computing.** In chapter 10 of the transcript, Suchy describes extending GPU
access to community college courses through SDSC and CENIC AIR; Fischthal identifies
SDCCD's existing National Research Platform node and faculty course use. SDCCD's
[September 2024 account](https://www.sdccd.edu/departments/communications/newscenter/articles/2024/information-technology-services-supercomputing.aspx)
already documents NRP participation and Miramar College teaching use before the
alliance grant announcement. [CENIC](https://cenic.org/initiatives/cenic-air) describes
CENIC AIR as the California portion of the member-contributed NRP/Nautilus computing
infrastructure, with Kubernetes and JupyterLab access. This is shared execution
capacity, distinct from the planned companion chatbots and from a general-purpose
campus chat entitlement. Course computing access does not establish institutional
model training without evidence of weight or adapter updates.

**Governance, data practices, and gaps.** Learning Lab names Goldberg as PI, with
Elisa Sobo, Suchy, and Fischthal as co-PIs. The episode is participant testimony
published by the project's funder, which also funds the podcast, not an independent
audit. Fischthal explicitly raises dependence on personal relationships and the
difficulty of sustaining faculty support after the grant. Formal decision rights,
renewal funding, cross-campus data agreements, survey retention and consent,
computing quotas, permitted data classes, and deployment status of partner chatbots
remain unknown. Neither shared curriculum nor shared GPUs establishes ZDR or ZOA.

#### San Diego State University, United States

**Last verified:** 2026-12-10<br>
**Status:** AAAI courses active<br>
**Form:** Campus-developed literacy curriculum with CSU-wide and public versions

**Adoption and scope.** SDSU's [AAAI course page](https://aaai.sdsu.edu/initiatives/micro-credential)
offers separate student and faculty/staff courses, explicitly voluntary employee
participation, CSU-wide versions, and a public SDSU Global Campus version with an
optional $25 badge. The public badge price does not establish a charge for campus
versions. SDSU leads the [Equitable AI Alliance](#equitable-ai-alliance-california-united-states)
and shares the course foundation with adapters the course page lists as UC San Diego,
SDCCD, MiraCosta College, and UCSF. This record covers that curriculum and
collaboration, not a complete inventory of SDSU's AI services. SDSU also co-leads the
separate [AI-Ready California](https://www.sdsu.edu/news/2026/07/california-launches-first-in-the-nation-ai-literacy-initiative-with-sdsu-leadership)
pilot announced July 14, 2026, and its students and employees use ChatGPT Edu under
the [CSU system agreement](#california-state-university-united-states). SDSU students
[protested on October 20, 2026](https://www.kpbs.org/news/education/2026/10/20/sdsu-students-call-on-university-system-to-cancel-contract-with-openai)
for cancellation of that agreement.

**Participation and gaps.** As of October 2026, the page reports 13,507 SDSU student
and employee participants with 5,681 badges; 1,232 Global Campus participants with
191 badges; and 5,989 CSU-version participants with 3,634 badges. Its published
total is 20,728 participants and 9,506 badges, up from 16,010 and 8,013 in August. This total covers the listed SDSU,
Global Campus, and CSU versions, not all partner adaptations, and should not be added
to SDCCD's later counts as a unique-person total. Curriculum development and
maintenance costs, required third-party AI accounts, course-data retention, and
independent learning outcomes are not disclosed on the course page.

**Design and evaluation evidence.** Learning Lab's [CARLE project collection](https://carle.calearninglab.org/projects/29j7XoQECl3uMU7KSfmO)
links the Spring 2026 article [Advancing Generative AI Literacy Through a Faculty-Focused Micro-Credential](https://jise.org/Volume37/n2/JISE2026v37n2pp306-322.pdf).
The course-development team's case study describes a faculty-first Spring 2024
launch, a read-view-do module structure, vocabulary quiz, ethics action plan,
syllabus statement, tool-selection discussion, and annotated AI interaction transcript.
It reports 374 starters, 145 posttest completers, and 135 matched pre/post records;
[SDSU News](https://www.sdsu.edu/news/2026/06/sdsu-faculty-microcredential-advances-responsible-ai-literacy-in-higher-education)
repeats the counts and a 98% self-reported willingness to recommend the course.
Reported use and favorable perceptions increased; trust in AI accuracy and ethical
concern did not change significantly. The study uses self-report at one institution,
does not include non-completer feedback or a control group, and does not establish
student learning gains. The public Global Campus version retains the described
structure. CARLE's article record shows no selected license; public reading access
does not establish permission to republish or adapt the underlying course package.

#### San Diego Community College District, United States

**Last verified:** 2026-12-10<br>
**Status:** AAAI micro-credential active; launch announced June 1, 2026<br>
**Form:** District-wide AI-literacy course and shared computing participation

**Adoption and scope.** SDCCD offers a free, self-paced Academic Applications of
Artificial Intelligence micro-credential through Canvas, with separate student and
faculty/staff versions. Its [course page](https://www.sdccd.edu/departments/innovation/emerging-technologies/academic-applications-of-artificial-intelligence.aspx)
offers self-enrollment to SDCCD students and employees, including currently enrolled
Continuing Education students. The FAQ warns that Canvas activation and semester
enrollment can delay access. This is a training offering, not evidence of a
district-wide generative AI service license.

**Rationale and pedagogy.** The [June 2026 launch announcement](https://www.sdccd.edu/departments/communications/newscenter/articles/2026/ai-microcredential.aspx)
says the curriculum mirrors SDSU's AAAI course and covers AI basics, ethics,
responsible use, and generative AI capabilities. SDCCD emphasizes critical judgment
about when to use AI, not only tool proficiency. The course page describes five
modules, an estimated two to four hours of work, and a digital badge and certification
after completion of all activities. It attributes development to students, faculty,
and staff. The reviewed sources do not establish mandatory participation or changes
to instructors' course-level AI policies.

**Funding and governance.** SDCCD's Division of Institutional Innovation and
Effectiveness leads the district effort. The California Education Learning Lab's
[project record](https://calearninglab.org/project/equitable-ai-alliance-empowering-students-through-equitable-ai-education/)
lists a $1.5 million grant for the Equitable AI Alliance across SDSU, UC San Diego,
and SDCCD, not $1.5 million for this course or district alone. It names SDSU's David
Goldberg as principal investigator and Elisa Sobo (SDSU), Daniel Suchy (UCSD), and
SDCCD's Michelle Fischthal as co-PIs.
District allocation, course development costs, and recurring costs are not disclosed.
The [November 2024 announcement](https://www.sdccd.edu/departments/communications/newscenter/articles/2024/equitable-ai-alliance.aspx)
describes two further years of collaboration on needs surveys, literacy education,
and AI access, including plans to help SDSU and SDCCD establish companion chatbots.
It names TritonGPT as an existing UC San Diego tool the alliance would share, not as a
template for those chatbots. That announcement does not establish that an SDCCD
chatbot subsequently launched.

**Evaluation.** The course page reports 1,810 student participants and 362 student
badges, plus 144 faculty/staff participants and 35 badges, as of October 30, 2026.
The total is 1,954 participants and 397 badges. These are institution-reported counts,
not a cohort completion rate or evidence of learning gains. The launch announcement
reports positive feedback from more than 50 district beta testers without publishing
the evaluation instrument or results.

**Shared computing and collaboration.** SDCCD participates in the
[Equitable AI Alliance](#equitable-ai-alliance-california-united-states), which also
coordinates surveys and faculty development. Its [September 2024 computing account](https://www.sdccd.edu/departments/communications/newscenter/articles/2024/information-technology-services-supercomputing.aspx)
documents NRP access and Danish Khan's Assembly Language and Python teaching at
Miramar College. The district calls its regional computing initiative DISCOVER and
names Riverside and Los Angeles community college districts and the CCC Chancellor's
Office as partners. Those computing relationships are distinct from the three
named alliance grant partners.

**Related pilot.** SDCCD separately [announced participation in AI-Ready California](https://www.sdccd.edu/departments/communications/newscenter/articles/2026/ai-ready-california-microcredential.aspx)
on July 22, 2026, after SDSU's July 14 announcement. Its initial cohort of 500 spans SDCCD students and local unemployment
insurance claimants in the RESEA program, with training through SDSU Global Campus.
The announcement names the CCC and CSU systems, AWS, Instructure, and James Irvine
Foundation support. This is distinct from the district's AAAI enrollment and badge
counts; the 500 are not all SDCCD students.

**Data practices and open questions.** The reviewed AAAI sources do not disclose
required AI tools, whether activities require submitting content to a model provider,
permitted data classes, provider training use, content retention, operator access,
or negotiated data protections. Canvas enrollment, course submissions, badge requests,
and alliance surveys need separate data-handling review; no ZDR or ZOA claim is
established. SDCCD's undated [student AI guide](https://sdccd.edu/students/online/tools_and_tech/ai.aspx)
leaves assignment rules to instructors and tells students not to enter personal,
confidential, or sensitive information into AI tools; it names no tool and is
guidance, not a technical control. Full assessment criteria, independent learning outcomes, governance
review and appeal processes, and the status and architecture of any district
chatbot remain unknown. Human AI literacy here is not an Agent Skills deployment.

#### University of California system and Office of the President, United States

**Last verified:** 2026-12-10<br>
**Status:** Systemwide procurement and governance active; expanded OpenAI agreement
announced November 19, 2026 with campus rollout pending; UCOP services active<br>
**Form:** Master agreement, system-funded license, system governance, and office-level
commercial services

**Adoption and scope.** UC's
[2024 systemwide OpenAI agreement](https://procurement.ucop.edu/news/openai-it-uc-wide-agreement)
covers ChatGPT Enterprise and Edu from June 13, 2024 through June 12, 2027,
with two optional one-year renewals. It let UC locations buy the services but
did not itself license every student or employee. On November 19, 2026 UC
[announced an expanded agreement](https://universityofcalifornia.edu/press-room/uc-expands-collaboration-openai-offering-free-access-students-faculty-and-staff-secure)
giving students, faculty, and staff ChatGPT and Codex at no cost to individuals,
with each campus managing deployment. The release says use is not required and UC
remains multi-vendor. [Daily Bruin](https://dailybruin.com/2026/11/21/uc-signs-deal-with-openai-to-expand-ai-access-lower-costs)
reports a December 1, 2026 to December 1, 2027 term, and the
[Los Angeles Times](https://latimes.com/california/story/2026-11-21/uc-openai-chatgpt-deal)
reports that hospitals and clinics are excluded and advanced-model credits remain
paid. Reports differ on whether the deal extends, expands, or replaces the 2024
agreement. UC Irvine
[says](https://oit.uci.edu/2026/11/20/uc-irvines-approach-to-the-uc-systemwide-openai-agreement)
it is working with its Academic Senate on local access, timing, and guidelines.
UCOP separately offers
[ChatGPT Edu](https://www.ucop.edu/information-technology-services/services/ucop-it-services/software/chatgpt.html)
to employees with manager approval and departmental funding.

**Cost and procurement.** UC's announcement gives no price. The Los Angeles Times and
[EdSource](https://edsource.org/2026/uc-openai-partnership-expansion/771049) report the
expanded agreement at $1.2 million per year; the Times reports a 20% discount on
OpenAI credits for advanced models. The 2024 agreement's value, unit prices, minimum
purchase, and campus orders are not public. The 2024 agreement includes a
BAA, data-processing agreement, Appendix DS, completed systemwide supplier risk
assessment, confidentiality protection for prompts and responses, and an
obligation to reach WCAG 2.1 AA within 12 months. UCOP recharges ChatGPT Edu
annually but does not publish the price outside its authenticated request form.

**Governance.** UC adopted Responsible AI Principles in 2021 and established a
standing [AI Council](https://ai.universityofcalifornia.edu)
in 2022. Its charge includes procurement, risk and impact assessment, monitoring,
campus coordination, and a public inventory. The council publishes systemwide
guidance and training, but locations retain responsibility for approving tools,
data, and use cases.

The Academic Council asked on October 30, 2026 that the expanded agreement be deferred
pending Senate consultation. Its chair's
[November 20 letter](https://senate.universityofcalifornia.edu/_files/reports/council-chair-to-president-open-ai-decision.pdf)
says those requests were left unaddressed, that the Council learned of the final
decision about an hour before the public announcement, and that it expects
consultation with systemwide and divisional Senates before any campus deployment. President Milliken wrote that the tools neither mandate use nor set
academic policy and that all chancellors support the decision. The outcome code under
this document's collective-action vocabulary is "mobilized": the Senate objection did
not change the decision.

**Allowed use and data practices.** UCOP approves ChatGPT Edu through P3. Its
[OpenAI API service](https://www.ucop.edu/information-technology-services/services/ucop-it-services/software/openaiapi.html)
is approved through P4, including fewer than 500 PII records, after use-case and
manager approval. ZDR is the default API configuration; the alternate API mode
may retain inputs and outputs for up to 30 days. OpenAI says API data is not used
for training without consent. UCOP charges model usage plus a 10% administrative
fee. These UCOP settings do not establish another location's configuration. For the
expanded agreement, UC's FAQ, as summarized by a
[third-party digest](https://sled.lighthouseadvisory.consulting/resources/ucop-faq-openai-agreement-student-data-research-terms-20261119),
says UC-negotiated student-data terms take precedence over OpenAI's standard terms;
UC's CIO told the Times that OpenAI will not use UC data to improve its models. The
contract text, retention settings, and permitted data class for the expanded tools
are not published.

**Open questions.** The expanded agreement's contract text, the 2024 agreement's
value, campus order volumes, ChatGPT retention settings, administrator and support
access, use rates, and outcomes are not public. Whether the 2024 term changed is
unresolved. No reviewed source establishes ZOA. The status of the proposed public AI
inventory and OpenAI's compliance with the contract's accessibility deadline are
unclear.

#### University of California Agriculture and Natural Resources, United States

**Last verified:** 2026-12-10<br>
**Status:** AI review process active; staff chat tool announced July 2026<br>
**Form:** Organization-wide governance with an authenticated service inventory

**Adoption and scope.** UC ANR's
[communications guidance](https://ucanr.edu/dept/communications-toolkit/ai-tools)
directs employees to an authenticated register of reviewed vendors and tools,
including each tool's approved protection level. The public page does not expose
that inventory. UC San Diego
[reports](https://today.ucsd.edu/story/tritongpt-is-here-and-ready-to-help) that
it licenses a branded TritonGPT instance to UC ANR, and its
[TritonAI roadmap](https://tritonai.ucsd.edu/about/roadmap.html) lists an "ANR AI"
staff service as live, says partner instances inherit UCSD's hosting and trust
controls, and notes continuing partner renewal work. An
[ANR Employee News item](https://ucanr.edu/blog/anr-employee-news/article/anrbot-now-available)
dated July 30, 2026, which returned HTTP 403 during this review and was read only
through a search-index excerpt, announces ANRBot ("Arnie") for employees and asks
staff to stop using public AI chatbots for ANR work. Whether ANRBot and ANR AI are one
service, and its models, scope, and approved protection level, are not established.

**Governance.** New tools require a vendor risk assessment. UC ANR's
[implementation guidance](https://ucanr.edu/dept/human-resources/guidelines-ai-tools)
now routes a proposed tool through a vendor risk assessment request, an AI Project
Request Form issued by IT, and assessment by an AI council of labor-relations,
privacy, and cybersecurity implications, estimated at four to eight weeks. The
[2025-2030 strategic plan](https://ucanr.edu/sites/default/files/2025-11/2025-2030-Strategic-plan.pdf)
set a goal of an AI Governance Council by December 2025. It identifies union notification and
human oversight as requirements for uses affecting employment conditions.
Additional legal review may apply. This process gives named offices review
responsibility but does not publish approvals, decisions, appeals, or monitoring
results.

**Allowed use and data practices.** Employees may use P1 public information in
AI tools after vendor risk review. P2 through P4 information, non-public output,
and uses affecting employee personal information, health and safety, or working
conditions require approval or are prohibited. The public record does not
identify the approved tools for those classes or disclose retention, training
use, human access, processing regions, subprocessors, ZDR, or ZOA. The HR guidance
still permits P1 information in ChatGPT and other vendors, which the ANRBot request to
stop using public chatbots does not reconcile.

**Evaluation and open questions.** A
[2024 employee survey](https://ucanr.edu/sites/default/files/2025-04/UC_ANR-GenAI_Report.pdf)
received 298 usable responses. Forty-five percent reported using generative AI
in UC ANR work and another 20% planned to do so. ChatGPT was the most-used tool,
although the report said it was not then approved for P2 through P4 data. The
sample was voluntary and does not establish organization-wide use. ANRBot adoption,
its relation to the TritonAI partner instance, partner contract and renewal terms,
costs, outcomes, accessibility review, and incident history remain unknown.

#### University of California, Berkeley, United States

**Last verified:** 2026-12-10<br>
**Status:** Licensed tools active; multi-model and assistant services in pilot; UC
systemwide ChatGPT Edu and Codex rollout pending<br>
**Form:** Bundled commercial tools and campus-operated AI services

**Adoption and scope.** Berkeley provides Gemini and Microsoft Copilot to
students and employees and offers ChatGPT Edu to employees and student workers
through its
[licensed-tools catalog](https://ai.berkeley.edu/tools-training/licensed-ai-tools).
Its [ChatGPT Edu FAQ](https://berkeley.service-now.com/kb_view.do?sys_kb_id=14a973fcc3741b10a658d6deb001315a),
last modified November 24, 2026, still has departments pay by chartstring and does
not yet reflect the [UC systemwide agreement](#university-of-california-system-and-office-of-the-president-united-states)
announced November 19, which provides ChatGPT and Codex at no cost to individuals.
Berkeley's rollout and funding model under that agreement are not yet published.
Its [Campus AI Sandbox](https://ai.berkeley.edu/tools-training/campus-ai-sandbox-beta),
now also listed under the [River AI](https://info.river.berkeley.edu/) beta-services
name, is an AWS-hosted LibreChat deployment offering OpenAI, Anthropic, Google, and
other models, web search, and image generation. The pilot began March 20, 2025
and covers faculty, staff, student workers, and students in Engineering and Haas.
It is for administrative work, not general student academic use.

[BearGPT Enterprise Assistants](https://ai.berkeley.edu/tools-training/beargpt-enterprise-assistants)
lets employees commission internal assistants grounded in official university
content and public chatbots for campus websites. UC San Diego hosts BearGPT on
its infrastructure using OpenAI's open-weight GPT-OSS model. Internal assistants
are offered for P2 data, with a stated plan to add P3 use cases in 2026; no P3 approval
was found. Public bots are limited to P1. Departmental assistants include a
Purchasing Assistant and a TRaVIS finance assistant, according to a
[Supply Chain Management newsletter](https://myemail.constantcontact.com/SCM---Latest-News-and-Updates---April-2026.html?aid=Ixx1SOz0cjY&soid=1127065975399).

**Labor dispute.** In January 2026 UAW Local 4811
[filed an unfair practice charge](https://www.dailycal.org/news/campus/uc-berkeley-chatbot-beargpt-violated-worker-rights-gsi-union-alleges/article_67f64b7b-a584-4b44-82e9-15b92e0f3f43.html)
alleging that BearGPT gave union members false information about dues and benefits
and that its outputs circulated without consulting the union. Berkeley attributed the
errors to an earlier model version and said a restricted version had been in use
since early 2026. The Daily Californian reported the matter in mediation in March
2026; no later outcome was found.

**Rationale, governance, and cost.** The Provost's Advisory Council on AI
requested the pilot to test productivity, equitable model access, demand, and a
sustainable funding model. Berkeley IT operates it with campus security, the
College of Engineering, Haas, and AWS. The Sandbox and internal BearGPT
assistants have no user charge during their pilots. Public BearGPT chatbots cost
$6,000 annually. Public sources do not disclose total cost or contract value.

**Allowed use and data practices.** The Sandbox is approved through P3 and uses
models covered by UC privacy, security, and intellectual-property agreements.
Berkeley's catalog assigns each licensed tool a maximum protection level; tools
outside negotiated agreements are not approved for confidential UC data. Public
sources reviewed do not disclose the Sandbox's retention, model-provider or operator
access, feedback use, processing regions, ZDR, or ZOA. The catalog's coding table
marks zero retention for Codex through ChatGPT Edu and for GitHub Copilot
Enterprise; that is a provider-side claim about separate tools and does not describe
ChatGPT workspace history.

**Pedagogy and evaluation.** Instructors retain authority over course use.
Berkeley says the pilot will measure cost drivers and how participants benefit,
but it has not published activation, usage, outcome, or equity results.

#### University of California, Davis, United States

**Last verified:** 2026-12-10<br>
**Status:** Multi-tool campus portfolio active; Rocky in Canvas in open beta; UC
systemwide ChatGPT Edu and Codex rollout pending<br>
**Form:** Bundled commercial tools, paid licenses, and institution-built services

**Adoption and scope.** The [Aggie AI portfolio](https://iet.ucdavis.edu/aggie-ai/ai-tools)
includes Gemini, NotebookLM, and Microsoft 365 Copilot Chat at no user charge,
plus Zoom AI Companion, paid Adobe Firefly, a SiteFarm AI pilot, and the
institution-built Rocky assistant, which is free to campus and UC Davis Health
users. [Rocky in Canvas](https://iet.ucdavis.edu/aggie-ai/ai-tools/rocky-canvas)
entered a campus-wide, instructor opt-in open beta in fall 2026. Faculty and staff
can buy [ChatGPT Edu](https://iet.ucdavis.edu/aggie-ai/ai-tools/chatgpt-edu)
annually through a departmental chart string; the
[April 2026 renewal](https://iet.ucdavis.edu/technews/new-chatgpt-edu-agreement-offers-expanded-features-lower-cost-new-terms)
cut the price from $240 to $144, with no automatic renewal, daily limits, and 100
weekly credits. UC Davis Health users may request licenses through Health IT under
separate terms. Campus pages dated through October 2026 do not yet reflect the
[UC systemwide agreement](#university-of-california-system-and-office-of-the-president-united-states)
announced November 19, 2026.

**Rationale and governance.** UC Davis presents Aggie AI as a common service
layer for teaching, research, and operations. The AI Steering Committee's
[June 2026 report](https://leadership.ucdavis.edu/sites/g/files/dgvnsk1166/files/media/documents/AISteeringCommitteeReportFinal.pdf)
proposes an AI Oversight Committee, unit self-attestation for P1 and P2 tools, full
review for P3 and P4 tools, a public AI inventory, build-versus-buy review, and
administrative pilots of ChatGPT Edu, Gemini, and Zoom AI Companion with
recommendations by winter 2027. IET's [timeline](https://iet.ucdavis.edu/aggie-ai/timeline)
calls the oversight committee established, while its
[fall staff guide](https://iet.ucdavis.edu/fall-tech-guide/staff) says review forms
are still expected; no charter or inventory was found. Meanwhile an interim
Administration and Services AI Committee must
[approve administrative AI tools](https://iet.ucdavis.edu/aggie-ai/ai-guidance)
before procurement; teaching, research, and clinical tools are outside its review.

**Allowed use and data practices.** UC Davis says institutional
[Gemini](https://iet.ucdavis.edu/aggie-ai/ai-tools/google-gemini),
[Copilot](https://iet.ucdavis.edu/aggie-ai/ai-tools/microsoft-copilot), and ChatGPT
Edu data are not used for model training; its Gemini page says chats and uploads are
not reviewed by humans. Protection ceilings conflict across campus pages: the
[comparison chart](https://iet.ucdavis.edu/aggie-ai/artificial-intelligence-tools-comparison-chart)
lists P2 for all five tools, the
[UC terms page for OpenAI services](https://iet.ucdavis.edu/uc-terms-use-openai-services)
approves P2, Rocky's [terms](https://chat.ucdavis.edu/terms) approve P3, and the
[Rocky FAQ](https://iet.ucdavis.edu/aggie-ai/rocky/faq) forbids P3 and P4. Rocky's
[privacy notice](https://chat.ucdavis.edu/privacy) says chats are linked to the user's
account and deleted two years after submission, questions go to Microsoft Azure under
an agreement restricting training and retention, and IET and the Information Security
Office may access content under the acceptable-use policy. Retention and
administrator access for the commercial tools, ZDR, and ZOA are not disclosed.

**Model development and Agent Skills.** The Rocky FAQ says Rocky runs on an
OpenAI-derived model "especially trained on data sources specific to UC Davis." No
source identifies a dataset, method, or checkpoint, so under this document's rule the
claim is unresolved and Rocky is not counted as institutional model training. UC Davis
also maintains a public Agent Skills registry, recorded separately below. Activation,
outcome, cost, and accessibility results are not public.

#### University of California, Irvine, United States

**Last verified:** 2026-12-10<br>
**Status:** Campus multi-model platform, gateway, and licensed tools active; UC
systemwide ChatGPT Edu and Codex rollout pending<br>
**Form:** Institution-built chat, API gateway, course-agent, and assistant services

**Adoption and scope.** UCI's [ZotGPT](https://www.oit.uci.edu/services/ai/zotgpt/)
portfolio provides free multi-model chat to students, faculty, and staff, ClassChat
for instructor-built course bots, and Creator for custom assistants and linked agents.
[ZotGPT Gateway](https://www.oit.uci.edu/2026/09/08/zotgpt-gateway-a-new-api-platform-joins-uc-irvines-suite-of-ai-tools),
launched September 8, 2026, replaces the deprecated Azure-managed API. It is a
Portkey-based gateway with UCInetID sign-in, self-managed virtual keys, budgets, and
usage analytics, serving models through Azure AI, Amazon Bedrock, and Google Vertex.
OIT says Claude Code, Claude Cowork, Codex, and OpenCode can use it. Copilot Chat,
Gemini, and Zoom AI Companion are separately available through UCI accounts. OIT
[says](https://www.oit.uci.edu/2026/11/20/uc-irvines-approach-to-the-uc-systemwide-openai-agreement)
it is working with the Academic Senate on local implementation of the
[UC systemwide OpenAI agreement](#university-of-california-system-and-office-of-the-president-united-states)
and that ZotGPT remains available.

**Cost and pedagogy.** Chat, Copilot Chat, and Gemini have no additional user
charge, although OIT training material describes a rolling chat usage limit. The
gateway bills against dollar budgets, gives Discovery-tier users a $100 introductory
credit, and publishes [per-token prices](https://zotgpt.uci.edu/services/gateway/pricing);
older pages still show a $200 API credit. Since November 12, 2026
[ClassChat opens from Canvas](https://www.oit.uci.edu/2026/11/12/classchat-now-integrates-with-canvas),
syncs rosters, and posts completions to the gradebook.
[ClassChat](https://zotgpt.uci.edu/services/classchat/) instructors can monitor all
student interactions. Public sources do not disclose total service cost, procurement
method, activation, or course outcomes.

**Allowed use and data practices.** UCI approves ZotGPT, Copilot Chat, and Gemini
through P3. P4 is contradictory: OIT's service page allows ZotGPT P4 under an MOU, the
[security guide](https://www.security.uci.edu/how-to/ai-chatbot/) discourages
duplicate P4 copies absent a strong business case, and the
[ZotGPT privacy notice](https://zotgpt.uci.edu/privacy/) says P4 is not permitted.
That notice says chats are stored for up to 12 months and then deleted; users can
delete them sooner. Chat history is a service feature, so ZotGPT is not ZDR as a whole.
OIT states that gateway providers operate under ZDR and that gateway data is not used
for training; provider contracts were not reviewed, so this is an institutional claim.
Operator access, provider abuse review, processing regions, and ZOA are not disclosed.

**Agents and open questions.** No UCI-published `SKILL.md` packages were found. The
public record does not establish how agent permissions, tool actions, evaluation, or
incident review are governed, or how the systemwide OpenAI agreement will be deployed.

#### University of California, Los Angeles, United States

**Last verified:** 2026-12-10<br>
**Status:** Licensed tools active; Claude purchasable by card since November 2026; UC
systemwide ChatGPT Edu and Codex rollout pending<br>
**Form:** Bundled services, paid licenses, and a project-based pilot

**Adoption and scope.** UCLA provides Gemini, Gemini Notebook (formerly NotebookLM),
and Copilot Chat at no additional charge to eligible students and employees. Its
[comparison page](https://dts.ucla.edu/products-services/ai-tools/campus-ai-tools-comparison)
and [OpenAI page](https://dts.ucla.edu/products-services/ai-tools/open-ai) sell a
ChatGPT seat (called ChatGPT Edu on one page and ChatGPT Core on the other) to faculty
and staff for $103.60 per year with advanced credits at $0.04 each; students cannot
buy it. Departments may buy Microsoft 365 Copilot for faculty and staff at a listed
$101.02 per year. The [Daily Bruin](https://dailybruin.com/2026/10/02/ucla-expands-student-ai-tool-access-prompting-responsible-use-learning-concerns/)
reports that students received Google Workspace for Education Plus, with Gemini in
Docs, Sheets, and Slides, from September 23, 2026. Since
[November 18, 2026](https://dts.ucla.edu/news/claude-available-purchase-procurement-card)
faculty and staff may buy individual Claude Pro or Max subscriptions and Anthropic
API use on a procurement card after third-party risk review, limited to P1 and P2
data; a university-managed Claude environment is in development. The OpenAI API is
available pay-as-you-go to approved faculty and staff. Zoom AI features are available
campus-wide but disabled by default. No UCLA page reviewed says how the
[UC systemwide OpenAI agreement](#university-of-california-system-and-office-of-the-president-united-states)
will interact with per-seat purchases.

**Pilot and evaluation.** UCLA's 2024 campus call selected 68 projects from 74
proposals across 20 departments and distributed more than 400 ChatGPT Enterprise
licenses. The [institutional account](https://dts.ucla.edu/newsroom/openai)
describes projects in teaching, research, and operations; a
[2025 campus story](https://newsroom.ucla.edu/stories/ucla-ai-pilot-project-sparks-innovation-strategy)
offers project anecdotes but no aggregate evaluation. No source states that the pilot
formally ended. A separate Gemini and Copilot pilot reported that 76% of respondents
valued summarization and content generation, 41% estimated immediate productivity
gains of at least 25%, and 58% raised privacy or accuracy concerns; sample size and
survey instrument are not given on the
[summary page](https://dts.ucla.edu/newsroom/microsoft-google).

**Allowed use and data practices.** UCLA approves its listed campus-account
tools through P3 and permits P4 only with unit-head and CISO approval. UCLA
Health users may not enter protected health information into the campus tools.
ChatGPT connectors remain disabled pending privacy and security review. UCLA pages
attribute no-training terms to Google, Microsoft, and Zoom. Public sources reviewed do
not disclose retention, administrator access, ZDR, or ZOA.

**Governance and open questions.** Digital & Technology Solutions manages the
portfolio. Its [AI Use and Recommendation Guide](https://dts.ucla.edu/initiatives/ai/ai-use-recommendation-guide)
names a Teaching and Learning Center advisory committee and a Data Governance
Committee without publishing membership or decision rights. The record does not
establish continuing faculty, student, labor, or independent oversight of tool
selection, license counts, total cost, use rates, or educational outcomes.

#### University of California, Merced, United States

**Last verified:** 2026-12-10<br>
**Status:** Licensed commercial tools active; SCOUT campus assistant in early access;
ChatGPT Edu deployment not before early 2027<br>
**Form:** Bundled and individually purchased commercial services and a partner-hosted
campus assistant

**Adoption and scope.** UC Merced's
[service comparison](https://libguides.ucmerced.edu/artificial-intelligence/home)
lists Microsoft Copilot for students, faculty, and staff at no additional charge and
Microsoft 365 Copilot for faculty and staff at $360 annually. It lists ChatGPT Edu
with cost "UCOP Negotiating," not a price. Zoom AI Companion and Canva Magic Studio
are available under campus or paid licenses. [SCOUT](https://ai.ucmerced.edu/SCOUT),
a campus-grounded assistant offering Claude and GPT models, is available at no cost to
approved faculty and staff in early access and approved through P3. UC San Diego's
[TritonAI updates](https://tritonai.ucsd.edu/about/tritonai-updates.html) list SCOUT
as a partner instance of its platform. A campus
[update on the systemwide agreement](https://ai.ucmerced.edu/news/2026/uc-merced-update-systemwide-openai-agreement),
signed by the CIO and Merced Division Senate leaders, says deployment of the
[UC systemwide OpenAI tools](#university-of-california-system-and-office-of-the-president-united-states)
will not occur before early 2027 and will follow Senate consultation. The ai.ucmerced.edu
pages returned HTTP 403 during this review and were read through search-index copies.

**Allowed use and data practices.** The comparison page marks Copilot, Microsoft
365 Copilot, and ChatGPT Edu as approved through P4, SCOUT through P3, and Zoom and
Canva through P2; a campus homepage card lists Canva through P4, which is
unreconciled. For the commercial tools it does not state approval conditions,
retention, training use, human or administrator access, processing regions, ZDR, or
ZOA. Those omissions are material because the page authorizes highly sensitive data.
SCOUT's [trust page](https://ai.ucmerced.edu/Scout-Trust-Privacy) says conversations
are not used for training, are retained 90 days after last interaction, and are
logged with access limited to authorized OIT administrators. SCOUT is not ZDR, and
no ZOA claim is made.

**Governance, pedagogy, and open questions.**
[OIT](https://it.ucmerced.edu/news/2025/uc-merced-ai) describes the portfolio as
a cross-campus effort to collect reviewed tools and guidance. The 2026-27
[faculty technology guide](https://uc-merced.foleon.com/general/faculty-technology-guide-2627)
names an AI Advisory Council, without published membership or decision rights.
Public sources do not identify instructor decision rules, license counts, use rates,
outcomes, SCOUT's contract or cost basis, or independent security and accessibility
assessments.

#### University of California, Riverside, United States

**Last verified:** 2026-12-10<br>
**Status:** Campus-licensed tools active; The Grove launched October 2026; UC
systemwide ChatGPT Edu and Codex rollout pending<br>
**Form:** Commercial services, an institution-configured agent platform, and
research cloud infrastructure

**Adoption and scope.** UCR provides standard Gemini and NotebookLM at no user
charge to faculty, staff, and students. Its
[AI service page](https://its.ucr.edu/ai) also lists Google AI Pro at $96 per
year and Microsoft 365 Copilot at $204 per year for faculty and staff. Zoom AI
Companion is included with UCR Zoom. The page now lists ChatGPT Edu through an ITS
request form at $120 per user per year, excluding Codex and API access, and no longer
says negotiations are underway. It has not been updated for the
[UC systemwide agreement](#university-of-california-system-and-office-of-the-president-united-states)
announced November 19, 2026, which includes Codex at no cost to individuals; UCR's
rollout date is not published.

UCR [soft-launched The Grove](https://its.ucr.edu/explore-the-grove) on April
29, 2026 for early adopters among faculty, staff, and students; the campus
[events calendar](https://events.ucr.edu/event/explore-the-grove-at-ucr-with-2-days-of-demos-giveaways)
describes an official launch on October 15, 2026. The AI page lists The Grove as free
with a UCR NetID. Built on Gemini
Enterprise, The Grove combines chat and notebook tools with UCR data connectors
and agents that can send email, schedule meetings, and submit support tickets.
Users authenticate with a UCR account and Duo, then authorize the service to
inspect data they can access and act on their behalf. The
[August 2026 update](https://its.ucr.edu/blog/2026/08/10/grove-summer-update)
documents live DocuSign and Slack connectors, a separate Gemini Notebook,
Gemini Canvas, and a marketplace where administrators must approve third-party
agents. Canvas LMS, broader ServiceNow access, and several other connectors
were still planned rather than operational.

**Rationale.** UCR says the services provide protected alternatives to consumer
accounts and support teaching, research, and administrative work. The Grove is
intended to reduce time spent navigating separate campus information systems.

**Cost and procurement.** An
[institutional account](https://insideucr.ucr.edu/stories/2026/03/20/ucr-community-urged-use-google-ai-tools)
dates UCR's broader Google enterprise agreement to approximately 2023. No
reviewed source discloses its value, procurement method, license count, renewal
terms, or The Grove's incremental cost. Copilot and
[Google AI Pro](https://its.ucr.edu/googleaipro) licenses are requested through
campus units. The $96 Google AI Pro rate depends on sufficient bulk demand, and
users or units fund later renewals.

**Governance.** UCR announced a joint Senate-administrative
[AI Council](https://www.senate.ucr.edu/news/article/34) in February 2026. The
Senate-led body is charged with academic guidance, needs assessment, procurement
advice, infrastructure recommendations, and attention to equity and
accessibility. Its standing members include faculty, administrators, ITS, the
teaching center, and a librarian. Students may be consulted at selected points;
privacy officers, counsel, and the Registrar are also consultative rather than
standing members. The [committee page](https://www.senate.ucr.edu/committees/125)
lists no meetings, bylaw charge, decisions, or reports, and its 2026-27 roster no
longer includes the teaching-center representative named in February. On August 3,
2026 the Council transmitted
[Teaching with AI at UCR](https://ucr-senate-public.s3.amazonaws.com/issues/1-25-26-ucr-ai-instructional-guidance-combined-aic-6ab434d1a2ffc.pdf)
to the Senate chair as a foundation resource, not policy: it recommends a
closed-conditional-open course framework, consultation with ITS before using
unapproved tools, and treating AI detectors as insufficient evidence on their own. The
Google agreement predates this body, and no public source establishes Council review
of The Grove.

**Allowed use and data practices.** UCR limits AI tools without campus contracts
to P1 public data. Its service table permits P1 through P3 in most supported
tools and permits specified tools, including The Grove, to process P4 data after
ITS consultation. The table limits standard Gemini to P3, while the separate
[Google AI Pro page](https://its.ucr.edu/googleaipro) says standard Gemini and
NotebookLM may process P4. The applicable rule is therefore contradictory.

UCR says content submitted through its Google enterprise services remains in
the university-controlled tenant and is not used to train Google's public
models. This is a negotiated no-training protection, not evidence of zero
retention. Public pages do not specify retention periods, deletion controls,
processing regions, subprocessors, support or administrator access, abuse
review, metadata use, or user opt-outs. The services support continuing
conversations, notebooks, and uploaded sources, so the overall arrangement is
not established as ZDR. No reviewed source establishes E2EE or ZOA.

**Foreseeable content.** UCR expressly contemplates P4 use in The Grove and
other supported tools after consultation. The Grove can inspect email,
calendars, documents, and connected administrative systems under a user's
permissions and can take actions for that user. P4 content is therefore both a
permitted and foreseeable exposure for approved deployments, not only a risk of
policy-violating input.

**Pedagogy.** UCR's September 2025
[instructional guidance](https://provost.ucr.edu/media/2947/download?attachment=)
preserves instructor authority over course use, calls for equal access to
generative AI tools used in instructional settings, and calls for explicit course expectations and attribution.
It warns that automated AI-detection tools can be inaccurate and biased. A
Canvas LMS connector for The Grove was planned for Fall 2026 but was not
documented as live at verification.

**Model development and agents.** UCR's
[Ursa Major](https://ucr-research-computing.github.io/services/ursa-major/)
research service, reviewed October 19, 2026, gives labs subsidized Tier 1 AI model
access with per-lab allowances, specialized hardware such as TPUs after
consultation, and archive storage, for P1 and P2 data by default. GPU and other
cloud work is recharged to lab funding. This establishes campus
capacity, not evidence that UCR pretrained, fine-tuned, distilled, or
commissioned a specific generative model. The Grove supports no-code agents,
institutional connectors, task execution, and administrator-approved third-party
agents. No public `SKILL.md` packages, Agent Skills registry, or format-specific
Agent Skills guidance were found.

**Evaluation and open questions.** UCR collects early-adopter intake and
in-product feedback to prioritize features. It publishes no activation count,
usage rate, outcome study, accessibility audit, security evaluation, or agent
error analysis. Contract value and lineage, retention, human access, agent
authorization and audit controls, Council involvement, the status of planned Canvas
and ServiceNow integrations, and the local terms of the systemwide OpenAI agreement
remain unknown.

#### University of California, San Diego, United States

**Last verified:** 2026-12-10<br>
**Status:** Campus platform active<br>
**Form:** Institution-operated multi-model chat, API, assistant, and agent platform

**Adoption and scope.** UC San Diego began developing TritonGPT in June 2023,
launched it to campus and Health Sciences employees in Spring 2024, and added
student access in June 2025. The
[institutional account](https://today.ucsd.edu/story/tritongpt-is-here-and-ready-to-help)
describes campus, administrative, and course assistants in chat and Canvas. Current
[channels](https://tritonai.ucsd.edu/tritongpt/integrations.html) also include the UC
San Diego mobile app (added May 27, 2026), approved website widgets, and an AI
overview in the Blink portal. IT Services operates the platform at the San Diego
Supercomputer Center using locally installed middleware, locally hosted open models,
and approved commercial model APIs. [Updates](https://tritonai.ucsd.edu/about/tritonai-updates.html)
record production services including Class Planner and two human-supervised
workflows, Transcript Matching and Contract Review, in July 2026. The
[roadmap](https://tritonai.ucsd.edu/about/roadmap.html), reviewed through November
30, 2026, says the platform serves more than 73,000 students, faculty, and staff, an
eligible population rather than active use.

**Architecture and governance.** [TritonAI](https://tritonai.ucsd.edu/about/index.html)
extends TritonGPT with a managed model gateway, developer APIs, a workflow
harness, institutional connectors, tools, and reusable skills. TritonAI Harness
became requestable by faculty and staff on August 21, 2026 as the primary supported
gateway client; Claude Code and Codex remain supported alternatives. Supported
services require a named owner, approved hosting and data sources, accessibility
and evaluation checks, human review for consequential actions, and an escalation
path. Model routes include SDSC-hosted models and enterprise AWS, Azure, and
Google Vertex AI services.

**Allowed use and data practices.** TritonGPT and TritonAI Harness are approved
through P3 in approved services; P4 is prohibited. The
[privacy statement](https://tritonai.ucsd.edu/tritongpt/privacy.html) says UCSD
stores chats, feedback, IP addresses, user agents, and interaction metadata;
interaction records are deleted after 90 days and users may delete chats sooner.
Prompts are not used to train underlying models. Authorized personnel can access
logs, while identifiers are removed from analytical interfaces. Some assistants
call commercial APIs under UC agreements. The
[trust architecture](https://tritonai.ucsd.edu/about/trust-architecture.html) says
requests on UC-hosted open-weight routes stay in the UC-managed environment and are
not sent to a model provider. That is a data-location claim; with stored interaction
records and operator log access, the service is not ZDR or ZOA.

**Pedagogy and model development.** Faculty can ground course assistants in
materials placed in an approved Drive location and expose Socratic tutors through
TritonGPT or Canvas. A Canvas-integrated instructional assistant shipped in the
second quarter of 2026, and instructors could request Canvas course tutors for fall
2026. This is retrieval and prompting, not model training. Since
[September 8, 2026](https://tritonai.ucsd.edu/tritongpt/release-notes/9-8-2026-release.html)
the TritonGPT default model is an open model hosted on UC San Diego infrastructure,
and the [API change log](https://docs.tritonai.ucsd.edu/llm-api/updates) records route
retirements and swaps. These are hosting and routing changes. No reviewed source
establishes that UCSD changes model weights.

**Cost, evaluation, and open questions.** The Chancellor funded initial
development. UCSD licenses or shares branded instances with UC Berkeley (BearGPT),
UC ANR, Fairleigh Dickinson University, UC Merced (SCOUT), and earlier SDSU; partner
contract values are not published. Operating cost, revenue, active use, and
educational outcomes are not public. General TritonGPT error rates are not published;
UCSD reports a validation sample for Transcript Matching with five errors in more than
3,700 records. The relationship between service-level review and Academic Senate,
student, labor, and privacy governance remains unclear, as does how the
[UC systemwide OpenAI agreement](#university-of-california-system-and-office-of-the-president-united-states)
will relate to TritonGPT.

**Regional collaboration.** The [Equitable AI Alliance record](#equitable-ai-alliance-california-united-states)
covers UCSD's partnership with SDSU and SDCCD, shared literacy curriculum, and
connections to SDSC and NRP/CENIC AIR course computing. This does not extend UCSD's
local TritonGPT data protections to partner services.

#### University of California, San Francisco, United States

**Last verified:** 2026-12-10<br>
**Status:** ChatGPT Enterprise active; institution-built API and assistants active<br>
**Form:** Campus-wide commercial chat plus institution-built clinical and research services

**Adoption and scope.** UCSF
[launched ChatGPT Enterprise](https://it.ucsf.edu/news-events/news/open-ais-chatgpt-enterprise-february-2026-launch)
in February 2026. The launch announcement, also published by the
[Chancellor's office](https://chancellor.ucsf.edu/news/open-ais-chatgpt-enterprise-february-2026-launch),
scheduled access for more than 9,000 existing Versa Chat users on February 17 and
requests from other account holders from February 23. The
[service FAQ](https://ai.ucsf.edu/ucsf-chatgpt-enterprise-faqs) says ChatGPT
Enterprise is meant to replace UCSF-developed Versa Chat for general-purpose chat,
but the announcement keeps Versa Chat and its assistants available to existing users
"until further notice," and no retirement date is public. The
[Versa platform](https://ai.ucsf.edu/platforms-tools-and-resources/ucsf-versa)
continues to provide API access and specialized assistants for research,
clinical, and institutional workflows.

**Rationale and cost.** UCSF describes the change as broader access to current
models while retaining institutional privacy and security controls. Public
sources do not disclose contract value, license count, recharge terms, or the
cost and funding of Versa. UCSF
[Supply Chain Management](https://supplychain.ucsf.edu/node/94606) says it finalized
the agreement locally under the
[UC systemwide OpenAI agreement](#university-of-california-system-and-office-of-the-president-united-states)
and issued a purchase order in December 2025. Whether the November 2026 systemwide
expansion, which reportedly excludes hospitals and clinics, changes UCSF's
arrangement is not stated.

**Allowed use and data practices.** [UCSF](https://ai.ucsf.edu/) approves ChatGPT
Enterprise through P4 and describes it as supporting HIPAA-regulated use. The
public page calls the service data-secure and user-private but places detailed
terms behind UCSF authentication. Retention, deletion, training use, OpenAI and
UCSF operator access, processing regions, subprocessors, ZDR, and ZOA remain
unverified publicly. Approval through P4 is not evidence of any of those
properties. UCSF's [research-protections guidance](https://irb.ucsf.edu/chatgpt-large-language-models-llm-artificial-intelligence-ai),
updated March 30, 2026, calls ChatGPT Enterprise and Versa the preferred platforms
for research use and requires that training or refining a model on Versa be
described in the protocol and consent form.

**Governance, agents, and open questions.** UCSF publishes separate Health AI
oversight, IRB guidance, and directories for approved clinical, research, and
productivity tools. Versa supports more than 100 assistants and programmatic
model access, but no public Agent Skills packages were found. Activation after
the initial migration, clinical outcomes, incident reporting, model routing,
assistant evaluation, and the continuing role of Versa Chat are not public.

#### University of California, Santa Barbara, United States

**Last verified:** 2026-12-10<br>
**Status:** Licensed tools and campus multi-model service active for students,
faculty, and staff; premium pilot status unconfirmed<br>
**Form:** Bundled commercial tools, centrally funded multi-model service, and pilot

**Adoption and scope.** UCSB provides Gemini and Gemini Notebook to students,
faculty, and staff, and Zoom AI Companion to faculty and staff, under existing
licenses. Its [tool catalog](https://cio.ucsb.edu/artificial-intelligence/genai-tools-ucsb)
also lists the centrally funded UCSB AI Commons. The
[AI Commons](https://aicommons.ucsb.edu/home) provides multiple models, file and
image input, custom assistants, and API access on approved request. A
[September 23, 2026 memo](https://evc.ucsb.edu/communications/memos/2026-09-23-ai-students-guidelines-and-resources)
extended these campus tools to students. A
[November 9, 2026 update](https://it.ucsb.edu/news/ai-commons-updates) replaced the
one-million-token allowance with 35 million credits per user per month, added
Anthropic, OpenAI, NVIDIA, and Moonshot models, and removed Amazon Nova, Meta Llama
4, and Qwen 3 from the chat interface; the AI Commons FAQ still gives the older
allowance.

UCSB also selected 300 employees for a one-year
[Google AI Pro pilot](https://cio.ucsb.edu/google.ai.pro.education). Participants
receive premium models, expanded NotebookLM, Workspace integration, custom Gems,
media generation, and agentic features, and must complete onboarding and two or
three feedback surveys. The pilot page returned HTTP 403 during this review, so the
pilot's current status and end date are unconfirmed.

**Allowed use and data practices.** Gemini, NotebookLM, and AI Commons are
approved through P4 after required consultation with Information Security; Zoom
AI Companion is approved through P3. UCSB says Google enterprise content is not
used for model training or human review. AI Commons
[documentation](https://docs.aicommons.ucsb.edu/docs/client-configuration.html) says
Claude calls run through AWS Bedrock and that the Anthropic-compatible API route
writes no conversations. A
[joint Senate-administration committee report](https://evc.ucsb.edu/communications/memos/2026-08-27-joint-senate-administration-committee-report-ai-use-academic)
says contracts bar vendors from training on or retaining academic and research
material submitted through AI Commons; the contracts are not public. The AI Commons
FAQ calls the service suitable only for non-sensitive data, which conflicts with the
catalog's P4 approval. Operator access, processing regions, and deletion controls are
not disclosed. Neither the Google tools nor AI Commons are established as ZDR or ZOA.

**Governance, cost, and open questions.** The CIO's office maintains campus AI
guidance and service approvals. The August 2026 committee report found no current
point of campus AI coordination, recommended consultative procurement, recorded
concern about shifting storage terms in the prior Google contract and dependence on
one vendor, and announced a standing Senate-administration governance committee
whose formation is not yet confirmed. Instructors decide whether students may use AI
in a course. AI Commons is centrally funded with usage
limits; the total budget and procurement method are not public. Pilot survey
results, service activation, model-specific cost, agent review, educational
outcomes, labor or privacy decision rights, and local deployment of the
[UC systemwide OpenAI agreement](#university-of-california-system-and-office-of-the-president-united-states)
remain unknown.

#### University of California, Santa Cruz, United States

**Last verified:** 2026-12-10<br>
**Status:** Campus-licensed tools active; faculty-operated service active; UC
systemwide ChatGPT Edu and Codex rollout pending<br>
**Form:** Bundled commercial tools and a separate faculty-operated multi-model service

**Adoption and scope.** UCSC provides campus-licensed Google Gemini Chat and Gemini
Notebook through its Google Workspace for Education agreement. Staff access began
[February 17, 2026](https://news.ucsc.edu/2026/02/secure-ai-tools-now-available-to-staff/);
the ITS [Gemini Chat service page](https://its.ucsc.edu/services/communication-and-collaboration/artificial-intelligence-ai-tools-and-assistants/google-gemini-chat/)
says access is limited to faculty and staff as of July 1, 2026. ITS scheduled a
[staff Gemini training series](https://its.ucsc.edu/its-news/gemini-at-work-practical-ai-applications-for-ucsc-staff/)
for November and December 2026. No UCSC page reviewed describes local deployment of
the [UC systemwide OpenAI agreement](#university-of-california-system-and-office-of-the-president-united-states).
The [campus comparison guide](https://its.ucsc.edu/get-support/it-guides/guide-comparison-of-ucsc-licensed-ai-tools/)
also lists Zoom AI Companion for staff and contractors. The tools are available at no
additional charge under existing licenses.

[BayLeaf](https://bayleaf.dev/) separately provides chat, API, search, and sandbox
services to UCSC students, faculty, and staff, and offers opt-in Inboxes and Rooms
that deliberately store received or shared content. It is operated by a
Computational Media faculty member. UCSC ITS does not operate or support it. Its
homepage lists nine reported course uses from Fall 2024 through Fall 2026 with
approximate enrollments totaling about 825 students; these are operator-reported
counts.

**Rationale and pedagogy.** UCSC describes its licensed tools as supported alternatives
to consumer accounts and cites privacy, access, and staff productivity. The campus
consulted leadership and the UCSC AI Council before staff rollout and consulted the
Academic Senate before extending access to faculty. BayLeaf publishes instructor-made
course agents and gives instructors control over course instructions and tools.

**Model policy.** UCSC's campus-licensed tools do not publish a model-size or
open-weight restriction. BayLeaf's [public description](https://bayleaf.dev/) states
that its Chat agents use mid-sized, sub-trillion-parameter open-weight models. The API
restricts OpenRouter inference to models for which OpenRouter supplies a Hugging Face
reference and the repository resolves successfully. Missing or unavailable evidence
fails closed. This is an enforced inference allowlist, not only a catalog preference.

**Cost and procurement.** UCSC states that Gemini Chat, Gemini Notebook, and Zoom AI
Companion are included in existing campus licenses. The university does not publish an
allocated cost for their AI functions.
[City on a Hill Press](https://cityonahillpress.com/2026/03/10/ucscs-newly-established-ai-council-is-at-a-crossroads/)
reported in March 2026 that the campus had little money for AI initiatives amid a $79
million deficit. BayLeaf publishes no institutional contract;
its [public description](https://bayleaf.dev/) identifies it as a faculty-operated
experimental service.

**Allowed use and data practices.** UCSC's [safe-use guide](https://its.ucsc.edu/get-support/it-guides/guide-use-artificial-intelligence-ai-safely/)
allows campus-licensed AI tools to process P1, P2, and P3 data. P4 data is prohibited,
apart from a stated prior-security-consultation exception for some Zoom AI Companion
uses. Unlicensed AI tools are limited to P1 and P2 data.

BayLeaf's [privacy notice](https://github.com/bayleaf-ucsc/bayleaf/blob/main/PRIVACY.md) states that a UCSC ITS
security review cleared the service technically for data through P3. It calls that a
security determination, not blanket authorization for every use of regulated records,
says no separate platform-wide Registrar approval is pending, makes users responsible
for FERPA compliance in particular uses, and prohibits P4 data. No FERPA-specific
authorization instrument is published.

BayLeaf's published [Offramps](https://blog.bayleaf.dev/p/offramps) account (August
2026) describes an offramp skill in its general assistant that, on request or when a
conversation turns to sensitive personal topics, suggests a personally controlled
harness. This is behavioral guidance, not a
technical control on data entry.

**Foreseeable content.** UCSC classifies health information, some disability and
financial-aid records, passwords, sensitive personally identifiable information, and
some research data as P4 in its
[Data Protection Levels guide](https://its.ucsc.edu/get-support/it-guides/data-and-it-resource-classification/data-protection-levels/).
These are also subjects that can arise during ordinary chatbot conversations. This
record therefore assigns general-purpose campus chat a foreseeable P4 exposure even
where policy and prompts prohibit P4 input. Neither campus instructions nor model
refusals technically prevent a user from entering P4 content.

**Provider use, retention, and access.** UCSC states that its agreements with Google and other campus
vendors prevent use of institutional inputs for model training and keep the data under
university control. Google's
[Workspace Privacy Hub](https://support.google.com/a/answer/15706919) says Gemini uses
prompts and authorized Workspace context to generate responses. It does not use that
content for model training or human review outside the customer's domain without
permission. The Gemini app can retain conversations for up to 36 months; the default
is 18 months, and disabling history still permits storage for up to 72 hours for
service delivery and feedback processing. Gemini Notebook does not retain prompts and
responses after a session, but uploaded sources and notebooks follow the Workspace
data-processing agreement. UCSC has not published its configured retention values. The
Privacy Hub's scope statement may exclude the Education editions of Gemini and Gemini
Notebook, while Google's
[Education quickstart](https://support.google.com/a/answer/16350447) lists them as
core services under the Workspace for Education terms; which document governs UCSC's
configuration is unresolved.

Google also permits voluntary in-product feedback to include the prompt, contextual
sources, and response when the user leaves the relevant sharing boxes selected. Google
says it may retain that feedback for 18 months and use it for aggregate analysis, bug
fixes, and policy-enforcement improvements, but not to train the generative models that
support Workspace. UCSC has not published whether administrators disable or modify
these feedback controls. No public source reviewed establishes ZDR or ZOA for UCSC's
Gemini services.

BayLeaf Chat stores conversation history in an encrypted database for 30 days after
last activity (effective 2026-11-14; 90 days before then); the user and service administrator can access it. Its ordinary
inference path uses OpenRouter endpoints designated ZDR. BayLeaf does not store a
separate copy of prompts or completions in that path. Its API also offers an optional
client-verified route encrypted to a Tinfoil enclave. The operator relays ciphertext
and has no standing access to request content on that route. These are service-level
arrangements, not terms negotiated by UC. The
[public privacy notice](https://github.com/bayleaf-ucsc/bayleaf/blob/main/PRIVACY.md) documents retention,
subprocessors, access, and deletion controls.

**Institutional secondary use.** BayLeaf's operator conducted one documented use-case characterization of stored Chat
conversations. The [published account](https://blog.bayleaf.dev/p/what-are-people-doing-with-bayleaf)
states that the operator excluded their own chats, removed about 89% of text through
truncation and filtering, sent the remaining conversation text to an LLM for topic and
intent summaries, embedded those summaries, clustered them, and generated aggregate
cluster descriptions. The operator then read a small number of raw conversations in a
sensitive cluster. The post does not state that this was a recurring process, whether
users consented to this secondary use, whether an IRB reviewed it as human-subjects
research, or how long intermediate and derived data were retained. The current
privacy notice says the analysis runs occasionally, sends content only to ZDR
endpoints, and deletes the export and intermediate files within 30 days; it does not
state retention of derived summaries or address consent or IRB review.

**Governance.** Campus tool selection involves UCSC ITS, campus leadership, the UCSC
AI Council, and consultation with the Academic Senate. The council's
[reports page](https://campusai.ucsc.edu/reports/) lists a 2025-26 campus survey
report restricted to the UCSC community. The available public pages do not specify
continuing decision rights for faculty, students, staff, or unions.
BayLeaf remains under its faculty operator rather than campus IT governance.

**Open questions.** UCSC has not published the Google retention configuration,
administrator-access rules, negotiated contract language, aggregate use, allocated
cost, or an evaluation of educational outcomes. BayLeaf's security review is not
public, and no legal review of FERPA use is published. The governance status of
BayLeaf's use-case analysis and the retention of its derived data remain unresolved
in the public sources.

#### University of Colorado System, United States

**Last verified:** 2026-12-10<br>
**Status:** Active; faculty and staff access from March 31, 2026, students from August
14, 2026; renewal contested<br>
**Form:** Public university system-wide single-vendor license

**Adoption and scope.** CU announced ChatGPT Edu environments for each of its four
campuses and the system office in February 2026, covering about 100,000 students,
faculty, and staff. Faculty and staff access
[opened March 31](https://www.colorado.edu/ai/chatgpt-cu-boulder); student access
opened August 14 after the Boulder Faculty Council asked for a delay, and students
must first complete a campus training course
([UCCS](https://news.uccs.edu/2026/08/14/chatgpt-edu-launches-for-students/)). Use
remains optional, and faculty retain authority over classroom use. CU Anschutz
[reported in October](https://www.cuanschutz.edu/offices/iss/news---projects/iss-news/news-article/it-security-action-and-awareness-cu-chatgpt-edu-advanced-features-available)
that voice, skills, agents, and higher reasoning modes are included and that Codex
and ChatGPT Work are available on request; Boulder's
[service page](https://oit.colorado.edu/services/messaging-collaboration/chatgpt-edu)
says advanced or high-volume features may carry costs.

**Rationale.** The [system announcement](https://connections.cu.edu/spotlights/university-colorado-launches-systemwide-chatgpt-access)
emphasizes equitable access, workforce preparation, and replacing risky consumer use
with an institutionally controlled environment.

**Cost and procurement.** CU Boulder's [FAQ](https://www.colorado.edu/ai/chatgpt-faq)
and [Axios](https://www.axios.com/local/boulder/2026/02/12/cu-signs-openai-deal-chatgpt-access)
describe a three-year agreement, renewable annually, at about $2 million a year; a
July 2026 Daily Camera report
[syndicated by GovTech](https://www.govtech.com/education/higher-ed/cu-boulder-mandates-ai-training-for-students-before-using-chatgpt-edu)
gives $2.1 million, which is not reconciled. The system office pays year one; each
campus then decides how many licenses to fund, and working groups are collecting
feedback on that decision
([Axios, August 2026](https://www.axios.com/local/boulder/2026/08/26/cu-students-free-chatgpt-edu-access)).
The procurement method is not disclosed.

**Governance.** The President's AI Working Group, composed of faculty and staff,
evaluated options using privacy, security, sustainability, equity, and institutional
benefit. Systemwide policy [APS 6012](https://www.cu.edu/ope/aps/6012), effective
August 24, 2026, requires campus AI committees with shared-governance representation
and a presidentially appointed Systemwide AI Committee, which
[CU expected to meet first in October](https://connections.cu.edu/stories/cu-systemwide-ai-committee-launches).
It permits confidential and highly confidential data only in tools approved for that
classification, bars training models on university data without authorization, and
states that the Colorado Open Records Act applies to prompts and outputs. Boulder
expanded its AI Strategic Steering Committee into its campus coordinating body. Each
campus runs its own required training, about 30 minutes at Boulder.

**Allowed use and data practices.** CU states that OpenAI will not use CU environment
content for training. Boulder's FAQ and
[data transparency page](https://oit.colorado.edu/services/messaging-collaboration/chatgpt-edu/data-transparency)
say CU staff cannot view chats except for legal or compliance needs, user-deleted
chats are scheduled for deletion at OpenAI within 30 days, usage metadata is kept on a
90-day rolling window, and connectors were off at launch. Campus rules on sensitive
data conflict: Boulder's FAQ says not to enter highly confidential data at this time,
while Anschutz says advanced features may be used with HIPAA, FERPA, and highly
confidential data. No public source reviewed establishes ZDR or ZOA.

**Dispute and open questions.** A dissent letter arguing that consultation, evidence
of educational benefit, and safeguards were inadequate had more than 700 signatures by
[March 31](https://www.govtech.com/education/higher-ed/cu-boulder-community-raises-concerns-over-chatgpt-edu-deal).
CU Boulder Student Government
[resolution 105LCR02](https://www.colorado.edu/cusg/resolution-redress-flaws-university-colorados-contract-openai-and-its-implementation)
urges non-renewal until governance and contract concerns are addressed, and the
[Daily Camera](https://www.dailycamera.com/2026/10/07/cu-boulder-openai-chatgpt-contract/)
reported student and faculty resolutions against renewal in October 2026; the Boulder
Faculty Assembly
[resolution](https://www.colorado.edu/bfa/bfa-resolution-calling-chancellor-engage-faculty-openai-contract-negotiations-september-2026)
asking the chancellor not to renew or extend without faculty-led negotiation passed
39 to 8 with one abstention. These are mobilized demands; no contract change was found. Faculty Council
[minutes](https://www.cu.edu/system/files/pages/297694-meetings/docs/fc-090326-minutes-ai.pdf)
put the renewal decision on January 4, 2027. Contract text,
campus funding after year one, and the data-processing terms remain unpublished.

#### University of Maine System, United States

**Last verified:** 2026-12-10<br>
**Status:** Active; contract executed June 30, 2026; access phased in during fall 2026<br>
**Form:** Public university system-wide competitively procured license

**Adoption and scope.** Enrolled students, faculty, and staff at the seven
universities, Maine Law, and the System Office are eligible for ChatGPT Edu under a
two-year agreement; alumni, retirees, contractors, and guests are not, according to
the [UMS IT FAQ](https://tdx.maine.edu/TDClient/2624/Portal/KB/ArticleDet?ID=174516).
Use is optional. A UMS email of
[August 4, 2026](https://myemail.constantcontact.com/It-s-almost-here--ChatGPT-Edu-will-be-available-to-you-this-month.html?soid=1124872474891&aid=3f3wS14SXV4)
moved access to the fall semester. The [UMS tools directory](https://www.maine.edu/ai/tools/)
listed 5,053 users (501 faculty, 1,107 staff, 3,445 students) in December 2026. New
custom GPTs are disabled, and the FAQ says existing ones stop working on December 11,
2026 under OpenAI's retirement.

**Rationale.** The [system announcement](https://www.maine.edu/blog/2026/05/26/university-of-maine-system-to-launch-shared-ai-tool-to-accelerate-student-institutional-success/)
names equitable access, workforce preparation, teaching and research support,
organizational effectiveness, and taxpayer benefit.

**Cost and procurement.** Board of Trustees
[minutes for July 13, 2026](https://www.maine.edu/board-of-trustees/wp-content/uploads/sites/12/2026/09/BOT-Minutes-July-13-2026.pdf)
record a contract executed June 30, 2026 for $1.387 million over two years, with the
term meant to assess adoption and return on investment before optional renewals.
Year one is funded from one-time investment income with no student fee; the Board will
revisit second-year funding in the FY2028 budget. The
[competitive RFP](https://www.maine.edu/strategic-procurement/rfx/rfp-2026-065-enterprise-generative-ai-services/)
results row names Carahsoft with OpenAI. The minutes report 12 responses and four
finalists, while the May announcement describes four fully qualified responses. UMS
says OpenAI outscored Google-based alternatives on functionality, data protection,
total cost, educational features, and fit.

**Governance and pedagogy.** A system AI working group recommended shared access and,
in September 2025, a fee of $18 to $20 per credit hour. University of Maine Faculty
Senate motion SM2605 (March 2026) asked for a transparent, faculty-informed evaluation
of any such fee; the
[administration's response](https://umaine.edu/facultysenate/2026/04/10/administrations-response-to-motions-2605-through-2609)
supported it with provisos, and the fee was dropped from year one
([Maine Campus](https://mainecampus.com/category/news/2026/09/university-of-maine-implements-chatgpt-edu-source-of-future-funding-remains-unclear)).
UMS plans free professional development for more than 5,000 faculty and staff and
student resources. Each university retains discretion over local use.

**Allowed use and data practices.** UMS [policy](https://www.maine.edu/ai/policies/)
approves the UMS-managed workspace for public, internal, confidential, and FERPA
student-record data, but not Social Security or driver's license numbers. UMS says
prompts and files are not used to train OpenAI models. The IT FAQ says UMS does not
routinely monitor individual use but reserves audit in limited cases, and that
user-deleted chats are scheduled for deletion at OpenAI within 30 days. With FERPA data
permitted, student records are permitted and foreseeable content. No public source
reviewed establishes ZDR or ZOA.

**Open questions.** The master agreement and data-protection terms were not readable,
the contracting party in practice (OpenAI or Carahsoft) is unclear, and second-year
funding, activation trends, and evaluations remain to be published.

#### Massachusetts Institute of Technology, United States

**Last verified:** 2026-12-10<br>
**Status:** Active; chat launched March 17, 2026 and API launched July 8, 2026<br>
**Form:** MIT-hosted, centrally operated multi-model chat and API service

**Adoption and scope.** MIT Information Systems and Technology launched Parley after a
fall 2025 pilot with faculty, staff, and students. The
[March announcement](https://ist.mit.edu/parleynowavailable) gives all MIT faculty,
staff, and students access through institutional credentials; a preceding
[leadership letter](https://orgchart.mit.edu/letters/important-ai-update) excludes
Lincoln Laboratory personnel. The interface offers file and image uploads,
conversation branching, image generation, and short-code execution. At launch it
listed Llama, Gemini, Claude Opus, Sonnet, and Haiku, DALL-E, and OpenAI models. The
mutable [live service configuration](https://parley.mit.edu/api/config) identifies a
LibreChat deployment, routes listed Claude and Llama models through an endpoint keyed
`bedrock`, and configures OpenAI and Google endpoints, file search, Serper web search,
Firecrawl page retrieval, Cohere reranking, and image generation. This operational
configuration is not a contract or durable model catalog. By December 10, 2026 it
listed newer Claude, Llama, OpenAI, and Gemini models, disabled code execution
(`runCode: false`) despite the launch announcement, permitted shared links within the
service but not public links, and assigned undergraduates a smaller chat allowance
than other users. No public policy text explains these settings.

The [Parley API announcement](https://orgchart.mit.edu/letters/parley-api-now-available-mit-community)
reports that a July 2026 release after a beta opened programmatic access to faculty,
staff, postdocs, and graduate and undergraduate students. It supports personal and
shared accounts for classes, labs, research grants, and other projects, plus
integrations with Claude Code, Codex CLI, and OpenCode. These integrations are agent
harness access, not evidence that MIT publishes Agent Skills.

**Rationale and pedagogy.** MIT leaders attributed the deployment to two immediate
problems: unequal access to paid tools and the security risk of community members
sending MIT data to consumer services. They describe Parley as infrastructure for
learning, research, and administration, separate from the work of the teaching and
learning AI committee. Instructor and student use remains governed by course rules and
MIT's general academic-integrity policies rather than a Parley-wide teaching mandate.

**Cost and procurement.** MIT's
[tools catalog](https://ist.mit.edu/ai-tools) calls chat access free to eligible users.
The [2026 education committee report](https://aiandeducation.mit.edu/report) states
that chat users receive up to $30 in monthly credits and records concerns that this is
insufficient for some software-engineering and AI-focused classes. API credits are
separate: $30 monthly for faculty, staff, postdocs, and graduate students, and
[$10 monthly for undergraduates](https://orgchart.mit.edu/letters/parley-api-now-available-mit-community-undergraduate-students).
Additional API use can be purchased by employees with an MIT cost object and by
students with a personal card. Total development and operating cost, contracts,
provider rates, and procurement method are not disclosed publicly.

**Governance and evaluation.** IS&T operates the service and says pilot feedback shaped
it; the public launch materials do not identify pilot size, selection, findings, or a
formal review process. MIT's AI guidance says IS&T works with the IT Governance
Committee, Information Technology Policy Committee, and Office of General Counsel on
AI vendor terms, but does not establish which body approved Parley or who holds ongoing
model-selection authority. By July, MIT said thousands had used Parley, but did not
publish activation, request, outcome, demographic, or accessibility data. The ad hoc
Committee on AI Use in Teaching, Learning, and Research Training endorsed continued
model-agnostic access while recommending expanded course allocations, more locally
hosted access to local models, environmental and financial cost reporting, and explicit privacy,
logging, and auditing rules.

**Allowed use and data practices.** MIT's
[AI guidance](https://ist.mit.edu/ai-guidance) permits low- and medium-risk information
in MIT-licensed tools, prohibits high-risk information in all generative-AI tools, and
says its agreements prevent Parley model providers from using MIT data for training or
external sharing. The launch page also says conversations occur either in MIT's
environment or under MIT licensing terms. These are contractual no-training and
sharing restrictions, not ZDR. As a general-purpose service for research, teaching,
and administration, high-risk content remains foreseeable despite the prohibition.
Public sources reviewed do not disclose conversation or file retention, deletion
controls, processing regions, complete subprocessors, tool-provider data flows, or
which models MIT hosts itself. The committee report notes that IS&T could in theory see
requests and model responses and calls for policy on logging, auditing, anonymization,
and instructor access. No public source establishes E2EE or ZOA.

**Model development and open questions.** The inclusion of Llama and other open models
does not establish that MIT trained or fine-tuned their weights. The record does not
establish model-specific hosting, local-inference coverage, interface or gateway
software, accessibility conformance, service-level terms, total subsidy, or the exact
retention and administrator-access settings. It also does not establish whether the
committee's governance recommendations have been adopted.

#### University of Michigan, United States

**Last verified:** 2026-12-10<br>
**Status:** Active<br>
**Form:** Institution-built, multi-model service

**Adoption and scope.** Michigan provides U-M GPT and the configurable U-M Maizey
service to faculty, staff, and students across Ann Arbor, Dearborn, Flint, and
Michigan Medicine. [U-M describes the suite](https://genai.umich.edu/) as a custom
institutional alternative built around equity, accessibility, and privacy. Maizey lets
educators and units create retrieval-backed agents using their own data; since
September 2026 it offers agentic, legacy, and batch apps. Opt-in
[M-Connectors](https://its.umich.edu/computing/ai/m-connectors) link U-M GPT and
Maizey to Google Workspace, Canvas, Slack, Zoom, and other services through MCP, with
user approval for each action. The [U-M GPT Toolkit](https://its.umich.edu/computing/ai/gpt-toolkit-in-depth)
gives faculty and staff, and sponsored student employees, API keys for OpenAI,
Anthropic, Meta, and Google models and access to
[Claude Code](https://its.umich.edu/computing/ai/claude-code-gpt-toolkit) and Codex
through the Toolkit gateway; [Codex for the Classroom](https://its.umich.edu/computing/ai/codex-classroom)
provisions student keys through Canvas.

**Rationale and pedagogy.** Michigan built the suite after an advisory committee
identified privacy, accessibility, and affordability problems in public chatbots.
Maizey gives educators direct control over contextual data and behavior and integrates
with Canvas. U-M publishes service information, accessibility documentation, a privacy
notice, and system prompts.

**Cost.** U-M GPT is free to eligible users. Maizey is free through June 30, 2027;
the [pricing page](https://its.umich.edu/computing/ai/pricing) presents a current
$1,000 per-course, per-term allocation for academic Canvas projects. Other Maizey
projects are billed to a university account after the free period, and Toolkit use is
billed monthly at published per-model token rates. Total institutional development and
operating costs are not disclosed. ITS
[estimates](https://its.umich.edu/computing/ai/ai-and-sustainability) about one million
queries per month.

**Governance.** The Provost released
[Guiding Principles for Artificial Intelligence](https://provost.umich.edu/ai-in-education/)
on October 16, 2026; U-M says they are not policy and that operational AI policies are
in development. The [appropriate-use guide](https://genai.umich.edu/resources/appropriate-use)
requires AI services for moderate, high, or restricted data to be bought through
Procurement Services. The Michigan Daily reports faculty skepticism, plans for a
Faculty Senate AI committee, and Senate Assembly questions about student consent to AI
grading ([September](https://www.michigandaily.com/news/academics/umich-is-embracing-ai-tools-not-everyone-is-convinced/),
[October](https://michigandaily.com/news/academics/senate-assembly-discusses-student-faculty-policies-and-artificial-intelligence)).

**Allowed use and data practices.** The [AI Services FAQ](https://its.umich.edu/computing/ai/faq)
says U-M GPT, Maizey, and the Toolkit are approved for moderately sensitive data. ITS's
[FY2026 report](https://its.umich.edu/accomplishments/2026/emerging-technology/detail)
says U-M GPT was approved for PHI in December 2025, but model pages exclude some Claude
models from PHI use, so approval is model-specific. The services run in a private
Microsoft Azure environment; the [privacy notice](https://its.umich.edu/computing/ai/privacy-notice)
says prompt data is shared with Microsoft Azure and Google to operate them. The FAQ says
chat data is kept in logs for billing and support, cannot be deleted on request, and
remains in logs after a user deletes a chat; no retention period is published. The
authoritative Sensitive Data Guide entry could not be read. No public source reviewed
establishes ZDR or ZOA for the suite as a whole.

**Model development.** The FAQ states that the university does not train U-M GPT
models or share user-specific data to improve them. Maizey indexes selected sources and
supplies retrieved context to provider models. It is not institutional model training
under this document's definition.

**Open questions.** Total subsidy, staff effort, per-request model and provider
routing, log retention, instructor access to student interactions, outcome data, and
the content of forthcoming operational policies need a consolidated evidence pass.

#### Yale University, United States

**Last verified:** 2026-12-10<br>
**Status:** Active; Claude Enterprise added September 2026<br>
**Form:** Institution-operated multi-model platform on a vendor framework, plus an
enterprise Anthropic agreement

**Adoption and scope.** Yale's [Clarity platform](https://ai.yale.edu/yales-ai-tools-and-resources/clarity-platform)
provides faculty, staff, and students with institutional chat and custom agents. It is
built on FoundationaLLM, maintained by Yale IT, and draws models from Microsoft,
Amazon, and Google cloud services. General chat is available without charge; custom
agents and API keys require approval. The
[Clarity API](https://ai.yale.edu/yales-ai-tools-and-resources/clarity-platform/api)
exposes an approved custom agent; a separate Portkey gateway gives approved users keys
for raw models on AWS, Azure, and Google Cloud. Clarity version 1.0, released
[September 30, 2026](https://ai.yale.edu/posts/2026-09-30-release-notes-v100), added
an agent portal, image generation, voice, and MCP tools; beta agents with newer models
run through December 2026 for evaluation.

Yale separately offers [Claude Enterprise](https://ai.yale.edu/yales-ai-tools-and-resources/claude)
under a university-managed agreement announced September 15, 2026. Faculty and staff,
and students by sponsorship, can use Claude chat, Claude Code, and Cowork at $20 or $50
per month billed to a department account.

**Rationale.** Yale's 2024 AI task force called for secure, equitable access that
could adapt as models changed. The university committed
[more than $150 million over five years](https://provost.yale.edu/news/advancing-yales-leadership-artificial-intelligence-support-faculty-students-and-staff)
to AI-related compute, tools, faculty hiring, seed grants, and collaboration. That
figure is not the cost of Clarity alone.

**Cost.** The [Clarity API pricing page](https://ai.yale.edu/yales-ai-tools-and-resources/clarity-platform/api-pricing),
current as of December 2026, publishes per-model Clarity rates that include a service
fee; Portkey use is billed at underlying model cost. Approved projects are billed
monthly to institutional accounts, and API keys expire after 90 days. The cost and
subsidy for general chat are not disclosed.

**Governance.** Yale's [AI Review Framework](https://ai.yale.edu/ai-review-framework),
published February 9, 2026, assigns different cases to an AI Steering Committee, AI
Governance Committee, Data Governance Executive Council, IRB, health-data bodies, and
library and health-sciences groups. The steering committee includes faculty alongside
data, legal, privacy, security, risk, and IT officers. Custom agents and API access
require a per-use-case request and may require data-governance review.

**Allowed use and data practices.** Yale says Clarity conversations are not used to
train external models and approves the platform for most high-risk data, with special
paths for protected health information. The
[privacy statement](https://ai.yale.edu/yales-ai-tools-and-resources/clarity-platform/clarity-privacy-statement)
says chats stay in Yale IT infrastructure, deleted chats are purged after 30 days, usage
records are kept indefinitely, Yale IT administrators may access information under
university policy, and Microsoft abuse monitoring applies. Since
[November 18, 2026](https://ai.yale.edu/posts/2026-11-18-clarity-update-new-web-search-and-preview-of-beta-agents)
web search is available in all featured agents, including those approved for ePHI.
Claude Enterprise content is not used to train Anthropic models, and Yale says a
separate HIPAA environment with zero data retention handles ePHI. Per-route provider
retention and routing rules are not documented. No public source reviewed establishes
ZOA for any route or ZDR for Clarity.

**Open questions.** General chat operating cost, system-prompt visibility, per-route
routing, the outcome of the beta-agent evaluation, Claude Enterprise contract terms,
and educational evaluation are not documented in this record.

#### Duke University, United States

**Last verified:** 2026-12-10<br>
**Status:** Active; no-cost ChatGPT Edu from August 24, 2026; consumption-billed Claude
from August 17, 2026<br>
**Form:** Mixed commercial licenses and an institution-operated multi-model platform

**Adoption and scope.** Duke's Office of Information Technology began rolling out an
[expanded no-cost ChatGPT Edu](https://oit.duke.edu/news/expanded-chatgpt-edu-now-available-duke-no-cost/)
to eligible university students, faculty, and staff on August 24, 2026, excluding Duke
Health and Duke Kunshan. [Claude](https://oit.duke.edu/service/claude/) is offered in a
university environment for non-PHI work and a HIPAA-enabled Duke Health environment
still pending. Copilot is free with a NetID. [DukeGPT](https://oit.duke.edu/service/dukegpt/)
combines on-premises open-weight models with cloud models under a daily per-user cap,
and a LiteLLM-based AI Gateway serves developers. Duke's Agent Skills activity is
recorded [separately](#duke-university).

**Cost and procurement.** Duke says its updated OpenAI agreement removes
consumption-based charges for the standard tier. Claude is billed by consumption to
fund codes or grants, with a default $200 monthly cap; a student payment route was
announced but [not yet available](https://oit.duke.edu/news/anthropics-claude-ai-now-available-duke/).
Duke claimed the duke.edu domain with Anthropic, so individual Claude subscriptions on
Duke addresses were migrated into the enterprise account or had to export data within
60 days. Contract values are not public.

**Allowed use and data practices.** ChatGPT Edu, DukeGPT, and the gateway prohibit PHI;
ChatGPT Edu and Copilot accept other sensitive data under institutional agreements. Duke
says OpenAI and Anthropic do not train on Duke data. Its
[security page](https://oit.duke.edu/services-tools/artificial-intelligence/security-and-privacy/)
says instructors and supervisors cannot monitor chats but states no retention period or
administrator access. No source establishes ZDR or ZOA.

**Open questions.** Contract terms, retention, the Duke Health Claude launch, student
Claude access, and usage data remain unpublished.

#### Pennsylvania State University, United States

**Last verified:** 2026-12-10<br>
**Status:** Active; faculty and staff since April 2026, all students from fall 2026<br>
**Form:** Institution-managed multi-model workspace on a vendor platform

**Adoption and scope.** Penn State
[launched AI Studio](https://www.psu.edu/news/campus-life/story/penn-state-launches-ai-studio-faculty-and-staff)
for faculty and staff on April 24, 2026, after a pilot with more than 1,000 users, and
extended it to students at all campuses from fall 2026. It offers OpenAI, Anthropic,
and Google models through a chat workspace and configurable agents. It is built on
Cloudforce's nebulaONE software in Penn State's Microsoft Azure environment, according
to the [Daily Collegian](https://www.psucollegian.com/news/science_and_technology/this-is-not-happening-in-a-vacuum-penn-state-expands-ai-initiatives-with-new-studio/article_5e0d47eb-2a68-445a-b5a7-eeef671be313.html).

**Rationale and cost.** A teaching-technology task force recommended the platform as
multi-model and cost-effective and as a way to avoid single-vendor lock-in. The council
co-chair cited inequity among students paying for different tools. Penn State
[committed central funding over three years](https://www.psu.edu/news/administration/story/penn-state-makes-strategic-investments-prepare-students-ai-driven-future)
without a dollar figure; tokens are funded from the Provost's budget under monthly
caps. The Cloudforce contract is not public.

**Governance.** An Office of the Vice Provost for AI coordinates rather than centralizes
operations, alongside an AI Coordinating Council, a Faculty Senate joint committee, and
a student advisory committee; an AI governance and policies committee is being formed.

**Allowed use and data practices.** The [AI Studio user agreement](https://ai.psu.edu/ai-services/ai-studio)
says IT does not actively monitor prompts, does not give them to instructors or use
them in integrity cases, does not train on personal information, and retains chat data
for one year. It permits level 1 and 2 data only and prohibits personally identifiable
information, while the
[data-protection page](https://ai.psu.edu/ai-literacy/data-protection) lists course
grades and personnel records as permitted level 2 examples, a conflict. No source
establishes ZDR or ZOA.

**Evaluation.** More than 85% of pilot survey respondents said they would use it again,
a self-reported figure. Instructors set course rules.

#### Stanford University, United States

**Last verified:** 2026-12-10<br>
**Status:** Campus pilot from June 30, 2026 through August 2027; AI Playground active<br>
**Form:** Concurrent commercial pilots of three vendors plus an IT-operated multi-model
service

**Adoption and scope.** Stanford's University IT
[made ChatGPT Edu, Gemini Enterprise, and Claude for Education available](https://uit.stanford.edu/news/new-ai-tools-stanford-arrive-june-30)
to all faculty, students, postdocs, and staff from June 30, 2026, as a pilot through
August 2027, with use to be evaluated before continuation. Standard tiers are free,
according to the service [FAQs](https://uit.stanford.edu/service/claude/faqs);
premium tiers are discounted and charged to accounts. The free, multi-model
[AI Playground](https://uit.stanford.edu/service/aiplayground) continues, and a paid
API gateway serves developers. The
[Stanford Daily](https://stanforddaily.com/2026/12/03/stanford-ai-partnerships/)
reports, from the CIO, about 1,800 faculty and 15,000 students using the three tools
by late November 2026.

**Rationale.** University IT cites demand from groups already buying these tools, data
protection, and pricing. The Daily reports that a January 2026 advisory committee
report cited student equity; the report itself was not reviewed.

**Allowed use and data practices.** University IT approves ChatGPT Edu and Gemini
Enterprise for high-risk data and PHI, Claude chat for all classes except PHI, and the
AI Playground for high-risk non-PHI data. It says none of the three vendors trains on
Stanford data. Restricted data, such as export-controlled information, is excluded from
all AI tools, and connectors and skills need additional review. The Gemini FAQ gives a
lower ceiling than the announcement, an unresolved conflict. No source establishes
ZDR or ZOA.

**Disputes and open questions.** The Daily reports faculty objections that the
partnerships increase reliance on these tools. Contract values, evaluation criteria,
and whether results will be published are not public. Stanford's
[guidance on using skills safely](https://uit.stanford.edu/security/AI-skills) is
recorded under Agent Skills.

#### University of British Columbia, Canada

**Last verified:** 2026-12-10<br>
**Status:** Bundled Copilot Chat active; paid Microsoft 365 Copilot for faculty and staff
from October 15, 2026<br>
**Form:** Bundled commercial tool plus a cost-recovered add-on

**Adoption and scope.** UBC's [Copilot service page](https://it.ubc.ca/services/artificial-intelligence/microsoft-copilot-ubc)
says Copilot Chat is included in its Microsoft 365 licensing for eligible students,
faculty, and staff. [Microsoft 365 Copilot](https://it.ubc.ca/microsoft-365/m365-premium)
became available to eligible faculty and staff on October 15, 2026 as an annual
subscription paid by units; students and contractors are excluded, prices are behind
a login, and agents and Copilot Studio are withheld pending governance and security
review. Canadian peers follow the same bundled-plus-paid pattern with differences:
[Concordia](https://www.concordia.ca/it/ai/tools.html) offers only Copilot Chat,
[UVic](https://www.uvic.ca/systems/services/pages/copilot.php) sells the add-on to
staff and faculty, and [Western](https://wts.uwo.ca/services/o/copilot-chat/index.html)
lists a per-user charge on its Copilot Chat page without saying what it covers. The
[University of Toronto record](#university-of-toronto-canada) covers its broader
catalogue.

**Allowed use and data practices.** UBC attributes to Microsoft the statement that
prompts and responses are not used to train foundation models and says Copilot
inherits Microsoft 365 permissions, labels, retention, and audit. Data ceilings
conflict: UBC IT approved Copilot Chat for low to medium risk data in 2025, its 2026
page states no cap, and its teaching center limits student use of a separate consumer
Copilot surface to low-risk data. Concordia allows its highest class when signed in.
Microsoft's [enterprise documentation](https://learn.microsoft.com/en-us/copilot/microsoft-365/microsoft-365-copilot-privacy)
describes stored interaction records that administrators can search, so the service is
not ZDR or ZOA.

**Open questions.** Prices, adoption counts, retention settings, and how the bundled
tier is funded are not public.

#### University of Toronto, Canada

**Last verified:** 2026-12-10<br>
**Status:** Staged: Copilot Chat and Cogniti pilot active; AI Kitchen soft-launched;
Cohere-based platform announced but not launched<br>
**Form:** Catalogue of vetted tools plus a multi-year Cohere partnership

**Adoption and scope.** U of T's [AI Kitchen](https://ai.utoronto.ca/ai-kitchen/),
soft-launched and updated December 2026, lists Microsoft Copilot Chat for all members,
a model-comparison tool for faculty and staff, Cogniti in a request-gated teaching
pilot, and ChatGPT Edu and Claude as limited paid or negotiated seats. ChatGPT Edu
licenses run under an enterprise agreement but are
[bought individually](https://teaching.utoronto.ca/tool-guides/chatgpt-edu/). On July
16, 2026 U of T
[announced a multi-year partnership with Cohere](https://www.utoronto.ca/news/u-t-partnership-cohere-sets-stage-responsible-ai-adoption-scale),
a Toronto company, whose North platform is to orchestrate a forthcoming enterprise AI
platform still listed as coming soon.

**Governance and procurement.** The AI Kitchen implements an AI Task Force
recommendation and is co-sponsored by the CIO and the Vice-Provost, Digital Strategies.
The Cohere announcement gives no value, term, or seat count. A separate
[2026 RFP](https://www.merx.com/uoft/uoft-stgeorge-procurement/solicitations/Sovereign-High-Performance-Computing-HPC-And-Ai-Platform/0000323914)
for a sovereign, Canadian-operated HPC and AI platform is closed with no award found;
it is not established as the Cohere deal.

**Allowed use and data practices.** AI Kitchen tools are approved for level 3 data or
below, the comparison tool for level 2, and no tool for level 4. U of T says Copilot
Chat retains interactions 30 days and that Copilot, ChatGPT Edu, and Cogniti do not
train on its data. No source establishes ZDR, E2EE, or ZOA. Instructors using unvetted
tools must allow opt-outs and complete a privacy assessment.

**Open questions.** Cohere platform scope, hosting, and contract terms; Cogniti
eligibility, which pages describe inconsistently; and usage data remain unknown. See
the [University of Sydney record](#university-of-sydney-australia) for Cogniti.

### Europe

#### Conference of Italian University Rectors (CRUI), Italy

**Last verified:** 2026-12-10<br>
**Status:** Active procurement framework; successor arrangement reported delayed<br>
**Form:** National higher-education consortium agreement

**Adoption and scope.** CRUI negotiated a shared agreement through which member
universities and research institutions can purchase ChatGPT Edu, OpenAI Enterprise API
services, and training and support. Each participating institution retains its own
workspace and enters through the common framework. CRUI's
[contract page](https://ict.crui.it/contratti-e-convenzioni/openai-2) gives a term of
October 14, 2025 to October 13, 2028 and request windows in September and December
2026. Eligibility, price, and renewal vary by institution: the
[University of Milan](https://work.unimi.it/servizi/servizi_tec/134389.htm) sells
licenses to faculty and researchers from project funds without automatic renewal,
while [Politecnico di Torino](https://it.polito.it/supporto/guide/attivazione-del-servizio-chatgpt-edu)
offers them to staff, postdocs, and doctoral students at EUR 103.12 a year, renewed
automatically unless the holder opts out. Politecnico
[reported](https://www.polito.it/ateneo/comunicazione-e-ufficio-stampa/poliflash/politecnico-e-openai-a-confronto-sull-ia-per-la-ricerca-e-l)
more than 1,200 licenses in July 2026. Milan says new activations are delayed pending
a new CRUI-OpenAI agreement; no CRUI document on a successor was found.

**Cost and procurement.** The [accession template](https://www.unifg.it/sites/default/files/2025-10/08-allegato-n-04-CA24set2025-contratto-chatGPTedu.pdf)
describes a 36-month negotiated contract with an aggregate minimum of 20,000
subscriptions. Its rate card starts from a $25 list price with CRUI discounts of 52%
to 70% by volume tier, reviewed annually, without stating the billing period.
Institutional add-on orders must cover at least 10% of personnel and never fewer than
50 licenses. Public purchase records include a
[CNR decision](https://www.urp.cnr.it/system/files?file=2026-01%2FDecisione_n31_CRUI-Licenze-ChatGPT_signed.pdf)
buying 352 licenses for EUR 29,779.20 excluding VAT and University of Trento
[determinations](https://www.unitn.it/sites/default/files/2026-09/Determinazioni_DSDB_I_semestre_2026.pdf)
citing the framework. [Servicematica](https://servicematica.com/chatgpt-gratis-ai-ricercatori-laccesso-non-costa-nulla-il-conto-arriva-dopo)
reports, without a primary source, 78 institutions, about 40,000 licenses, and EUR 2.7
million in the first year.

**Rationale and governance.** The agreement centralizes negotiation, GDPR terms,
support, and volume discounts while leaving comparative technical and economic
assessment to each public institution. [Rivista.AI](https://www.rivista.ai/2026/09/18/la-scelta-prima-della-scelta-come-chatgpt-edu-e-entrato-nelle-universita-italiane)
reports CRUI's account that universities had already specified ChatGPT Edu before CRUI
aggregated demand, so the market check covered resellers of that product rather than
competing platforms, and that the contract has no mid-term review of alternatives.
CRUI is named in the first cohort of OpenAI's
[Education for Countries](https://openai.com/index/edu-for-countries/) program as
"Italy's Conference of University Rectors"; the announcement does not list Italy as a
country participant.

**Allowed use and data practices.** The accession document states GDPR compliance and
exclusion of institutional content from model training. Politecnico di Torino warns that
when a license ends, users lose access to workspace chats, files, projects, and Codex
content, that OpenAI offers no complete export, and that the configured data-residency
setting blocks self-service export. Work and Codex share a metered agentic quota with
five-hour and weekly windows. Retention, administrator access, and API endpoint
exceptions need contract-level review. The public material reviewed does not establish
ZDR or ZOA.

**Open questions.** Which institutions have joined, aggregate expenditure from a
primary source, the existence and terms of a successor agreement, and whether
consortium governance includes faculty, students, or unions remain to be established.
OpenAI's separate ChatGPT for Academic Researchers program is not part of this
framework.

#### University of Kent, United Kingdom

**Last verified:** 2026-12-10<br>
**Status:** Active<br>
**Form:** Institution-wide competitively procured single-vendor license

**Adoption and scope.** Kent [announced on March 4, 2026](https://www.kent.ac.uk/news/education/37711/kent-levels-the-digital-playing-field-with-campus-wide-chatgpt-edu-access)
ChatGPT Edu access for all current staff from March and all current and new students
from April. Student accounts activate after completion of the first four sections of
a university-developed AI literacy module.

**Rationale and pedagogy.** Kent names equitable access regardless of ability to pay,
digital skills and employability, accessibility, teaching and research support, staff
productivity, and operational efficiency. Its
[data-privacy guidance](https://student.kent.ac.uk/studies/using-generative-ai-in-your-studies/responsible-ai-use/data-privacy)
prefers university-licensed tools over free ones because of their contractual terms.
Course-level assessment rules remain subject-specific.

**Cost and procurement.** The UK government's
[contract award notice](https://www.find-tender.service.gov.uk/Notice/012152-2026)
records a competitive flexible procedure with six final tenders. OpenAI UK received a
contract valued at GBP 3,257,010 excluding VAT for an estimated February 20, 2026 to
April 30, 2028 term, with three optional one-year extensions through April 2031. The
[December 2025 tender notice](https://www.find-tender.service.gov.uk/Notice/085406-2025)
had estimated GBP 2,000,000 with 80% technical and 20% commercial weighting; no notice
explains the difference.

**Governance.** Kent created an AI Competency Centre and student and staff ambassador
network. It has published ten
[AI Principles](https://student.kent.ac.uk/studies/using-generative-ai-in-your-studies/ai-use-guidelines/our-ai-principles)
covering human judgement, AI literacy, assessment responsibility, data protection,
vendor assurance, and periodic review, and says an AI Policy Group is reviewing
university-wide policies. Membership and authority of the procurement and continuing
governance bodies are not published.

**Allowed use and data practices.** Kent says content is not used for OpenAI training
and is retained within the university, without stating a period. Its
[student FAQ](https://blogs.kent.ac.uk/student-news/2026/03/04/free-chatgpt-edu-access-coming-soon-for-all-students/)
says other students and staff cannot view a user's data except under standard IT-use
monitoring, legal, or safeguarding grounds, and relays OpenAI's encryption claims. The
data-privacy guidance says never to enter personal or sensitive data. This is not E2EE
or zero operator access, and the sources reviewed do not establish ZDR.

**Open questions.** The contract's division among licenses, implementation, support,
and optional capacity is not known. Usage and educational outcomes have not been
published.

#### University of Oxford, United Kingdom

**Last verified:** 2026-12-10<br>
**Status:** Active from academic year 2025/26<br>
**Form:** Institution-wide single-vendor license after a pilot, within a broader
OpenAI collaboration

**Adoption and scope.** Oxford became the first UK university to announce free
ChatGPT Edu access for all students and staff after a year-long pilot involving about
750 academics, researchers, postgraduate researchers, and professional staff. A
[March 2025 announcement](https://www.ox.ac.uk/news/2025-03-04-oxford-and-openai-launch-collaboration-advance-research-and-education)
had described a 500-user pilot within a five-year OpenAI collaboration that also
covers research grants and a Bodleian digitization pilot. Oxford also provides Copilot
Chat and Google Gemini and Gemini Notebook through university sign-in.

**Rationale.** The [university announcement](https://www.ox.ac.uk/news/2025-09-19-oxford-becomes-first-uk-university-offer-chatgpt-edu-all-staff-and-students)
names existing unmanaged use, equitable access, research acceleration, personalized
learning, and operational efficiency.

**Cost and procurement.** Oxford's
[GenAI FAQ](https://www.ox.ac.uk/students/life/it/genai-tools/genai-faqs-for-students),
updated September 2026, says accounts are free at point of use and funded from the
multi-year Investment in Digital fund, and that the Information and Digital Committee
chose the OpenAI offer as best value in Trinity term 2025. Contract value and term are
not disclosed. Microsoft 365 Copilot is a paid add-on at GBP 26 per user per month.

**Governance and pedagogy.** Oxford created a Digital Governance Unit and AI Governance
Group; the group reviews AI agents and features, with approved lists on authenticated
pages. A dedicated AI Competency Centre, staff and student ambassadors, expanded
training, and role-specific guidance accompany the rollout. Annual information security
and data protection training, mandatory for staff and students, includes a section on
AI.

**Allowed use and data practices.** The FAQ says workspace data is not used to train
models and cannot be seen by OpenAI, except that a restricted number of OpenAI staff
may review specific content to escalate a risk of physical harm. University IT
regulations on examining user data apply, so an investigation can require prompts and
outputs. Single sign-on attributes are shared with OpenAI, Google, and Microsoft even
for users who never activate a license. Retention, approved data classes, and contract
terms are not published. No public source reviewed establishes ZDR or ZOA.

**Open questions.** The pilot report, contract value and term, usage, instructor
control over default system instructions, and evaluation design are not public.

#### University of Manchester, United Kingdom

**Last verified:** 2026-12-10<br>
**Status:** Staff licenses issued April to July 2026; students on Copilot Chat, with
Microsoft 365 Copilot licenses planned from September 2027<br>
**Form:** Institution-wide Microsoft partnership, staged

**Adoption and scope.** Manchester
[announced on January 19, 2026](https://www.manchester.ac.uk/about/news/world-first-ai-partnership-between-the-university-of-manchester-and-microsoft-announced/)
Microsoft 365 Copilot access and training for about 65,000 staff and students,
"to be completed by summer 2026." Staff licenses rolled out in waves through July. A
[November 9 student notice](https://studentnews.manchester.ac.uk/2026/11/09/your-microsoft-365-copilot-access-update/)
says students have Copilot Chat now, a small group is testing the full product, and
wider student licensing is planned from September 2027, superseding the January
timeline.

**Rationale and governance.** Manchester cites equitable access, employability,
research, and staff time, and a 2024-25 staff pilot. It says the rollout was developed
with the Students' Union, trade unions, and staff networks, and created a Copilot
coordination group, a student advisory group, and an AI in teaching and learning
policy. No contract notice, price, or term was found.

**Allowed use and data practices.** The student notice says university accounts keep
information within Manchester's environment under Microsoft's organizational data
protections and that assessment briefs state whether AI is allowed. Microsoft's
documentation describes stored, administrator-searchable interaction records, so the
service is not ZDR or ZOA.

#### University of Leicester, United Kingdom

**Last verified:** 2026-12-10<br>
**Status:** Microsoft 365 Copilot for all staff and students; students from September
2026<br>
**Form:** Institution-wide Microsoft 365 Copilot

**Adoption and scope.** Leicester announced in June 2026 Microsoft 365 Copilot for all
students and staff and
[reported in October](https://le.ac.uk/news/2026/october/microsoft-copilot-university-leicester-students-training-ai)
that every student received access in September. Headcounts appear only in trade press
published with Microsoft's support.

**Cost, governance, and dispute.** Council minutes of May 6, 2026, read only through a
search excerpt, record Finance and Infrastructure Committee approval of the investment
and members' requests for assurance on procurement compliance, evidence of student
value, union and students' union engagement, and policy on when AI may be used. The
only Microsoft award found is a
[2026 direct award for support services](https://www.find-tender.service.gov.uk/Notice/071361-2026)
of GBP 1,109,585, which does not name Copilot licenses. A
[freedom-of-information request](https://www.whatdotheyknow.com/request/uol_x_microsoft)
for the contract and cost, due November 3, 2026, showed no response.

**Allowed use and data practices.** Leicester describes a secure enterprise environment
but publishes no retention, training, or access terms. Data handling is therefore not
established.

#### Estonia AI Leap and University of Tartu, Estonia

**Last verified:** 2026-12-10<br>
**Status:** National schools program in its second year; successor procurement closing
December 22, 2026; university agreement expired December 5, 2026 unless renewed<br>
**Form:** Government-initiated foundation program for secondary schools, separate from
university-level licenses

**Adoption and scope.** [AI Leap](https://tihupe.ee/en/read-the-ai-leap-first-year-report/),
initiated in 2025 by Estonia's president and Ministry of Education and Research and run
by the AI Leap Foundation, reached 154 of 156 upper-secondary schools in 2025/26, about
5,000 teachers and 20,000 students, using ChatGPT or Gemini for teachers and a
tutor-style student app built on ChatGPT. It expands in 2026/27. This is secondary
education. Higher education is separate: the
[University of Tartu](https://wiki.ut.ee/spaces/IT/pages/351997219/ChatGPT+Education) held a one-year ChatGPT Education
agreement from December 5, 2025 to December 5, 2026, mainly for employees; renewal was
not confirmed. Estonia is in the first cohort of OpenAI's
[Education for Countries](https://openai.com/index/edu-for-countries/).

**Cost and procurement.** The foundation's
[successor tender](https://tihupe.ee/en/procurement/) caps spending at EUR 2 million excluding VAT for
March 2027 to August 2028, covering at least 20,000 student and 10,000 teacher
accounts; bids close December 22, 2026. The OpenAI cooperation agreement expires in
February 2027.

**Allowed use and data practices.** The tender FAQ says conversations are not used for
training or commercial purposes, are not visible to school staff, can be deleted by
users, and are stored in the EU, with research use only under consent and ethics
approval. No retention period or ZDR term is stated.

**Evaluation.** The foundation says first-year usage data do not show that the student
app improved learning outcomes, reports a mean student satisfaction of 3.07 of 5, and
notes a University of Tartu study with Stanford and OpenAI whose findings are expected
by the end of 2026. Sources disagree on reach and study size.

### Asia

#### National University of Singapore, Singapore

**Last verified:** 2026-12-10<br>
**Status:** Active from August 31, 2026<br>
**Form:** Commercial campus-wide baseline plus institution-built tools

**Adoption and scope.** NUS provides baseline ChatGPT Edu access to all students,
faculty, and staff. Advanced capabilities are initially being piloted in selected
courses. A School of Computing collaboration with OpenAI from March 2026 preceded the
university-wide agreement; independent outlets report Codex access for all users,
which the NUS announcement does not state. The agreement complements AI-Know, which NUS
IT built on a retrieval-augmented architecture and which
[integrates OpenAI, Google, and Anthropic models](https://news.nus.edu.sg/nus-it-wins-digital-achievers-team-award-at-tech-leader-awards-2025-for-groundbreaking-ai-know-project).
It also complements seven educational tools in development, reported by
[The Straits Times](https://www.straitstimes.com/singapore/parenting-education/nus-makes-ai-courses-compulsory-gives-all-students-and-staff-free-chatgpt-edu-access),
and the library's AI Sense Maker, which uses an OpenAI model over about 150,000
digitized research papers and special collections. Copilot availability is reported
only by secondary sources.

**Rationale.** The [NUS announcement](https://news.nus.edu.sg/nus-powers-education-research-and-administration-to-new-heights-with-ai-through-a-strategic-collaboration-with-openai/)
names human capability, critical judgment, research, innovation, operational
efficiency, secure scaling, and workforce preparation. Secondary reports attribute to
NUS an intent not to rely on one provider; the announcement itself does not say so.

**Cost and procurement.** The amount, term, license count, and procurement method are
not disclosed. Reporting describes access as free to users.

**Governance and pedagogy.** From the 2026 cohort, undergraduates must complete
`THE1008 Applied Generative AI: From Prompting to Evaluation`, in their first semester
according to an NUS student page seen only in search results. The Straits Times
reports at least two compulsory AI-related courses per undergraduate. NUS teaching
centers support faculty, and instructors can adapt institution-provided course tools.

**Allowed use and data practices.** NUS says content in its ChatGPT Edu workspace is not
used for OpenAI model training. Retention, administrative access, data classification,
and processing region are not disclosed. No public source reviewed establishes ZDR or
ZOA. AI-Know's use of retrieval is not institutional model training.

**Open questions.** The agreement's price, duration, model and credit limits,
governance membership, assessment rules, the names of the in-development tools, and
outcome measures remain unknown. OpenAI's survey of 514 Singapore students is vendor
material, not an NUS evaluation.

#### Nagoya Institute of Technology, Japan

**Last verified:** 2026-12-10<br>
**Status:** Faculty/staff phase active since January 2026; student expansion under
consideration<br>
**Form:** Staged single-vendor adoption

**Adoption and scope.** NITech introduced ChatGPT Edu for all full-time faculty and
staff in its first phase. The [Chunichi Shimbun](https://www.chunichi.co.jp/article/1190429)
reported accounts for about 500 faculty and staff from January 6, 2026. NITech says it
will consider access for master's students entering in April 2027; Chunichi describes
this as planned. The separate AICROSS research forum, set up in December 2025, applies
AI to research and is not part of the ChatGPT Edu service.

**Rationale and governance.** A presidential project team established in May 2025
reviewed educational, research, and administrative use and delivered a final report in
December. The [institutional announcement](https://www.nitech.ac.jp/eng/news/2026/13881.html)
describes a human-centered principle under which people retain final decision-making
and responsibility. Faculty and staff receive the system first so they can develop
practice and deliberate before student expansion.

**Cost and procurement.** NITech's
[FY2025 discretionary-contract disclosure](https://www.nitech.ac.jp/intro/mt_files/04_2025_voluntary_info_20260507.pdf)
lists a contract dated December 15, 2025 with OpenAI OpCo, LLC for "ChatGPT Services
(Pooled Credits and ChatGPT EDU 520 End Use)" from January 5, 2026 to January 4, 2027,
at JPY 14,655,888. It was awarded without competition on the stated ground that only
that supplier could meet the contract's purpose.

**Allowed use and data practices.** ChatGPT Edu is presented as the common managed
environment, accompanied by faculty and staff development. NITech's
[student guidance](https://www.nitech.ac.jp/edu/ai.html) predates the service and
warns against entering confidential or personal information into ChatGPT. Specific retention,
training-use terms, data classifications, and course-level controls are not reported.
No public source reviewed establishes ZDR or ZOA.

**Open questions.** Recheck the 2027 student decision, renewal after January 2027,
the project-team report, privacy guidance, and participation data.

#### University of Hong Kong, Hong Kong

**Last verified:** 2026-12-10<br>
**Status:** Active; HKU GenAI App since July 1, 2026; staff free monthly credits from
December 1, 2026<br>
**Form:** Institution-wide quota-based multi-model application and API

**Adoption and scope.** HKU's Information Technology Services
[launched the HKU GenAI App](https://its.hku.hk/news/introducing-hku-genai-app-the-new-home-for-hku-chatgpt-and-dall%C2%B7e/)
on July 1, 2026 for staff and students, replacing earlier ChatGPT and image services.
A developer portal gives API access, for students since March 2026. Models are served
through Microsoft Foundry, Google's enterprise agent platform, and Amazon Bedrock,
according to the [service page](https://its.hku.hk/services/ai-as-a-service/hku-genai/).

**Cost and procurement.** Each user draws on a monthly AI Credits allocation shared
between the app and API, with paid top-ups and departmental accounts. Staff received a
free monthly allocation from
[December 1, 2026](https://its.hku.hk/news/new-ai-models-and-hku-genai-staff-top-up-pack-now-available/)
of an undisclosed amount. No tender or contract for the current service was found.

**Governance and pedagogy.** The Senate endorsed a teaching and learning policy on
generative AI in 2023; instructors decide course use and must state what is
acceptable, and misuse is referred to discipline. Research guidelines adopted in 2025
were read only as quoted by a third party.

**Allowed use and data practices.** In browser-save mode chats stay on the device; in
[database mode](https://its.hku.hk/kb/what-data-of-mine-is-shared-with-its/) they are
stored where authorized ITS staff can access them, and timestamps and token counts are
logged in either mode. HKU requires consent and masking for personal data and warns
against personal data in web-search prompts. It links provider retention pages but
does not itself claim ZDR. No source establishes ZOA.

#### Keio University, Japan

**Last verified:** 2026-12-10<br>
**Status:** Gemini tools active; OpenAI and Notion memoranda signed<br>
**Form:** Bundled Google tools plus non-licensing partnership memoranda

**Adoption and scope.** Keio upgraded its Google Workspace contract to Education Plus
[from May 12, 2025](https://www.itc.keio.ac.jp/en/news_20250502_gwfe_lic_change.html)
for faculty, staff, and students, and provides Gemini and Gemini Notebook under it. On
December 9, 2025 Keio and OpenAI
[signed a memorandum](https://www.keio.ac.jp/en/news/20251211-171227/) on education,
research, and governance; OpenAI's representative called it shared principles rather
than a formal agreement, and no ChatGPT license was found. A
[February 2026 memorandum with Notion](https://www.keio.ac.jp/en/news/20260227-172922/)
introduced Notion AI tools for all faculty and staff. Keio's
[AI-native university initiative](https://www.keio.ac.jp/en/ai_campus/) sets a
three-year goal and seeks partnerships with AI companies. The research-queue framing
of an OpenAI partnership following Gemini describes announcement order, not a
replacement.

**Allowed use and data practices.** Keio's
[Gemini guide](https://sites.google.com/keio.jp/gemininotebooklm/english) says inputs
under the university license are not used for training, a Keio statement without a
stated retention period. Course syllabi state whether AI may be used. Costs, usage,
and governance membership are not published. No source establishes ZDR or ZOA.

### Oceania

#### University of Sydney, Australia

**Last verified:** 2026-12-10<br>
**Status:** Cogniti active at Sydney, external adoption mixed; ChatGPT Edu for all
students and staff announced September 2026<br>
**Form:** Institution-built educator-authored agent platform, also sold to other
institutions

**Adoption and scope.** Cogniti lets educators build course-specific agents using
their own instructions and materials for feedback, simulation, tutoring, and guided
practice. Sydney's
[June 2026 account](https://www.sydney.edu.au/news-opinion/news/2026/06/15/ai-education-platform-cogniti-goes-global-on-microsoft-marketplace.html)
says hundreds of its educators use it and that Leiden University has deployed it in
four faculties for about 2,000 students. The figures of more than 800 Sydney
educators and about 100 institutions testing or using it come from a
[June 2025 release](https://www.sydney.edu.au/news-opinion/news/2025/06/03/cogniti-an-ai-stunt-double-for-teachers-wins-afr-ai-award.html).
Elsewhere, Newcastle
[reports](https://www.newcastle.edu.au/events/ldti/2026-Cogniti-Showcase) a staff
rollout from April 2026, Melbourne
[piloted it](https://www.unimelb.edu.au/tli/lda/genai-hub/piloting-cogniti) in
semester 2, 2026, and the University of Iowa
[decided in November 2026](https://teach.its.uiowa.edu/news/2026/11/cogniti-pilot-results)
not to adopt it after a 22-instructor pilot in which most students used an agent once
or not at all.

**Rationale and pedagogy.** Sydney says each educator aligns an agent with their
teaching method and course materials. Published examples include Socratic tutoring,
feedback, clinical role-play, language practice, and agents explicitly instructed not
to complete assignments.

**Cost and procurement.** Institutional development and operating costs are not
disclosed. [Microsoft](https://news.microsoft.com/source/asia/2026/06/16/usyd-takes-cogniti-global)
dates the Microsoft Marketplace launch to January 2026. Cogniti's
[institutional page](https://cogniti.ai/docs/how-can-i-start-using-cogniti-at-my-institution/)
describes a tiered SaaS license fee and, for Marketplace deployments, a management fee
plus Azure consumption billed by Microsoft, without amounts. Self-hosting is by
invitation under a license; no public source repository was found.

**Allowed use and data practices.** Cogniti runs on Microsoft Azure, with SaaS hosting
in Australia and Marketplace deployments in the customer's chosen Azure region. Its
[transparency statement](https://cogniti.ai/ai-transparency-statement/) lists
Azure-hosted OpenAI, Anthropic, and Mistral models; the
[privacy policy](https://cogniti.ai/privacy-policy) adds Google and Amazon models only
with an institution's written agreement and says some inference occurs in other
regions. The
[Marketplace subscription agreement](https://cogniti.ai/subscription-agreement-azure-marketplace)
bars training or fine-tuning on customer content but permits product improvement using
de-identified content and usage data, and deletes Marketplace content when the managed
application is deleted. Sydney's
[student guidance](https://www.sydney.edu.au/students/exams-assessments/responsible-ai-use/cogniti.html)
says agent creators and administrators can view a de-identified conversation list and
open individual conversations when required. No retention period is stated, and ZDR or
ZOA is not claimed.

**ChatGPT Edu and labor dispute.** Sydney
[announced on September 14, 2026](https://www.sydney.edu.au/news-opinion/news/2026/09/14/students-staff-to-receive-free-chatgpt-edu-access.html)
free ChatGPT Edu access for all students and staff in a staged rollout. After first
calling the price confidential, it disclosed a two-year contract of US$9.6 million
(A$13,965,634) in
[answers to a NSW parliamentary committee](https://files.parliament.nsw.gov.au/fileapi/ParlFiles/GetArtifact/20261125%20USYD%20Questions%20on%20Notice%20Responses.pdf?serverRelativeUrl=%2Flcdocs%2Fother%2F24802%2F20261125+USYD+Questions+on+Notice+Responses.pdf),
and says university data will not train the model. The NTEU, which says it was not
consulted on the procurement, held strikes on September 2 and October 22 with AI
protections among its demands; the university's position is that AI is governed by
policy without a union veto. Student press reports concessions on human review of
employment matters, but no signed clause was found.

**Evaluation.** Sydney publishes implementation cases and has integrated Cogniti into
its broader assessment-redesign work. The evidence includes reported cases and small
studies rather than institution-wide causal evaluation; Iowa's pilot is the first
negative external adoption decision found.

**Open questions.** Retention periods, student consent, the sub-processor list,
current Sydney usage, and governance of the commercialized platform need further
documentation.

### Africa

#### University of Cape Town, South Africa

**Last verified:** 2026-12-10<br>
**Status:** Governance framework active; selective tools and pilots<br>
**Form:** Governance-first adoption with bundled and LMS tools

**Adoption and scope.** UCT recommends Microsoft Copilot Chat, available to staff and
students through its existing Microsoft license, and is testing or using tools such as
D2L Lumi Tutor and Lumi Feedback, explored through community-of-practice sessions in
2026, and targeted teaching pilots. An ICTS staff case study mentions NotebookLM and
Gemini through UCT logins; no institutional terms were found. It has not announced a universal
premium standalone-chatbot contract.

**Rationale and governance.** UCT's [AI in Education Framework](https://cilt.uct.ac.za/artificial-intelligence)
centers critical AI literacy, assessment integrity, and pedagogical innovation. It was
developed through the Online Education Subcommittee with faculty, support-unit, and
student consultation and endorsed by the Senate Teaching and Learning Committee in
June 2025. An institution-wide community of practice continues the work.

**Cost and procurement.** Copilot Chat is described as included at no additional cost
in UCT's Microsoft license. Microsoft
[announced fair-use limits](https://learn.microsoft.com/en-us/partner-center/announcements/2026-november)
on some Copilot Chat features for users without a paid Microsoft 365 Copilot license
from November 2026, without publishing the limits; no UCT response was found. The
underlying allocation within that broader contract and
costs of other tools and pilots are not disclosed.

**Allowed use and data practices.** UCT's [Copilot service page](https://icts.uct.ac.za/copilot-chat)
says prompts are covered by Microsoft's Enterprise Data Protection and not used for
model training when users authenticate with university accounts. UCT continues to
warn against entering sensitive information, routes incidents involving sensitive data
through its security incident process, and notes that Copilot inherits existing file
permissions, so overshared files remain exposed. Paid Microsoft 365 Copilot is still
in testing, and guidance on agents is still being finalized. The service is available under UCT's Microsoft license. The
retention period, operator access, ZDR status, and ZOA status are not disclosed.

**Pedagogy and evaluation.** UCT's framework calls AI detection tools unreliable and
says their use is not supported; the Turnitin AI score was
[discontinued from October 1, 2025](https://www.news.uct.ac.za/article/-2025-07-24-uct-scraps-flawed-ai-detectors). Its
framework assigns responsibility for assessment redesign and acknowledges the labor
that redesign requires.

**Open questions.** Track any premium procurement, implementation of the framework,
multilingual evaluation, labor allocation, and results from teaching grants and pilots.

#### University of Johannesburg, South Africa

**Last verified:** 2026-12-10<br>
**Status:** Active targeted service<br>
**Form:** University-commissioned student-services assistant built by a vendor on AWS;
LLM layer added in 2026

**Adoption and scope.** UJ's MoUJi assistant began as a conventional chatbot in 2019
and was expanded with LLM capabilities in 2026. It serves prospective and current
students in English, Afrikaans, isiZulu, and Sesotho for admissions, registration,
financial aid, and related support, through the website, Facebook Messenger, and
WhatsApp. A
[2025 post by UJ staff on the AWS blog](https://aws.amazon.com/blogs/publicsector/how-the-university-of-johannesburg-uses-ai-chatbots-to-increase-student-engagement-and-reduce-costs)
says AWS partner CX/SIM built the earlier Amazon Lex version after a late-2019
selection and names Amazon Bedrock as the intended LLM route.

**Rationale.** The [university announcement](https://news.uj.ac.za/news/uj-enhances-mouji-chatbot-with-multilingual-ai-to-transform-student-support/)
emphasizes multilingual access, immediate responses, and shifting staff effort from
routine questions to complex cases. It publishes no figures. The 2025 post reports that
peak temporary call-center agents fell from 120 to 60 and claims savings of over
R500,000; these are self-reported and describe the earlier version.

**Cost and procurement.** Contract value, term, and renewal are not disclosed. No
MoUJi tender was found among UJ's advertised tenders.

**Allowed use and data practices.** Personal student information is protected through
one-time password verification, and answers involving institutional data are drawn from
authoritative university systems. The 2025 post says MoUJi can view and update personal
information and that processing occurs within AWS, region unstated. The 2026 model
provider, retention, training use, and human access are not disclosed. ZDR and ZOA
status are unknown.

**Open questions.** The 2026 LLM stack, language-quality evaluation, accessibility,
error and appeal handling, cost, and effects on call-center employment are not
disclosed. Sources differ on whether service began in 2019 or 2020.

#### University of KwaZulu-Natal, South Africa

**Last verified:** 2026-12-10<br>
**Status:** Senate-approved academic AI guidelines in force since January 1, 2025; no
institutional AI tool license found<br>
**Form:** Governance-first policy with mandatory disclosure and curriculum integration

**Governance and pedagogy.** UKZN's Senate approved
[principles and guidelines on generative AI in academic work](https://ukzn.ac.za/wp-content/uploads/2025/01/UKZN-AI-Academic-Guidelines-SE-01-0312-24.pdf)
in December 2024, effective January 1, 2025, with review due in 2027. They encourage
use by default, let module coordinators restrict or ban it with a stated rationale,
require every school to integrate AI literacy into its curriculum, and require a
declaration of AI use on all student work. Oversight sits with two deputy
vice-chancellors, and an AI Thought Leadership Forum with one representative per school
is to recommend revisions; no public record of the forum or of the promised list of
secure tools was found.

**Access and procurement.** The guidelines say UKZN should seek reasonable access for
all students and staff through institutional licenses, labs, or subsidies. UKZN authors
wrote in a [December 2025 article](https://www.frontiersin.org/journals/political-science/articles/10.3389/fpos.2025.1666661/full)
that the university is prioritizing an institutional license with an unnamed provider.
No signed license was found.

**Allowed use and data practices.** The guidelines require a "secure" tool for
sensitive personal information, and define secure as fully offline. A cloud license
would not meet that definition as written, a conflict with the planned license. A
guideline author, quoted by
[Daily Maverick](https://www.dailymaverick.co.za/article/2026-11-18-sa-varsities-write-the-ai-rules-the-education-dep),
warned that leaving universities to manage AI alone could widen inequality between
better- and worse-resourced institutions.

### Latin America

#### Universidad del Valle de Guatemala, Guatemala

**Last verified:** 2026-12-10<br>
**Status:** Institution-wide access in 2026<br>
**Form:** Commercial campus-wide tools following a pilot

**Adoption and scope.** UVG announced unlimited ChatGPT Edu and Canva for Campus for
students, faculty, researchers, and staff beginning in 2026, following a 2025 pilot and
progressive faculty expansion. Its
[60th-anniversary announcement](https://noticias.uvg.edu.gt/60-anos-universidad-del-valle-de-guatemala)
in January 2026 describes the access as in place. The
[AI tools page](https://ia.uvg.edu.gt/herramientas-ia-uvg), updated October 2026,
lists ChatGPT through the institutional workspace for the whole community, Canva for
faculty and students, NotebookLM for specific units, and other media tools without
stating their scope. It does not name the ChatGPT Edu tier.

**Rationale.** The [university announcement](https://noticias.uvg.edu.gt/uvg-chatgpt-edu-canva-campus-2026/)
names equitable access, digital competence, critical thinking, creativity, teaching,
research, and administrative work.

**Cost and procurement.** Not publicly disclosed in the source reviewed.

**Governance and pedagogy.** UVG established six work groups covering student
experience, employee experience, teaching integration, academic experience, research,
and ethics and governance. Faculty development and ongoing technical and pedagogical
support accompany the rollout. UVG issued AI guides for students, faculty, and staff
during 2025 and runs a Department of Artificial Intelligence as contact point.

**Allowed use and data practices.** The announcement describes a secure institutional integration
but does not state retention, training use, administrator access, data classes, or
processing region. UVG's [staff guidance](https://ia.uvg.edu.gt/guia-ia) requires
university-approved tools for institutional information and bars entering sensitive
information into unapproved platforms; approval criteria are not published. The
contractual basis and ZDR or ZOA status are not disclosed.

**Open questions.** Confirm contract terms, price, privacy documentation,
governance membership, course-level control, and evaluation plans.

## Collective action and accountability infrastructure

This section tracks reusable resources for contesting, reshaping, pausing, or ending
institutional technology adoption. Each record identifies the publisher and intended
constituency; its diagnosis and theory of change; target actors and decision points;
sources of leverage; tactics and escalation paths; records or other evidence produced;
whether demands create consultation or enforceable authority; maintenance status; and
documented outcomes. Advocacy resources are not treated as neutral assessments. Their
political commitments are part of the record rather than a reason to omit them.

Outcomes are coded separately as proposed, mobilized, disclosed, resolved, negotiated,
suspended, terminated, divested, enacted, or enforced. A campaign can win information
or an advisory seat without changing the underlying decision. Contractual language can
be binding but weak, while disruptive action can exercise power without creating a
durable right.

### AAUP Toolkit for Activism on AI

**Last verified:** 2026-12-10<br>
**Status:** Active national toolkit; includes a live bargaining tracker; revised zine,
accessibility guide, and survey report added October to December 2026<br>
**Publisher:** American Association of University Professors, ad hoc Committee on
Artificial Intelligence and Academic Professions, succeeded by the Committee on
Technology and Higher Education<br>
**Constituency:** Higher-education workers, unions, AAUP chapters, students, and
campus or state coalitions

**Position in the AAUP resource system.** The AAUP says its
[Toolkit for Activism on AI](https://www.aaup.org/issues-higher-education/teaching-and-research/artificial-intelligence/toolkit-activism-ai)
was developed to oppose top-down technology adoption and build shared governance and
public oversight from departments and chapters through state policy. It is the campaign
layer of a larger [AAUP AI resource collection](https://www.aaup.org/issues-higher-education/teaching-and-research/artificial-intelligence)
that also includes policy statements, model resolutions and memoranda, syllabus
language, surveillance interventions, and refusal arguments. The toolkit's
[September 9, 2026 launch slides](https://www.aaup.org/sites/default/files/2026-09/Webinar-Slides-Intro-Toolkit.pdf)
name institution-level faculty and student-worker collectives and state or regional
blocs as organizing forms. Their intended outputs include surveys, workshops, vendor
information demands, testimony, petitions, media work, public actions, and bargaining
or resolution language. Fall 2026
[webinars](https://www.aaup.org/issues-higher-education/teaching-and-research/artificial-intelligence/webinars-ai-issues-higher)
walked chapters through the toolkit, including a
[public-records session](https://www.aaup.org/sites/default/files/2026-10/FOIA_AI_toolkit_webinar_slides_0.pdf).
Delegates at the June 2026 Biennial Meeting
[adopted a Council package](https://www.aaup.org/sites/default/files/2026-07/Bulletin_2026_BM_Report.pdf)
that includes a resolution titled "Taking Control of AI and Technology," referred to
the AAUP Council; Council action was not verified.

**Political diagnosis.** The introductory zine,
[*Resisting Technologies of Capture*](https://www.aaup.org/sites/default/files/2026-10/Zine-2.pdf)
(October 2026 revision, which corrects one campus name in the
[August edition](https://www.aaup.org/sites/default/files/2026-08/Zine--Resisisting_Technologies_of_Capture.pdf)),
situates AI adoption within higher-education austerity rather than presenting it as an
isolated technical transition. It groups harms as displacement of workers, destruction
or degradation of the educational service, and dehumanization of social relations. Its
object is not only model error: it is a transfer of authority, money, intellectual work,
and institutional capacity from workers and publics to firms. The zine rejects training
as a sufficient remedy for work intensification, surveillance, deskilling, job loss, or
corporate control. It treats adoption as politically contingent because higher education
supplies public money, labor, legitimacy, research, and future workers to the industry.
This is an explicit labor analysis and organizing narrative, not an independent impact
evaluation.

**Theory of change.** The toolkit's principal political subject is organized labor,
including workers acting outside a recognized union. Its theory combines situated
knowledge with collective capacity: workers map who decides, acquire records, convert
individual harms into shared demands, intervene before requirements harden into a
contract, negotiate durable rights, monitor implementation, and impose costs when
participation fails. Students and communities appear as affected people, coalition
partners, and sources of evidence, but the guides rarely specify independent student or
community decision rights. Formal unions hold the strongest tools because information
rights, bargaining, grievances, arbitration, and strike capacity can make participation
consequential.

**Procurement as a contested cycle.** The 2026
[*On the Field* playbook](https://www.aaup.org/sites/default/files/2026-09/On-the-Field-Strategies-for-Workers-2026.pdf)
divides procurement into problem definition, requests for information or proposals,
technology sourcing, solution design, vendor negotiation, and contract monitoring. It
treats pilots, add-ons, function changes, incidents, renewals, and nonrenewals as recurring
decision points rather than regarding contract signature as the end of governance. Its
thirteen plays begin with power mapping, contract review, and workplace education;
intervene through alternative problem definitions, worker-authored requirements, public
advocacy, and vendor evaluation; and continue through monitoring, remedies, pauses,
strikes, work stoppages, and removal. Documentation has a political purpose: recording
what administrators and vendors knew can support later bargaining, public pressure,
litigation, or attribution of harm.

The playbook therefore contains an escalation repertoire rather than one prescribed
sequence: one-on-one organizing and a technology committee; power and contract mapping;
surveys and technical investigation; alternative problem definitions; demands for
notice, records, and participation in requirements or scoring; bargaining and public
advocacy; monitoring, grievances, shadow reports, and litigation; then moratoria,
nonrenewal, work stoppage, or removal. Political education continues throughout. It is
preparation for collective action, not a substitute for authority.

**Evidence pipeline.** The
[public-records guide](https://www.aaup.org/sites/default/files/2026-09/AAUP-AFT-AI-Tech-FOIA-Guide.pdf)
targets executed contracts and amendments, sole-source justifications, solicitations,
vendor scoring, correspondence, privacy and security addenda, incident records,
invoices, ledgers, and budgets. It distinguishes federal FOIA from state public-records
law, identifies likely custodians, and anticipates deliberative-process and trade-secret
claims. Public institutions are generally more reachable through state law; private
institutions and contractor-held records present a structural gap.

The
[AI/Tech Audit Guide](https://www.aaup.org/sites/default/files/2026-09/AAUP-AFT-Higher-Ed-AI-Tech-Audit-Guide.pdf)
turns those records into a sociotechnical and political-economic audit. It calls for
triangulation among contracts, vendor claims, terms, interviews or surveys, and hands-on
testing. Its worksheets cover actual use and nontechnical alternatives; data ownership,
access, storage, and secondary use; intellectual property and liability; technical
methods; accessibility and disparate effects; reliability and surveillance; effects on
teaching, research, service, job categories, workload, and precarity; institutional cost;
corporate ownership and shareholder value; and compute, water, and energy. The intended
output is an argument and recommendations for institutional change, not a neutral score.
The guides thus specify a pipeline from records to audit to organizing and bargaining,
but do not document a completed case in which that whole pipeline produced a victory.

**Authority and enforceability.** The
[AI/Edtech Bargaining Tracker](https://docs.google.com/spreadsheets/d/1-tqZYazG58Yx_5NW5aeUIhX3ZCH8QE0tyKSXgyatp5s/edit?usp=sharing)
mixes executed agreements, memoranda, side letters, proposals, developing demands, and
general technology clauses. It shows why "faculty participation" is too coarse a field:

| Authority level | Examples in the tracker | Material limit |
|---|---|---|
| Notice or discussion | Brown requires notice and discussion of AI policies affecting working conditions; Miami requires labor-management discussion | Workers can raise concerns without controlling adoption; Miami makes the meeting duty grievable, not the resulting guideline mandatory |
| Recurring advisory body | CUNY creates a parity labor-management committee that meets at least twice per semester | Its recommendations are advisory |
| Resourced prior review | Heartland's faculty-majority instructional-AI committee receives notice and can request contracts and data protocols before implementation | It can recommend a temporary pause, not exercise a veto |
| Effects bargaining | Yale's general technology language supplies notice, demonstration, and bargaining over effects | Management retains the implementation decision |
| Substantive right or prohibition | Michigan LEO-GLAM protects employee discretion and requires consent for synthetic voice or likeness; other entries restrict surveillance, training uses, displacement, or mandatory use | Scope, management-rights clauses, expiration, grievance coverage, and actual enforcement still determine strength |

This gradient separates invitation, consultation, procedurally supported participation,
enforceable co-governance, and independent collective power. "Human review" is likewise
weak unless the agreement defines who reviews, access to evidence, override authority,
documentation, liability, appeal, and remedy. No tracker entry reviewed establishes a
general worker veto over institutional AI procurement.

The tracker is useful for discovery but not an authoritative outcomes database. It
contains won, ratifying, negotiating, and developing statuses; entries without executed
language; at least one blank institution field; AI-specific terms alongside older
educational-technology clauses; and inconsistent source quality. It does not state a
verification method, update date, inclusion rule, archive, or implementation check.
"Won" does not by itself establish ratification, current effect, compliance, grievance
history, or worker outcomes. Each clause requires review in its complete agreement.

**Beyond the employer-purchaser.** The remaining guides treat a university as more than
a buyer: it is also an employer, investor, research institution, infrastructure consumer,
workforce pipeline, and site of state surveillance.

- The
  [state-policy guide](https://www.aaup.org/sites/default/files/2026-09/Tracking-State-Policy-Around-Technology-AI-Education-and-Labor.pdf)
  seeks rights to bargain, opt out, receive monitoring notice, challenge algorithmic
  decisions, protect worker-created material, and limit job loss, work intensification,
  and data-center harms. State law could establish rights before any one procurement,
  but the guide supplies research routes and organizing structures rather than model
  legislation or enforcement language.
- The
  [AI/Tech Divestment Guide](https://www.aaup.org/sites/default/files/2026-09/AI-Tech-Divestment-Guide.pdf)
  addresses workers as pension participants and traces leverage through public funds,
  TIAA and Nuveen, endowments, banks, utilities, private equity, private credit, and
  data-center finance. It links campus labor to communities facing energy, water,
  pollution, and utility burdens. Its fiduciary argument that harmful AI investments
  create portfolio risk can open access to trustees, but also makes justice claims partly
  contingent on financial materiality.
- The
  [*Purge Palantir* guide](https://www.aaup.org/sites/default/files/2026-09/Purge-Palantir-AAUP-Pushback-Guide.pdf)
  links Palantir's immigration-enforcement and surveillance business to campus and state
  contracts, research ties, recruitment, pensions, and endowments. It proposes records
  requests, recruitment disruption, research refusal, and divestment. These tactics use
  the university's labor supply, legitimacy, knowledge production, and capital as
  leverage rather than focusing only on product performance.
- [*No Tech About Us, Without Us*](https://www.aaup.org/sites/default/files/2026-11/No_Tech_About_Us_Without_Us.pdf)
  (November 2026), by Emma May with the Committee on Technology and Higher Education,
  addresses privacy, surveillance, and consent in AI-enabled accessibility and
  classroom tools and urges organizing so that disabled students, staff, and faculty
  shape campus technology decisions. It adds disability justice to the coalition the
  earlier guides name.

Together these guides open institutional, state, capital, infrastructure, surveillance,
research, and recruitment fronts. They do not provide a method for choosing among them,
governing coalitions, resolving conflicts between pension-return, labor, environmental,
and immigrant-justice priorities, or protecting contingent workers and students who bear
retaliation risk. Directly affected communities are named as coalition partners, but the
guides do not consistently assign them campaign leadership or decision rights.

**Evidence and open questions.** The toolkit is primary evidence of AAUP's analysis,
demands, and proposed tactics. Its examples demonstrate possibility, not general
effectiveness. Reported petitions, meetings, resolutions, pauses, press conferences, and
legislator requests must not be collapsed into contract cancellation, divestment, enacted
law, or prevented construction. No guide supplies comparative evidence about failed
campaigns, cost, retaliation, durability, or which tactics changed a decision.
AAUP's [*State of AI in Higher Education*](https://www.aaup.org/reports-publications/aaup-policies-reports/topical-reports/state-ai-higher-education)
(December 2, 2026) reports more than 200 qualitative responses from about 2,000
members surveyed, which it says are not generalizable. It calls for binding AI
governance standards and termination of contracts with vendors that refuse shared
governance, labor, privacy, accessibility, and equity standards. The October zine
describes the University of Colorado as having delayed its OpenAI contract; the
[Colorado record](#university-of-colorado-system-united-states) shows that only student
access was delayed.

Future reviews should track revisions and removals; accessibility and reuse terms;
bargaining-tracker provenance; campaigns using each guide; coalition composition and
leadership; the exact authority demanded and won; implementation, grievances, and
enforcement; and outcomes using the status vocabulary above. They should also track
decentralized purchases, bundled feature releases, foundation-funded pilots, and
individual subscriptions that bypass a visible procurement process.

### Refusals, labor agreements, and procurement challenges, 2025 to 2026

**Last verified:** 2026-12-10<br>
**Status:** Discovery log across institutions; each row needs confirmation against
signed text before it is treated as an enforceable right<br>
**Scope:** Institutional refusals, ended pilots, detector switch-offs, labor
agreements, bargaining campaigns, and procurement challenges

These events are less consistently announced than purchases. Outcomes use the status
vocabulary above: a resolution that passed is "resolved" as a demand, not a change to a
contract. As of December 10, 2026, no located campaign had cancelled or modified a
system-wide generative AI contract. The CSU renewal and the UC purchase both proceeded
over faculty objection, and the University of Colorado's annual renewal decision is the
nearest open decision point.

| Action | Kind | Outcome | Evidence and limits |
|---|---|---|---|
| UC Academic Council deferral request on the systemwide OpenAI purchase | Senate demand | Proposed; purchase enacted | [Council letter](https://senate.universityofcalifornia.edu/_files/reports/council-chair-to-president-open-ai-decision.pdf); see the [UC record](#university-of-california-system-and-office-of-the-president-united-states) |
| CSU Academic Senate resolution 3813, to reorient ChatGPT Edu toward non-teaching work and study learning effects first | Senate resolution | Proposed (advisory) | [EdSource](https://edsource.org/2026/cal-state-limits-ai-use/770514), November 2026; resolution text not opened |
| Cancel ChatGPT Edu petition and student protests at SDSU and CSU Monterey Bay | Petition and protest | Mobilized | [Petition](https://actionnetwork.org/petitions/cancel-chatgpt-edu-invest-in-humans), [KPBS](https://www.kpbs.org/news/education/2026/10/20/sdsu-students-call-on-university-system-to-cancel-contract-with-openai) |
| California Faculty Association strike plan; AI guardrails among open issues | Strike authorization | Mobilized; strike set for February 1, 2027 | [CFA](https://www.calfac.org/faculty-strike-set-to-begin-february-1); CSU's AI memorandum counter calls itself "aspirational principles" |
| CFA charges over AI bots at Sacramento State | Unfair practice charge | Negotiated settlement, March 2026 | Campus agreed to meet and confer before bots do unit work or evaluate faculty, per [reporting](https://localnewsmatters.org/2026/06/21/cal-state-faculty-push-to-prevent-ai-tools-from-replacing-them-as-schools-experiment); settlement text not opened |
| California AB 2392 on generative AI procurement standards and reporting | State statute | Enacted September 30, 2026 | [Bill text](https://leginfo.legislature.ca.gov/faces/billTextClient.xhtml?bill_id=202520260AB2392); does not change existing contracts |
| Boulder Faculty Assembly resolution against renewal without faculty-led negotiation | Faculty resolution | Resolved (39-8-1) | [Resolution](https://www.colorado.edu/bfa/bfa-resolution-calling-chancellor-engage-faculty-openai-contract-negotiations-september-2026); an earlier postponement motion was tabled |
| CU Boulder and UCCS student government resolutions | Student resolutions | Resolved as demands | [CUSG 105LCR02](https://www.colorado.edu/cusg/resolution-redress-flaws-university-colorados-contract-openai-and-its-implementation) |
| CU system renewal decision | Contract decision point | Pending; due January 4, 2027 per [Faculty Council minutes](https://www.cu.edu/system/files/pages/297694-meetings/docs/fc-090326-minutes-ai.pdf) | See the [Colorado record](#university-of-colorado-system-united-states) |
| Indiana University Bloomington Faculty Council resolution to end OpenAI contracts | Faculty resolution | Failed 26-27-4 on April 7, 2026 | [Minutes](https://bfc.indiana.edu/meetings/2025-2026/apr72026/bfc-minutes-4.7.26.pdf) |
| Harvard Faculty of Arts and Sciences ends underwriting of ChatGPT Edu and adds Claude | Unit pilot end | Terminated (budget-led, not a refusal of AI) | [Harvard Crimson](https://www.thecrimson.com/article/2026/4/28/fas-anthropic-claude/) |
| UAW 4811 charge over Berkeley's BearGPT | Unfair practice charge | Mobilized; in mediation as of March 2026 | See the [Berkeley record](#university-of-california-berkeley-united-states) |
| Western University (Canada) orders a course AI tutor shut down after a privacy complaint | Administrative pause | Suspended | [Western Gazette](https://westerngazette.ca/news/western-orders-ivey-professors-to-shut-down-classroom-ai-tool/article_d3230065-43a0-45f1-ab70-c79874b5eaf2.html); missing review approval |
| NYU contract-faculty council asks to disable Gemini editing in Google Docs | Faculty council resolution | Proposed | [Washington Square News](https://nyunews.com/news/2026/10/28/faculty-council-resolution-gemini-integration) |
| Turnitin AI-score switch-offs at Waterloo, UCT, Berkeley, UC San Diego Extended Studies, Washington State, Curtin, Massey, UCL, and others | Detector discontinuation | Terminated | E.g. [Waterloo](https://uwaterloo.ca/associate-vice-president-academic/discontinuing-use-ai-detection-functionality-turnitin), [UCT](https://www.news.uct.ac.za/article/-2025-07-24-uct-scraps-flawed-ai-detectors), [UCL](https://www.ucl.ac.uk/news/2026/nov/update-how-turnitin-used-ucl); Arcadia University cited Turnitin's new license to use student papers, per a help-desk page that also contradicts itself |
| Appalachian State public-records request for AI vendor contracts | Records request | Disclosed (redacted documents released) | [Request 26-284](https://appstate.nextrequest.com/requests/26-284); released file not read |
| NSW parliamentary questions to the University of Sydney and UNSW | Legislative oversight | Disclosed | Sydney disclosed a two-year ChatGPT Edu contract of US$9.6 million (A$13.97 million) in [answers on notice](https://files.parliament.nsw.gov.au/fileapi/ParlFiles/GetArtifact/20261125%20USYD%20Questions%20on%20Notice%20Responses.pdf?serverRelativeUrl=%2Flcdocs%2Fother%2F24802%2F20261125+USYD+Questions+on+Notice+Responses.pdf) |
| NTEU strikes at the University of Sydney with AI protections among demands | Industrial action | Mobilized; concessions reported by student press | [NTEU NSW](https://nsw.nteu.au/news/university-of-sydney-staff-on-strike-as-management-drags-feet-on-ai-protections-secure-jobs-and-a-fair-pay-rise/) |
| Goldsmiths UCU dispute including a generative AI moratorium demand | Trade dispute | Mobilized; reported concession unverified | [Goldsmiths UCU](https://goldsmithsucu.org/2026/01/29/motion-to-move-into-dispute/); strike suspended November 23 |
| Open University UCU motion against top-down AI categories for modules | Branch motion | Mobilized | [Motion](https://ucu.open.ac.uk/z/motions-passed-general-meetings) |

**Executed or approved labor language.** Signed text with AI terms now exists in the
[UUP-State of New York agreement](https://uupinfo.org/contract/pdf/26-31/State-UUP-Agreement.pdf)
(2026-2031), whose Article 44 places "ultimate accountability" for AI-assisted work
with humans and courses under a human instructor of record; UAW 4811's
[research and public service professionals contract](https://www.uaw4811.org/rpsp-contract)
at UC, which says technology may not substitute for professional judgment and requires
notice and meet-and-confer; UConn's
[graduate employee agreement](https://www.uconngradunion.org/uploads/1/4/7/3/147347943/fourth_cba_7.1.2026_to_6.30.2030.pdf),
which gives the union one seat on a future AI council without decision power; the
[PSC-CUNY agreement](https://psc-cuny.org/wp-content/uploads/2024/12/PSC-CUNY-Memorandum-of-Agreement-2023-2027.pdf),
with an instructor-of-record requirement and an advisory technology committee; and the
[Eastern Illinois](https://www.eiu.edu/acaffair/EIU-UPI%20GenAI%20MOA%202026.pdf) and
[Heartland adjunct](https://www.heartland.edu/documents/hafa/HAFA-LOA-AI-2026.pdf)
agreements, whose signature blocks were not confirmed. Outside the United States,
[Adelaide University's 2026 enterprise agreement](https://adelaide.edu.au/content/dam/adelaideuniversity/documents/about/pdfs/adelaide-university-enterprise-agreement-2026.pdf),
approved by the Fair Work Commission, requires disclosure of AI in employment decisions
and consultation before mandated systems, and Melbourne's members approved a similar
[clause](https://www.nteu.au/News_Articles/Local_News/VIC/UniMelb/unimelb_enterprise_agreement_2026_key_clauses.aspx)
pending final approval. The
[Dutch university collective agreement](https://www.fnv.nl/nieuwsbericht/sectornieuws/fnv-overheid/2026/07/nieuwe-cao-nederlandse-universiteiten-2026-2027)
contains only a study commitment. These are mostly procedural rights: notice,
consultation, human accountability, and evaluation limits, not vetoes over adoption.

**Pending and advisory.** MIT's graduate union ratified a second contract in November
2026 after reporting that MIT dropped unilateral AI-implementation discretion; the
final article was not read. Oregon's graduate union reached a tentative agreement with
reported AI protections. Proposals at Pittsburgh, Rutgers, NYU, and York remain
unsigned. National statements from [UCU](https://www.ucu.org.uk/FutureOfWork), which
says AI introduction must be agreed through collective bargaining, and
[CAUT](https://www.caut.ca/policy-statements/generative-artificial-intelligence-ai/),
which calls the choice to use or refuse AI a protected academic freedom, are model
language that binds only where bargained.

**Gaps.** The AAUP bargaining tracker still listed the ratified UUP agreement as
ratifying at this review. No bid protest or procurement lawsuit against a university
AI contract was found. No general moratorium on generative AI at any university was
found.

## Broader ecosystem

This section tracks components used in institutional services. Product claims are
attributed to their publishers unless independent evidence is cited.

### Provider data practices

#### OpenAI business and education services

**Last verified:** 2026-12-10

The [OpenAI Services Agreement](https://openai.com/policies/services-agreement/)
permits OpenAI to use customer content to provide the service, comply with law,
enforce its policies, and prevent abuse. It prohibits using customer content to
develop or improve services unless the customer explicitly agrees. After termination,
OpenAI states that it deletes customer content within 30 days unless law requires
retention or the customer agreed otherwise. It may retain or disclose content it
classifies as abusive when legally required or reasonably necessary to protect the
service or a third party.

An order form and service-specific terms can modify the general agreement; the order
form takes precedence, then service-specific terms, the agreement, and policies.
OpenAI may update the agreement or policies by posting, with 30 days' notice for
material changes. For each institution, track the executed order form, retention
setting, abuse-monitoring terms, feedback controls, administrator access, and any
permission for product development, evaluation, or research. A public statement that
content is not used for training does not resolve those other uses.

API zero data retention is granted per organization and applies only to
[eligible endpoints](https://developers.openai.com/api/docs/guides/your-data). OpenAI's
[August 2026 policy](https://openai.com/index/offering-zero-data-retention-for-frontier-models)
lets it suspend ZDR for a specific model and customer, on notice, to investigate severe
risk, after which flagged content may be retained and reviewed;
[Private Safety Processing](https://developers.openai.com/api/docs/guides/private-safety-processing.md)
instead stores encrypted safety records in customer-controlled storage for 30 days.
API ZDR does not define retention for ChatGPT workspaces, ChatGPT Work, or Codex
under ChatGPT sign-in. Since
[November 9, 2026](https://openai.com/index/chatgpt-enterprise-aws-marketplace)
ChatGPT Enterprise, bundling ChatGPT, Work, and Codex, can also be bought through AWS
Marketplace, a procurement channel that can count against an institution's AWS
commitments.

#### Google Workspace with Gemini

**Last verified:** 2026-12-10

Google's [Workspace Privacy Hub](https://support.google.com/a/answer/15706919) says
Gemini uses prompts and authorized Workspace content to produce responses. Google does
not use customer content for human review or model training outside the customer's
domain without permission.

Retention differs by product and administrator setting. Administrators can set Gemini
in Workspace prompts and responses to auto-delete after 90 days, about 18 months, or
about 3 years, or keep them indefinitely. The Gemini app retains them for up to 36
months, with an 18-month default. The Workspace hub, as of December 7, 2026, says
history-off chats can remain for up to 72 hours; Google's consumer
[Gemini Apps Privacy Hub](https://support.google.com/gemini/answer/13594961) and
[TechCrunch](https://www.techcrunch.com/2026/11/17/google-to-keep-gemini-chats-for-two-months-up-from-72-hours-even-with-history-off)
report about two months for consumer accounts, and Google has not said whether that
change reaches Workspace. Gemini Notebook does not retain prompts and responses after
the session; uploaded sources and notebooks follow the deletion terms of the Cloud Data
Processing Addendum. Since
[June 11, 2026](https://workspaceupdates.googleblog.com/2026/06/google-vault-now-supports-retention-rules-and-litigation-holds-for-Gemini-app.html)
Google Vault retention rules and litigation holds can apply to Gemini app conversations
and override user and Admin console deletion settings.

The hub also covers a Standard Team plan in Gemini for business, for Business editions
only, governed by consumer-style Google terms and Gemini Enterprise Business additional
terms rather than the Cloud Data Processing Addendum, with no admin retention control
and no Vault coverage. It is not offered to Education editions, but it shows that
"Gemini" with a work account does not imply one set of terms.

Users may voluntarily submit feedback containing ratings, written comments, prompts,
contextual sources, and responses. Google says it retains feedback for up to 18 months
and may use it for aggregate analysis, bug fixes, and policy-enforcement improvements,
but not for training the generative models that support Workspace. Administrators can
control access, history, Workspace integrations, and some feedback settings.

#### Anthropic commercial services

**Last verified:** 2026-12-10

Anthropic's [commercial-product policy](https://privacy.anthropic.com/en/articles/7996868-is-my-data-used-for-model-training)
says it does not use inputs or outputs from Claude for Work or the Anthropic API for
model training by default. If a user submits feedback or otherwise permits use,
Anthropic may use chats and coding sessions for service analysis, research, study of
user behavior, and model training. Feedback can include the full related conversation
and may be retained for up to five years. Organization owners can disable chat-rating
feedback. Organization administrators can also enroll in a
[Development Partner Program](https://support.claude.com/en/articles/11174108-about-the-development-partner-program)
that permits training on all members' Claude Code sessions, retained up to two years;
it is unavailable to ZDR accounts.

For Team and Enterprise accounts, Anthropic describes the customer as controller and
Anthropic as processor, and the customer can export conversation history. ZDR is
approved per organization and
[covers](https://privacy.claude.com/en/articles/8956058-i-have-a-zero-data-retention-agreement-with-anthropic-what-products-does-it-apply-to)
eligible API products, products used with a commercial API key, and Claude Code on
Enterprise plans. Prompts and outputs of designated
[Covered Models](https://privacy.claude.com/en/articles/15425996-data-retention-practices-for-covered-models)
are kept 30 days for safety review even for ZDR organizations. A general commercial or
education agreement is not evidence that ZDR applies.

Institution-wide education agreements include
[Stanford](https://uit.stanford.edu/news/new-ai-tools-stanford-arrive-june-30), whose
Claude for Education pilot opened June 30, 2026 and runs through August 2027, and the
University of Texas at Austin, whose two-year agreement the
[Daily Texan](https://www.thedailytexan.com/2026/10/29/ut-agreed-to-pay-about-4-2-million-for-chatgpt-claude-education-services-contracts-show/)
reports at $2 million for 70,000 users from records it obtained.

### Institutional model adaptation

This section uses **model training** only for an optimization process that changes
model weights or trains an adapter: pretraining, continued pretraining, supervised
fine-tuning, preference tuning such as DPO or RLHF, distillation, and LoRA or QLoRA.
Uploading documents, constructing an index, retrieving context at request time,
editing a system prompt, collecting feedback, routing among models, or serving an
existing checkpoint does not meet that definition. A training claim is strongest when
the source identifies the base model, method, data, compute, resulting checkpoint or
adapter, and evaluation. Institutional publicity using "trained" without those facts is
recorded as an unresolved or non-technical claim.

#### Purdue University PeteChat

**Last verified:** 2026-12-10<br>
**Classification:** Weight-changing supervised tuning; preference tuning reported in one
preprint version; deployed course tutor<br>
**Evidence strength:** Moderate, based on two project-team preprint versions that
differ on methods

Purdue-affiliated authors report in the
[first version](https://arxiv.org/html/2606.09845v1) of the PeteChat preprint (April
27, 2026) that it began with Llama 3 models fine-tuned on Purdue's Gilbreth cluster
and was deployed to students in ECE 20875. That version reports about 1,000
instruction-response examples derived from course materials, LoRA or QLoRA
parameter-efficient fine-tuning, and later Direct Preference Optimization using student
preference data. The [second version](https://arxiv.org/abs/2606.09845) (October 6,
2026) drops the cluster, course, and DPO details, shifts the phase dates, and describes
later work only as preference alignment whose data remain under review. The system also uses RAG for changing course information.
It therefore combines weight-changing training with request-time retrieval rather than
using those terms interchangeably.

The paper is an author account rather than an independent audit, and no released
checkpoint is cited. The documented deployment began at course scale and expanded to
other large Python courses; it is not described as a general campus assistant.

#### Texas A&M University-San Antonio TAMUSA-Chat

**Last verified:** 2026-12-10<br>
**Classification:** Weight-changing supervised fine-tuning; research framework<br>
**Evidence strength:** Moderate, based on a project-team preprint and public code

The [TAMUSA-Chat paper](https://arxiv.org/abs/2603.09992) describes supervised
fine-tuning of open models on instruction-response data derived from university
websites, policies, programs, and support services. It presents the system as a
research-oriented, reproducible framework and testbed, not an established production
campus service. Its architecture also includes RAG. The project
[repository](https://github.com/alsmadi/TAMUSA_LLM_Based_Chat_app) holds inference
scripts, a FAISS retrieval index, and model folders whose contents were not inspected.

#### Kaimosi Friends University KAFU AI Assistant

**Last verified:** 2026-12-10<br>
**Classification:** Claimed fine-tuning; live institutional assistant<br>
**Evidence strength:** Provisional

KAFU's Innovation and Incubation Hub labels its
[AI assistant](https://kafu-iihub.com/our-impact/projects/kafu-ai-assistant) live and
states that it uses a language model fine-tuned on university program, fee, admission,
contact, event, and procedure data. The page does not identify the base model, training
method, dataset, run, checkpoint, or evaluation. Its stack includes Qdrant, indicating
that retrieval is also involved. The
[assistant platform page](https://ai-assistant.kafu-iihub.com) says each assistant is
"trained on official KAFU content" and searches a knowledge base before responding,
which describes retrieval. The public claim is retained but does not independently
establish that weights changed.

#### UC San Diego TritonGPT terminology case

**Last verified:** 2026-12-10<br>
**Classification:** Retrieval, prompting, tools, model routing, and hosting; no verified
institutional weight training<br>
**Evidence strength:** High for the classification; an absolute historical negative is
not established

UC San Diego publications use training language broadly. A 2024
[campus story](https://today.ucsd.edu/story/say-hello-to-tritongpt) called TritonGPT
"uniquely trained," described feedback-driven revision as "reinforced learning with
human feedback," and called assistants "trained on targeted datasets." A 2025
[story](https://today.ucsd.edu/story/tritongpt-is-here-and-ready-to-help) similarly says
that adding course files "automatically trains" instructional assistants and that their
Socratic behavior is trained.

Current technical documentation describes different mechanisms. The
[trust architecture](https://tritonai.ucsd.edu/about/trust-architecture.html) says that
assistants look up approved sources at request time and that the model itself was not
trained on private campus content. The
[instructional service](https://tritonai.ucsd.edu/tritongpt/instruction.html) lets
instructors select retrievable documents and choose Socratic or directive behavior.
The [release history](https://tritonai.ucsd.edu/tritongpt/release-notes/index.html)
records changes to indexed sources, embeddings, system prompts, Onyx, LiteLLM routing,
and interchangeable Llama, GPT, Gemini, and Claude models; since September 8, 2026 the
default is an open model hosted on UC San Diego infrastructure. An undated
[student-services page](https://students.ucsd.edu/campus-services/technology/tritongpt/index.html)
still says TritonGPT "is trained on UC San Diego's unique resources and policies." These
are evidence of RAG,
prompt configuration, tools, routing, and model serving, not a UC San Diego-trained
checkpoint.

No reviewed UC San Diego source identifies a training dataset, optimization method,
training run, adapter, or checkpoint for TritonGPT. The record therefore does not count
TritonGPT as institution-performed model training. The narrower official statement that
the model was not trained on private campus content does not prove that no experimental
weight update has ever occurred.

#### Other explicit non-examples

The University of Michigan states in its
[AI Services FAQ](https://its.umich.edu/computing/ai/faq) that it does not train the
models in U-M GPT; the FAQ describes Maizey as indexing project files. The University
of Texas at Austin says faculty
["train" UT Sage tutors](https://provost.utexas.edu/the-office/academic-affairs/office-of-academic-technology/ut-sage/)
by answering configuration questions and uploading resources. Its project team's
[technical account](https://www.frontiersin.org/journals/education/articles/10.3389/feduc.2025.1604934/full)
instead identifies Anthropic models, a RAG pipeline, and project-developed prompts.
Neither service is classified as institution-trained under the weight-change rule.

### Commodity inference and routing

#### OpenRouter

**Last verified:** 2026-12-10<br>
**Role:** Hosted multi-provider gateway and marketplace

OpenRouter exposes many proprietary and open-weight models through one API and routes
requests among underlying inference operators. Its
[provider registry](https://openrouter.ai/providers) lists providers and their models;
default provider training and retention policies appear on its
[provider logging page](https://openrouter.ai/docs/guides/privacy/provider-logging).
Its [ZDR documentation](https://openrouter.ai/docs/guides/features/zdr) supports policy
enforcement by model group and request and classes each endpoint as ZDR, Safety
Retention (retention only for abuse prevention), or retention and training. Since
October 18, 2026, Google models on Vertex require Safety Retention, under which Google
may keep classifier-flagged prompts up to 90 days; those endpoints are excluded from
strict ZDR routing. OpenRouter says its own prompt logging is opt-in, stores request
metadata, and can route only to endpoints classified as zero retention. ZDR applies to
inference, not optional web-search or other tools. Its
[data-collection documentation](https://openrouter.ai/docs/guides/privacy/data-collection)
also describes optional private prompt logging, an optional one-percent discount for
allowing OpenRouter to use prompts and completions, and anonymous prompt categorization
performed by a ZDR model when content-use permission is off. Since
[October 27, 2026](https://openrouter.ai/blog/announcements/csam-screening) OpenRouter
screens all requests, including ZDR traffic, for child sexual abuse material in flight
and may retain flagged content for review and legal preservation.

ZDR is a provider attestation that can fail. On
[November 22, 2026](https://openrouter.ai/blog/announcements/data-processing-incidents-on-inference-providers/)
OpenRouter reported that security researchers (a Dragos report) had found inference
providers whose data was compromised or whose data policies were not upheld. It
off-boarded three unnamed providers, removed ZDR eligibility from 125 endpoints, said
OpenRouter itself was not breached, and listed incident notices from Atlas Cloud, GMI
Cloud, MiniMax, Novita, Phala, Prime Intellect, StreamLake, and Together. It says
restoring eligibility requires validation and that it will adopt the researchers'
tests. Independent reporting
([BleepingComputer](https://www.bleepingcomputer.com/news/security/openrouter-drops-ai-providers-over-leaked-prompts-and-secrets),
[The Decoder](https://the-decoder.com/security-researchers-show-how-cheap-ai-inference-providers-steal-keys-and-snoop-on-users))
describes prompt and secret exposure at several providers. A downstream service that
routes "ZDR only" therefore inherits a contractual and attested property, not a
verified one.

OpenRouter [announced on August 19, 2026](https://openrouter.ai/blog/announcements/openrouter-is-joining-stripe/)
that it is joining Stripe, subject to closing conditions; completion was not verified.
Since [November 16, 2026](https://openrouter.ai/blog/announcements/hugging-face-inference-providers/)
it also routes chat inference for Hugging Face Inference Providers.

OpenRouter's [Models API](https://openrouter.ai/docs/guides/overview/models) supplies
metadata used by downstream catalogs, including Hugging Face identifiers. One
downstream policy is to list only models with a valid Hugging Face reference as a proxy
for published weights. That filter does not prevent direct requests for other model
slugs unless the router applies a separate allowlist. A Hugging Face reference also
does not establish an open-source license for the weights, training data, or model
code.

Track the platform fee, provider ownership, endpoint-level ZDR status and its
validation, model and price changes, routing controls, enterprise identity, audit
behavior, incident disclosures, and changes to the definition of retention. Policies
can differ by endpoint and contract.

#### Direct commodity inference providers

**Last verified:** 2026-12-10<br>
**Role:** Hosted inference for open-weight and selected proprietary models

Tracked providers are DeepInfra, Together AI, Fireworks AI, Groq, Cerebras, Baseten,
Nebius Token Factory, and Cloudflare Workers AI. Relevant primary surfaces are each
provider's pricing, model catalog, data-processing terms, trust center, and status
page. OpenRouter's provider registry is a useful discovery and change-detection source,
but it is not a substitute for the provider contract.

On [November 21, 2026](https://www.together.ai/blog/security-event-prompt-leakage-for-requests-in-june-and-july-of-2026)
Together AI disclosed that a credential committed to a public repository by an AI
coding agent let an unauthorized party download stored prompt samples from June and
July 2026 requests to several open-weight models; it says ZDR is now the default for
new accounts. Other tracked providers were not individually rechecked in this pass.

For each endpoint, track input, cached-input, and output price; context and output
limits; quantization; region; uptime commitments; training use; retention; abuse
monitoring; batch and cache behavior; dedicated deployment; certifications; and
incident history. "Does not train" and "zero retention" are separate fields.

#### Institutional and public inference

**Last verified:** 2026-12-10<br>
**Role:** Publicly funded or university-operated model serving

Tracked services include the US National Research Platform/SDSC service,
university research-computing centers, national supercomputing programs, and consortial
cloud frameworks such as GÉANT OCRE. NRP's
[managed LLM service](https://nrp.ai/documentation/userdocs/ai/llm-managed/) serves
open-weight models through Open WebUI and an
[OpenAI-compatible endpoint](https://nrp.ai/documentation/userdocs/ai/llm-managed/api-access/)
behind what its documentation still calls Envoy AI Gateway (the project now named Agent
Router), with vLLM and SGLang backends, CILogon portal sign-in, and bearer-token API
access. An earlier version of this record said NRP documents prompt logging; the
current documentation states no logging or retention policy and makes no ZDR claim, so
retention and operator access are undocumented rather than established. The API page
warns that, without a cache salt, cached prompts and responses can mix with other
users' caches on shared models. NRP's acceptable-use policy limits use to non-profit,
non-commercial purposes, and its documentation bars storing HIPAA, FERPA, or other
protected data on NRP machines without saying whether prompts count.
[Fair-use limits](https://nrp.ai/documentation/userdocs/ai/llm-managed/fair-use/) cap
output tokens and concurrency, doubling them for SDSC and Internet2 affiliates.

Track eligibility, funding, queue and quota models, supported weights, service levels,
retention, operator access, identity federation, governance, and whether teaching and
administrative use is allowed alongside research.

### Confidential and end-to-end encrypted inference

The [Confidential Inference Directory](https://confidentialinference.net/) tracks
TEE-based providers, models, prices, API features, attestation methods, and the public
evidence required for comparison. Provider records below use direct provider sources;
the directory supplies a broader index, an independently refreshed catalog, and an
[incident list](https://confidentialinference.net/incidents). On December 10, 2026 it
listed 12 providers and 89 models and counted only one provider's targets as verified
under its method.

The autumn 2026 incidents at NEAR AI, Phala, and several providers removed from
OpenRouter's ZDR routing share a lesson: hardware attestation and ZDR commitments do
not cover vulnerable inference software inside the enclave, host management
interfaces, key-release policy, or deployments that skip attestation checks. Records
below keep hardware claims, provider operations, and client verification separate.

#### Tinfoil

**Last verified:** 2026-12-10<br>
**Role:** Client-verifiable confidential inference, confidential containers, agent
sandboxes (Bunkers), and a chat application

Tinfoil's [verification design](https://docs.tinfoil.sh/verification/verification-in-tinfoil)
uses client-side attestation checks, enclave-bound keys, open inference code, and
measurements published through Sigstore. The SDKs refuse to transmit content when the
running measurement does not match the expected build. Tinfoil labels its newer V3
attestation path [beta](https://docs.tinfoil.sh/resources/feature-status). Its
[security and privacy FAQ](https://tinfoil.sh/security-and-privacy-faq), updated
December 3, 2026, says the keys that decrypt interaction content never leave the
enclave, while billing, usage, and network metadata remain visible. In Tinfoil Chat,
in-enclave safeguard models can expose a policy-violation flag and conversation ID,
but not content, to Tinfoil. Optional web search sends queries to outside providers.
For the Inference API, Tinfoil says prompts and responses are not retained after the
response returns, apart from temporary prompt caching in encrypted enclave memory;
Chat stores encrypted backups with keys held on the user's device; Container
persistence is the customer's responsibility. Direct REST calls still reach the
enclave but skip connection-time verification, leaving only after-the-fact audit
through certificate transparency.

Tinfoil [launched Bunkers](https://tinfoil.sh/blog), confidential agent sandboxes,
on November 16, 2026. On
[October 25, 2026](https://tinfoil.sh/blog/2026-10-25-less-is-more) it replaced
general-purpose firmware with a minimal measured build, which it says shrinks about one
million lines of firmware to about 300 lines of assembly. The FAQ acknowledges
[TEE.fail](https://tee.fail/)-style physical interposer attacks on Intel TDX and AMD
SEV-SNP as outside its guarantees. Tinfoil says it completed a SOC 2 Type II
examination and that Trail of Bits audited its infrastructure; no public audit report
was found. Its [pricing page](https://tinfoil.sh/pricing) lists Containers at $0.06
per vCPU-hour and $0.01 per GB-hour, and its model catalog changes most months.

Track supported models, price, hardware and firmware roots of trust, measurement
policy, reproducible or independently built artifacts, SDK enforcement, REST downgrade
paths, metadata, egress, vulnerabilities, incident history, external audits, and
third-party systems built on Tinfoil.

#### Opal research prototype on Tinfoil

**Last verified:** 2026-12-10<br>
**Classification:** Research prototype; third-party use of Tinfoil infrastructure<br>
**Evidence strength:** Author account in a preprint; no independent evaluation

[Opal: Private Memory for Personal AI](https://arxiv.org/abs/2604.02522v2)
(arXiv:2604.02522, v1 April 2, 2026; v2 November 25, 2026), by Darya Kaviani, Alp
Eren Ozdarendeli, Jinhao Zhu, Yu Ding, and Raluca Ada Popa of UC Berkeley and Google
DeepMind, describes a memory system for personal AI that keeps data-dependent
reasoning inside a trusted enclave and stores the bulk of personal data on untrusted
disk behind oblivious RAM, so storage access patterns do not reveal queries or
content. The v2 deployment runs on Tinfoil: a Tinfoil Container on Intel TDX
confidential VMs holds the Opal controller, and self-deployed `gpt-oss-20b` and
`nomic-embed-text` enclaves, built from Tinfoil's published releases, run on NVIDIA
B200 GPUs in confidential-computing mode. Clients and enclaves connect over TLS
through the Tinfoil SDK and are attested through Tinfoil's attestation proxy and
verification stack. The paper cites Tinfoil's
[secure-enclave primer](https://docs.tinfoil.sh/verification/secure-enclave-primer)
for storage I/O lying outside the TEE boundary, the problem Opal addresses, and its
[side-channel post](https://tinfoil.sh/blog/2025-05-15-side-channels) for operational
mitigations. It prices compute at Tinfoil's posted rates. Accuracy is also evaluated
on a Google Cloud Vertex AI backend, outside the confidential deployment, and all
evaluation uses synthetic personal data.

The abstract says Opal "is under consideration for deployment to millions of users at
a major AI provider," which it does not name; the acknowledgments thank Google
DeepMind and Google AI staff for product input and Tinfoil staff for confidential-VM
support. This record classifies Opal as a research prototype that uses Tinfoil, not as
institutional adoption by UC Berkeley, not as a Tinfoil product, and not as an audit
of Tinfoil: the paper adopts Tinfoil's threat model and attestation rather than
evaluating them. Track publication venue, code release, any production deployment, and
whether the unnamed provider is identified.

#### NEAR AI Cloud

**Last verified:** 2026-12-10<br>
**Role:** Attested open-weight inference

[NEAR AI Cloud](https://cloud.near.ai/) runs models using Intel TDX and NVIDIA
confidential computing. Its [gateway](https://docs.near.ai/cloud/private-inference)
runs in its own TEE and forwards requests to model TEEs. The earlier direct-completions
path, which terminated TLS inside the model enclave, is
[deprecated, with support ending December 18, 2026](https://docs.near.ai/cloud/guides/direct-to-gateway).
Chat [end-to-end encryption](https://docs.near.ai/cloud/guides/e2ee-chat-completions)
is opt-in: its current version encrypts the request body to a model key taken from a
verified attestation report, while the gateway still sees the model name, padded
sizes, timing, and usage, and optional web search sends derived queries to an outside
provider. NEAR publishes verification tooling and describes signed requests and
responses.

NEAR's [November 9, 2026 incident report](https://near.ai/blog/security-incident-report-sglang-vulnerability)
says an attacker used a remote code execution flaw in SGLang, the inference engine
inside its servers, to run code on one inference server and reach other
infrastructure. On November 8 the attacker could have observed requests in processing
on that server, including confidential-mode requests; account details for about 100
users and data from legacy agent deployments outside the TEE were taken, and a
November 25 update widened the agent exposure. NEAR states that confidential computing
protects against the operator and host, not against vulnerable software inside the
enclave. The [Confidential Inference Directory](https://confidentialinference.net/providers/near)
recorded none of 12 NEAR attestation targets as verified on December 10, 2026, under
its own method.

Track which models use confidential endpoints rather than conventional third parties,
client enforcement, accepted measurements, price, data terms, egress, independent
review, in-enclave software vulnerabilities, and incident history.

#### Phala/dstack and Venice

**Last verified:** 2026-12-10<br>
**Role:** Confidential-computing substrate and consumer-facing private chat

Venice exposes TEE and E2EE modes backed by NEAR AI Cloud and Phala/dstack. Its
[E2EE announcement](https://venice.ai/blog/venice-launches-end-to-end-encrypted-ai)
states that E2EE mode encrypts on the client and decrypts only in an attested enclave.
Its [documentation](https://docs.venice.ai/guides/features/tee-e2ee-models) adds that
in TEE mode a request reaches Venice as plaintext, so the enclave protects the prompt
from the GPU operator but not from Venice; only E2EE mode relays ciphertext. Web
search, file uploads, memory, and other features are disabled in E2EE mode because
they require plaintext outside the enclave. Both modes require a paid account. Its
"anonymous," "private," TEE, and E2EE modes have different data paths and trust models.
An [independent researcher](https://kendell.dev/blog/venicewrapper/) alleged in November
2026 that the E2EE path lets the Venice side read or inject content; Venice's fix
status was not established, so the E2EE guarantee is treated here as disputed.

Phala reported two incidents in autumn 2026. Its
[October post-mortem](https://phala.com/posts/2026-10-post-mortem-dstack-guest-agent-vulnerability)
describes an injection flaw in the dstack guest agent, exploited October 8 to 12,
that exposed other tenants' container logs and environment variables; Phala says TEE
and KMS keys were not accessed. Its
[final November report](https://phala.com/posts/phala-november-detailed-incident-report)
says that from October 21 to November 1 an attacker could read requests sent to an
experimental Phala DeepSeek backend serving OpenRouter traffic without gateway
attestation checks (152,092 requests reached it), and on November 5 obtained the root
key of Phala Cloud's legacy key-management service. Phala attributes both to host
management software and key-release policy, not to the TEE hardware. dstack
[0.6.4 and 0.6.5](https://github.com/Dstack-TEE/dstack/blob/v0.6.5/CHANGELOG.md)
changed key handover and launch controls in response. Venice's
[changelog](https://docs.venice.ai/changelog.md) removed several Phala-hosted E2EE
models in late November.

Track modes separately, including model availability, feature loss, whether clients
verify before transmission, relay metadata, attestation evidence, persistence,
downgrade behavior, key-release policy, and incident history. E2EE applies only to the
models and modes identified by Venice. A TEE claim says nothing about the host
management and key-release layers that failed here.

#### Other confidential inference entrants

**Last verified:** 2026-12-10<br>
**Role:** Discovery list of offerings announced or materially changed from September
to December 2026; each needs its own record before institutional comparison

All trust claims below are vendor statements unless noted. The checkable part is
attestation, and only where the client verifies it before sending content.

- **Frontier and cloud vendors.** OpenAI lists
  [Private Inference](https://openai.com/business/private-intelligence/) as an alpha that
  "combines confidential computing with strict controls"; the page describes no client
  verification, and it is separate from API ZDR. Cohere put
  [confidential computing on Model Vault](https://cohere.com/blog/introducing-confidential-computing-on-cohere-model-vault)
  into public beta on October 22, 2026: single-tenant deployments on Azure with NVIDIA
  confidential GPUs and customer-side attestation checks. Microsoft
  [documents](https://learn.microsoft.com/en-us/azure/confidential-computing/gpu-options)
  confidential H100 virtual machines and a rack-scale preview; these are infrastructure,
  not an inference service. Alibaba Cloud offers
  [confidential inference](https://www.alibabacloud.com/help/en/model-studio/confidential-inference)
  for four open-weight models in its Beijing region, by contract, with client-side
  attestation and transparency-log checks; the operator's jurisdiction matters for
  institutional review. Apple
  [extended Private Cloud Compute](https://security.apple.com/blog/expanding-pcc/) to
  eligible third-party apps through its Foundation Models framework; Apple runs the model.
- **Consumer and product layers.** Brave Leo
  [added end-to-end encrypted chat](https://brave.com/blog/browser-ai-e2ee/) on October
  15, 2026: the browser encrypts each prompt over Oblivious HTTP to an attested TEE run
  by NEAR AI, after the TEE's attestation is checked. Google
  [announced encrypted server-side memory](https://deepmind.google/blog/advancing-private-ai-compute-with-secure-server-side-memory/)
  for Private AI Compute, and Meta
  [described Private Processing](https://engineering.fb.com/2026/09/23/security/private-processing-meta-ai-glasses/)
  for its AI glasses, both on September 23, 2026.
- **Independent providers and routers.** [Confidential AI](https://confidential.ai/blog/confidential-cloud-beta)
  opened a public beta of TEE-hosted cloud and inference on November 16, 2026.
  [Privatemode](https://docs.privatemode.ai/security/) (Edgeless Systems, EU-operated)
  publishes the most explicit threat model and out-of-scope list found, with
  client-side attestation and a 90-day metadata retention. [Chutes](https://chutes.ai/tee),
  [RedPill](https://docs.redpill.ai/confidential-ai/how-it-works), and
  [Lucid Computing](https://docs.lucidcomputing.ai/concepts/tee) (private alpha) offer
  TEE routes alongside non-TEE ones, so each request's route must be checked. Reporting
  describes an OpenRouter request field that restricts routing to TEE endpoints; it was
  not verified against OpenRouter's own documentation.

#### Research on confidential and private inference

**Last verified:** 2026-12-10<br>
**Classification:** Research prototypes and measurement studies; none is an
institutional service

Besides Opal, recorded above, the review found
[SpliTEE](https://arxiv.org/abs/2609.15039) (September 2026), which splits inference
between an Intel TDX enclave and an untrusted GPU and protects activations with
differential-privacy noise rather than encryption; a
[benchmark of confidential computing on NVIDIA Blackwell GPUs](https://arxiv.org/abs/2608.26575)
reporting 1 to 3 percent throughput overhead when configured correctly; and UC Santa
Cruz's [SONIC](https://www.usenix.org/node/318048) (USENIX Security 2026), a concurrent
oblivious-RAM primitive for enclaves of the kind Opal relies on. Earlier 2026
prototypes relevant to plaintext proxies include
[AEGIS](https://arxiv.org/abs/2606.16358), which confines an LLM API router's plaintext
to an attested enclave, and [OpenPCC](https://arxiv.org/abs/2606.11145), an open
alternative to vendor private-compute designs. Campus authorship is not campus
adoption.

### Gateways and control planes

#### LiteLLM

**Last verified:** 2026-12-10<br>
**Role:** Self-hosted multi-provider gateway and SDK, also sold as hosted and
enterprise editions

[LiteLLM](https://github.com/BerriAI/litellm) normalizes more than 100 providers behind
OpenAI-compatible and provider-native APIs. Its gateway supports virtual keys, budgets,
spend tracking, routing, guardrails, MCP, and A2A. Code outside `litellm/enterprise/`
is [MIT-licensed](https://github.com/BerriAI/litellm/blob/main/LICENSE); the enterprise
directory carries its own license, and identity, audit, and governance features are
commercial.

Its 2026 security record is material for any institution running it. A
[March 18 incident](https://docs.litellm.ai/blog/guardrail-logging-secret-exposure-incident)
let custom guardrails write Authorization headers to logs and traces. On
[March 24](https://docs.litellm.ai/blog/security-update-march-2026) malicious PyPI
releases 1.82.7 and 1.82.8 carried a credential stealer for about 40 minutes.
[CVE-2026-59822](https://github.com/advisories/GHSA-7488-6r32-c95q) allowed an MCP
authentication bypass before 1.84.0. On
[October 21](https://docs.litellm.ai/blog/security-incident-oct-21-2026) an attacker
who used an administrative key leaked in a public commit to obtain a GitHub
organization owner's token, according to the project's
[attack-chain follow-up](https://docs.litellm.ai/blog/security-incident-oct-21-2026-attack-chain),
published a malicious 1.107.0
to PyPI and to several Docker tags, including `latest`; the project
[says](https://docs.litellm.ai/blog/security-changes-after-oct-21-2026) releases are
now signed with keyless cosign. Track release and security history, signing and
pinning, license boundaries, provider coverage, policy enforcement, secret handling,
logs, identity, cost accounting, MCP permissions, and operational complexity.

#### Agent Router (formerly Envoy AI Gateway)

**Last verified:** 2026-12-10<br>
**Role:** Apache-2.0 infrastructure-level AI and MCP gateway<br>
**Status:** Active; version 1.3.0 released November 18, 2026

[Agent Router](https://theagentrouter.ai/docs/) is the new project name for Envoy AI
Gateway. On September 10, 2026 it moved from an Envoy subproject to the Linux
Foundation's Agentic AI Foundation. The
[announcement](https://theagentrouter.ai/blog/envoy-ai-gateway-is-now-agent-router/)
states that the maintainers, Apache-2.0 license, release cadence, CRDs, API group,
container names, `aigw` CLI, and Envoy data plane did not change.

The gateway presents OpenAI- and Anthropic-compatible endpoints and applies routing,
provider translation, upstream credentials, failover, model-name virtualization, and
token accounting. [Version 1.1](https://github.com/theagentrouter/agent-router/releases/tag/v1.1.0)
added per-request upstream credentials, pre-response streaming failover, token-counting
endpoints, and additional MCP routing controls. [Version 1.2.0](https://github.com/theagentrouter/agent-router/releases)
(October 7) replaced a well-known default MCP session seed with a generated one, and
the 1.2.1 security patch (November 6) bound MCP sessions to their routes and the MCP
proxy to loopback. Version 1.3.0 (November 18) added per-tenant quota limits from
request metadata and longer quota windows. Its
[quota policy](https://theagentrouter.ai/docs/capabilities/traffic/quota-policy) uses
Redis-backed per-model token budgets; service-wide quotas remain unenforced. The [MCP gateway](https://theagentrouter.ai/docs/capabilities/mcp/)
aggregates servers and applies OAuth, tool filtering, header forwarding, and CEL-based
authorization.

The [quickstart](https://theagentrouter.ai/docs/getting-started/) provides a standalone
binary for local use and prescribes Envoy Gateway on Kubernetes for production. Agent
Router is routing software, not a hosted model marketplace: an institution operating
it must separately obtain provider accounts, credentials, contracts, model catalogs,
and billing. The gateway processes plaintext on ordinary inference paths, and downstream
provider terms still determine retention and training use. Its
[OpenInference tracing](https://theagentrouter.ai/docs/capabilities/observability/tracing)
records full request and response content by default when an operator configures a
collector, unless hiding controls are set; its optional OpenTelemetry GenAI convention
treats message content as opt-in. Track AAIF governance, releases, Kubernetes
and Redis operating costs, provider adapters, identity, quota correctness, log and trace
configuration, MCP authorization, institutional adopters, and the separate commercial
services built from the project.

#### Other gateways

**Last verified:** 2026-12-10

Portkey, Kong AI Gateway, Cloudflare AI Gateway, Helicone, Bifrost, and emerging MCP or
A2A gateways belong in this section. Ownership is consolidating:
[Palo Alto Networks completed its acquisition of Portkey](https://www.paloaltonetworks.com/company/press/2026/palo-alto-networks-completes-acquisition-of-portkey-to-secure-ai-agents)
in May 2026 and is folding it into a security product, a relevant fact for
universities such as UC Irvine and Yale that run Portkey-based gateways. Helicone was
acquired by Mintlify in March 2026, which put it in maintenance mode, and its platform
was then sold to Experiential Labs in December, according to
[deal reporting](https://startupsacquired.com/deals/experiential-labs-acquires-helicone).
Cloudflare AI Gateway replaced spend limits with
[identity-based policies](https://developers.cloudflare.com/changelog/post/2026-12-04-policies/)
in December 2026. No ownership change was found for Kong or Bifrost. Track ownership and acquisitions, open-core
boundaries, deployment location, prompt logging defaults, budgets, identity, audit,
provider-policy enforcement, tool-level authorization, and fail-closed behavior.

### Chat interfaces

#### Open WebUI

**Last verified:** 2026-12-10<br>
**Role:** Self-hosted multi-user chat and tool platform

[Open WebUI](https://github.com/open-webui/open-webui) provides chat, model routing,
knowledge bases, tools, MCP integration, groups, and role-based controls. It stores
conversation history unless an operator configures otherwise.

The current [Open WebUI License](https://github.com/open-webui/open-webui/blob/main/LICENSE)
is not standard BSD or OSI-approved. It preserves BSD-like clauses but restricts
altering or removing Open WebUI branding for deployments exceeding 50 natural-person
end users in any rolling 30-day period unless the operator has written permission or
an enterprise license. Contributions are also subject to a contributor license
agreement. Open WebUI Inc. holds the copyright. Newer components such as Terminals and
Tether require a separate [enterprise license](https://docs.openwebui.com/enterprise)
for organizational production use, while Open Terminal is MIT-licensed. Version 0.14.0
(December 7, 2026) added scheduled automations with webhook triggers and coding agents
on connected terminals.

Track license changes, ownership and governance, authentication, role and group
semantics, audit defaults, conversation and file retention, administrator access,
plugin execution, MCP authorization, scheduled automations, terminal and sandbox
execution, accessibility, export, and migration paths.

#### LibreChat

**Last verified:** 2026-12-10<br>
**Role:** MIT-licensed self-hosted multi-provider chat and agent platform

[LibreChat](https://github.com/LibreChat-AI/LibreChat) supports direct commercial and
OpenAI-compatible providers, multi-user authentication, agents, MCP, code execution,
web search, files, conversation export, and `SKILL.md` Agent Skills. Its code is
MIT-licensed. [ClickHouse acquired LibreChat](https://clickhouse.com/blog/clickhouse-acquires-librechat),
announced November 2025, says the license is unchanged, and the repositories moved to a
LibreChat-AI organization in 2026. The project's
[September 2026 post](https://www.librechat.ai/blog/2026-09-29_meet-lia-building-librechat-with-librechat)
marks agent APIs, subagents, and channels as beta and states an intent to make
PostgreSQL the primary database. Deployments may include MongoDB, search, RAG, Redis,
and code-execution services. Berkeley's Campus AI Sandbox and MIT's Parley run on
LibreChat.

Track project ownership and governance, license, SAML/OIDC/LDAP behavior, role and
group controls, per-user tool credentials, audit, retention, accessibility, deployment
complexity, and the trust boundaries introduced by optional services.

#### Other chat interfaces

**Last verified:** 2026-12-10

LobeChat, AnythingLLM, NextChat, and institution-specific systems remain in scope.
LobeChat is now [LobeHub](https://github.com/lobehub/lobehub/blob/canary/LICENSE),
under a community license that adds conditions to Apache 2.0 and requires a commercial
license for distributing derivative works. [AnythingLLM](https://github.com/Mintplex-Labs/anything-llm)
is MIT-licensed, reserves multi-user permissions for its Docker edition, and sends
anonymous telemetry unless disabled. [NextChat](https://github.com/ChatGPTNextWeb/NextChat)
stores chats in the browser and places administration features in a separate
enterprise edition; its last tagged release is from July 2025.
Tracked fields include license, ownership, storage, identity, access control, model
portability, prompt authorship, tools, accessibility, and export. Hosted and
self-hosted editions are separate data arrangements.

#### Institutional deployments of tracked gateways and chat interfaces

**Last verified:** 2026-12-10<br>
**Role:** Discovery list; deployments, not new software, unless noted

Universities increasingly assemble their own services from the tracked components.
Claims about retention, training, and local hosting below are institutional
statements; no contracts were reviewed.

- **LiteLLM gateways.** The University of Rhode Island runs an
  [LLM gateway](https://its.uri.edu/2026/10/15/llm-gateway/) on AWS that backs its
  LibreChat service and developer keys and says prompts are not used for training. The
  University of Minnesota's [AI Gateway](https://it.umn.edu/services-technologies/ai-gateway),
  read only through search excerpts, offers per-team keys and chargeback and excludes
  PHI. The University of Arizona pairs Open WebUI with a LiteLLM proxy to Amazon Bedrock
  for its [campus GenAI service](https://responsibleai.arizona.edu/tools-support/u-gen-ai).
- **Other gateways.** UC Irvine's gateway is Portkey-based (see the
  [UC Irvine record](#university-of-california-irvine-united-states)).
  [Cornell](https://ai.cornell.edu/tools/) offers an approved AI Gateway with GPT,
  Claude, Gemini, and other models billed to university accounts, software unnamed. The
  Singapore University of Technology and Design
  [launched a university-wide LLM gateway](https://www.sutd.edu.sg/media-releases-listing/sutd-broadens-ai-access-with-launch-of-university-wide-llm-gateway/)
  on September 14, 2026. [MindRouter](https://mindrouter.ai/), an Apache-2.0 gateway
  from the University of Idaho described at PEARC 2026, schedules open-weight models
  across local GPUs.
- **Open WebUI and LibreChat deployments.** Charles University runs an
  [Open WebUI pilot](https://www.hpc.cuni.cz/chimera/openwebui/) over LiteLLM that
  mixes campus-hosted models, national e-infrastructure models, and capped Claude
  testing. TU Darmstadt
  [moved TUDaGPT to Open WebUI](https://www.hrz.tu-darmstadt.de/hrz_aktuelles/news_details_207552.de.jsp)
  in October 2026. VU Amsterdam's Network Institute offers
  [Nebula](https://rdm.vu.nl/tools/nebula/), an Open WebUI fork on campus hardware.
  Yale's research-computing center added
  [Open WebUI on its Bouchet cluster](https://research.computing.yale.edu/posts/2026-11-20-open-webui-llm-chat-interface-on-bouchet)
  with a locally hosted model. UMass Amherst's
  [campusGenAI](https://www.umass.edu/it/news/inside-umass-genai-platform-campus-built-approach-ai)
  builds on LibreChat and Amazon Bedrock.

### Institutional Agent Skills

The [Agent Skills specification](https://agentskills.io/home) defines a skill as a
folder containing a required `SKILL.md` with discovery metadata and instructions, plus
optional scripts, references, and assets. Compatible agents first inspect names and
descriptions, load full instructions when a skill matches a task, and then read or run
supporting resources as needed. This record excludes generic AI-skills education,
custom chatbots, prompt libraries, MCP servers without `SKILL.md` packages, and
university-affiliated personal projects unless their status is stated explicitly.

Track institutional owner and maintainer, official versus community status, license,
version, source provenance, review and security boundaries, evaluation evidence,
dependencies, expiration dates, installation scope, agent compatibility, update path,
and whether the skill can read files, execute code, use credentials, or change external
systems. Repository ownership establishes custody, not university-wide endorsement.

#### UC San Diego TritonAI Skills Library

**Last verified:** 2026-12-10<br>
**Status:** Active, centrally published library<br>
**Scope:** Nine public skills labeled TritonAI-maintained<br>
**License:** MIT

The [TritonAI Skills Library](https://tritonai.ucsd.edu/skills/index.html) publishes
skills for code-review closeout, service feedback, harness inspection, accessibility,
campus CMS publishing, UC data classification, the UCSD web design system, and agent
memory. The catalog is generated from a public
[repository](https://github.com/dbalders/UCSD-Skills-Library) whose README says a
named staff member maintains it for UC San Diego, and identifies the source commit
used for each refresh (a November 2, 2026 commit at this review). TritonAI pages also
link a UCSD-organization URL that returned HTTP 404. One skill is synced from a separate
UCSD design-kit repository. A "Share with UCSD" path opens a GitHub pull request for
review; nothing publishes automatically.

The repository separates `tritonai/` skills maintained by approved team members from
reviewed `community/` contributions. It documents `SKILL.md` authoring, installation,
pull-request checks, named community maintainers, and a public/private boundary that
excludes credentials, restricted procedures, real institutional data, and unconfirmed
production actions. The catalog tells users to inspect instructions and supporting
files before installation.

#### UC Davis AI Skills Registry

**Last verified:** 2026-12-10<br>
**Status:** Active repository in the university GitHub organization<br>
**Scope:** General software-engineering and UC Davis project skills<br>
**License:** MIT

The [UC Davis AI Skills Registry](https://github.com/ucdavis/ai-skills-registry)
provides a registry and CLI for discovering, pinning, and installing skills into Claude
Code, Cursor, Visual Studio Code/Copilot, and Antigravity. Its
[manifest](https://raw.githubusercontent.com/ucdavis/ai-skills-registry/main/skills.json)
lists 28 skills covering testing, security, code review, accessibility, data science,
documentation, infrastructure, and two UC Davis project assistants. A separate
[HPC cluster skill](https://github.com/ucdavis/ucdhpc-cluster-skill) in the same
organization has no visible license file.

Its [contribution guide](https://github.com/ucdavis/ai-skills-registry/blob/main/CONTRIBUTING.md)
requires `SKILL.md` frontmatter following the Agent Skills standard, a manifest entry,
semantic versioning, tests, a changelog entry, and pull-request review. Placement in
UC Davis's organization establishes institutional custody; no separate source reviewed
establishes the registry as a campus-wide standard or policy.

#### Harvard Law School Library Innovation Lab

**Last verified:** 2026-12-10<br>
**Status:** Active lab collection, launched May 26, 2026; most skills marked preview or
draft<br>
**Scope:** Legal education and reusable publishing infrastructure<br>
**License:** Not yet specified for the collection

The Library Innovation Lab's
[Legal Ed Agent Skills Hub](https://lil.law.harvard.edu/lawskills-hub/) publishes
standard-format skills for instructors, students, self-represented litigants,
continuing legal education, and skill authors. The collection distinguishes official
and preview skills and supplies `.skill` packages, inventories, and compatibility
layers for clients that do not load skills directly.

Its [contribution guide](https://github.com/harvard-lil/lawskills-hub/blob/main/CONTRIBUTING.md)
specifies persona constraints, progressive disclosure, rubrics, test scenarios,
skilled-versus-null comparisons, stored evaluation traces, and pull-request review.
The lab separately publishes an early
[Skills Hub](https://github.com/harvard-lil/skills-hub) builder and evaluation harness
for other collections. This is an official Harvard Law lab project, not a
university-wide Harvard standard. The live inventory lists 14 skills in five persona
groups plus five authoring skills, and its status labels do not always match the README.
The [launch post](https://lil.law.harvard.edu/blog/2026/05/26/introducing-the-law-skills-hub)
calls the hub openly licensed, but the repository still lists its license as
undetermined.

#### Duke University

**Last verified:** 2026-12-10<br>
**Status:** Active unit-level guidance, collection, research-computing examples, and
cluster agent policy

Duke OIT's public
[Agent Skills lesson](https://analytics-accelerator.colab.duke.edu/session-2-reusable-skills/agent-skills.html)
distinguishes prompts, project instructions, and reusable skills; links a Duke skills
collection; gives installation and creation instructions; and recommends before-and-after
evaluation. Duke Research Computing publishes an installable
[equation-of-state analysis skill](https://oit-rc.pages.oit.duke.edu/rcsupportdocs/examples/Performing-Equation-of-State-Analysis-using-Agentic-AI-Skills/)
with a `SKILL.md` workflow and Python fitting script, and links a read-only
[cluster skill](https://oit-rc.pages.oit.duke.edu/rcsupportdocs/help/aiassist)
developed by Computer Science staff. Its
[cluster AI use policy](https://oit-rc.pages.oit.duke.edu/rcsupportdocs/about/ai-policy/)
bars autonomous agents with broad, unattended control of files, jobs, or credentials
and names one such tool as prohibited. These are official unit-level resources, not a
documented university-wide registry or policy.

#### Other institutional activity

Northwestern's 2026
[Agentic Investigation Challenge](https://www.gain-agent-challenge.northwestern.edu/details/)
requires participants to package reproducible investigative workflows as
specification-valid Agent Skills, submit auditable interaction traces, and use an
open-source license. The [August 27, 2026 winners announcement](https://generative-ai-newsroom.com/announcing-the-winners-of-the-agentic-ai-investigative-challenge-76f119cc35ca)
reports more than 60 teams and 200 reviewed skills and links an MIT-licensed
[workflow library](https://github.com/comp-journalism/aaijc-workflows-release) with 16
participant directories; interaction traces were used for judging but not published.

MIT CSAIL's Kellis Lab distributes service-specific `SKILL.md` packages through the
[Mantis CLI](https://mantis.csail.mit.edu/docs/mantis-cli/) for seven agent clients.
George Washington University's OSPO hosts an
[essay by Lorena Barba](https://ospo.gwu.edu/skills-are-infrastructure-and-new-open-source-artifact-class)
arguing that skills should be governed as open-source artifacts requiring provenance,
licensing, versions, maintainers, review cadence, security review, and evaluation. These
are respectively a lab integration and authored commentary, not campus-wide skill
registries or adopted policy.

Facility-level collections are growing in research computing. The Bristol Centre for
Supercomputing publishes [Isambard Skills](https://skills.isambard.ac.uk/), a
[repository](https://github.com/isambard-sc/skills.isambard.ac.uk) of 17 `SKILL.md`
skills for its HPC systems under CC BY-SA, including an
[agent-use rules skill](https://github.com/isambard-sc/skills.isambard.ac.uk/blob/main/site/plugins/isambard/skills/brics-hpc-ai-code/SKILL.md)
that forbids running agents on login nodes and storing credentials and is itself
marked proprietary. EPCC's [Cirrus skills](https://skills.cirrus.ac.uk/) adapt that
collection. Stanford IT publishes
[guidance on using skills safely](https://uit.stanford.edu/security/AI-skills): read
skill files before use with university data, treat updates as unreviewed, and assign
an owner. That is security guidance about skills, not a skill package.

No mature inter-university registry or adopted university-wide Agent Skills governance
standard was located. Searches are likely to undercount private repositories and
self-hosted GitLab instances. `SKILL.md` also does not by itself establish conformance:
some packages are client-specific or predate the open specification.

### Agent frameworks, harnesses, interfaces, and execution

The records in this section distinguish four functions:

- An **agent framework** implements the model and tool loop used to build agents.
- A **harness** gives an agent instructions, tools, permissions, context management,
  and a working environment.
- An **interface** lets a person start, supervise, and review agent work.
- An **execution service** isolates or hosts code and processes invoked by an agent.

A product may perform more than one function. Each record states its role and
dependencies.

#### Lathe

**Last verified:** 2026-12-10<br>
**Role:** Open WebUI tool package and model-neutral agent harness<br>
**License:** MIT

[Lathe](https://github.com/rndmcnlly/lathe) is a single-file Open WebUI tool package.
It gives a tool-calling model seventeen tools for shell commands, file operations,
search, persistent Python, a shared desktop, service previews, onboarding instructions,
pausing, stopping, and sandbox deletion. It has no subagent or handoff tool; delegation,
where used, comes from Open WebUI. It does not modify the model or its system prompt.

Lathe creates or resumes one Daytona sandbox for each Open WebUI user. Deployment
labels separate sandboxes belonging to different Open WebUI instances. The
[`destroy`](https://github.com/rndmcnlly/lathe#tools-reference) operation requires an
Open WebUI confirmation. User-supplied environment variables are available to shell
commands and therefore to the model.

Lathe's [dependencies](https://github.com/rndmcnlly/lathe/blob/main/pyproject.toml)
(version 1.3.3) no longer include Pydantic AI; an earlier version of this record
described a `pydantic-ai-slim` dependency. Its `interpret` tool runs a persistent Python
process inside the user's sandbox rather than Daytona's interpreter API. It does not use
Pydantic Monty.

Track releases, Open WebUI compatibility, Pydantic AI compatibility, Daytona API
changes, per-user isolation, credential exposure, sandbox persistence and deletion,
tool permissions, delegated-agent limits, and test coverage.

#### Pydantic AI

**Last verified:** 2026-12-10<br>
**Role:** Python agent framework and optional harness library<br>
**License:** MIT

[Pydantic AI](https://github.com/pydantic/pydantic-ai) provides a typed agent loop,
validated tool arguments and outputs, dependency injection, model adapters, MCP,
durable execution integrations, and OpenTelemetry instrumentation. Pydantic AI
Harness, which adds file, shell, repository, planning, subagent, memory, and
context-management capabilities, now ships from the main repository; its
[standalone repository](https://github.com/pydantic/pydantic-ai-harness) was archived
on October 15, 2026. The [December 8 releases](https://github.com/pydantic/pydantic-ai/releases)
fixed an advisory in which Code Mode and deferred tool results could recreate tool data
as local files. Lathe no longer depends on Pydantic AI.

Track release compatibility, model adapters, tool approval, durable execution,
instrumentation defaults, Pydantic AI Harness licensing and packaging, MCP and ACP
support, and code-execution integrations.

#### Pydantic Monty

**Last verified:** 2026-12-10<br>
**Role:** Restricted Python interpreter for model-generated code<br>
**License:** MIT<br>
**Status:** Stable since v1.0.0 (September 25, 2026); v1.7.0 released November 24,
2026

[Monty](https://github.com/pydantic/monty) is a Python interpreter written in Rust.
It implements a subset of Python without CPython or third-party Python packages.
Filesystem, environment, and network access are unavailable unless the host supplies
them as explicit functions or mounts. The runtime supports memory, stack, allocation,
and execution-time limits. Python and JavaScript bindings run sessions in worker
subprocesses for crash isolation; the WebAssembly build runs in-process. Pydantic also
sells a containerized commercial edition and hosts sandboxes in Logfire; the
open-source description does not cover those offerings.

Monty powers
[Code Mode in Pydantic AI](https://pydantic.dev/docs/ai/harness/code-mode/), where a
model writes Python that calls approved tools. Monty restricts the language and exposes
selected host functions. A remote sandbox such as Daytona provides an operating
system, package installation, processes, and network controls. Lathe does not use
Monty.

Track the supported Python subset, host-function boundary, resource-limit behavior,
worker isolation, security reports, stable API status, language bindings, and Pydantic
AI integration.

#### Daytona

**Last verified:** 2026-12-10<br>
**Role:** Remote code-execution and sandbox service<br>
**Use in Lathe:** Per-user execution environment

[Daytona sandboxes](https://www.daytona.io/docs/en/sandboxes/) provide programmable
Linux containers, Linux and Windows virtual machines, and GPU environments. The API
covers lifecycle management, files, processes, code execution, git, language servers,
terminals, previews, snapshots, volumes, and network controls. Sandboxes can be
persistent or deleted automatically. Pause and resume apply only to virtual-machine
sandboxes; default container sandboxes stop and start, keeping files but not memory.

Lathe calls Daytona's control-plane and toolbox APIs. A user's shell, files, Python
session, background processes, and delegated agents operate in that user's sandbox.
Daytona is Lathe's execution boundary. Open WebUI runs the primary model and tool
loop; Lathe supplies the tools and Pydantic AI-backed delegation.

The [public Daytona repository](https://github.com/daytonaio/daytona) states that it
stopped receiving updates in June 2026 and that core development moved to a private
codebase. The published repository remains available at its prior license and without
support or warranty. Daytona's
[2026-06-11 announcement](https://www.daytona.io/dotfiles/updates/daytona-is-going-closed-source)
gives security as the sole reason: AI-assisted vulnerability discovery makes a public
isolation layer an unacceptable risk. It commits to publishing its isolation model,
guarantees, and incident responses, and moves SDKs and documentation to
<https://github.com/daytona>. The last public tag is `v0.190.0`, and GitHub shows the
public repository archived on October 3, 2026. Daytona's
[changelog](https://www.daytona.com/changelog) records a v2 platform from December 1,
2026, with its own API and resource model. Daytona published
[advisories](https://www.daytona.io/dotfiles/updates/security-advisory-api-credential-exposure-in-sandboxes)
in April 2026 on API credentials readable inside sandboxes and on a host-kernel flaw,
[CVE-2026-31431](https://www.daytona.io/dotfiles/updates/security-update-cve-2026-31431-copy-fail),
which it says it remediated within 12 hours without observed exploitation.

Consequence observed in BayLeaf's preview-gateway work (2026-10-27): source reading
can no longer establish production behavior. A header audit of the archived proxy
code yielded hypotheses; live probes then confirmed some (credentialed any-origin
CORS by default, an appended `X-Forwarded-Host` carrying the signed capability
hostname) and are the only current evidence. See BayLeaf's
[preview qualification playbook](https://github.com/bayleaf-ucsc/bayleaf/blob/main/.agents/skills/bayleaf-ops-router/playbooks/qualify-preview-gateway.md).

Track pricing, regions, container and VM isolation, persistence, recovery, network
policy, secret handling, audit logs, data retention, security incidents, API changes,
service availability, and the effects of private development on inspectability.

#### OpenCode

**Last verified:** 2026-12-10<br>
**Role:** Model-neutral coding-agent harness<br>
**License:** MIT

[OpenCode](https://github.com/anomalyco/opencode) provides terminal and desktop clients,
a server and SDK, file and shell tools, configurable agents, subagents, permissions,
LSP integration, MCP, and access to multiple model providers. Its built-in `build`
agent can modify a project; its `plan` agent denies edits by default and requests
permission for shell use.

OpenChamber uses the OpenCode SDK and server APIs. OpenChamber's desktop release and
CLI/web package bundle a matching OpenCode server; its VS Code extension uses an
installed OpenCode CLI. OpenCode
[2.x releases](https://github.com/anomalyco/opencode/releases), offered as an upgrade
from November 17, 2026, require plugin updates, so the 1.x and 2.x lines need separate
tracking.

Track ownership, license, provider and authentication support, tool permissions,
telemetry, local and remote execution, sandboxing, session storage, server API changes,
plugin compatibility, and security advisories.

#### OpenChamber

**Last verified:** 2026-12-10<br>
**Role:** Graphical and remote supervision interface for OpenCode<br>
**License:** MIT

[OpenChamber](https://github.com/openchamber/openchamber) provides desktop, browser,
PWA, VS Code, iOS, Android, CLI, and server interfaces for OpenCode sessions. It adds
session status, approvals, schedules, goal-driven continuation, parallel runs,
worktrees, diff review, browser preview, GitHub workflows, SSH, and remote access. It
is independent of the OpenCode project.

The desktop app and CLI/web package bundle a matching OpenCode server; the VS Code
extension uses an installed OpenCode CLI, and mobile clients connect to an OpenChamber
server. Its [Private Relay documentation](https://docs.openchamber.dev/private-relay/)
describes a relay that forwards end-to-end encrypted frames it cannot read, with a
[self-hostable relay](https://github.com/openchamber/openchamber-relay) published
separately; optional encrypted shares and a webhook mailbox keep ciphertext for up to
7 days and 48 hours. Direct, LAN/VPN, tunnel, and SSH access are also available.

Track OpenCode version compatibility, license, authentication, remote exposure,
relay design, local data storage, session synchronization, notification services,
desktop privilege boundaries, mobile review and approval, and update signing.

#### T3 Code

**Last verified:** 2026-12-10<br>
**Role:** Multi-harness supervision interface<br>
**License:** MIT for source code; name and logos not licensed

[T3 Code](https://github.com/pingdotgg/t3code) controls agent processes installed and
authenticated on the user's machine. Its built-in providers now include Claude Code,
Codex, Grok Build (which replaced the Cursor provider and runs on the Cursor SDK),
OpenCode, Antigravity, Kiro, Pi, and others, plus agents from the ACP registry. Its
[v0.1.0 release](https://github.com/pingdotgg/t3code/releases/tag/v0.1.0) (October 15,
2026) made an orchestrator stable that lets agents start child agents on other
providers and exposes threads through an MCP server. It provides web, Electron desktop, iOS, and
Android clients backed by a local Node.js server.

The server owns agent sessions, workspaces, version-control operations, terminals, and
filesystem access. Provider drivers translate each agent's native protocol into T3
Code's event and permission model. ACP agents form a separate provider path that
negotiates ACP v2 when available; the other built-in drivers use provider-specific
interfaces.

Track supported CLIs, provider-driver maintenance, ACP coverage, authentication,
permission translation, local storage, remote access, relay design, telemetry,
desktop signing, and whether provider-specific controls remain available through the
common interface.

#### Paseo

**Last verified:** 2026-12-10<br>
**Role:** Multi-harness supervision and orchestration interface<br>
**License:** Apache-2.0

[Paseo](https://github.com/getpaseo/paseo) runs a local daemon that starts and manages
installed coding-agent processes. Desktop, web, mobile, and CLI clients connect to the
daemon. Paseo supports parallel sessions, worktrees, schedules, voice input, a
TypeScript SDK, and agent-to-agent delegation.

Its [provider documentation](https://github.com/getpaseo/paseo/blob/main/public-docs/providers.md)
lists native adapters for Claude Code, Codex, GitHub Copilot, OpenCode, Pi, Oh My Pi,
Antigravity, and others, plus a generic ACP adapter and a catalog of more than 30 ACP
agents including Cursor, Gemini CLI, Hermes, Kimi, and Qwen Code. The installed agent
retains its own credentials, configuration, skills, and MCP servers.

Paseo states that it has no telemetry, tracking, or required account. Remote device
pairing can use an optional end-to-end encrypted relay, which since
[v0.19.0](https://github.com/getpaseo/paseo/releases/tag/v0.19.0) (December 3, 2026)
requires protected encryption by default; direct TCP and VPN connections are also
supported. Track provider and ACP compatibility, credential handling,
permission translation, session persistence, local storage, relay verification,
mobile approvals, plugin authority, and release signing.

#### Other open and model-neutral harnesses

**Last verified:** 2026-12-10

The additional set is [Goose](https://github.com/aaif-goose/goose),
[Aider](https://github.com/Aider-AI/aider), [Cline](https://github.com/cline/cline),
and [OpenHands](https://github.com/OpenHands/OpenHands). These projects differ in
action scope, approvals, sandboxing, telemetry, memory, interfaces, and organizational
controls. Goose moved from Block's GitHub organization to the Agentic AI Foundation in
April 2026 and is organized as a series of LF Projects. Goose, Aider, and Cline are
Apache-2.0 and OpenHands is MIT, although Cline's JetBrains plugin is not open source.
OpenHands now also presents a self-hosted control center that can run third-party
agents.

Newer entrants include [Pi](https://github.com/earendil-works/pi), an MIT-licensed
terminal harness from Earendil Works that reached 1.0 on October 1, 2026, has no
built-in permission system, and recommends container isolation;
[OpenSandbox](https://github.com/opensandbox-group/OpenSandbox), an Apache-2.0 sandbox
runtime contributed by Alibaba that became an AAIF project in October 2026; and
[Omnigent](https://github.com/omnigent-ai/omnigent), an Apache-2.0 supervision layer
over many agents released by Databricks in June 2026. DeepSeek published
[dsh-superagent](https://github.com/deepseek-ai/dsh-superagent-prototype), which it
labels a research prototype and not a product.

#### Anthropic Claude Code and Claude Cowork

**Last verified:** 2026-12-10<br>
**Role:** Vendor-operated coding and general-work agent products

[Claude Code](https://docs.anthropic.com/en/docs/claude-code/overview) reads and edits
repositories, runs commands, uses MCP servers, and supports subagents, skills, hooks,
CI, cloud scheduled tasks, remote control of local sessions, and local or cloud
sessions. Anthropic provides terminal, IDE, desktop, web, and mobile access. The
product uses Claude models; terminal and IDE deployments can route through third-party
providers including Amazon Bedrock, Google Cloud, and Microsoft Foundry, where
telemetry and feedback upload are off by default.
[Cloud sessions](https://code.claude.com/docs/en/data-usage) run in Anthropic-managed
virtual machines behind a logging proxy unless an organization supplies its own
environment. Commercial retention is 30 days, ZDR is available per qualifying
organization, transcripts sent with feedback are kept five years, and local
transcripts are stored in plaintext for 30 days by default.

[Claude Cowork](https://support.claude.com/en/articles/13345190-get-started-with-cowork)
applies related agent capabilities to documents, files, connected applications,
browsing, and scheduled knowledge work. Since October 6, 2026, new Pro, Max, and Ultra
tasks run in Anthropic's cloud; local folders, browser use, and computer use still
require the desktop app. Permission modes range from approving each action to skipping
checks, and Team and Enterprise administrators can disable the automated mode. Deleted
tasks leave Anthropic's backend storage within 30 days. The cited
[architecture overview](https://support.claude.com/en/articles/14479288-claude-cowork-architecture-overview)
did not load during this review; an
[archived June 2026 version](https://web.archive.org/web/20260615061404/https:/support.claude.com/en/articles/14479288-claude-cowork-desktop-architecture-overview)
said Cowork activity was absent from audit logs, the Compliance API, and data exports.
Whether that gap persists is unverified.

Track the products separately. Relevant fields include source availability, model and
subscription coupling, local and cloud execution, filesystem scope, sandboxing,
connectors, MCP, approval policy, scheduling, enterprise administration, audit and
Compliance API coverage, retention, and regional processing.

#### OpenAI Codex and ChatGPT Work

**Last verified:** 2026-12-10<br>
**Role:** Vendor-operated coding and general-work agent products

[Codex](https://github.com/openai/codex) has an open-source (Apache-2.0) command-line
client and agent runtime, IDE integration, a desktop interface, and cloud execution.
The [Codex app](https://openai.com/index/introducing-the-codex-app/) supports multiple
concurrent agents, worktrees, skills, automations, and configurable sandbox and
approval policies. Local clients support ChatGPT or API-key authentication; Codex
cloud requires ChatGPT authentication and is off by default in Enterprise workspaces.

[ChatGPT Work](https://openai.com/index/chatgpt-for-your-most-ambitious-work/),
announced July 9, 2026, applies Codex-derived agent capabilities to files, documents,
connected applications, web browsing, computer use, and scheduled tasks. OpenAI said
the Codex app would merge into a new ChatGPT desktop app offering Chat, Work, and Codex.
This record treats Work as the closest OpenAI counterpart to Claude Cowork; that
comparison is editorial. OpenAI's
[Work security documentation](https://developers.openai.com/codex/enterprise/chatgpt-work-cloud-security.md)
says API ZDR does not define Work retention, Work follows the workspace retention
setting, and local computer access with Work Cloud is not strict ZDR. Work and Codex
share pricing, credits, and usage limits. The earlier standalone Operator product was
folded into [ChatGPT agent](https://openai.com/index/introducing-chatgpt-agent/) in
2025, a post OpenAI now marks outdated. Codex Security is a separate scanning product.

Track Codex and ChatGPT Work separately. Relevant fields include open and closed
components, model and subscription coupling, local and cloud execution, sandboxing,
computer use, connectors and plugins, approval policy, audit, retention, regional
availability, institutional administration, and API access.

#### Comparison fields

| System | Primary role | Model relationship | Execution boundary | Main interfaces |
|---|---|---|---|---|
| Lathe | Open WebUI agent tools | Model-neutral | Per-user Daytona sandbox | Open WebUI |
| Pydantic AI | Agent framework | Model-neutral | Application-defined | Python, CLI, web and protocol integrations |
| Pydantic Monty | Restricted code interpreter | Model-independent | Rust interpreter and worker process | Python, JavaScript, Rust, WebAssembly |
| Daytona | Sandbox service | Model-independent | Managed container, VM, or GPU sandbox | API, SDK, CLI, web terminal |
| OpenCode | Coding-agent harness | Multi-provider | Local host or configured runtime | Terminal, desktop, IDE, server API |
| OpenChamber | OpenCode supervision interface | Inherits OpenCode | Inherits connected OpenCode runtime | Desktop, web, PWA, VS Code, mobile |
| T3 Code | Multi-harness supervision interface | Claude Code, Codex, Grok Build, OpenCode, others, and ACP agents | Host running each agent CLI | Desktop, web, iOS, Android |
| Paseo | Multi-harness supervision and orchestration | Direct adapters and ACP agents | Host running the Paseo daemon and agent CLIs | Desktop, web, mobile, CLI, SDK |
| Claude Code | Coding-agent product | Claude; supported cloud hosting | Local host or Anthropic cloud | Terminal, IDE, desktop, web, mobile |
| Claude Cowork | General-work agent product | Claude | Local VM or Anthropic cloud sandbox | Desktop, web, mobile |
| OpenAI Codex | Coding-agent product and runtime | OpenAI models | Local sandbox or OpenAI cloud | Terminal, IDE, desktop, web |
| ChatGPT Work | General-work agent product | OpenAI models | Desktop or OpenAI cloud | Desktop, web, mobile |

For all systems, tracked fields include source and license; access to files, shells,
browsers, credentials, tools, and remote execution; approval and delegation rules;
state and memory; sandbox boundaries; identity; cost; telemetry; and audit records.

### Protocols and interoperability

#### Agent Client Protocol

**Last verified:** 2026-12-10<br>
**Role:** Protocol between agent clients and coding agents<br>
**License:** Apache-2.0

The [Agent Client Protocol](https://agentclientprotocol.com/get-started/introduction)
standardizes communication between an agent and a client such as an editor or
supervision interface. Version 1 uses JSON-RPC and defines initialization, capability
negotiation, authentication, session creation, listing, loading, resumption, and
deletion, prompts, streamed updates, tool calls, file operations, terminals, permission
requests, elicitation, and cancellation. Local agents normally communicate over
standard input and output. [ACP v2](https://agentclientprotocol.com/announcements/acp-v2-preview)
moved to preview on November 20, 2026, with per-connection version negotiation. Remote
transports are excluded from that preview and remain under a working group. The
[governance page](https://agentclientprotocol.com/community/governance) describes
interim joint stewardship by Zed and JetBrains; a proposal to join the Agentic AI
Foundation has passed its technical committee, but foundation membership is not
confirmed.

Paseo uses ACP for GitHub Copilot and for user-configured agents through a generic
adapter. T3 Code offers ACP agents as a provider path. OpenCode implements an ACP
agent interface through `opencode acp`. Claude Code and Codex can be exposed through separate ACP adapters.

Track protocol versions, stewardship, stable and experimental fields, authentication,
permission semantics, session portability, remote transports, official SDKs, adapter
maintenance, and feature loss between native and ACP integrations.

#### OpenAI Chat Completions

**Last verified:** 2026-12-10<br>
**Role:** Message-based model inference API<br>
**Endpoint:** `/v1/chat/completions`

[Chat Completions](https://developers.openai.com/api/reference/resources/chat)
accepts a sequence of role-based messages and returns one or more choices containing
assistant messages. Applications normally maintain conversation history and resend it
with each request. The protocol supports multimodal messages, structured output, and
client-executed function calls. OpenAI continues to support it but recommends Responses
for new projects. Its
[migration guide](https://developers.openai.com/api/docs/guides/migrate-to-responses)
says Chat Completions supports tool calling with recent reasoning models only when
reasoning effort is set to none, and the newest models require Responses for tool
calling. The deprecations page lists no shutdown date for Chat Completions; the
Assistants API shut down on August 26, 2026.

The migration guide states that Chat Completions are stored by default for new
accounts, while the API reference documents `store` as defaulting to false; the two
OpenAI pages conflict. Clients can request `store: false`. Institution-specific contracts and ZDR status may override or constrain
that behavior.

#### OpenAI Responses

**Last verified:** 2026-12-10<br>
**Role:** Item-based model and agent API<br>
**Endpoint:** `/v1/responses`

The [Responses API](https://developers.openai.com/api/reference/resources/responses)
represents messages, reasoning, tool calls, and tool results as typed items. It supports
built-in web search, file search, computer use, code interpreter, image generation,
remote MCP servers, and custom functions. Applications can manage state by resending
items, referring to a `previous_response_id`, or using the Conversations API. Streaming
uses typed server-sent events.

Responses are stored for at least 30 days by default unless the client sets
`store: false`, according to OpenAI's
[data-controls guide](https://developers.openai.com/api/docs/guides/your-data). OpenAI
states that ZDR organizations receive `store: false` automatically and can carry
encrypted reasoning items between stateless requests. ZDR applies per endpoint:
`/v1/responses` and `/v1/chat/completions` qualify, while conversations, agents,
threads, files, batches, and fine-tuning jobs keep state and do not. The client must
preserve and return reasoning items when it needs continuity without server-side
storage; for the newest models, Responses drops them after edits to earlier history,
some model changes, or a change of end user or organization.

Track Chat Completions and Responses support separately. An "OpenAI-compatible" claim
may cover only Chat Completions. Relevant fields include request and event schemas,
tool support, state ownership, storage defaults, ZDR behavior, reasoning-item handling,
model coverage, and compatibility tests across gateways and inference providers.

#### Other interoperability formats

**Last verified:** 2026-12-10

Track the [Model Context Protocol](https://modelcontextprotocol.io/), agent-to-agent
protocols, OpenAI-compatible inference APIs, `AGENTS.md`, portable skill formats, and
identity delegation standards. Stewardship has consolidated in the Linux Foundation's
Agentic AI Foundation (AAIF): MCP and `AGENTS.md` were
[founding projects](https://www.linuxfoundation.org/press/linux-foundation-announces-the-formation-of-the-agentic-ai-foundation)
in December 2025, A2A
[joined](https://a2a-protocol.org/latest/blog/2026/08/27/a-new-chapter-for-a2a-joining-the-agentic-ai-foundation/)
in August 2026, and Anthropic
[donated Agent Skills](https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation)
in October 2026, with [governance](https://github.com/agentskills/agentskills/blob/main/GOVERNANCE.md)
adopted November 4. The same
[October 22 intake](https://aaif.io/news/agentic-ai-foundation-announces-four-new-projects)
added [Open Responses](https://github.com/openresponses/openresponses), an
Apache-2.0 API specification derived from OpenAI Responses, OpenSandbox, and Hugging
Face's OpenEnv. Agent Router and Goose are also AAIF projects. Foundation stewardship
concentrates agent interoperability standards in one industry-funded body, a governance
fact worth tracking alongside technical versions. Relevant fields are stewardship, version,
authentication, delegated authorization, capability discovery, consent, approval,
auditability, and implementation support.

Portability fields include prompts, tools, permissions, identity, data, evaluations,
and wire formats.

## Research queue

The 2026-12-10 sweep added records for Stanford, Duke, Penn State, Toronto, British
Columbia, Hong Kong, Keio, Manchester, Leicester, Estonia, and KwaZulu-Natal, and a
collective-action log for refusals, labor agreements, and procurement challenges. The
following remain queued:

- Universidad EAN, Colombia: an official AI regulation (Acuerdo 006 de 2025) and AI
  committee exist, but the institution-wide ChatGPT Edu agreement announced in August
  2025 rests on press quoting the university; no EAN-published announcement, contract,
  or approved-tools list naming the product was found.
- Instituto Tecnologico de Aeronautica, Brazil: an official February 2025 academic-use
  resolution exists, but ChatGPT Edu access rests on an OpenAI announcement of August
  2026 with no ITA statement, account count, or schedule.
- Other Education for Countries participants (Greece, Jordan, Kazakhstan, Slovakia,
  Trinidad and Tobago, the UAE, and Singapore): evidence is uneven. Kazakhstan has
  ministry records of a privately funded license program; Greece has reporting and a
  parliamentary question but no ministry page reviewed; the rest rest mainly on OpenAI's
  statements. Separate secondary, higher-education, and research components.
- New candidates surfaced by the sweep: University of Texas at Austin (ChatGPT and
  Claude contracts reported from public records), Cornell's AI platform and gateway,
  the University of Arizona's Open WebUI service, Harvard's school-by-school
  arrangements, Indiana University's OpenAI and Anthropic arrangements, and the
  University of New South Wales.
- Collective action follow-ups: the University of Colorado renewal decision due January
  4, 2027; the CFA strike set for February 1, 2027; final text of the MIT, Oregon, and
  Melbourne agreements; the Leicester freedom-of-information response; and contents of
  Appalachian State's released contract documents.

## Update log

### 2026-12-10

- Full sweep. Re-verified every institutional, collective-action, and ecosystem record
  against its inline sources and searched for changes since its last verification;
  every record now carries 2026-12-10. Research was gathered by parallel read-only
  agents and integrated in one pass, followed by an independent spot-check.
- Recorded the University of California's November 19, 2026 systemwide OpenAI
  expansion, the Academic Council's objection, and pending campus rollouts across all
  UC records. Added CSU's executed 2025 order form and AB 2392, Colorado's APS 6012 and
  renewal dispute, Maine's board minutes and FERPA approval, ASU's changed term and
  FERPA approval, Sydney's disclosed ChatGPT Edu contract, and NITech's disclosed
  sole-source contract. Corrected stale or unsupported claims in the ASU, CSU, Berkeley,
  UCLA, Merced, Irvine, Kent, Oxford, NUS, Johannesburg, Purdue, Lathe, Pydantic, and
  NRP records.
- Confidential inference: recorded the NEAR AI and Phala incidents, OpenRouter's
  removal of ZDR eligibility from 125 endpoints, Together AI's prompt leak, Tinfoil's
  Bunkers and firmware changes, and a list of new entrants. Added a record for Opal
  (arXiv:2604.02522 v2), a UC Berkeley and Google DeepMind research prototype deployed
  on Tinfoil, classified as third-party use of Tinfoil, not institutional adoption or an
  audit. Added a short record of related research prototypes.
- Gateways, chat, harnesses, protocols, and skills: recorded LiteLLM's supply-chain
  compromises, Agent Router 1.2 and 1.3, Portkey's and Helicone's acquisitions,
  LibreChat's ownership by ClickHouse, LobeHub's license, OpenCode 2.x, ACP v2 preview,
  the consolidation of MCP, A2A, AGENTS.md, and Agent Skills under the Agentic AI
  Foundation, new harness entrants, university gateway and chat deployments, and new
  facility-level Agent Skills collections.
- Research queue: added records for Stanford, Duke, Penn State, Toronto, British
  Columbia, Hong Kong, Keio, Manchester, Leicester, Estonia, and KwaZulu-Natal. EAN,
  ITA, and the remaining Education for Countries participants stay queued with notes on
  missing evidence.
- Collective action: added a log of refusals, ended pilots, detector switch-offs, labor
  agreements, bargaining campaigns, and procurement challenges, and updated the AAUP
  toolkit record with its October to December additions.

### 2026-10-27

- Daytona: added the closed-source announcement and its stated security rationale,
  the archived `v0.190.0` tag versus hosted documentation version, and BayLeaf's
  observed shift from source inspection to live probing of the preview proxy.

### 2026-10-02

- Added SDCCD's AAAI micro-credential, district eligibility, regional grant funding,
  curriculum, and published participation and badge counts. Separated the training
  offering from planned chatbots and the distinct AI-Ready California pilot; recorded
  unresolved data-handling and evaluation questions.
- Expanded the research to an Equitable AI Alliance record and SDSU curriculum record
  using institutional sources, independent reporting, and My Robot Teacher episode 20.
  Recorded local course adaptations, shared surveys and faculty development, existing
  NRP/CENIC AIR computing access, informed non-use, and post-grant sustainability gaps.
  Distinguished UC San Diego's documented partnership from unverified UCSC participation.
- Added CARLE's link to the course-development team's 2026 design and evaluation
  article, including its assignments, self-report limitations, and reuse-license gap.

### 2026-09-22

- Added collective action as a tracked facet and a cross-institutional section for
  activist, labor, and accountability infrastructure.
- Added the AAUP Toolkit for Activism on AI, covering its theory of change, procurement
  cycle, evidence pipeline, escalation repertoire, bargaining-authority gradient,
  state-policy work, divestment strategy, and Palantir campaign. The record separates
  guidance, reported precedent, enforceable rights, and verified outcomes.

### 2026-09-15

- Replaced the Envoy AI Gateway ecosystem record with Agent Router, recording its move
  to the Agentic AI Foundation, unchanged deployment identifiers, version 1.1 feature
  set, production dependencies, marketplace boundary, and content-tracing risk.

### 2026-09-01

- Added the Massachusetts Institute of Technology, covering Parley chat and API access,
  models, quotas, institutional data rules, committee recommendations, and unresolved
  retention and operator-access questions.
- Expanded coverage to the UC system and Office of the President, UC Agriculture
  and Natural Resources, and all ten UC campuses, adding eight campus records and
  two system-location records. The records distinguish systemwide procurement
  from local adoption and cover licensed tools, institution-operated platforms,
  governance, data rules, evaluation, and unresolved evidence gaps.

### 2026-08-31

- Created the tracker and its evidence standard.
- Added initial institutional records spanning North America, Europe, Asia, Oceania,
  Africa, and Latin America.
- Added initial ecosystem records for inference, confidential computing, gateways,
  chat interfaces, agent harnesses, and interoperability protocols.
- Expanded agent-system coverage to distinguish frameworks, harnesses, interfaces,
  and execution services, including the components used by Lathe and OpenChamber.
- Added allowed-use, foreseeable-content, and secondary-use fields. Expanded the UCSC
  record with published Google retention terms and BayLeaf's documented use-case
  analysis.
- Added T3 Code and Paseo as multi-harness supervision interfaces and expanded the
  Agent Client Protocol record.
- Added separate protocol records for OpenAI Chat Completions and Responses.
- Added a strict weight-change definition for institutional model training, qualifying
  and provisional examples, and documented non-examples including TritonGPT.
- Added institutional Agent Skills libraries, authoring guidance, evaluation practices,
  and provenance distinctions.
