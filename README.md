<div align="center">

# Hello Health!
### तन और मन का साथी · *Better care at every age*

**A phone-call health companion for older people. The elder only talks. The family and the doctor see everything.**
Hindi, English, Bengali, Marathi, Telugu, Tamil and Gujarati · No smartphone needed · Free services only

[![Live demo](https://img.shields.io/badge/live%20demo-hello--health--ten.vercel.app-2f9e6b?style=for-the-badge&logo=vercel&logoColor=white)](https://hello-health-ten.vercel.app)

[![tests](https://github.com/raimanyata2024/hello-health/actions/workflows/ci.yml/badge.svg)](https://github.com/raimanyata2024/hello-health/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-%E2%89%A5%2022-3c873a?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/express-5-000000?logo=express&logoColor=white)
![Tests](https://img.shields.io/badge/tests-25%20passing-2f9e6b)
![Encrypted](https://img.shields.io/badge/data-AES--256--GCM%20at%20rest-1f3a6e)
![License](https://img.shields.io/badge/license-MIT-lightgrey)

[**Try the demo**](https://hello-health-ten.vercel.app) · [Architecture](docs/ARCHITECTURE.md) · [Safety case](SAFETY.md) · [Pitch](PITCH.md) · [Full guide](docs/GUIDE.md)

<br>

<img src="docs/screenshots/01-signin.png" alt="Hello Health sign-in page with one-click demo for patient, family and doctor" width="860">

</div>

---

## The problem

Older people in India often live with several conditions, tablets from more than one doctor and reports they cannot read, while their children live far away. They rarely exercise, loneliness goes unnoticed, and the doctor has no picture of the weeks between visits. Most health apps need a smartphone, typing and English. India had about **149 million people aged 60+ in 2022** (10.5%), heading for roughly 347 million by 2050 *(UNFPA / IIPS, India Ageing Report 2023)*.

## What Hello Health! does

| | |
|---|---|
| 📞 **A caring daily call** | Reminds each medicine and what it is for, asks about side effects, mood and sleep, whether they exercised, and plays a one-minute word game. Hindi, English, Bengali, Marathi, Telugu, Tamil or Gujarati, spoken or keypad. No app, no typing. |
| 🧘 **Exercise they can follow** | An animated person leads a gentle 10-minute chair routine with a big timer and spoken steps. The elder simply copies along. Optionally, the camera watches their form and says, in their language, what to adjust ("sit straighter", "raise both arms together"). It runs on the phone itself: nothing is recorded or uploaded. |
| 👨‍👩‍👧 **The family knows everything** | A missed call or skipped dose alerts them at once. They see daily mood, medicines taken with dosage, side effects after a new tablet, lab reports in plain words, and each doctor visit. |
| 🩺 **The doctor sees the same picture** | One dashboard for every patient: mood, medicines, dosage, side effects and flags. A work queue holds scanned reports, decisions and appointments. The doctor never sees call recordings. |
| 🧪 **Lab reports, read and checked** | A photo of a report is read by AI, but it reaches the family and the patient only **after the doctor confirms** it. Hard-to-read values are flagged. |
| 🆘 **Emergency card and SOS** | A printable card with a QR code for the ambulance crew, and an SOS button that calls the family. |
| 🔒 **Consent, privacy, data rights** | No real call without recorded consent. Download everything, delete call text, or erase a person at any time. Encrypted at rest. |

> Hello Health! is a reminder and wellbeing tool. **It never diagnoses and never gives medical advice.** Urgent words (chest pain, a fall, self-harm, in all seven languages and Hinglish) trigger an alert and ask the person to get help. See [SAFETY.md](SAFETY.md).

## Screenshots

All taken from the live app with the built-in sample people (nothing here is a real person).

### The doctor's view
<table>
<tr>
<td width="50%"><img src="docs/screenshots/02-doctor-dashboard.png" alt="Doctor dashboard with six patients at a glance"><br><sub><b>Dashboard.</b> Six patients at a glance: mood, medicines, exercise, BP, sugar, and what came in from the family.</sub></td>
<td width="50%"><img src="docs/screenshots/03-doctor-dashboard-heatmap.png" alt="Medicine adherence and mood of every patient"><br><sub><b>Everyone at once.</b> Medicines taken over seven days and how everyone feels today.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/05-doctor-work-queue.png" alt="Doctor work queue with emergency, reports to review and appointments"><br><sub><b>Work queue.</b> Emergencies, reports to review, appointment requests and decisions.</sub></td>
<td><img src="docs/screenshots/06-doctor-lab-review.png" alt="Scanned lab report beside the numbers read by AI, one value flagged amber"><br><sub><b>Report review.</b> The scan next to the values the AI read. Doubtful ones are amber. Nothing is shared until the doctor confirms.</sub></td>
</tr>
</table>

### The family's view
<table>
<tr>
<td width="50%"><img src="docs/screenshots/07-family-dashboard.png" alt="Family dashboard"><br><sub><b>Family dashboard.</b> Body and mind scores, alerts, the health card and recent activity.</sub></td>
<td width="50%"><img src="docs/screenshots/08-family-vitals.png" alt="Blood pressure, sugar and weight charts"><br><sub><b>Vitals.</b> Blood pressure, sugar and weight with the doctor's limits, and a list of the latest readings.</sub></td>
</tr>
</table>

### The elder's screen (phone)
<table>
<tr>
<td align="center" width="33%"><img src="docs/screenshots/10-elder-home.png" alt="Elder home screen in Hindi" width="260"><br><sub><b>Home.</b> Big tiles, Hindi first.</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/11-exercise-player.png" alt="Animated person leading a chair exercise with a timer" width="260"><br><sub><b>Exercise.</b> An animated person leads, with spoken steps and a timer.</sub></td>
<td align="center" width="33%"><img src="docs/screenshots/12-elder-mood.png" alt="How do you feel screen" width="260"><br><sub><b>How I feel.</b> One tap, no typing.</sub></td>
</tr>
</table>

### Safety, privacy and cost
<table>
<tr>
<td width="50%"><img src="docs/screenshots/09-family-consent-and-data.png" alt="Consent and your data card"><br><sub><b>Consent and your data.</b> Download, delete, erase, and a plain who-did-what list.</sub></td>
<td width="50%"><img src="docs/screenshots/14-about-safety.png" alt="About page safety table"><br><sub><b>Safety case.</b> Each hazard, what protects against it, and how it is tested.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/15-about-cost.png" alt="Live cost calculator"><br><sub><b>Honest cost.</b> A live calculator: about ₹1,250 per person per month at list prices, much less with a keypad-only call and an Indian phone provider.</sub></td>
<td><img src="docs/screenshots/16-emergency-card.png" alt="Printable emergency health card with QR code"><br><sub><b>Emergency card.</b> Shows only what the family chose to share.</sub></td>
</tr>
</table>

## Try it

**Live demo:** https://hello-health-ten.vercel.app. Press **Patient**, **Family** or **Doctor** under *Try it now, no PIN needed*. All three open on the same person (Savitri Devi), so you see one story from three sides.

The demo holds only six invented people and cannot ring a phone, send a message, or reach any real record. It runs serverless, so reminder calls and Telegram are off there; they run on the full server below.

## Architecture

```mermaid
flowchart LR
  E["👵 Elder<br/>phone call or big buttons"]
  F["👨‍👩‍👧 Family<br/>dashboard + Telegram"]
  D["🩺 Doctor<br/>dashboard + work queue"]

  subgraph HH["Hello Health! · Node.js + Express 5"]
    API["REST API + static pages"]
    CALL["Call engine<br/>one engine for call, browser, chat"]
    SAFE["Safety layer<br/>urgent words · no-advice filter"]
    DB[("Encrypted data file<br/>AES-256-GCM")]
    API --- CALL --- SAFE
    API --- DB
    CALL --- DB
  end

  TW["Twilio Voice<br/>speech + Polly voice"]
  AI["Claude or Gemini<br/>understand answers,<br/>read lab photos"]
  TG["Telegram Bot<br/>alerts"]

  E <-->|"call"| TW <-->|"/voice/*"| CALL
  CALL --> AI
  API --> AI
  CALL -->|"missed dose, SOS"| TG --> F
  F <--> API
  D <--> API
  E <-->|"elder.html"| API
```

The AI only **understands** an answer ("yes", "not yet", mood 4); it never gives advice, and a filter blocks advice-like text. More diagrams (a call step by step, module map, security layers, deployment) are in **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

**Tech:** Node 22+, Express 5, vanilla JS front end (no build step), Twilio Voice, Claude or Gemini, Telegram Bot API, Gemini / macOS voices for the exercise steps, `node:test`. Free tiers throughout.

## Run it locally

```bash
git clone https://github.com/raimanyata2024/hello-health.git
cd hello-health
npm install
cp .env.example .env
npm start
```

Open http://localhost:3000. It runs with an empty `.env` (replies are matched by keywords; phone calls and photo reading are off). To turn things on, add keys to `.env`:

| Setting | Turns on |
|---|---|
| `GEMINI_API_KEY` (free) or `ANTHROPIC_API_KEY` | Understanding free answers, reading report photos |
| `TWILIO_*`, `BASE_URL` | Real reminder calls (`BASE_URL` must be public, e.g. `ngrok http 3000`) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Family and doctor alerts, `/status` `/bp` `/sugar` commands |
| `APP_PIN`, `DOCTOR_PIN` | Family and doctor sign-in (use hard-to-guess values) |
| `DATA_KEY` (64 hex characters) | Encrypts the data file and scans at rest. **Keep a copy of the key.** |
| `RETENTION_DAYS` | Deletes word-for-word call text after N days (default 90) |

Every setting is described in [`.env.example`](.env.example) and the [full guide](docs/GUIDE.md#keys). Secrets live only in `.env`, which is git-ignored.

### Tests

```bash
npm test      # 25 tests start real copies of the server and check it end to end
BASE=http://localhost:3000 node scripts/check-views.js   # doctor, family and patient agree for all six people
```

The tests cover sign-in and roles, the demo fence, family-to-doctor round trips, consent, export and erase, encryption and backups, lockout, the urgent-word and no-advice safety rules, and a simulation of several serverless copies.

## Safety and privacy at a glance

| | |
|---|---|
| **Consent first** | No real call is placed until the family records the person's consent. |
| **Their data is theirs** | One-click download, delete call text, or erase the person and their scans. |
| **Encrypted** | AES-256-GCM at rest for data, scans and backups; atomic saves; daily backups. |
| **Guarded sign-in** | Separate family, doctor and elder sign-ins; 8 wrong tries locks an address for 15 minutes. |
| **Doctor in the loop** | AI-read reports are shared only after the doctor confirms them. |
| **No advice** | Fixed glossary for lab meanings, curated side-effect table, advice filter on AI output. |
| **Strict browser policy** | `script-src 'self'`, no framing, no sniffing, no referrer. |
| **Honest limits** | Not a medical device. Not clinically reviewed yet. See [SAFETY.md](SAFETY.md) and the About page. |

## Project layout

```
server.js            Express app, Twilio webhooks, scheduler (not on Vercel)
api/index.js         Vercel entry: exports the same app as one serverless function
routes/              family.js · doctor.js · elder.js   (REST API per role)
lib/                 conversation.js (call engine) · claude.js (AI + safety) · store.js (encrypted data)
                     stats.js · inbox.js · alerts.js · auth.js · guard.js · audit.js · tts.js · demo.js …
public/              plain HTML/CSS/JS pages: sign-in, family, doctor, elder, about, card, visit, memories
assets/tts/          bundled exercise-step audio (fixed sentences only, nothing personal)
tests/               node:test suites: safety, api, storage, serverless
scripts/             check-views · pilot-report · warm-voice · export-voice
docs/                ARCHITECTURE.md · GUIDE.md · screenshots/
SAFETY.md PILOT.md PITCH.md DEMO.md
```

## Roadmap

- [x] Reminder call, family hub, doctor portal, elder app, emergency card, visit summary, memory book
- [x] Consent, encryption at rest, export and erase, retention, audit trail, lockout
- [x] Safety case, pilot plan, automated tests, live demo
- [ ] Pilot with real families and a clinician review of the wording ([PILOT.md](PILOT.md))
- [ ] A managed database and individual accounts instead of a data file and shared PINs
- [ ] An Indian phone provider and a keypad-first call to bring the cost per person down
- [x] Bengali, Marathi, Telugu, Tamil and Gujarati added (calls, exercise, elder screens); a native-speaker review of every sentence is still to do
- [x] Offline mode: installable, opens with no internet, saves answers and sends them later
- [x] Doctor's prescription page: animated patient summary, first prescription or update, exercises added or taken out
- [ ] More languages beyond these seven, and the family and doctor screens in them

## Documentation

| | |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Diagrams, modules, security layers, deployment, design decisions |
| [docs/GUIDE.md](docs/GUIDE.md) | Full reference: sign-ins, pages, keys, voices, limits |
| [SAFETY.md](SAFETY.md) | Twelve hazards and what protects against each |
| [PILOT.md](PILOT.md) | How to test it with real people |
| [PITCH.md](PITCH.md) · [DEMO.md](DEMO.md) | The idea, and the demo script with judge Q&A |

## Licence

[MIT](LICENSE). The sample photograph and report images are illustrations for the demo and are not covered by the licence.
