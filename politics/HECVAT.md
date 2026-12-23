# HECVAT 4.1.5: BayLeaf

**Solution Provider:** Adam Smith, Associate Professor, Dept. of Computational Media, UC Santa Cruz<br>
**Solution Name:** BayLeaf<br>
**Date:** 2026-04-29

---

## Framing memo for the reviewer

The date above records the original response. This copy incorporates later
policy and configuration changes through 2026-12-22.

Adam Smith runs BayLeaf at no charge to the UCSC community in his capacity
as a faculty member and school official under 34 CFR § 99.31(a)(1)(i)(A).
His appointment binds him to UC IS-3, the UC Electronic Communications
Policy and UCSC's procedures for disclosing student records.

There is no vendor contract between UCSC and BayLeaf. Where HECVAT asks
about a vendor's staff, audits or controls, *Additional Information*
identifies what UCSC and upstream providers cover. Their audits do not
certify BayLeaf.

**Supporting documents (in-repo):**

- `../chat/DESIGN.md`: full architectural backup (OIDC config, group sync,
  model access control, tool/function architecture, recovery procedure).
- [Security exhibit](SECURITY.md): operator access, credential custody and
  limitations. See also [subprocessors](../PRIVACY.md#subprocessors).
- `FERPA.md`: campus correspondence, comparison with UC's Google
  agreements and the historical draft designation memo (§ 8).
- `DEPENDENCIES.md`: dependency audit with exit paths.
- `ACCOUNTS.md`: account/credential handover plan.
- `../SECURITY.md` (repo root, <https://github.com/bayleaf-ucsc/bayleaf/blob/main/SECURITY.md>): vulnerability-reporting policy.

**Scope of this HECVAT:** The original assessment covers
BayLeaf Chat (`chat.bayleaf.dev`, Open WebUI on DigitalOcean App
Platform) and BayLeaf API (`api.bayleaf.dev`, Cloudflare Worker).

**Current approval posture:** In April 2026 BayLeaf was absent
from the AI Council's published P3 list. In June, UCSC's CISO and team
reviewed this questionnaire and cleared BayLeaf on technical security
grounds for data up to Protection Level 3 (P3). That review did not confer
ITS support or blanket permission to process regulated records. No
platform-wide Registrar approval is pending. Users must establish that
each use of student records complies with FERPA and other applicable
rules. Never enter P4 data. See [the privacy notice](../PRIVACY.md) and
[the Registrar's response](FERPA.md).

---

## START HERE

### General Information
### GNRL-01

**Q:** Solution Provider Name

**Answer:** Adam Smith (in institutional capacity as UCSC faculty).

**Additional Information:** Smith operates BayLeaf under his UCSC appointment. There is no separate commercial entity.

---

### GNRL-02

**Q:** Solution Name

**Answer:** BayLeaf.

**Additional Information:** Two user surfaces under the same name: BayLeaf Chat (`chat.bayleaf.dev`) and BayLeaf API (`api.bayleaf.dev`). Landing page at `bayleaf.dev`.

---

### GNRL-03

**Q:** Solution Description

**Answer:** BayLeaf provides generative AI to the UCSC community. Chat uses Open WebUI with proprietary and open-weight models, invite-code groups, per-user coding sandboxes and request limits. Chat and standard API inference use OpenRouter zero-data-retention (ZDR) routing. The API requires verifiable Hugging Face provenance for standard models and offers confidential Sealed inference through Tinfoil. Standard and Sealed share an allowance per account or, for keyless Campus Pass, per network address. Users can revoke API keys.

**Additional Information:** Campus Pass works on the campus network. A BayLeaf key also works off campus. See `../chat/DESIGN.md` and `SECURITY.md` for authentication, model access and data flows.

---

### GNRL-04

**Q:** Solution Provider Contact Name

**Answer:** Adam Smith

**Additional Information:** If Smith leaves UCSC, retires or discontinues BayLeaf, he will [wind down the service](SECURITY.md#stored-data-and-deletion) and destroy its databases and object storage.

---

### GNRL-05

**Q:** Solution Provider Contact Title

**Answer:** Associate Professor, Department of Computational Media, UC Santa Cruz.

**Additional Information:**

---

### GNRL-06

**Q:** Solution Provider Contact Email

**Answer:** amsmith@ucsc.edu

**Additional Information:** Security vulnerability reports can also be filed via GitHub Private Vulnerability Reporting at <https://github.com/bayleaf-ucsc/bayleaf/security/advisories/new>. See repo-root `SECURITY.md` for the reporting policy.

---

### GNRL-07

**Q:** Solution Provider Contact Phone Number

**Answer:** (831) 295-2624

**Additional Information:** Email (`amsmith@ucsc.edu`) is the preferred channel for routine contact; phone is available for time-sensitive UCSC ITS/ISO matters.

---

### GNRL-08

**Q:** Country of Company Headquarters

**Answer:** United States (UC Santa Cruz, California).

**Additional Information:** Not a headquartered company. Service operations run from Santa Cruz, CA, under the operator's UCSC appointment.

---

### GNRL-09

**Q:** Employee Work Locations (all)

**Answer:** Santa Cruz, CA, USA. Single operator.

**Additional Information:** No other employees, contractors, or collaborators have administrative access to the BayLeaf infrastructure.

---

### Company Information
### COMP-01

**Q:** Do you have a dedicated software and system development team(s) (e.g., customer support, implementation, product management, etc.)?*

**Answer:** No.

**Additional Information:** Single faculty operator. Development, operations, and support are all performed by Adam Smith. User support is handled via email to `amsmith@ucsc.edu` and via a self-service "Help" model within Chat that can list groups, show model access, and redeem invite codes.

---

### COMP-02

**Q:** Describe your organization’s business background and ownership structure, including all parent and subsidiary relationships.

**Answer:** Not applicable: BayLeaf is not a business. It is a service operated by a UCSC faculty member in his institutional capacity. There is no parent entity, no subsidiary, no equity structure. The operator's employer is the Regents of the University of California, and campus-level governance flows from UCSC.

**Additional Information:** See the [subprocessor list](../PRIVACY.md#subprocessors) and `DEPENDENCIES.md` for commercial providers and their roles.

---

### COMP-03

**Q:** Have you operated without unplanned disruptions to this solution in the past 12 months?

**Answer:** Substantially yes, with minor exceptions.

**Additional Information:** The April 2026 response associated disruptions in the preceding year with DigitalOcean regional and Cloudflare edge incidents. BayLeaf now publishes [synthetic monitoring results](https://status.bayleaf.dev). Support is best effort, with no formal SLA.

---

### COMP-04

**Q:** Do you have a dedicated information security staff or office?

**Answer:** No at the BayLeaf layer; yes at the institutional layer.

**Additional Information:** Single operator. BayLeaf relies on (a) UCSC's Information Security Office (ISO) and Privacy Office for institutional-level security governance that already applies to the operator as a UCSC employee; (b) the security programs of upstream providers (DigitalOcean and Cloudflare, both SOC 2 Type 2 attested) for platform-layer controls; and (c) GitHub Advanced Security and Dependabot for continuous dependency scanning on the source repositories.

---

### COMP-05

**Q:** Use this area to share information about your environment that will assist those who are assessing your company's data security program.

**Answer:** Key points for the reviewer:

1. **Operator status.** Adam Smith is a tenured UCSC faculty member and an existing school official under 34 CFR § 99.31(a)(1)(i)(A). He is bound by UC Electronic Communications Policy, UC IS-3, UCSC Administrative Procedures Applying to Disclosure of Information from Student Records (§IX.C written-form requirement), and other UC policies as a condition of employment.
2. **Inference.** BayLeaf routes managed Chat and standard API requests through OpenRouter ZDR. Chat offers proprietary and open-weight models. The standard API rejects unverifiable Hugging Face provenance (HTTP 403). Sealed clients verify Tinfoil's attestation and encrypt the model and body. Usage metadata can reveal the executed model. BayLeaf does not control Tinfoil's catalog. The API stores no prompts or completions and disables request tracing. See [operator access](SECURITY.md#who-can-read-prompts-and-responses).
3. **Data retained.** Chat stores accounts, conversation histories, group memberships and uploads in encrypted DigitalOcean PostgreSQL and Spaces. The administrator can read stored chats. Cloudflare D1 holds API key mappings and Durable Objects hold allowance meters. Daily jobs delete eligible conversations and sandboxes after 30 days of inactivity (90 before 2026-11-14). Account cleanup has a separate 18-calendar-month clock (`../chat/RETENTION.md`, `../api/RETENTION.md`).
4. **Authentication.** Interactive sign-in uses CILogon/InCommon (OIDC) and UCSC's MFA policy. Password login and direct signup are disabled. Eligible campus networks also have keyless API access through Campus Pass.
5. **Documentation.** See `SECURITY.md`, `FERPA.md`, `DEPENDENCIES.md` and the vulnerability reporting policy in `../SECURITY.md`.
6. **Permitted use.** UCSC's June 2026 technical security review cleared BayLeaf through P3. Users remain responsible for FERPA compliance in each use. P4 data is prohibited.

**Additional Information:**

---

### REQU-01

**Q:** Are you offering a cloud-based product?

**Answer:** Yes.

**Additional Information:** BayLeaf Chat runs on DigitalOcean App Platform (SFO region). BayLeaf API runs on Cloudflare Workers. Storage: DigitalOcean Managed PostgreSQL 17 and DO Spaces (S3-compatible, SFO2). API key mappings in Cloudflare D1.

---

### REQU-02

**Q:** Does your product or service have an interface?

**Answer:** Yes.

**Additional Information:** Chat has a web UI (Open WebUI) at `chat.bayleaf.dev` for end users. Admin functions (model/tool/function/user/group management) are exercised via the Open WebUI admin UI or the `owui-cli` tool. API exposes an OpenRouter-compatible HTTPS interface at `api.bayleaf.dev` with a small web console for self-service key provisioning.

---

### REQU-03

**Q:** Are you providing consulting services?

**Answer:** No.

**Additional Information:**

---

### REQU-04

**Q:** Does your solution have AI features, or are there plans to implement AI features in the next 12 months?

**Answer:** Yes. BayLeaf is primarily an AI service.

**Additional Information:** See the AI section below for detail.

---

### REQU-05

**Q:** Does your solution process protected health information (PHI) or any data covered by the Health Insurance Portability and Accountability Act (HIPAA)?

**Answer:** No. BayLeaf excludes PHI and has no BAA with any subprocessor.

**Additional Information:** Users are directed (via campus guidance and the Help model) not to enter PHI into BayLeaf. PHI use cases at UCSC should be served by campus-approved HIPAA-covered tools, not BayLeaf.

---

### REQU-06

**Q:** Is the solution designed to process, store, or transmit credit card information?

**Answer:** No.

**Additional Information:** BayLeaf is offered at no cost to users; there is no payment processing. Operator-side cloud bills to DigitalOcean, Cloudflare, OpenRouter, etc. are paid via UCSC procurement channels and do not involve user-facing PCI data.

---

### REQU-07

**Q:** Does operating your solution require the institution to operate a physical or virtual appliance in their own environment or to provide inbound firewall exceptions to allow your employees to remotely administer systems in the institution's environment?

**Answer:** No.

**Additional Information:** BayLeaf runs entirely on cloud infrastructure (DigitalOcean, Cloudflare). UCSC operates nothing on-premises for BayLeaf and is not asked to open any inbound firewall rules. Users access BayLeaf over standard outbound HTTPS.

---

### REQU-08

**Q:** Does your solution have access to personal or institutional data?

**Answer:** Yes. BayLeaf handles account details, user submissions and data from authorized tools.

**Additional Information:** BayLeaf has no standing SIS, Canvas or HR feed. Chat stores conversation history, which can include pasted records and tool results. Course provisioning can use Canvas roster names and emails to create accounts before students sign in (`../chat/DESIGN.md §1b`). UCSC cleared BayLeaf through P3 on technical grounds. Each disclosure of education records still requires a lawful basis under FERPA.

---

## Organization

<!-- The HECVAT template repeats several General Information questions at the start of each workbook tab. For brevity we answer each unique question once in the START HERE section and cross-reference below. -->

### GNRL-01..08 (repeat)

See START HERE section above.

### Documentation
### DOCU-01

**Q:** Do you have a well-documented business continuity plan (BCP), with a clear owner, that is tested annually?*

**Answer:** No formal annually-tested BCP at the BayLeaf layer.

**Additional Information:** Continuity depends on one faculty operator. See [wind-down](SECURITY.md#stored-data-and-deletion) and [handover](ACCOUNTS.md). DigitalOcean and Cloudflare maintain tested continuity plans as part of their SOC 2 programs.

---

### DOCU-02

**Q:** Do you have a well-documented disaster recovery plan (DRP), with a clear owner, that is tested annually?*

**Answer:** No formal annually-tested DRP, but a documented recovery procedure exists.

**Additional Information:** `../chat/DESIGN.md §6` ("Recovery Procedure") describes how to reconstruct BayLeaf Chat from the repository backup (app spec, model/tool/function JSON, PostgreSQL restore from DO managed backups). This has not been exercised as a full annual drill. DigitalOcean's managed PostgreSQL backups run on DO's schedule; the operator does not perform manual backup drills.

---

### DOCU-03

**Q:** Have you undergone a SSAE 18/SOC 2 audit?

**Answer:** No at the BayLeaf layer; yes at the upstream provider layer.

**Additional Information:** BayLeaf itself has not undergone a SOC 2 audit. The upstream hosting platforms (DigitalOcean with SOC 2 Type 2, and Cloudflare with SOC 2 Type 2 + ISO 27001) have recent audit reports available through their trust portals and are the basis for the datacenter and platform-level control assertions below.

---

### DOCU-04

**Q:** Do you conform with a specific industry standard security framework (e.g., NIST Cybersecurity Framework, CIS Controls, ISO 27001, etc.)?

**Answer:** Informally aligned with NIST CSF at the architectural level and with NIST AI RMF concepts for AI-specific controls; no formal attestation.

**Additional Information:** The operator is also bound to UC IS-3 as a UCSC employee, which is UC's institutional implementation of a security framework (aligned with NIST SP 800-53). `SECURITY.md` documents the substantive controls.

---

### DOCU-05

**Q:** Can you provide overall system and/or application architecture diagrams, including a full description of the data flow for all components of the system?

**Answer:** Yes.

**Additional Information:** The [security exhibit](SECURITY.md) describes data access and storage. `FERPA.md §5` diagrams OpenRouter and Tinfoil flows and the historical Google Cloud proposal. [Chat design](../chat/DESIGN.md) covers models, tools, filters and skills.

---

### DOCU-06

**Q:** Does your organization have a data privacy policy?

**Answer:** Yes. The landing page links to the [privacy notice](../PRIVACY.md). This repository tracks the [Chat](../chat/RETENTION.md) and [API](../api/RETENTION.md) schedules, [security exhibit](SECURITY.md) and [FERPA analysis](FERPA.md). UCSC privacy policies and UC's Statement of Privacy Values and Privacy Principles apply.

**Additional Information:**

---

### DOCU-07

**Q:** Do you have a documented, and currently implemented, employee onboarding and offboarding policy?

**Answer:** Not applicable at the BayLeaf layer (sole operator); yes at the institutional layer.

**Additional Information:** UCSC HR processes apply. If the operator leaves UCSC, the [wind-down](SECURITY.md#stored-data-and-deletion) and [handover plan](ACCOUNTS.md) apply.

---

### Assessment of Third Parties
### THRD-01

**Q:** Do you perform security assessments of third-party companies with which you share data?*

**Answer:** Informal: selected on the basis of published security posture; not a formal repeating assessment program.

**Additional Information:** Each subprocessor was selected in part based on published security documentation (SOC 2 reports, DPAs, contractual commitments). `DEPENDENCIES.md` records the selection rationale, political profile, and exit path for each dependency. There is no formal annual vendor re-assessment cycle.

---

### THRD-02

**Q:** Do you have contractual language in place with third parties governing access to institutional data?*

**Answer:** Yes. under each subprocessor's standard commercial terms and DPA.

**Additional Information:** See [the privacy notice](../PRIVACY.md#subprocessors) for provider access and terms.

- **DigitalOcean**: App Platform, Managed PostgreSQL 17, Spaces. Holds user accounts, conversation histories, file uploads. Under DO's published DPA.
- **Cloudflare**: Workers, D1, Durable Objects, KV, R2, DNS and TLS. Handles API traffic, key mappings, allowance meters and first-party telemetry under Cloudflare's published DPA.
- **OpenRouter** can read plaintext in transit and receives keyed API users' email for rate limiting. BayLeaf enables [Verified ZDR Only](https://openrouter.ai/blog/announcements/verified-zdr/) account-wide for managed Chat and standard API inference. Providers qualify through a quarterly independent audit or Stripe vendor security assessment. Source review verifies only that the API forces `provider.zdr: true` and `provider.data_collection: "deny"`.
  Assessors must confirm **All models, Verified ZDR only** and separately check **Safety Retention**. Keep every exception off (ZDR only for Google, OpenAI, All other models and any new groups). These exceptions can allow abuse-prevention retention even for unflagged content. Keep all Data Training options off, including publication and discounts. OpenRouter still permits retention of suspected child sexual abuse material for review, reporting and legal preservation. See [policy exceptions](../PRIVACY.md#subprocessors).
- **Tinfoil**: Active API Sealed confidential inference. The compatible client
  verifies attestation and encrypts the requested model and body; BayLeaf relays
  ciphertext and cannot inspect either. Non-streaming usage metadata may reveal
  the executed model. Tinfoil's current catalog lists only open-weight models,
  but BayLeaf does not independently enforce its composition.
- **CILogon / InCommon**: OIDC federation (email, name, eduPerson affiliation claim). Under InCommon federation terms that UCSC is already party to.
- **Daytona** hosts per-user sandboxes and can access files, managed agent history, credentials and proxy traffic. Sealed content remains encrypted in transit.
- **Tavily**: Search queries and URLs submitted from tool-use (web search and page-content extraction).
- **DeepInfra**: Inference provider via OpenRouter. Chat retired its direct key generator on 2026-09-24.
- **GitHub (Microsoft)** hosts code, issues and a build dependency. OpenChamber extension downloads and version checks expose network request metadata to GitHub.
- **Google** participates in campus sign-in through CILogon and hosts the shared Brace Drive identity. The optional `gws_toolkit` uses per-chat consent for personal Workspace access. Tokens stay in process memory, keyed by `(user_id, chat_id)`.

No custom DPAs or FERPA addenda are in place with these parties beyond their standard commercial terms. `FERPA.md §5` analyzes the contract stack in detail, including the UC-signed agreements already in force with Google that would govern a proposed direct Google Cloud integration.

---

### THRD-03

**Q:** Do the contracts in place with these third parties address liability in the event of a data breach?*

**Answer:** Yes. per each provider's standard commercial terms.

**Additional Information:** BayLeaf has not negotiated custom liability terms with any subprocessor. Each provider's standard DPA and breach-notification clauses apply. `FERPA.md §5.2` notes that a proposed direct Google Cloud integration would, by inheriting UCSC's 2024 Customer Affiliate Agreement and the 2025 Google Cloud Enterprise Addendum, provide institutionally-negotiated enhanced liability caps ($20M data-breach cap, $10M cyber/privacy insurance) that are not available on BayLeaf's current OpenRouter-routed path.

---

### THRD-04

**Q:** Do you have an implemented third-party management strategy?*

**Answer:** Yes, documented.

**Additional Information:** `DEPENDENCIES.md` catalogs every external dependency in the stack, with the following per-dependency fields: provider, owner, political profile, exit path, and switch cost. This is the operational third-party management artifact. It is re-reviewed and updated as the service evolves; the audit explicitly tracks ownership changes (e.g. GitHub's August 2025 loss of operational independence, KKR's 2024 acquisition of Canvas/Instructure, Tavily's 2026 acquisition by Nebius Group).

---

### THRD-05

**Q:** Do you have a process and implemented procedures for managing your hardware supply chain (e.g., telecommunications equipment, export licensing, computing devices)?

**Answer:** Not applicable. no operator-managed hardware.

**Additional Information:** BayLeaf operates no physical hardware. All compute, storage, and networking are provided by upstream cloud providers. Hardware supply chain risk sits within those providers (DigitalOcean, Cloudflare) and is covered by their SOC 2 programs.

---

### Change Management
### CHNG-01

**Q:** Will the institution be notified of major changes to your environment that could impact the institution's security posture?*

**Answer:** Yes.

**Additional Information:** UCSC ITS/ISO will be notified directly of material security-relevant changes (e.g. a change of identity provider, a new subprocessor with data access, a change in ZDR policy, a security incident). Routine changes (model catalog updates, tool additions, new curated workspace models) are visible in the public GitHub repository.

---

### CHNG-02

**Q:** Does the system support client customizations from one release to another?*

**Answer:** Not applicable. single-tenant campus service with no per-customer customization.

**Additional Information:** There is one BayLeaf deployment for the UCSC campus. Per-group access controls (invite-code groups, course groups) are operational customizations, not software customizations.

---

### CHNG-03

**Q:** Do you have an implemented system configuration management process (e.g., secure "gold" images, etc.)?*

**Answer:** Yes, at the platform level.

**Additional Information:** OWUI runs from the pinned upstream image `ghcr.io/open-webui/open-webui` (version pinned in `doctl apps spec`). The app spec, model/tool/function configurations, and OWUI secrets are backed up in the GitHub repository (see `../chat/DESIGN.md §6`). Workers code and configuration for the API are similarly under Git.

---

### CHNG-04

**Q:** Do you have a documented change management process?

**Answer:** Yes.

**Additional Information:** `AGENTS.md` files in the repo document the git workflow ("deploy first, commit later"); `../chat/AGENTS.md` documents the OWUI change process (edit via admin UI or `owui-cli`, reconcile to repo, `git diff`). All changes are tracked in the public `bayleaf-ucsc/bayleaf` GitHub repository.

---

### CHNG-05

**Q:** Does your change management process minimally include authorization, impact analysis, testing, and validation before moving changes to production?

**Answer:** Partially, informally.

**Additional Information:** Breaking or risky changes are tested in the operator's personal OWUI instance (`chat.adamsmith.as`) before promotion to `chat.bayleaf.dev` when practical. For low-risk changes, "deploy first, commit later" is the documented workflow. There is no separate change-approval authority because the operator is sole administrator.

---

### CHNG-06

**Q:** Does your change management process verify that all required third-party libraries and dependencies are still supported with each major change?

**Answer:** Yes.

**Additional Information:** GitHub Advanced Security with Dependabot is enabled on the source repository (`bayleaf-ucsc/bayleaf`). Flagged vulnerabilities are resolved by upstream bumps or fixes, not silenced. OWUI version pins are reviewed before upgrade per `../chat/AGENTS.md` ("Don't deploy OWUI version upgrades without checking the changelog for breaking changes").

---

### CHNG-07

**Q:** Do you have policy and procedure, currently implemented, managing how critical patches are applied to all systems and applications?

**Answer:** Yes. tracked via Dependabot and manual upstream monitoring; patches applied on a best-effort basis.

**Additional Information:** OWUI upstream releases are monitored. DigitalOcean and Cloudflare handle underlying infrastructure patching.

---

### CHNG-08

**Q:** Have you implemented policies and procedures that guide how security risks are mitigated until patches can be applied?

**Answer:** Yes, ad hoc.

**Additional Information:** Mitigations used historically include: disabling the affected feature, tightening rate limits (`rate_limit_filter`), deactivating affected workspace models, and temporary `OAUTH_BLOCKED_GROUPS` patterns to protect sensitive groups during transitions.

---

### CHNG-09

**Q:** Do clients have the option to not participate in or postpone an upgrade to a new release?

**Answer:** Not applicable. no client-specific versioning.

**Additional Information:** One shared deployment.

---

### CHNG-10

**Q:** Do you have a fully implemented solution support strategy that defines how many concurrent versions you support?

**Answer:** One version supported at a time.

**Additional Information:** 100% of users are on the current pinned OWUI version at any given time.

---

### CHNG-11

**Q:** Do you have a release schedule for product updates?

**Answer:** No fixed schedule; updates pushed as needed.

**Additional Information:** OWUI upstream is updated when there is a compelling reason (security fix, desired feature, deprecation). Tool and model changes can ship more frequently.

---

### CHNG-12

**Q:** Do you have a technology roadmap, for at least the next two years, for enhancements and bug fixes for the solution being assessed?

**Answer:** Partial. no formal multi-year roadmap document.

**Additional Information:** Near-term direction is visible in the repository's open issues. `FERPA.md §5.2` preserves the direct Google Cloud integration via Vertex AI as comparative historical analysis: a private admin-only proof of concept previously existed, but Vertex is now disabled. Bedrock and NRP are also disabled. Longer-term direction is shaped by the UCSC AI Council's evolving positions on campus AI tools.

---

### CHNG-13

**Q:** Can solution updates be completed without institutional involvement (i.e., technically or organizationally)?

**Answer:** Yes.

**Additional Information:** The operator deploys updates without requiring action from UCSC ITS or campus users.

---

### CHNG-14

**Q:** Are upgrades or system changes installed during off-peak hours or in a manner that does not impact the customer?

**Answer:** Yes, best-effort.

**Additional Information:** DigitalOcean App Platform rolling deploys minimize downtime. Disruptive changes are timed outside peak usage when practical.

---

### CHNG-15

**Q:** Do procedures exist to provide that emergency changes are documented and authorized (including after-the-fact approval)?

**Answer:** Yes. via the public git history.

**Additional Information:** "Deploy first, commit later" means emergency changes are made to the live service immediately and reconciled to the repository after. The git log serves as the audit trail.

---

### CHNG-16

**Q:** Do you have a systems management and configuration strategy that encompasses servers, appliances, cloud services, applications, and mobile devices (company and employee owned)?

**Answer:** Yes (solo-operator scope).

**Additional Information:** Cloud services managed via `doctl` (DigitalOcean) and `wrangler` (Cloudflare). OWUI configuration via `owui-cli`. No servers, appliances, or corporate mobile devices to manage. The operator's own devices sit within UCSC's employee-device policy framework.

---

### Policies, Processes, and Procedures
### PPPR-01

**Q:** Do you have a documented patch management process?*

**Answer:** Yes. see CHNG-06/07. Continuous dependency scanning via Dependabot; upstream monitoring for OWUI and Workers runtime; platform-level patching delegated to DigitalOcean and Cloudflare.

**Additional Information:**

---

### PPPR-02

**Q:** Can your organization comply with institutional policies on privacy and data protection with regard to users of institutional systems, if required?*

**Answer:** Yes.

**Additional Information:** The operator is already bound by UCSC privacy policy and UC IS-3 as a condition of employment. BayLeaf's architectural choices (ZDR-only plaintext inference, client-verified confidential inference for API Sealed, no PHI/PCI, no data sale, no training on user input) align with those obligations.

---

### PPPR-03

**Q:** Is your company subject to the institution's geographic region's laws and regulations?*

**Answer:** Yes. Jurisdiction: State of California, United States.

**Additional Information:** As a UC Santa Cruz faculty member operating a service for UCSC, the operator is within California and US federal jurisdiction.

---

### PPPR-04

**Q:** Can you accommodate encryption requirements using open standards?

**Answer:** Yes.

**Additional Information:** TLS 1.2+ for all transport (Cloudflare-terminated for `chat.bayleaf.dev` and `api.bayleaf.dev`). At-rest encryption uses AES-256 via DigitalOcean Managed PostgreSQL, DO Spaces, and Cloudflare D1: all industry-standard open algorithms.

---

### PPPR-05

**Q:** Do you have a documented systems development life cycle (SDLC)?

**Answer:** Informal.

**Additional Information:** The repository's `AGENTS.md` files document development conventions (deploy-first-commit-later, security-first dependency policy, no secrets in repo). No formal SDLC document at the scale of a mature enterprise vendor.

---

### PPPR-06

**Q:** Do you perform background screenings or multi-state background checks on all employees prior to their first day of work?

**Answer:** Not applicable at the BayLeaf layer. The sole operator has been vetted through UCSC's academic hiring processes.

**Additional Information:**

---

### PPPR-07

**Q:** Do you require new employees to fill out agreements and review policies?

**Answer:** Not applicable (sole operator, already bound by UCSC employment agreements).

**Additional Information:**

---

### PPPR-08

**Q:** Do you have a documented information security policy?

**Answer:** Yes. `SECURITY.md` is the security exhibit. Plus repo-root `SECURITY.md` covers vulnerability reporting.

**Additional Information:**

---

### PPPR-09

**Q:** Are information security principles designed into the product lifecycle?

**Answer:** Yes.

**Additional Information:** The proxy keeps provider keys from users and rejects unverifiable plaintext model provenance. Tinfoil controls the Sealed catalog. Callers control API instructions. Chat uses SSO and per-model tool bindings. One administrator manages credentials outside the repository. See [access controls](SECURITY.md#access-and-spending-controls).

---

### PPPR-10

**Q:** Will you comply with applicable breach notification laws?

**Answer:** Yes.

**Additional Information:** California breach notification requirements apply. Breaches affecting UCSC users would additionally be reported to UCSC ISO per standard campus incident procedures.

---

### PPPR-11

**Q:** Do you have an information security awareness program?

**Answer:** Not applicable (sole operator).

**Additional Information:** Operator-level security awareness is maintained through UCSC's mandatory Cybersecurity Awareness Training (UC-wide, annual) and active participation in campus AI governance (UCSC AI Council).

---

### PPPR-12

**Q:** Is security awareness training mandatory for all employees?

**Answer:** Yes. for the sole operator, via UCSC's annual mandatory training.

**Additional Information:**

---

### PPPR-13

**Q:** Do you have process and procedure(s) documented, and currently followed, that require a review and update of the access list(s) for privileged accounts?

**Answer:** Yes at the platform level. The single privileged account is the operator. No other privileged accounts exist.

**Additional Information:** See `ACCOUNTS.md` for the credential inventory and handover plan.

---

### PPPR-14

**Q:** Do you have documented, and currently implemented, internal audit processes and procedures?

**Answer:** No formal internal audit at the BayLeaf layer.

**Additional Information:** The service is publicly auditable via its public repositories. Subprocessor SOC 2 reports provide external audit coverage at the platform layer.

---

### PPPR-15

**Q:** Does your organization have physical security controls and policies in place?

**Answer:** Delegated to cloud providers. BayLeaf has no physical presence.

**Additional Information:** DigitalOcean and Cloudflare datacenter physical security is covered by their SOC 2 Type 2 reports. The operator's own workstation is UCSC-managed or operates within UCSC's remote-work policy.

---

## Product

### GNRL / REQU (repeat)

See START HERE section.

### Authentication, Authorization, and Account Management
### AAAI-01

**Q:** Does your solution support single sign-on (SSO) protocols for user and administrator authentication?*

**Answer:** Yes. Interactive sign-in requires SSO. The API also accepts credentials and offers keyless Campus Pass on eligible networks.

**Additional Information:** Chat uses OIDC via CILogon (InCommon Federation), with UCSC's IdP preselected (`urn:mace:incommon:ucsc.edu`). `ENABLE_LOGIN_FORM=false`: there is no password login for anyone, including the administrator. Administrator access uses the same OIDC flow.

---

### AAAI-02

**Q:** For customers not using SSO, does your solution support local authentication protocols for user and administrator authentication?*

**Answer:** Not applicable. local authentication is disabled.

**Additional Information:** See AAAI-01. No bypass exists.

---

### AAAI-03..05

**Q:** Password complexity enforcement / limitations / reset procedures for non-SSO users.

**Answer:** Not applicable. no non-SSO users exist.

**Additional Information:** Any local passwords that might exist in the OWUI user table (e.g. for placeholder student accounts used in pre-provisioning, set to the literal string `placeholder-no-login`) cannot be used to log in because `ENABLE_LOGIN_FORM=false`. See `../chat/DESIGN.md §1b` for the placeholder-account workflow.

---

### AAAI-06

**Q:** Does your organization participate in InCommon or another eduGAIN-affiliated trust federation?*

**Answer:** Yes.

**Additional Information:** Authentication is performed via CILogon, which is operated by Internet2 and federated with InCommon (the US R&E federation, eduGAIN-affiliated). UCSC is the asserting IdP for BayLeaf users: the API rejects logins whose CILogon `idp` claim is not `urn:mace:incommon:ucsc.edu`; Chat preselects that IdP and enforces the `@ucsc.edu` email domain, but does not yet check the `idp` claim.

---

### AAAI-07

**Q:** Are there any passwords/passphrases hard-coded into your systems or solutions?*

**Answer:** No.

**Additional Information:** All secrets (OAuth client secret, `WEBUI_SECRET_KEY`, S3 keys, API provider keys, OpenRouter keys, Canvas tokens, etc.) live in DigitalOcean encrypted environment variables, Cloudflare Worker secrets, or OWUI admin "valves", never in committed source. The one pseudo-password that does exist is the literal string `placeholder-no-login` written into placeholder student accounts (see AAAI-03..05); it is not a credential because local login is disabled and it is documented as non-secret.

---

### AAAI-08

**Q:** Are you storing any passwords in plaintext?*

**Answer:** No.

**Additional Information:** OWUI uses bcrypt for any stored password hashes. The only "plaintext" value in the user table is the `placeholder-no-login` marker on pre-provisioned accounts, which is explicitly not a credential; see AAAI-07.

---

### AAAI-09

**Q:** Are audit logs available that include AT LEAST all of the following: login, logout, actions performed, and source IP address?*

**Answer:** Yes, with caveats.

**Additional Information:** OWUI records authentication and user events. DigitalOcean retains application and access logs, including source IP, for roughly seven days. Cloudflare edge logs contain request metadata. BayLeaf disables API Worker observability and request tracing.

---

### AAAI-10

**Q:** Describe or provide a reference to the (a) system capability to log security/authorization changes, as well as user and administrator security events; and (b) all requirements necessary to implement logging and monitoring on the system; and (c) information about SIEM/log collector usage.

**Answer:**

(a) OWUI logs authentication events (OIDC login success/failure via CILogon), authorization changes (group membership changes, access-grant changes on models/tools/functions) via admin-panel events, and user actions (conversation creation/deletion, tool invocations, model selection).

(b) DigitalOcean and Cloudflare retain platform logs by default. API Worker observability is disabled. BayLeaf configures aggregate operational telemetry separately.

(c) No SIEM or external log collector is integrated. Logs are retained at their respective platform defaults. If UCSC ITS requires forwarding to a campus SIEM, this is feasible via DO App Platform's log-forwarding integrations.

**Additional Information:**

---

### AAAI-11

**Q:** Can you provide the institution documentation regarding the retention period for those logs, how logs are protected, and whether they are accessible to the customer (and if so, how)?*

**Answer:**

- **Retention:** Approximately seven days for DigitalOcean application logs and 72 hours for Cloudflare edge logs. Separate first-party operational telemetry has a 90-day active maximum.
- **Protection:** Logs are accessible only to the operator via authenticated DO and Cloudflare admin interfaces. DO and Cloudflare encrypt logs at rest as part of their SOC 2 program.
- **Institution access:** UCSC ITS/ISO can be granted visibility on request. There is no general customer log portal today because there is only one institutional customer (UCSC) and one administrator (the operator).

**Additional Information:**

---

### AAAI-12

**Q:** For customers not using SSO, does your application support integration with other authentication and authorization systems?

**Answer:** N/A. SSO is required.

**Additional Information:**

---

### AAAI-13

**Q:** Do you allow the customer to specify attribute mappings for any needed information beyond a user identifier?

**Answer:** Yes. configured via the OWUI app spec environment variables (`OAUTH_SCOPES`, `OAUTH_GROUPS_CLAIM`, `OAUTH_GROUPS_SEPARATOR`).

**Additional Information:** Current mapping: `openid`, `email`, `profile`, `org.cilogon.userinfo` scopes are requested; `affiliation` (eduPerson-equivalent, semicolon-separated) is the group claim. See `../chat/DESIGN.md §1` and §1a.

---

### AAAI-14

**Q:** For customers not using SSO, does your application support directory integration for user accounts?

**Answer:** N/A.

**Additional Information:**

---

### AAAI-15

**Q:** Does your solution support any of the following web SSO standards: SAML2 (with redirect flow), OIDC, CAS, or other?

**Answer:** Yes. OIDC via CILogon.

**Additional Information:** CILogon itself federates to UCSC's SAML IdP. OWUI's implementation is provider-agnostic (`OPENID_PROVIDER_URL` points at any `.well-known/openid-configuration`).

---

### AAAI-16

**Q:** Do you support differentiation between email address and user identifier?

**Answer:** Yes. OWUI distinguishes the OIDC `sub` (persistent subject identifier from CILogon) from the `email` claim.

**Additional Information:** `OAUTH_MERGE_ACCOUNTS_BY_EMAIL=true` is used to support the placeholder-account merge flow (see `../chat/DESIGN.md §1b`); `OAUTH_UPDATE_EMAIL_ON_LOGIN` is intentionally unset so a stored email is not clobbered by a later CILogon claim.

---

### AAAI-17

**Q:** For customers not using SSO, does your application and/or user frontend/portal support multifactor authentication?

**Answer:** N/A. MFA is provided by UCSC's IdP upstream of CILogon (Duo).

**Additional Information:** Because all authentication flows through the UCSC IdP via CILogon, MFA posture matches whatever UCSC requires of the user's campus account. BayLeaf does not hold MFA enrollment itself.

---

### AAAI-18

**Q:** Does your application automatically lock the session or log out an account after a period of inactivity?

**Answer:** Yes. OWUI enforces JWT session timeouts per `WEBUI_SECRET_KEY`-signed tokens.

**Additional Information:** OWUI sessions expire and require OIDC renewal. API browser cookies last 24 hours. API keys are independently revocable and are removed at account retirement, normally eligible after 18 calendar months of inactivity (`../api/RETENTION.md`).

---

### Data
### DATA-01

**Q:** Will the institution's data be stored on any devices configured with non-RFC 1918 (i.e., publicly routable) IP addresses?*

**Answer:** Data is stored in managed cloud services (DigitalOcean Managed PostgreSQL, DO Spaces, Cloudflare D1), not on devices with directly-routable public IPs. All database access is TLS-protected and authenticated; public ingress to application-layer components is terminated at TLS with authentication required.

**Additional Information:**

---

### DATA-02

**Q:** Is the transport of sensitive data encrypted using security protocols/algorithms (e.g., system-to-client)?*

**Answer:** Yes. TLS 1.2+ everywhere.

**Additional Information:** User → Cloudflare: TLS terminated at Cloudflare edge (TLS 1.2+/1.3). Cloudflare → DO: TLS. OWUI → OpenRouter: TLS. OWUI → DO managed PostgreSQL: TLS. Worker → D1: platform-internal, Cloudflare-managed. No plaintext data transport.

---

### DATA-03

**Q:** Is the storage of sensitive data encrypted using security protocols/algorithms (e.g., disk encryption, at-rest, files, and within a running database)?*

**Answer:** Yes.

**Additional Information:**

- DigitalOcean Managed PostgreSQL: encrypted at rest per DO's [managed-database security model](https://www.digitalocean.com/security/shared-responsibility-model-managed-databases).
- DigitalOcean Spaces: AES-256 at rest per DO's [Spaces security model](https://www.digitalocean.com/security/shared-responsibility-model-spaces).
- Cloudflare D1: encrypted at rest per [Cloudflare's D1 data-security documentation](https://developers.cloudflare.com/d1/reference/data-security/).
- Daytona sandbox volumes: encrypted at rest per Daytona's security documentation.

---

### DATA-04

**Q:** Do all cryptographic modules in use in your solution conform to the Federal Information Processing Standards (FIPS PUB 140-2 or 140-3)?*

**Answer:** Not validated at the BayLeaf layer.

**Additional Information:** BayLeaf relies on standard cloud-provider cryptography (OpenSSL/BoringSSL on DigitalOcean, Cloudflare's edge TLS stack, AES-256 at-rest via provider-managed keys). Some upstream providers maintain FIPS-validated modules for subsets of their services (DigitalOcean, Cloudflare); BayLeaf does not assert FIPS 140-2/140-3 conformance as an independent compliance claim.

---

### DATA-05

**Q:** Will the institution's data be available within the system for a period of time at the completion of this contract?*

**Answer:** Users can export surviving conversations through Open WebUI. The operator commits to giving UCSC at least 90 days' notice before shutdown. Ordinary retention continues during that period, including deletion after 30 days of chat inactivity unless a hold applies.

**Additional Information:** Users must export before shutdown. The operator then [destroys databases and object storage](SECURITY.md#stored-data-and-deletion).

---

### DATA-06

**Q:** Are ownership rights to all data, inputs, outputs, and metadata retained even through a provider acquisition or bankruptcy event?*

**Answer:** Yes. users retain ownership of their inputs and outputs.

**Additional Information:** BayLeaf does not claim ownership of user data. The operator has no saleable interest in user data to transfer in an acquisition/bankruptcy scenario. The service itself is not saleable: it is a faculty-operated artifact, not a business.

---

### DATA-07

**Q:** Do backups containing the institution's data ever leave the institution's data zone either physically or via network routing?*

**Answer:** No.

**Additional Information:** DigitalOcean managed backups stay within DigitalOcean's infrastructure (SFO region). The operator does not take copies of backups off-platform.

---

### DATA-08

**Q:** Is media used for long-term retention of business data and archival purposes stored in a secure, environmentally protected area?*

**Answer:** Yes. delegated to DigitalOcean. No operator-held media.

**Additional Information:** All long-term retention is on DO-managed storage (covered by DO's SOC 2 physical security controls).

---

### DATA-09

**Q:** At the completion of this contract, will data be returned to the institution and/or deleted from all your systems and archives?

**Answer:** Data is deleted on a published schedule during normal operations (30-day rolling inactivity retention on conversations and sandboxes, effective 2026-11-14, 90 days before then; see `../chat/RETENTION.md` and `../api/RETENTION.md`). On service wind-down, remaining data is destroyed rather than returned or transferred. Per-user export is available at any time via OWUI's chat-export UI.

**Additional Information:**

---

### DATA-10

**Q:** Can the institution extract a full or partial backup of data?

**Answer:** Partial: individual users can export their conversations via the OWUI UI. No tenant-wide export tool is built in, but the operator can produce a full database export to UCSC ITS on request.

**Additional Information:**

---

### DATA-11

**Q:** Do current backups include all operating system software, utilities, security software, application software, and data files necessary for recovery?

**Answer:** Yes. The combination of the pinned OWUI Docker image, the DO app spec (backed up in the repo), the model/tool/function JSON (backed up in `../chat/`), and DO's PostgreSQL backups is sufficient for a complete rebuild per the recovery procedure in `../chat/DESIGN.md §6`.

**Additional Information:**

---

### DATA-12

**Q:** Are you performing off-site backups (i.e., digitally moved off site)?

**Answer:** Not performed by the operator; DigitalOcean's managed-backup service handles off-host replication within its SOC 2 boundary.

**Additional Information:**

---

### DATA-13

**Q:** Are physical backups taken off-site?

**Answer:** Not applicable.

**Additional Information:**

---

### DATA-14

**Q:** Are data backups encrypted?

**Answer:** Yes. encrypted at rest by DigitalOcean per their managed-database security model.

**Additional Information:**

---

### DATA-15

**Q:** Do you have a media handling process that is documented and currently implemented that meets established business needs and regulatory requirements, including end-of-life, repurposing, and data-sanitization procedures?

**Answer:** Delegated to cloud providers. BayLeaf handles no physical media.

**Additional Information:** DO and Cloudflare media-sanitization practices are covered by their respective SOC 2 attestations.

---

### DATA-16

**Q:** Does the process described in DATA-15 adhere to DoD 5220.22-M and/or NIST SP 800-88 standards?

**Answer:** Per the upstream provider's SOC 2 controls. Not independently asserted by BayLeaf.

**Additional Information:**

---

### DATA-17

**Q:** Does your staff (or third party) have access to institutional data (e.g., financial, PHI, or other sensitive information) through any means?

**Answer:** The sole operator has administrative access to the OWUI database (conversation histories, user accounts, access grants) and to Cloudflare D1 (API key mappings) for operational reasons: troubleshooting, abuse response, and incident handling.

**Additional Information:** The sole administrator accesses user content only when needed for operations.

---

### DATA-18

**Q:** Do you have a documented and currently implemented strategy for securing employee workstations when they work remotely?

**Answer:** The sole operator works from UCSC-managed or policy-compliant devices with FileVault at-rest encryption, auto-lock, and campus-mandated security controls.

**Additional Information:**

---

### DATA-19

**Q:** Does the environment provide for dedicated single-tenant capabilities? If not, describe how your solution or environment separates data from different customers.

**Answer:** Effectively single-tenant: BayLeaf has one institutional customer (UCSC). The service is not multi-tenant; per-user isolation within UCSC is enforced by OWUI's authorization model (user/group/access-grant checks on every request).

**Additional Information:**

---

### DATA-20

**Q:** Are ownership rights to all data, inputs, outputs, and metadata retained by the institution?

**Answer:** Yes. see DATA-06.

**Additional Information:**

---

### DATA-21

**Q:** In the event of imminent bankruptcy, closing of business, or retirement of service, will you provide 90 days for customers to get their data out of the system and migrate applications?

**Answer:** Yes. The operator commits to at least 90 days' notice to UCSC before shutdown. Users can export remaining chats in Open WebUI during that period. Ordinary retention continues.

**Additional Information:**

---

### DATA-22

**Q:** Are involatile backup copies made according to predefined schedules and securely stored and protected?

**Answer:** Yes, via DigitalOcean managed-database backups.

**Additional Information:** DigitalOcean uses daily PostgreSQL backups and continuous write-ahead logs for point-in-time recovery. Deleted rows can remain in recovery copies for seven days. The operator does not scrub backups manually. Conversations and sandboxes expire after 30 inactive days (90 before 2026-11-14). API account retirement removes active and revoked keys after eligibility checks at 18 calendar months of inactivity. API session cookies last 24 hours and Cloudflare edge logs about 72 hours. See `../chat/RETENTION.md` and `../api/RETENTION.md`.

---

### DATA-23

**Q:** Do you have a cryptographic key management process that is documented and currently implemented, for all system components?

**Answer:** Yes, in the form of platform-native secret management at each layer.

**Additional Information:** See [credential custody](SECURITY.md#credential-custody):

- **DigitalOcean encrypted environment variables** for: `WEBUI_SECRET_KEY` (session signing), `OAUTH_CLIENT_SECRET`, `S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY`, `DATABASE_URL`.
- **Cloudflare Worker secrets** for: OpenRouter provisioning key, Tinfoil inference/admin keys, CILogon client secret, Daytona API key, campus-pool OpenRouter key.
- **OWUI admin valves** for tool-layer keys (Tavily, Daytona, Canvas, GitHub, Google OAuth client).
- **Rotation:** Keys are rotated on suspected compromise, on provider key-lifecycle events, or on operator-initiated schedules. No automated rotation in place for provider-issued keys.

---

## Infrastructure

### Application/Service Security
### APPL-01

**Q:** Are access controls for institutional accounts based on structured rules, such as RBAC, ABAC, or PBAC?*

**Answer:** Yes. RBAC + ABAC.

**Additional Information:** OWUI enforces role-based access (admin/user) plus attribute/group-based access via `access_grants` on models, tools, and skills. Groups are populated by (a) OAuth-sync from the CILogon `affiliation` claim (e.g. `Faculty@ucsc.edu`, `Student@ucsc.edu`) and (b) manually-managed namespaced groups (`legacy:*`, `course:*`, `access:*`, `admin:*`) protected from OAuth-sync clobbering via `OAUTH_BLOCKED_GROUPS`. See `../chat/DESIGN.md §1a`.

---

### APPL-02

**Q:** Are you using a web application firewall (WAF)?*

**Answer:** Yes. Cloudflare WAF fronts both `chat.bayleaf.dev` and `api.bayleaf.dev`.

**Additional Information:** Cloudflare's managed WAF ruleset is enabled, including the OWASP core ruleset equivalent. `CORS_ALLOW_ORIGIN` is explicitly set to `https://chat.bayleaf.dev` (no wildcard).

---

### APPL-03

**Q:** Are only currently supported operating system(s), software, and libraries leveraged by the system(s)/application(s) that will have access to institution's data?*

**Answer:** Yes.

**Additional Information:** OWUI runs from the pinned upstream Docker image on a currently-supported version. DigitalOcean App Platform base runtimes are provider-maintained. Worker runtime is the currently-supported Cloudflare Workers runtime. Dependencies are tracked by Dependabot and updated regularly.

---

### APPL-04

**Q:** Does your application require access to location or GPS data?*

**Answer:** No.

**Additional Information:** BayLeaf does not request geolocation. IP-level source is visible for logging (and used for the Campus Pass IP-range check in the API: Cloudflare `CF-Connecting-IP` compared against UCSC's published CIDR ranges).

---

### APPL-05

**Q:** Does your application provide separation of duties between security administration, system administration, and standard user functions?*

**Answer:** Partial. OWUI distinguishes the admin role from standard users. Within the admin role, however, all security-administrative and system-administrative functions are held by the sole operator; no further separation is possible in a single-operator service.

**Additional Information:**

---

### APPL-06

**Q:** Do you subject your code to static code analysis and/or static application security testing prior to release?*

**Answer:** Yes. GitHub Advanced Security (code scanning + secret scanning) and Dependabot are enabled on both source repositories, with findings resolved by fix rather than silenced.

**Additional Information:** See `DEPENDENCIES.md` for the dependency audit rationale.

---

### APPL-07

**Q:** Do you have software testing processes (dynamic or static) that are established and followed?*

**Answer:** Yes, at a scale appropriate to a solo-operator service. Static: as in APPL-06. Dynamic: behavioral testing via the operator's personal OWUI (`chat.adamsmith.as`) before promotion to production when feasible.

**Additional Information:**

---

### APPL-08

**Q:** Are access controls for staff within your organization based on structured rules, such as RBAC, ABAC, or PBAC?

**Answer:** Yes. there is one staff member (the operator), who holds admin on all systems via OIDC. Third-party personnel with access: none.

**Additional Information:**

---

### APPL-09

**Q:** Does the system provide data input validation and error messages?

**Answer:** Yes, at OWUI and Worker layers.

**Additional Information:** OWUI validates JSON schemas on admin API endpoints and model/tool specifications. The API validates OpenAI-compatible request schemas before forwarding plaintext traffic to OpenRouter. On Sealed routes it validates encryption and routing headers and rejects malformed or unencrypted protocol traffic without parsing or schema-validating the encrypted body. For AI-specific input handling, see AISC-04 in the AI section.

---

### APPL-10

**Q:** Do you have a process and implemented procedures for managing your software supply chain (e.g., libraries, repositories, frameworks, etc.)?

**Answer:** Yes.

**Additional Information:** GitHub Advanced Security + Dependabot monitor the declared dependency set. OWUI upstream image pin is reviewed before bumps. `DEPENDENCIES.md` is the running ledger of supply-chain decisions with per-dependency exit paths. One supply-chain note: the OWUI container build fetches a data-retention cleanup script from GitHub at build time; this is reviewed and pinned to the expected path in the BayLeaf-controlled repository.

---

### APPL-11

**Q:** Have your developers been trained in secure coding techniques?

**Answer:** Yes. sole developer has formal training through doctoral research and academic experience in software systems; annual UCSC cybersecurity awareness training; active participation in campus security governance via the UCSC AI Council.

**Additional Information:**

---

### APPL-12

**Q:** Was your application developed using secure coding techniques?

**Answer:** Yes, for BayLeaf-authored code. BayLeaf is substantially built on upstream software (OWUI, Workers-runtime primitives); that software is out of BayLeaf's direct development scope but is monitored for security releases.

**Additional Information:**

---

### APPL-13

**Q:** If mobile, is the application available from a trusted source (e.g., App Store, Google Play Store)?

**Answer:** N/A. No dedicated mobile app. The web interface is responsive and usable from mobile browsers.

**Additional Information:**

---

### APPL-14

**Q:** Do you have a fully implemented policy or procedure that details how your employees obtain administrator access to institutional instance of the application?

**Answer:** Sole-operator: administrator access is held by the operator by default via OIDC. No other persons are granted admin access.

**Additional Information:**

---

### Datacenter
### DCTR-01

**Q:** Select your hosting option.

**Answer:** Public cloud (IaaS/PaaS): DigitalOcean App Platform (SFO region) for Chat, Spaces (SFO2) for uploads and Managed PostgreSQL for relational storage. The API uses Cloudflare Workers, D1 for key mappings and Durable Objects for allowance meters.

**Additional Information:** BayLeaf operates no datacenters. All DCTR answers rely on the SOC 2 Type 2 audits of the upstream providers.

---

### DCTR-02

**Q:** Is a SOC 2 Type 2 report available for the hosting environment?

**Answer:** Yes. DigitalOcean maintains a SOC 2 Type 2 report; Cloudflare maintains SOC 2 Type 2 and ISO 27001. Reports are available through each provider's trust portal.

**Additional Information:**

---

### DCTR-03

**Q:** Are you generally able to accommodate storing each institution's data within its geographic region?

**Answer:** Partially. Chat uses DigitalOcean's US regions (SFO/SFO2). BayLeaf serves UCSC and does not guarantee US residency across all providers.

**Additional Information:**

---

### DCTR-04

**Q:** Are the data centers staffed 24 hours a day, seven days a week?

**Answer:** Yes, at the upstream provider. DO and Cloudflare datacenters are 24×7 staffed per their SOC 2 controls.

**Additional Information:**

---

### DCTR-05

**Q:** Are your servers separated from other companies via a physical barrier, such as a cage or hard walls?

**Answer:** Per upstream-provider data-center controls. BayLeaf uses shared cloud infrastructure; physical-cage isolation is not contracted.

**Additional Information:**

---

### DCTR-06

**Q:** Does a physical barrier fully enclose the physical space, preventing unauthorized physical contact with any of your devices?*

**Answer:** Per upstream provider physical security controls (documented in DO and Cloudflare SOC 2 reports).

**Additional Information:**

---

### DCTR-07

**Q:** Are your primary and secondary data centers geographically diverse?

**Answer:** DO Managed PostgreSQL provides primary + standby within the SFO region. Cross-region redundancy is not currently configured (single-region deployment); DO's managed-service SLAs provide the recovery posture within region.

**Additional Information:**

---

### DCTR-08

**Q:** Is the service hosted in a high-availability environment?

**Answer:** Yes. DO App Platform runs managed with automatic restart; Cloudflare Workers is globally redundant by design; DO Managed PostgreSQL runs with standby.

**Additional Information:**

---

### DCTR-09

**Q:** Is redundant power available for all data centers where institutional data will reside?

**Answer:** Yes, per upstream provider SOC 2 controls.

**Additional Information:**

---

### DCTR-10

**Q:** Are redundant power strategies tested?*

**Answer:** Per upstream provider SOC 2 controls.

**Additional Information:**

---

### DCTR-11

**Q:** Does the center where the data will reside have cooling and fire-suppression systems that are active and regularly tested?

**Answer:** Yes, per upstream provider SOC 2 controls.

**Additional Information:**

---

### DCTR-12

**Q:** Do you have Internet Service Provider (ISP) redundancy?

**Answer:** Yes, via Cloudflare's multi-homed edge and DO's datacenter network. Not separately provisioned by BayLeaf.

**Additional Information:**

---

### DCTR-13

**Q:** Does every data center where the institution's data will reside have multiple telephone company or network provider entrances to the facility?

**Answer:** Per upstream provider SOC 2 controls.

**Additional Information:**

---

### DCTR-14

**Q:** Do you require multifactor authentication for all administrative accounts in your environment?

**Answer:** Yes.

**Additional Information:** OWUI admin access: OIDC-only via CILogon → UCSC IdP (Duo MFA). DigitalOcean console: MFA enforced on operator's account. Cloudflare console: MFA enforced. GitHub: MFA enforced. No non-MFA admin paths exist.

---

### DCTR-15

**Q:** Are you using your cloud provider's available hardening tools or pre-hardened images?

**Answer:** Yes. OWUI runs from the upstream maintained image; DO App Platform provides platform-hardened runtimes; Cloudflare Workers runs on Cloudflare's hardened V8 isolate runtime.

**Additional Information:**

---

### DCTR-16

**Q:** Does your cloud solution provider have access to your encryption keys?

**Answer:** Yes. at-rest encryption keys are managed by the cloud providers (DO for Postgres/Spaces, Cloudflare for D1). This is the default managed-service model.

**Additional Information:** Application-layer secrets (OAuth client secret, session signing key, API provider keys) are encrypted by DO's env-var encryption / Cloudflare's Worker secrets store. Customer-managed keys (CMK) are not in use.

---

### Firewalls, IDS, IPS, and Networking
### FIDP-01

**Q:** Are you utilizing a stateful packet inspection (SPI) firewall?*

**Answer:** Delegated to upstream providers.

**Additional Information:** Cloudflare provides its managed WAF and its network-level filtering at the edge. DO App Platform operates behind DO's managed network perimeter. BayLeaf does not operate its own SPI firewall.

---

### FIDP-02

**Q:** Do you have a documented policy for firewall change requests?*

**Answer:** No separate policy. Firewall/WAF rule changes are made by the operator via Cloudflare console and recorded in the public GitHub repository when code-driven.

**Additional Information:**

---

### FIDP-03

**Q:** Have you implemented an intrusion detection system (network-based)?*

**Answer:** Delegated to upstream providers (Cloudflare's managed detection; DO's platform controls).

**Additional Information:**

---

### FIDP-04

**Q:** Do you employ host-based intrusion detection?*

**Answer:** Not at the BayLeaf layer (no hosts under operator management); upstream providers run their own host IDS on the underlying infrastructure per SOC 2.

**Additional Information:**

---

### FIDP-05

**Q:** Are audit logs available for all changes to the network, firewall, IDS, and IPS systems?*

**Answer:** Yes. Cloudflare console audit logs record WAF/DNS/Workers configuration changes; DO App Platform surfaces spec changes in deployment history and app update audit logs.

**Additional Information:**

---

### FIDP-06

**Q:** Is authority for firewall change approval documented?

**Answer:** Sole operator (Adam Smith) is the sole approver.

**Additional Information:**

---

### FIDP-07

**Q:** Have you implemented an intrusion prevention system (network-based)?

**Answer:** Delegated to Cloudflare's managed IPS/WAF rules.

**Additional Information:**

---

### FIDP-08

**Q:** Do you employ host-based intrusion prevention?

**Answer:** Not at the BayLeaf layer; upstream provider-managed.

**Additional Information:**

---

### FIDP-09

**Q:** Are you employing any next-generation persistent threat (NGPT) monitoring?

**Answer:** Not at the BayLeaf layer.

**Additional Information:**

---

### FIDP-10

**Q:** Is intrusion monitoring performed internally or by a third-party service?

**Answer:** By third parties: Cloudflare's managed detection, DO's managed platform detection, GitHub Advanced Security for code-level threats.

**Additional Information:**

---

### FIDP-11

**Q:** Do you monitor for intrusions on a 24 x 7 x 365 basis?

**Answer:** Yes, per upstream providers. Human response at the BayLeaf operator layer is best-effort during operator's waking hours; critical escalations flow to UCSC ISO.

**Additional Information:**

---

### Incident Handling
### HFIH-01

**Q:** Do you have a formal incident response plan?

**Answer:** Partial. vulnerability reporting is formalized in the repo-root `SECURITY.md` (<https://github.com/bayleaf-ucsc/bayleaf/blob/main/SECURITY.md>), with published acknowledgment and response SLAs (3 business days for acknowledgment, 10 business days for substantive response). A broader formal IR plan does not exist at the BayLeaf layer; incidents are handled by the operator with escalation to UCSC ISO as appropriate.

**Additional Information:** See [incident reporting](SECURITY.md#accountability-and-incident-reporting).

---

### HFIH-02

**Q:** Do you either have an internal incident response team or retain an external team?

**Answer:** No dedicated team at the BayLeaf layer. Operator + UCSC ISO escalation path.

**Additional Information:**

---

### HFIH-03

**Q:** Do you have the capability to respond to incidents on a 24 x 7 x 365 basis?

**Answer:** No. best-effort by the solo operator. Automated mitigations (rate limits, revocation of API keys via D1 `revoked` flag, Cloudflare WAF rules) can be triggered quickly but the operator is not 24×7 on-call. UCSC ISO provides the institutional 24×7 backstop.

**Additional Information:**

---

### HFIH-04

**Q:** Do you carry cyber-risk insurance to protect against unforeseen service outages, data that is lost or stolen, and security incidents?

**Answer:** No BayLeaf-specific cyber-risk insurance. The operator is covered by UC's institutional insurance posture as a UC employee. `FERPA.md §5.2` notes that a proposed direct Google Cloud integration would inherit the UC-Google contracted cyber insurance ($10M) and data-breach enhanced cap ($20M) for Gemini-routed traffic.

**Additional Information:**

---

### Vulnerability Management
### VULN-01

**Q:** Are your systems and applications scanned with an authenticated user account for vulnerabilities (that are remediated) prior to new releases?*

**Answer:** Partial.

**Additional Information:** Static analysis (GitHub Advanced Security, Dependabot) runs continuously. Authenticated dynamic scanning is not performed on a pre-release cadence at the BayLeaf layer; UCSC ISO may perform such scanning on mutually agreed schedules (see VULN-03).

---

### VULN-02

**Q:** Will you provide results of application and system vulnerability scans to the institution?*

**Answer:** Yes.

**Additional Information:** GitHub Advanced Security findings are visible on the public repo; Dependabot alerts can be shared on request.

---

### VULN-03

**Q:** Will you allow the institution to perform its own vulnerability testing and/or scanning of your systems and/or application, provided that testing is performed at a mutually agreed upon time and date?*

**Answer:** Yes.

**Additional Information:** The operator welcomes coordinated scanning/pen-testing by UCSC ISO or its delegate. Coordination is needed primarily to pre-notify upstream providers (DO, Cloudflare have abuse policies on scanning) and to avoid triggering automated rate-limiting.

---

### VULN-04

**Q:** Have your systems and applications had a third-party security assessment completed in the last year?

**Answer:** No independent assessment at the BayLeaf layer. Upstream providers (DO, Cloudflare) have current third-party SOC 2 Type 2 audits.

**Additional Information:**

---

### VULN-05

**Q:** Do you regularly scan for common web application security vulnerabilities (e.g., SQL injection, XSS, XSRF, etc.)?

**Answer:** Yes. via GitHub Advanced Security code scanning on both repositories. Cloudflare WAF provides runtime protection against common web attack patterns.

**Additional Information:** Originally-flagged findings have been resolved by fix (not silenced). Prompt-injection attacks against the LLM layer are a separate concern addressed in AISC-04.

---

### VULN-06

**Q:** Are your systems and applications regularly scanned externally for vulnerabilities?

**Answer:** Via Cloudflare-managed external posture. Explicit externally-initiated scans are permitted per VULN-03.

**Additional Information:**

---

## IT Accessibility

### ITAC-01

**Q:** Solution Provider Accessibility Contact Name

**Answer:** Adam Smith

**Additional Information:**

---

### ITAC-02

**Q:** Solution Provider Accessibility Contact Title

**Answer:** Associate Professor, Department of Computational Media, UC Santa Cruz (sole operator).

**Additional Information:**

---

### ITAC-03

**Q:** Solution Provider Accessibility Contact Email

**Answer:** amsmith@ucsc.edu

**Additional Information:**

---

### ITAC-04

**Q:** Solution Provider Accessibility Contact Phone Number

**Answer:** (831) 295-2624

**Additional Information:**

---

### ITAC-05

**Q:** Web Link to Accessibility Statement or VPAT

**Answer:** [BayLeaf accessibility reports](VPAT-overview.md) link to working drafts for Chat, the API and the landing page.

**Additional Information:**

---

### ITAC-06

**Q:** Has a VPAT or ACR been created or updated for the solution and version under consideration within the past 12 months?*

**Answer:** Yes. The unsigned [Chat draft](VPAT-chat.md) includes a 2026-12-17 evaluation of Open WebUI v0.13.5.

**Additional Information:**

---

### ITAC-07

**Q:** Will your company agree to meet your stated accessibility standard or WCAG 2.1 AA as part of your contractual agreement for the solution?*

**Answer:** The operator commits to prioritizing accessibility issues reported against the BayLeaf-specific layer (landing page, custom model configurations, tool-output rendering patterns). Upstream UI accessibility is outside the operator's direct control; the operator's escalation path is to file issues upstream to the Open WebUI project.

**Additional Information:**

---

### ITAC-08

**Q:** Does the solution substantially conform to WCAG 2.1 AA?*

**Answer:** Not independently attested. Open WebUI's own accessibility posture determines the answer for the primary UI.

**Additional Information:**

---

### ITAC-09

**Q:** Do you have a documented and implemented process for reporting and tracking accessibility issues?*

**Answer:** Accessibility issues can be reported to `amsmith@ucsc.edu` or via the GitHub issue tracker at <https://github.com/bayleaf-ucsc/bayleaf/issues>. There is no separate accessibility tracker.

**Additional Information:**

---

### ITAC-10

**Q:** Do you have documentation to support the accessibility features of your solution?

**Answer:** Yes. The [Chat](VPAT-chat.md), [API](VPAT-api.md) and [landing page](VPAT-pages.md) drafts document tested features, barriers and gaps in coverage.

**Additional Information:**

---

### ITAC-11

**Q:** Has a third-party expert conducted an audit of the most recent version of your solution?

**Answer:** No.

**Additional Information:**

---

### ITAC-12

**Q:** Do you have a documented and implemented process for verifying accessibility conformance?

**Answer:** Partially. BayLeaf documents automated checks and keyboard testing in its [draft reports](VPAT-overview.md). Chat testing has yet to include a person using a screen reader.

**Additional Information:**

---

### ITAC-13

**Q:** Have you adopted a technical or legal standard of conformance for the solution?

**Answer:** WCAG 2.1 AA is the target (aspirational, tracking Open WebUI upstream).

**Additional Information:**

---

### ITAC-14

**Q:** Can you provide a current, detailed accessibility roadmap with delivery timelines?

**Answer:** No formal roadmap at the BayLeaf layer.

**Additional Information:**

---

### ITAC-15

**Q:** Do you expect your staff to maintain a current skill set in IT accessibility?

**Answer:** Yes, for the sole operator, through UCSC professional development resources and through the operator's role as a faculty member engaging with accessibility as a pedagogical concern.

**Additional Information:**

---

### ITAC-16

**Q:** Do you have documented processes and procedures for implementing accessibility into your development lifecycle?

**Answer:** Informal.

**Additional Information:**

---

### ITAC-17

**Q:** Can all functions of the application or service be performed using only the keyboard?

**Answer:** Dependent on Open WebUI upstream. OWUI's text-entry interface is substantially keyboard-operable.

**Additional Information:**

---

### ITAC-18

**Q:** Does your product rely on activating a special "accessibility mode," a "lite version," or using an alternate interface for accessibility purposes?

**Answer:** No.

**Additional Information:**

---

## AI

### AI Qualifying Questions
### AIQU-01

**Q:** Does your solution leverage machine learning (ML) or do you plan to do so in the next 12 months?

**Answer:** Yes, via third-party LLMs. BayLeaf does not train or fine-tune its own ML models.

**Additional Information:**

---

### AIQU-02

**Q:** Does your solution leverage a large language model (LLM) or do you plan to do so in the next 12 months?

**Answer:** Yes. BayLeaf's primary function is to provide access to LLMs.

**Additional Information:** Chat reaches a separately curated selection of frontier proprietary and open-weight models via OpenRouter endpoints contracted for zero-data-retention (ZDR). API plaintext also uses OpenRouter ZDR but permits only models with a nonempty `hugging_face_id` whose Hugging Face repository resolves; unknown or unverifiable models are denied with HTTP 403. API Sealed uses Tinfoil's current open-weight catalog, with the requested model and body encrypted from BayLeaf; non-streaming usage metadata may reveal the executed model, and BayLeaf does not independently enforce catalog composition. Vertex, Bedrock, and NRP are disabled.

---

### General AI Questions
### AIGN-01

**Q:** Does your solution have an AI risk model when developing or implementing your solution's AI model?*

**Answer:** Informally, yes: aligned with NIST AI RMF concepts and with UCSC AI Council guidance.

**Additional Information:** `SECURITY.md` and `FERPA.md` examine data flows, contracts, inference retention and model provenance. The standard API checks Hugging Face provenance. BayLeaf relies on Tinfoil for the Sealed catalog. Chat limits tools by model, requires per-chat consent for each read-only Workspace capability and asks before submitting to Canvas. Prompt injection can still leak Workspace data through web extraction (`../GETTING-STARTED.md`). `DEPENDENCIES.md` covers environmental costs, providers' political commitments, lock-in and exit options.

---

### AIGN-02

**Q:** Can your solution's AI features be disabled by tenant and/or user?*

**Answer:** Partially. BayLeaf's AI features *are* the service; disabling them means not using BayLeaf. What can be controlled: (a) users can pick any model they are granted access to, including lower-capability models; (b) per-model tool bindings are controlled by the operator (admin); (c) the operator can deactivate any model or tool globally with a configuration change.

**Additional Information:**

---

### AIGN-03

**Q:** Have your staff completed responsible AI training?*

**Answer:** Yes. The sole operator is a UCSC faculty member whose academic work centers on AI (Computational Media department), an active member of the UCSC AI Council, and completes UCSC's mandatory annual cybersecurity and responsible-use training.

**Additional Information:**

---

### AIGN-04

**Q:** Please describe the capabilities of your solution's AI features.

**Answer:**

- **Text generation:** conversational and instruction-following LLM responses.
- **Code generation and agentic coding:** via the Code Sandbox (Lathe) toolkit, which backs LLM-issued `bash`, `read`, `write`, `edit`, etc. calls with per-user Daytona sandbox VMs.
- **Vision / visual interpretation:** select models accept images (uploaded via OWUI).
- **Structured tool calling:** web search and extraction, Google Workspace with per-user OAuth, Canvas for course-specific models, campus directory, date conversion, random choice and the Lathe code sandbox.
- **Not capabilities:** no image generation, no audio/video generation, no speech recognition at the BayLeaf layer, no predictive analytics.

**Additional Information:** See `../chat/DESIGN.md §2` (workspace models) and §3 (tools) for the full catalog.

---

### AIGN-05

**Q:** Does your solution support business rules to protect sensitive data from being ingested by the AI model?

**Answer:** Partial.

**Additional Information:** BayLeaf relies on user guidance and model instructions. It does not inspect inputs for sensitive data. UCSC's technical clearance extends through P3; each use must comply with applicable rules, including FERPA. Users must exclude P4 data, including PHI and payment card data. ZDR limits routine inference retention after submission.

---

### AI Policy
### AIPL-01

**Q:** Are your AI developer's policies, processes, procedures, and practices across the organization related to the mapping, measuring, and managing of AI risks conspicuously posted, unambiguous, and implemented effectively?*

**Answer:** Public and documented in this repository.

**Additional Information:** `SECURITY.md`, `FERPA.md`, `DEPENDENCIES.md`, and `POSITION.md` together form BayLeaf's operational AI-risk posture. Effective implementation is the responsibility of the sole operator, subject to UC/UCSC institutional oversight.

---

### AIPL-02

**Q:** Have you identified and measured AI risks?*

**Answer:** Yes, qualitatively. See AIGN-01.

**Additional Information:**

---

### AIPL-03

**Q:** In the event of an incident, can your solution's AI features be disabled in a timely manner?*

**Answer:** Yes.

**Additional Information:** Any model, tool, or filter can be deactivated via the OWUI admin UI or `owui-cli` within minutes. Cloudflare Worker routes can be disabled from the dashboard. Rate-limiting can be tightened globally via the `rate_limit_filter`.

---

### AIPL-04

**Q:** If disabled because of an incident, can your solution's AI features be re-enabled in a timely manner?*

**Answer:** Yes. reactivation is the reverse of the deactivation procedure, performed by the operator.

**Additional Information:**

---

### AIPL-05

**Q:** Do you have documented technical and procedural processes to address potential negative impacts of AI as described by the AI Risk Management Framework (RMF)?

**Answer:** Partial. `SECURITY.md` and `POSITION.md` document the operator's posture.

**Additional Information:**

---

### AI Data Security
### AISC-01

**Q:** If sensitive data is introduced to your solution's AI model, can the data be removed from the AI model by request?*

**Answer:** BayLeaf does not train or fine-tune models on user data. OpenRouter ZDR bars routine retention and training, subject to [policy exceptions](../PRIVACY.md#subprocessors). Sealed clients encrypt content to a verified Tinfoil enclave. Users or the administrator can delete stored Chat history from the live database (DATA-09).

**Additional Information:**

---

### AISC-02

**Q:** Is user input data used to influence your solution's AI model?*

**Answer:** No. User inputs are not used for training, fine-tuning, embedding into a vector store shared across users, or any cross-user memory.

**Additional Information:** OWUI has a per-user "memory" feature that is scoped to the individual user and stored in the OWUI database; it is not shared with the model provider as training data. Per-user chats are likewise isolated.

---

### AISC-03

**Q:** Do you provide logging for your solution's AI feature(s) that includes user, date, and action taken?*

**Answer:** Partially. Chat records user identity, time and actions such as model and tool calls. The administrator can access DigitalOcean application logs for roughly seven days. API Worker request tracing is disabled. Platform edge logs and allowance meters do not provide a complete user action history.

**Additional Information:**

---

### AISC-04

**Q:** Please describe how you validate user inputs.

**Answer:**

- **Transport-layer validation:** Cloudflare WAF applies managed rules including OWASP core patterns.
- **Request-schema validation:** the API validates OpenAI-compatible chat request schemas before forwarding.
- **Prompt-injection resistance (partial):** Google Workspace access via `gws_toolkit` requires a per-chat OAuth consent for each capability (`gws_authorize`), bounded by an admin capability ceiling (`enabled_capabilities`, configured read-only); after consent the model acts without per-action confirmation. Canvas submissions via `brace3_submit_action` require an explicit user confirmation modal. A chat with both GWS read access and web extraction enabled can still be steered by injected content into sending data to an attacker-chosen URL; this "lethal trifecta" risk is disclosed to users in `../GETTING-STARTED.md` rather than mitigated in code. (The legacy Brace2 action was retired on 2026-09-30.)
- **Tool-exposure minimization:** tools are bound per workspace model via `toolIds` and gated by per-tool access grants (see `../chat/DESIGN.md §3a`); the earlier "stealth toolkit" filter injection is retired. Tools that expose internal state (groups, access grants) are bound to the Help model and enforce their own access checks at invocation time.
- **Rate limiting:** Chat pools each user's requests across models, including for administrators. The settings verified on 2026-10-27 were 10 per minute, 100 per hour and 1,000 per 60 hours, all sliding windows (`../chat/DESIGN.md`).
- **Not implemented:** automated DLP scanning of user prompts for sensitive content.

**Additional Information:**

---

### AISC-05

**Q:** Do you plan for and mitigate supply-chain risk related to your AI features?

**Answer:** Yes. See `DEPENDENCIES.md` (the dependency audit) and AIGN-01.

**Additional Information:** The dependency audit explicitly tracks model-provider and gateway ownership changes (e.g. a16z / Menlo Ventures funding of OpenRouter and the political profile thereof, Nebius's 2026 acquisition of Tavily, GitHub's August 2025 loss of operational independence within Microsoft). Documented exit paths for every subprocessor.

---

### AI Machine Learning
### AIML-01

**Q:** Do you separate ML training data from your ML solution data?*

**Answer:** Not applicable. BayLeaf does no training or fine-tuning. OpenRouter-routed model providers are contracted under ZDR terms that prohibit using BayLeaf prompts or completions for training; Tinfoil Sealed traffic uses its confidential-inference terms and open-weight catalog.

**Additional Information:**

---

### AIML-02..08

**Answer:** Not applicable. BayLeaf does not train, validate, or watermark its own ML models; it consumes third-party LLMs via API. See AIML-01.

**Additional Information:**

---

### AI Large Language Model (LLM)
### AILM-01

**Q:** Do you limit your solution's LLM privileges by default?*

**Answer:** Yes. Default "Basic" model on Chat has no tool bindings beyond a curated skill set and cannot take actions in external systems without the user enabling Code Sandbox or GWS. Tools that take external-state-changing actions require OAuth consent or explicit user confirmation (see AISC-04).

**Additional Information:**

---

### AILM-02

**Q:** Is your LLM training data vetted, validated, and verified before training the solution's AI model?*

**Answer:** N/A. BayLeaf does not train LLMs.

**Additional Information:**

---

### AILM-03

**Q:** Do any actions taken by your solution's LLM features or plugins require human intervention?*

**Answer:** Yes for consequential actions.

**Additional Information:** Personal Google Workspace access requires per-chat OAuth consent and is capped at read-only by the operator's `enabled_capabilities` setting. Read-only calls need no per-call confirmation. Brace3 uses course-authorized tools and operator-configured credentials, including a shared Brace Drive identity. Canvas submission (`brace3_submit_action`) requires a button press and confirmation.

---

### AILM-04

**Q:** Do you limit multiple LLM model plugins being called as part of a single input?*

**Answer:** Informally.

**Additional Information:** OWUI permits multiple tool calls in one turn. Chat counts requests at the filter inlet. Internal continuations can bypass that inlet, so the request limit does not bound tool calls per turn. BayLeaf sets no separate per-turn tool limit.

---

### AILM-05

**Q:** Do you limit your solution's LLM resource use per request, per step, and per action?

**Answer:** Yes, with limits at different levels. Chat limits requests per user across models. Standard and Sealed API inference share a $7.50 allowance per five-hour session, $25 per week and four concurrent requests per account. Campus Pass applies the same limits per network address (IPv4 or IPv6 /64), so users behind one address share them. Daytona's plan limits sandbox resources. Lathe `bash` defaults to a two-minute timeout and truncates output at 2,000 lines or 50 KB.

**Additional Information:** BayLeaf enabled these meters on 2026-12-12. The first admitted request starts a session. Weeks start Monday at 00:00 Pacific. Costs can post after a request finishes, so spending can exceed the threshold before new requests stop. The $50 weekly OpenRouter key cap is a separate backstop. See `../api/wrangler.jsonc` and `../api/src/allowances.ts`.

---

### AILM-06

**Q:** Do you leverage LLM model tuning or other model validation mechanisms?

**Answer:** No fine-tuning. Validation takes the form of (a) curated system prompts per workspace model, (b) curated tool surfaces bound per workspace model (`toolIds`), (c) operator-driven behavioral testing of new model/tool combinations before they are exposed to campus users.

**Additional Information:**

---

## Privacy

### General Privacy
### PRGN-01

**Q:** Does your solution process FERPA-related data?

**Answer:** Yes. Canvas roster provisioning, authorized course tools and user submissions can involve student education records.

**Additional Information:** UCSC's June 2026 review cleared BayLeaf through P3 on technical security grounds. The Registrar's office explained that FERPA restricts particular disclosures. No platform-wide Registrar approval is pending. Users must assess each use of education records. [FERPA.md](FERPA.md) documents the correspondence and preserves the April proposal in § 8 for historical comparison.

---

### PRGN-02

**Q:** Does your solution process GDPR-related or PIPL-related data?

**Answer:** Not by design. The service is scoped to UCSC campus community users. EEA- or China-located users may access the service if they authenticate through UCSC IdP; no specialized GDPR/PIPL compliance posture is offered.

**Additional Information:**

---

### PRGN-03

**Q:** Does your solution process personal data regulated by state law(s) (e.g., CCPA)?

**Answer:** Yes. CCPA applies because the service is operated in California with California users.

**Additional Information:** UC Regents is the data controller at the institutional layer; BayLeaf operates within that frame.

---

### PRGN-04

**Q:** Does your solution process user-provided data that may contain regulated information?

**Answer:** Yes. users can paste arbitrary content into prompts.

**Additional Information:** BayLeaf does not screen prompts for sensitive data. Account access controls and inference retention terms cannot prevent a user from submitting prohibited P4 data.

---

### PRGN-05

**Q:** Web Link to Product/Service Privacy Notice

**Answer:** <https://github.com/bayleaf-ucsc/bayleaf/blob/main/PRIVACY.md>

**Additional Information:** Plain-language summary of data collected, retention windows (linking to canonical `RETENTION.md` files), user controls, full subprocessor list, and posture statements. Linked from the bayleaf.dev landing page (footer and privacy question).

---

### Privacy-Specific Company Details
### PCOM-01

**Q:** Have you had a personal data breach in the past three years that involved reporting to a governmental agency, notice to individuals, or notice to another organization or institution?*

**Answer:** No.

**Additional Information:**

---

### PCOM-02

**Q:** Use this area to share information about your privacy practices that will assist those who are assessing your company data privacy program.*

**Answer:** Key points (also summarized for end users at <https://github.com/bayleaf-ucsc/bayleaf/blob/main/PRIVACY.md>):

1. Managed Chat and standard API inference use OpenRouter ZDR, which bars routine content retention and training [with limited exceptions](../PRIVACY.md#subprocessors). Sealed clients encrypt the model and body to a verified Tinfoil enclave.
2. Chat stores histories, profiles and uploads in encrypted storage. The sole administrator can read them for operations. The API stores allowance metadata without storing prompts or completions.
3. No data is sold, shared with advertisers, used for training, or exposed to data brokers.
4. BayLeaf collects first-party operational measurements without visitor identifiers or third-party trackers. Users can deliberately share content through features such as Rooms.
5. User deletion removes chats from the live database. Backup copies can persist for seven days. Daily jobs delete eligible conversations and sandboxes after 30 days of inactivity (90 before 2026-11-14). Records holds exempt affected users from scheduled cleanup (`../chat/RETENTION.md`, `../api/RETENTION.md`).

**Additional Information:**

---

### PCOM-03

**Q:** Have you had any violations of your internal privacy policies or violations of applicable privacy law in the past 36 months?

**Answer:** The April 2026 response reported none.

**Additional Information:** On 2026-12-10 BayLeaf [disclosed provider incidents](../PRIVACY.md#provider-incidents-reported-by-openrouter) involving MiniMax, Together and Prime Intellect. The disclosure describes which BayLeaf requests may have been affected and what remains unknown. It makes no finding of a legal violation.

---

### PCOM-04

**Q:** Do you have a dedicated data privacy staff or office?

**Answer:** No at the BayLeaf layer; yes at the institutional layer (UCSC Privacy Office, UCSC Chief Privacy Officer, UC systemwide Privacy Board).

**Additional Information:**

---

### Privacy-Specific Documentation
### PDOC-01

**Q:** If you have completed a SOC 2 audit, does it include the Privacy Trust Service Principle?

**Answer:** N/A. BayLeaf has not completed a SOC 2 audit (see DOCU-03).

**Additional Information:**

---

### PDOC-02

**Q:** Do you conform with a specific industry-standard privacy framework?

**Answer:** Aligned with UC's privacy framework (UC Statement of Privacy Values and Privacy Principles, IS-3 data classification), which reflects NIST Privacy Framework concepts.

**Additional Information:**

---

### PDOC-03

**Q:** Does your employee onboarding and offboarding policy include training of employees on information security and data privacy?

**Answer:** Yes. operator's UCSC annual mandatory training covers both.

**Additional Information:**

---

### Privacy of Third Parties
### PTHP-01

**Q:** Do you have contractual agreements with third parties that require them to maintain standards and to comply with all regulatory requirements?*

**Answer:** Yes. per each provider's standard DPA and terms. See THRD-02.

**Additional Information:**

---

### PTHP-02

**Q:** Do you perform privacy impact assessments of third parties that collect, process, or have access to personal data?

**Answer:** Informally; see `DEPENDENCIES.md`.

**Additional Information:**

---

### Privacy Change Management
### PCHG-01

**Q:** Does your change management process include privacy review and approval?

**Answer:** Operator-executed; no separate privacy-review authority at the BayLeaf layer. Privacy-material changes (new subprocessor with access to user content, new data-retention behavior) would be reviewed against `SECURITY.md` and `FERPA.md` and communicated to UCSC ITS/Privacy.

**Additional Information:**

---

### PCHG-02

**Q:** Do you have policy and procedure, currently implemented, guiding how privacy risks are mitigated until they can be resolved?

**Answer:** Informally. Mitigations include deactivating affected tools/models, tightening rate limits, and communicating with affected users. No formal documented procedure.

**Additional Information:**

---

### Privacy of Sensitive Data
### PDAT-01

**Q:** Do you collect, process, or store demographic information?*

**Answer:** Minimal. From the CILogon `affiliation` claim, BayLeaf obtains eduPerson-equivalent role (Faculty/Student/Employee/etc.) and organizational affiliation (ucsc.edu). Email and display name are also collected. No age, gender, ethnicity, religion, or similar demographic attributes.

**Additional Information:**

---

### PDAT-02

**Q:** Do you capture or create genetic, biometric, or behaviometric information?*

**Answer:** No.

**Additional Information:**

---

### PDAT-03

**Q:** Do you combine institutional data with personal data from any other sources?*

**Answer:** No.

**Additional Information:**

---

### PDAT-04

**Q:** Is institutional data coming into or going out of the United States at any point during collection, processing, storage, or archiving?

**Answer:** Yes, potentially. Users abroad and Cloudflare edge routing can move data across US borders. Chat storage is in the US, but BayLeaf cannot guarantee US-only processing and storage across all providers.

**Additional Information:**

---

### PDAT-05

**Q:** Do you capture device information (e.g., IP address, MAC address)?

**Answer:** Yes. Platform logs include IP addresses. Campus Pass checks network eligibility and names allowance meters with a weekly keyed hash of the IPv4 address or IPv6 /64. Arrival telemetry retains only a coarse network category. BayLeaf collects no MAC address.

**Additional Information:**

---

### PDAT-06

**Q:** Does any part of this service/project involve a web/app tracking component?

**Answer:** Yes. First-party telemetry counts public-page arrivals by service, time, referring hostname and coarse network category. It stores no visitor IDs, IP addresses or referrer paths. Active retention is at most 90 days. BayLeaf uses first-party session cookies for sign-in and UI state, with no tracking cookies, third-party analytics pixels or ad tags.

**Additional Information:**

---

### PDAT-07

**Q:** Does your staff (or a third party) have access to institutional data (e.g., financial, PHI, or other sensitive information) through any means?

**Answer:** See DATA-17. Sole operator has administrative access for operational purposes.

**Additional Information:**

---

### PDAT-08

**Q:** Will you handle personal data in a manner compliant with all relevant laws, regulations, and applicable institution policies?

**Answer:** Yes.

**Additional Information:**

---

### Privacy Policies and Procedures
### PRPO-01

**Q:** Do you have a documented privacy management process?

**Answer:** See [stored data and deletion](SECURITY.md#stored-data-and-deletion) and [FERPA analysis](FERPA.md).

**Additional Information:**

---

### PRPO-02

**Q:** Are privacy principles designed into the product lifecycle (i.e., privacy-by-design)?

**Answer:** Yes. Key privacy-by-design choices:

- Interactive sign-in uses SSO without local passwords. Campus Pass permits keyless API use on eligible networks.
- ZDR-only inference routing on plaintext paths; client-verified confidential inference on API Sealed.
- Fail-closed open-weight model policy on API plaintext: models require a resolvable Hugging Face repository. Tinfoil's current Sealed catalog lists only open-weight models, but BayLeaf does not independently enforce its composition.
- Raw OpenRouter keys (`sk-or-*`) are rejected rather than passed through.
- Chat histories are private to the user by default. The administrator can read the database.
- Ephemeral OAuth tokens for optional Workspace integration (in-process memory, keyed by `(user, chat)`, lost on restart).
- API key masking in the UI (never displayed in plaintext) to protect users during screen-share.
- Stealth-toolkit pattern to limit tool exposure on general models.

**Additional Information:**

---

### PRPO-03

**Q:** Will you comply with applicable breach notification laws?

**Answer:** Yes. see PPPR-10.

**Additional Information:**

---

### PRPO-04

**Q:** Will you comply with the institution's policies regarding user privacy and data protection?

**Answer:** Yes. operator is already bound as a UCSC employee; BayLeaf's architecture is designed to be consistent with those obligations.

**Additional Information:**

---

### PRPO-05

**Q:** Is your company subject to the laws and regulations of the institution's geographic region?

**Answer:** Yes. California and US federal jurisdiction.

**Additional Information:**

---

### PRPO-06

**Q:** Do you have a privacy awareness/training program?*

**Answer:** Sole operator completes UCSC's mandatory annual cybersecurity and privacy training.

**Additional Information:**

---

### PRPO-07

**Q:** Is privacy awareness training mandatory for all employees?

**Answer:** Yes (sole operator). Annual UCSC-mandated.

**Additional Information:**

---

### PRPO-08

**Q:** Is AI privacy and ethics awareness/training required for all employees who work with AI?

**Answer:** Yes. The operator's faculty work is in AI; active participation in UCSC AI Council governance; active participation in campus discussions of AI ethics.

**Additional Information:**

---

### PRPO-09

**Q:** Do you have any decision-making processes that are completely automated (i.e., there is no human involvement)?

**Answer:** No decisions of consequence are automated. The `rate_limit_filter` automatically denies requests beyond the configured thresholds, but this is a throttling mechanism, not a consequential decision about users. LLM outputs are advisory; any action taken as a result of an LLM output depends on the user's own judgment and actions.

**Additional Information:**

---

### PRPO-10

**Q:** Do you have a documented process for managing automated processing, including validations, monitoring, and data subject requests?

**Answer:** Rate-limiter parameters are recorded in the `rate_limit_filter` source (committed). Data-subject requests (access, correction, deletion) are handled by the operator on request; most users can self-serve deletion via OWUI's UI.

**Additional Information:**

---

### PRPO-11

**Q:** Do you have a documented policy for sharing information with law enforcement?

**Answer:** No BayLeaf-specific policy. Law-enforcement requests are routed through UCSC Campus Counsel per UC policy.

**Additional Information:**

---

### PRPO-12

**Q:** Do you share any institutional data with law enforcement without a valid warrant or subpoena?*

**Answer:** No.

**Additional Information:**

---

### PRPO-13

**Q:** Does your incident response team include a privacy analyst/officer?

**Answer:** No BayLeaf-layer privacy analyst. Escalation to UCSC Privacy Office for privacy-material incidents.

**Additional Information:**

---

### International Privacy
### INTL-01

**Q:** Will data be collected from or processed in or stored in the European Economic Area (EEA)?

**Answer:** EEA processing is possible. A user in the EEA may reach a local Cloudflare edge. Chat storage is in the US; BayLeaf has no service-wide exclusion of EEA processing.

**Additional Information:**

---

### INTL-02

**Q:** Do you have a data protection officer (DPO)?

**Answer:** No BayLeaf-specific DPO. UCSC Chief Privacy Officer provides the institutional function.

**Additional Information:**

---

### INTL-03

**Q:** Will you sign appropriate GDPR Standard Contractual Clauses (SCCs) with the institution?

**Answer:** BayLeaf is not the GDPR data controller; UC Regents is, for UCSC community members. SCCs between UCSC and its subprocessors (DigitalOcean, Cloudflare, etc.) are those providers' standard terms.

**Additional Information:**

---

### INTL-04

**Q:** Will data be collected from or processed in or stored in China?

**Answer:** No.

**Additional Information:**

---

### INTL-05

**Q:** Do you comply with PIPL security, privacy, and data localization requirements?

**Answer:** N/A. No PRC processing.

**Additional Information:**

---

### Data Privacy
### DRPV-01

**Q:** Have you performed a Data Privacy Impact Assessment for the solution/project?

**Answer:** The operator treats the analyses in `SECURITY.md`, `FERPA.md` and `DEPENDENCIES.md` as the equivalent of a DPIA.

**Additional Information:**

---

### DRPV-02

**Q:** Do you provide an end-user privacy notice about privacy policies and procedures that identify the purpose(s) for which personal information is collected, used, retained, and disclosed?

**Answer:** Yes. See the [privacy notice](../PRIVACY.md), [Chat](../chat/RETENTION.md) and [API](../api/RETENTION.md) schedules, [security exhibit](SECURITY.md) and [FERPA analysis](FERPA.md).

**Additional Information:**

---

### DRPV-03

**Q:** Do you describe the choices available to the individual and obtain implicit or explicit consent with respect to the collection, use, and disclosure of personal information?

**Answer:** Implicit consent via OIDC login flow (CILogon's consent screen discloses attribute release); explicit consent for optional capabilities (GWS OAuth per-chat). Collection, use, retention, and disclosure are summarized for users in plain language at <https://github.com/bayleaf-ucsc/bayleaf/blob/main/PRIVACY.md>.

**Additional Information:**

---

### DRPV-04

**Q:** Do you collect personal information only for the purpose(s) identified in the agreement with an institution or, if there is none, the purpose(s) identified in the privacy notice?

**Answer:** Yes. No marketing, no advertising, no quality-assurance resale of data.

**Additional Information:**

---

### DRPV-05

**Q:** Do you have a documented list of personal data your service maintains?

**Answer:** Yes. See [stored data and deletion](SECURITY.md#stored-data-and-deletion) and the [privacy notice](../PRIVACY.md):

- User accounts: email, display name, OIDC `sub`, OAuth tokens.
- Conversation histories: user's prompts, LLM completions, tool-call results.
- Group memberships and access grants.
- Uploaded files.
- API key mappings (email ↔ `sk-bayleaf-*` ↔ cached OpenRouter/Tinfoil credentials).
- Sandbox file contents (per-user Daytona VM state).
- Preview owners, access policies, encrypted access URLs and installation mappings.
- Allowance windows, billing identifiers, request markers and reset records.
- Inboxes messages, headers and search indexes; Rooms entries and access metadata.
- Permanent account-generation identifiers and retirement timestamps used to block reactivation and retry cleanup.

**Additional Information:**

---

### DRPV-06

**Q:** Do you retain personal information for only as long as necessary to fulfill the stated purpose(s) or as required by law or regulation and thereafter appropriately dispose of such information?

**Answer:** Yes.

**Additional Information:** Retention is documented and automated at both service layers:

- **Chat** (`../chat/RETENTION.md`): The daily job deletes active and archived conversations after 30 days without an update. The original 90-day policy allowed exports from 2026-04-28 through 2026-07-27 before enforcement. On 2026-11-14 the operator applied the shorter window immediately, clearing the 30–90-day backlog. Records holds exempt affected users. UCSC guidance calls for deleting non-record chat promptly; course submissions belong in Canvas. User deletion removes live conversations immediately. Unreferenced uploads at least 24 hours old are swept daily, normally within about 48 hours of conversation deletion. Recovery copies can retain rows for seven days. Accounts, including profiles and settings, are scheduled for deletion after 18 calendar months of inactivity, except administrators and held accounts.
- **API** (`../api/RETENTION.md`): The proxy stores no prompts or completions. Daily cleanup considers accounts after 18 calendar months without authenticated activity, measured from creation or later activity. Holds, exemptions, uncertain dates and outstanding resources can delay or prevent cleanup. Retirement removes active and revoked keys, reset records and allowance meters, with retries for provider revocation and meter erasure. Account meters keep the latest session and week, with no series of past windows. Campus Pass meters expire one hour after the week ends. Cloudflare recovery history for meters and resets can last 30 more days. Session cookies last 24 hours and edge logs about 72 hours.
- **Code Sandbox (Lathe)**: The API's daily job deletes persistent Daytona VMs after 30 days without recorded activity (90 before 2026-11-14). Daytona auto-delete is disabled. No separate volume survives deletion.
- **Previews:** [Temporary access records expire](../api/RETENTION.md#transient-previews-bounded-poc). Name reservations and installation mappings persist to prevent reassignment.
- **Inboxes and Rooms:** Inbox messages expire after 90 days. Rooms default to 30 days; owners can extend expiry up to 90 days ahead each time. After API identity deletion, delivery or participant access can continue until the service acknowledges retirement. Cleanup retries until acknowledged. Opaque retirement IDs and timestamps persist permanently. Database recovery copies can last another 30 days after deletion. See [Inboxes](../PRIVACY.md#what-happens-to-mail-and-webhooks-in-inboxes) and [Rooms](../PRIVACY.md#who-can-see-a-shared-room).

---

### DRPV-07

**Q:** Do you provide individuals with access to their personal information for review and update (i.e., data subject rights)?

**Answer:** Yes. Users can view and export their own chats, profile, and memory via the OWUI UI. Access/correction/deletion requests are honored by the operator.

**Additional Information:**

---

### DRPV-08

**Q:** Do you disclose personal information to third parties only for the purpose(s) identified in the privacy notice or with the implicit or explicit consent of the individual?

**Answer:** Yes.

**Additional Information:**

---

### DRPV-09

**Q:** Do you protect personal information against unauthorized access (both physical and logical)?

**Answer:** Yes. BayLeaf uses SSO for account sign-in, role-based access, API credentials and encryption at rest and in transit. DigitalOcean and Cloudflare manage physical security (SOC 2 Type 2).

**Additional Information:**

---

### DRPV-10

**Q:** Do you maintain accurate, complete, and relevant personal information for the purposes identified in the privacy notice?

**Answer:** Yes. `OAUTH_UPDATE_NAME_ON_LOGIN=true` refreshes display names from CILogon on every login; email is a stable merge key; user memories are user-controlled.

**Additional Information:**

---

### DRPV-11

**Q:** Do you have procedures to address privacy-related noncompliance complaints and disputes?

**Answer:** Yes. `amsmith@ucsc.edu`, GitHub issues, GitHub Private Vulnerability Reporting, or escalation to UCSC Privacy Office.

**Additional Information:**

---

### DRPV-12

**Q:** Do you "anonymize," "de-identify," or otherwise mask personal data?

**Answer:** Not routinely. Data in the OWUI database is identifiable.

**Additional Information:**

---

### DRPV-13

**Q:** Do you or your subprocessors use or disclose "anonymized," "de-identified," or otherwise masked data for any purpose other than those identified in the agreement with an institution?

**Answer:** No.

**Additional Information:**

---

### DRPV-14

**Q:** Do you certify stop-processing requests, including any data that is processed by a third party on your behalf?

**Answer:** Yes. The operator will certify cessation of processing on request. The operator controls Chat records and uploads directly. Third-party processing is subject to provider terms, including [OpenRouter's retention exceptions](../PRIVACY.md#subprocessors).

**Additional Information:**

---

### DRPV-15

**Q:** Do you have a process to review code for ethical considerations?

**Answer:** Yes, informally. The operator's academic role includes AI ethics. `POSITION.md` documents the operator's position on AI in higher education, which informs feature and tool selection. `DEPENDENCIES.md` surfaces the political profile of each dependency.

**Additional Information:**

---

### Privacy and AI
### DPAI-01

**Q:** Does your service use AI for the processing of institutional data?

**Answer:** Yes. BayLeaf's primary function is access to AI models.

**Additional Information:**

---

### DPAI-02

**Q:** Is any institutional data retained in AI processing?*

**Answer:** Yes. Chat stores history in encrypted PostgreSQL, readable by the administrator. ZDR covers managed inference only. OpenRouter prohibits routine content retention and training, subject to [policy exceptions](../PRIVACY.md#subprocessors). Sealed clients encrypt content to a verified Tinfoil enclave. The API retains allowance metadata without storing prompts or completions.

**Additional Information:** The daily Chat job deletes conversations after 30 inactive days (90 before 2026-11-14), subject to records holds. User deletion removes the live conversation immediately. Unreferenced uploads normally clear within about 48 hours and backup rows within seven days (`../chat/RETENTION.md`).

---

### DPAI-03

**Q:** Do you have agreements in place with third parties or subprocessors regarding the protection of customer data and use of AI?*

**Answer:** Yes. under each provider's standard DPA and terms, with ZDR as the specific commitment at OpenRouter and its downstream providers and confidential-inference terms at Tinfoil. See THRD-02.

**Additional Information:** `FERPA.md §5.2` analyzes the proposed direct Google Cloud integration, which would inherit UCSC's 2024 Customer Affiliate Agreement (Google Customer Affiliate ID 7947-1465-9142) and the UC-wide GCP License Agreement and 2025 Enterprise Addendum: explicit contractual no-AI/ML-training commitment (§15.1(d)), P4 data classification, UC-negotiated breach/insurance caps.

---

### DPAI-04

**Q:** Will institutional data be processed through a third party or subprocessor that also uses AI?

**Answer:** Yes. the model providers themselves. ZDR terms prohibit their use of BayLeaf's traffic for their own AI development.

**Additional Information:**

---

### DPAI-05

**Q:** Is AI processing limited to fully licensed commercial enterprise AI services?

**Answer:** Yes. Active inference uses commercial OpenRouter ZDR endpoints or Tinfoil confidential inference. Chat's curated catalog may include proprietary and open-weight models; API plaintext enforces an open-weight restriction, while API Sealed currently draws from Tinfoil's open-weight catalog without a separate BayLeaf-side enforcement gate.

**Additional Information:**

---

### DPAI-06

**Q:** Will institutional data be used or processed by any shared AI services?

**Answer:** Yes. Providers serve multiple customers with the same model weights. BayLeaf traffic is excluded from training. Campus Pass users share a Tinfoil key and can share a short-lived prompt cache. Without a distinct cache secret per user, cached-token counts can reveal that another user recently sent the same prefix (`../PRIVACY.md`).

**Additional Information:**

---

### DPAI-07

**Q:** Do you have safeguards in place to protect institutional data and data privacy from unintended AI queries or processing?

**Answer:** Yes. BayLeaf uses OpenRouter ZDR, Tinfoil confidential inference, standard API model provenance checks, SSO for account sign-in, request limits and API allowances. Chat restricts tools by model and requires consent for each Workspace capability per chat and confirmation for each Canvas submission.

**Additional Information:**

---

### DPAI-08

**Q:** Do you provide choice to the user to opt out of AI use?

**Answer:** The service is AI-native; the opt-out is not using BayLeaf. Within BayLeaf, users can choose among models with different capabilities and decline to enable tools that take external actions. Users can also use the Help model, which is scoped to account/group/model questions and does not expose general LLM capabilities.

**Additional Information:**

---

## End of HECVAT

Contact `amsmith@ucsc.edu` with questions. For vulnerability reports, use
the [private reporting channels](../SECURITY.md).
