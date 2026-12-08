# CampusHire AI Practice Prototype

CampusHire AI is a role-aware campus placement practice tool. It creates evidence-based, text-only practice reports and deadline-aware roadmaps. It does not predict hiring outcomes or infer personality, intelligence, honesty, emotion, confidence, employability, accent, voice, appearance, or eye contact.

## Included

- Student flow: consent, approved role-pack selection, typed questions, evidence report, and time-aware roadmap.
- Deterministic scoring and planning on the server. No model calculates scores, priorities, schedules, or permissions.
- Placement-team administration: drafts are unavailable to students until approval.
- Placement staff can create a company event tied to an approved role pack and future visit date. Students can select the event to prefill their practice setup.
- Draft role packs can be inspected and edited in the admin view; approved packs cannot be edited in place.
- Students can separately opt in to human review. Only opted-in full answers are stored for reviewers; staff can record a score or insufficient evidence and a reason, with the original automatic score and review history retained. Reviews update the profile and roadmap. Students can check for updates while their current session remains open.
- Persistent local JSON datastore created automatically at first start.
- Anonymised cohort view that hides skill averages below five records.
- Default assessment retention period of 30 days; expired records are removed on the next request after expiry.
- A student session is cleared from browser memory after ten minutes of inactivity. This does not delete retained server records.
- Admins can draft and approve sourced learning resources for an approved role pack and skill. Roadmaps only show approved resources that fit the task's time; missing coverage appears in the admin library.
- Students can create a local account, sign in, and reopen assessments saved while signed in. Passwords are stored with per-user salts and scrypt hashes.
- Ten extra fictional companies and role packs are provided as selectable demonstrations, covering QA, data and business analysis, consulting, development, support, product, security, and operations.
- Signed-in students can reassess against the same role pack and compare attempts. Comparisons require sufficient evidence in both attempts and mark changes under 0.5 as no reliable change.

## Run locally

Requires Node.js 20 or newer. Run npm ci, then npm start and open http://localhost:3000.

QR handoff requires a student account on both devices. Set PUBLIC_BASE_URL to the network-reachable address of this app before starting it. The default localhost address can only be opened on the same device. Handoffs expire after five minutes, are single-use, and are lost on server restart. Use HTTPS outside local testing.

The guided practice tutor uses fixed hint prompts and approved role-pack questions and resource links. It is not an AI tutor, does not grade attempts, and does not provide final answers.

## OpenAI scoring evaluation

The admin console contains an isolated scoring evaluation form. Set OPENAI_API_KEY and OPENAI_SCORING_MODEL as server environment variables to enable it; never commit a key or put one in browser code. Only submit sample answers and rubrics that you are authorised to send to OpenAI. The form requests explicit confirmation for each test.

The adapter sends each sample twice using Structured Outputs, validates the returned score and exact evidence quotes, and flags disagreements over 0.5. It returns evaluation results without saving them or modifying student reports. It requires explicit 0–4 rubric anchors. Network errors, refusal, incomplete output, and invalid evidence fail the test rather than producing a score.

This is not calibrated scoring. Before connecting model scores to student reports, assemble a consented, human-scored golden set, measure repeated-run agreement and fairness by language and answer length, review errors with trainers, version the rubric and model, and establish acceptance thresholds. No live OpenAI call has been verified as part of the local automated tests.

### Calibration harness

Prepare a private JSON file with the form {"consentToProvider":true,"cases":[...]}. Each case needs a unique id, question, answer, humanScore (0–4 in half-point steps), rubric (keys "0" through "4"), and optional languageGroup. At least 50 cases are required. All answers must be explicitly cleared for transfer to OpenAI. Do not put this file in the repository.

With OPENAI_API_KEY and OPENAI_SCORING_MODEL set, run npm run calibrate -- /absolute/path/to/cases.json. This sends each case ten times (five repeated runs of two scores), so it uses API credits. The report contains aggregate agreement within 0.5, score stability, mean absolute error, failure counts, and subgroup summaries; groups under five cases are suppressed. The dataset hash, model, and prompt version help identify the evaluated configuration. The tool never declares the model calibrated or activates it for students; trainer review and agreed thresholds remain necessary. Review the output before sharing it, because even aggregate data can be sensitive.

Run npm run dev for reload-on-change, or npm test to execute the API checks.

## Admin access

The local demo credentials are admin@campushire.demo and CampusHire!2026. Change them before deployment through environment variables:

ADMIN_EMAIL=placement-admin@example.edu
ADMIN_PASSWORD=use-a-long-unique-password
RETENTION_DAYS=30

The sign-in implementation is prototype-grade: sessions are held in server memory. Production needs an institution-approved identity provider, HTTPS-only secure cookies, CSRF controls, audit logging, role-based access, encryption at rest, and a managed database.

## Student email verification

Email verification is disabled by default so existing deployments continue working until a sender is configured. Existing student accounts retain access and are not represented as verified. Once enabled, new accounts must enter a six-digit code before they can sign in. Codes expire after ten minutes, allow five failed attempts, and can be resent after one minute using the account password.

To enable it in Render, create a Resend account, verify a sending domain, and add the following environment variables as secrets in Render (never commit or share keys):

- EMAIL_VERIFICATION_ENABLED=true
- RESEND_API_KEY: your Resend API key
- VERIFICATION_FROM_EMAIL: an address on the verified sending domain
- VERIFICATION_SECRET: a random secret of at least 32 characters used to protect stored code hashes

Restart the service after configuration. Enabling verification without all required values stops startup rather than silently bypassing verification. Test the flow using an email address you control. Resend's test sender may only send to the account owner; delivery to arbitrary students requires the provider's domain setup. For isolated development only, EMAIL_VERIFICATION_TEST_MODE=true returns the code in the response; this mode is forcibly disabled in production and must never be used with real data.

This feature does not provide password reset, email change, provider-independent delivery guarantees, IP-based abuse protection, or an audit-complete identity system. Existing pre-verification accounts are not automatically verified; plan a separately communicated migration before requiring verification for them.

## Current prototype limitations

All included role packs are synthetic demonstrations, not human-reviewed company JDs or actual interview questions. The expanded software engineering demo has 12 questions, while the other ten expanded demos have six each; every skill has at least two questions. Original versions remain available for historical reports and existing events. Suggested answer concepts and generic rubrics are unreviewed, and no human reviews have been fabricated. Scoring matches keywords and has not been calibrated against human-scored answers; it cannot reliably assess correctness and must not be used to make decisions about students. The 0.5 comparison threshold is a design rule, not a validated statistical confidence measure. The resource library starts empty and needs human-reviewed materials. Guest assessment access is limited to an in-memory session token; signed-in students can reopen their own assessments. Student accounts are local prototypes without email verification, password reset, login rate limits, or production-grade identity infrastructure and must not be exposed publicly. Automated JD extraction, AI interviewing and tutoring, coding/MCQ grading, calibrated AI scoring, accessibility preferences, and scheduled deletion are not implemented. The role-pack admin accepts structured JSON; it does not yet generate a pack from a job description. Event selection links the assessment to an event, but event-specific analytics are not yet available. The local database is not designed for concurrent production traffic.

## Database

Without DATABASE_URL the local datastore is data/database.json. When DATABASE_URL is set, the prototype stores its data in a PostgreSQL JSONB record with version-based conflict detection. This is a transitional demonstration design, not a normalized or production-hardened database. It initializes an empty database with demo data; existing local accounts and assessments are not automatically migrated. Tests use a separate temporary data directory. PostgreSQL integration has not yet been verified against a live database.

## Deployment

Dockerfile and render.yaml include a free Render web service and free Postgres database. Put the source in a private Git repository, create a Render Blueprint, and set ADMIN_EMAIL, a unique ADMIN_PASSWORD of at least 16 characters, PUBLIC_BASE_URL, and GROQ_API_KEY in Render. Set PUBLIC_BASE_URL to the deployed HTTPS origin for QR handoff. The Groq model is configurable through GROQ_SCORING_MODEL; the evaluation sandbox remains separate from student scoring. Verify deployment, database persistence, sign-in, permissions, consent, QR handoff, and cohort privacy before sharing.

Render free web services may sleep, and free PostgreSQL expires after 30 days without backups. Do not use real student data on the free demo deployment until authentication, data protection, backup, retention, and institution approval are addressed. Sessions and QR handoffs are in memory and will be lost on restart.

No public deployment is performed automatically because publishing requires an authorised hosting account and project target.

## Safety controls

- Students only see approved role packs.
- Response text is data. Instruction-like content is ignored for scoring and flagged.
- Very short answers produce insufficient evidence.
- Reports say demonstrated in this session, never ready, likely to be hired, or equivalent.
- Role-pack source, dates, uncertainties, and approval state are retained.
- No camera, microphone, face, voice, or accent analysis exists in this app.
