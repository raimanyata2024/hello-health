# Hello Health! Full guide

> The complete reference: every sign-in, page, key, voice option and limit. For the short version see the [README](../README.md); for how it is built see [ARCHITECTURE.md](ARCHITECTURE.md).

_(तन और मन का साथी)_

A health companion for older people, for the body and the mind, that their doctor and family can see through. **The elder only talks.** The doctor and the family enter the numbers. Everyone sees the same picture, explained simply, in Hindi or English. See [PITCH.md](../PITCH.md) for the idea and [DEMO.md](../DEMO.md) for the demo script.

## Try it in 3 steps (no phone needed)
1. Open http://localhost:3000 in **Chrome**. You land on the **sign-in page**. **Quickest way: press one of the four "Try the demo" buttons. No PIN needed** (see "One-click demo" below).
2. Sign in as **Family** (the `APP_PIN` from `.env`), then **Activity → Add sample data**. This fills in 30 days of history for Kamla and adds six more people with different stories.
3. Look around, then open **Try a call → Start a call** and answer, for example, *"हाँ, ले ली"*. Sign out and try the other sign-ins below.

## Four separate sign-ins
Each person has their own sign-in and sees only what they need. A PIN only opens its own portal.

| Sign in as | With | Lands on | Can |
|---|---|---|---|
| **Family** | `APP_PIN` | `/family.html` | Everything for the person they look after: entries, reports, prescription, care plan, try a call |
| **Doctor** | `DOCTOR_PIN` | `/doctor.html` | A work queue for the day: reports to check (scanned and read by AI), decisions, today's appointments, a schedule, instructions the family ticks off, messages with the family, and a consultation page. Never sees call recordings |
| **The patient** | their own **4-digit code** (Care plan shows it) or the private link | `/elder.html` | Big-button screen. Can only add their own answers |

### What the doctor sees (and does not)
- **Today** is a work queue, not a dashboard: **Reports to review** (the scan, how many values are outside the usual range, one value flagged when the AI could not read it clearly), **Appointment requests** from families, **Needs your decision** (clinical items only), all patients with small BP, sugar lines and the next appointment, and a right rail with today's appointments (Start consult, Done, Missed, Move), the next 7 days, instructions the family has not ticked yet, and recently scanned reports. There are no medicine-supply tiles for the doctor; supply is for the family.
- **Scanning a report:** the doctor photographs a report, the AI reads the numbers at once, and the report is saved with its scan. It is flagged *read by AI, needs your check* and is shown to the family and the patient **only after the doctor confirms**. The scan stays in the Reports library for later reference. The scan file is served only to the family and the doctor, never to the patient's own link.
- **Appointments:** date, time and type (visit, test, review), with a status (requested, upcoming, done, missed). The doctor sets the next one and the family is told in one message; the family can *request* one, which waits in the doctor's Schedule until confirmed. **Schedule** shows the next 7 days for all patients.
- **Instructions:** the doctor picks a template or writes one, optionally tied to a report or a flag. The family ticks it off in their portal and the doctor sees who ticked it and when; ones not ticked for 7 days come back to the doctor's inbox.
- **Today's inbox** gathers what is waiting on the doctor: emergencies, lab reports, side effects, readings outside the limits, conversation or mood changes, overlapping medicines, appointment requests, family questions and replies, and old unticked instructions. **Mark reviewed** takes an item off the list with an optional note, and it returns by itself if newer information arrives.
- **Consult** is for the patient in front of the doctor: what changed since the last visit, the charts, the medicines, the next appointment, open instructions, the latest lab report, the family's questions with answer boxes, and **End visit**: a note, the next appointment and up to three instructions are saved and sent to the family as **one** summary. A line shows who will receive it. Sample people never send anything.
- **Privacy:** the doctor gets short summaries and flags, not the days' detail. The server sends the doctor no call log or transcripts (`/api/state` returns no calls for the doctor sign-in). An emergency shows only as its alert text.

### One-click demo
All three demo sign-ins open on **Savitri Devi**, so the patient, family and doctor screens tell one story. Each screen opens on a dashboard: the patient's home (mood, medicines, exercise with the animated figure, the day's call summary), the family's dashboard (a missed-dose alert, the health card, recent activity, the latest report in simple words) and the doctor's dashboard (overview, week trend, highlights, flags, quick actions). Today's activity for the sample people is added up to the current time of day at each demo sign-in.

The sign-in page has a **Try the demo** panel: Family, Doctor and Patient, each one click, no PIN. It is made for judges and is safe to leave on a public link:
- It only holds the **six sample people**. Your real record is hidden and cannot be reached, even by editing requests by hand.
- It **cannot ring a phone, send Telegram messages, add or remove people** or reload the sample data. Alerts show on screen as "nothing was sent". This holds for every sample person, however they are reached.
- The Doctor demo is Dr. Meera Iyer, Iyer Clinic, Varanasi, on a working day: two scanned reports are waiting (Abdul Karim's sugar and kidney check and Savitri Devi's lipid profile), four appointments today, one appointment request from Mohan Lal's family, and an SOS from yesterday. Changes you make to the sample people are kept. The sample data is made again once on each new day, so "today" is always today, and the **Restart sample data** button in the top bar puts everything back to the start on demand. The Family and Patient demos start on Ram Prasad.
- Demo sessions last 12 hours and end when the server restarts. Visitors share the sample data, so one visitor's edits are seen by the next. Press **Activity → Add sample data** in your own Family sign-in to reset it.
- To turn the demo off, set `DEMO_LOGIN=0` in `.env`.

If you would rather give judges real PINs: set `DEMO_HINTS=1` in `.env` and the sign-in page shows the PINs and the patient codes. Do this only with throwaway PINs.

## Pages
| Page | For | What it does |
|---|---|---|
| `/` Sign-in page | Everyone | Choose Family, Doctor or I am the patient |
| `/family.html` | Family | Overview with Body and Mind scores and what moved them; medicines; blood pressure, sugar and weight with charts; lab reports; exercise; mood, word game, conversation watch, memories; care plan; try a call; history |
| `/doctor.html` | Doctor | **Your day**: Today (work queue), Schedule, Inbox. **This patient**: Overview and charts for 7, 30 or 90 days, Reports (scan, library, trends), Medicines with history, Vitals and limits, Care plan (appointments and instructions), Messages. **Consult** (top bar): one clean page for the visit with End visit and print |
| `/elder.html?e=…&t=…` | The older person | Big buttons, Hindi or English: medicines and why, reports as pictures with read-aloud, BP and sugar, **10-minute exercise**, how I feel, brain game, Saathi chat, breathing, memories, pain, 🆘. The link is private to them (Care plan → Links to share). |
| `/card.html?t=…` | Ambulance crew, neighbours | Printable emergency health card with a QR code. Shows only what the family marked. |
| `/visit.html?e=…` | Doctor | Printable doctor-visit summary |
| `/memories.html?e=…` | Family | Printable memory book |

## What the call does
A call is a short list of steps for that day: weather warning (heat or cold wave), the medicines and what they are for, a side-effect question for medicines started in the last 14 days, mood and sleep, "did you do your 10-minute exercise", an optional memory question, a one-minute word game, and a reminder of a check-up tomorrow. It understands speech or key presses (1 yes, 2 no). Urgent words alert the family and say to call 108. Sad or lonely words bring a warm reply, an alert and Tele-MANAS 14416.

## Voice on the screens
The phone calls use Amazon Polly (Kajal) through Twilio. The browser screens (exercise steps, read aloud, the practice call) get their audio from the server (`/api/tts`, `lib/tts.js`), in this order:
1. The Gemini voice (`Sulafat`), kept on disk in `data/tts`, so a sentence is made once and then plays at once.
2. This computer's own voice (macOS: Lekha for Hindi, Rishi for Indian English). It is unlimited and offline, so it covers sentences Gemini cannot make.
3. The browser's own voice, if the server gives nothing.

The free Gemini allowance is only a few clips a day, so most sentences use the computer voice until you make the Gemini ones. Run this once when the allowance is fresh (for example in the morning); it is safe to stop and run again:

```
node --env-file=.env scripts/warm-voice.js          # Gemini voice only
node --env-file=.env scripts/warm-voice.js --any    # fill gaps with the computer voice (about 2 minutes)
```
Options in `.env`: `TTS_VOICE` (Gemini voice: `Sulafat`, `Kore`, `Aoede`, `Leda`), `TTS_LOCAL_HI`, `TTS_LOCAL_EN`, `TTS_LOCAL=0` to turn the computer voice off. To change a voice, delete `data/tts`.

The exercise screen shows an illustrated person in a kurta on a chair (`public/figure.js`). It is a jointed figure (shoulders, elbows, hips, knees, neck, real hands), and each of the 14 exercises has its own movement that follows the spoken lines: line 1 sets up, line 2 does the move, line 3 changes side or direction. Between the instructions the voice cheers the person on ("You can do it! Keep going!" / "आप कर सकते हैं, करते रहिए!"); the sentences are in `CHEERS` in `public/exercise.js`.

## Safety
It never diagnoses and never advises on medicines. Lab meanings come from a fixed glossary (`lib/labGlossary.js`), medicine purposes from the doctor, side-effect questions from a small curated table (`lib/sideEffects.js`), and exercises from a fixed list (`lib/exercises.js`). The AI only reads photos and understands speech. A doctor confirms every lab value before the elder or family sees it. The conversation watch compares a person only with their own earlier calls.

## Security, privacy and tests
- **Consent:** a real person is not called until consent is ticked in Care plan (the sample people are exempt).
- **Their data is theirs:** Care plan → *Consent and your data* downloads everything, deletes call text, or erases the person and their scans. Call text is also deleted automatically after `RETENTION_DAYS` (default 90).
- **Encrypted at rest:** set `DATA_KEY` (see `.env.example`) and the data file and scanned reports are stored as AES-256-GCM. Keep a copy of the key: without it an encrypted file cannot be opened, and the server stops rather than start empty.
- **Safe saves:** each save goes to a temporary file first, one backup a day is kept in `data/backups` (7 days), and a stop request saves before exiting.
- **Sign-in is guarded:** 8 wrong PINs or codes lock an address for 15 minutes. `ELDER_CODE_LOGIN=0` turns off the 4-digit code.
- **Browser protections:** strict content-security policy (scripts only from this site), no framing, no content sniffing.
- **Activity list:** who did what, by role and a one-way device mark, never the content.
- **About page:** `/about.html` explains real vs simulated, safety, privacy and a live cost calculator. `/healthz` and `/api/status` are open and carry nothing personal.
- **Tests:** `npm test` starts real copies of the server on spare ports with their own data and checks sign-in, roles, the demo fence, family to doctor round trips, consent, export and erase, encryption, restart, lockout and the safety word lists.
- **More:** [`SAFETY.md`](../SAFETY.md) (hazards and safeguards), [`PILOT.md`](../PILOT.md) (how to test it with real people), `node scripts/pilot-report.js` (pilot numbers from real people only).

## Run it
```bash
npm install
cp .env.example .env
npm start
```
Open http://localhost:3000. It works with an empty `.env`: replies are then matched by keywords, and photo reading and phone calls are off. `samples/sample-prescription.png` and `samples/sample-lab-report.png` are made-up documents for trying the photo upload.

## Keys
- **AI (pick one):**
  - **Gemini, free:** key from aistudio.google.com ("Get API key") in `GEMINI_API_KEY`. Default model `gemini-3.5-flash-lite` (override with `GEMINI_MODEL`). The free tier allows about 15 requests per minute and may use your data to improve Google products, so use sample prescriptions only. Many people trying the app at once will exceed the limit; the app then falls back to keyword matching for replies and photo reading shows an error.
  - **Claude, paid:** `ANTHROPIC_API_KEY` from the Claude Console. If both keys are set, Claude is used.
  - Neither: replies are matched by keywords and photo reading is off.
- **Twilio trial:** create an account, get a trial number, and verify the phone you will call (*Verified Caller IDs*). Enable voice calls to India under *Voice → Geo permissions*.
- **WhatsApp sandbox:** from the family phone, send the `join <code>` message shown in the Twilio console. **Warning:** Twilio's trial page says trial accounts can only send pre-approved WhatsApp templates, not custom text, so our alerts may be rejected. The Family alerts list will say `WhatsApp failed` if so. Use Telegram instead (below) or upgrade Twilio.
- **Telegram (free backup for alerts):** in Telegram, message `@BotFather`, send `/newbot`, copy the token into `TELEGRAM_BOT_TOKEN`. Send any message to your new bot, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy `"chat":{"id":...}` into `TELEGRAM_CHAT_ID`. Anyone who joins can get alerts by sharing a group with the bot.
- **Public URL:** `ngrok http 3000`, then put the https address in `BASE_URL` and restart.
- **APP_PIN** (family) and **DOCTOR_PIN** (doctor): any hard-to-guess values. Every page needs its sign-in. `OPEN_READ=1` lets anyone look at the data without signing in (not recommended). `DEMO_HINTS=1` shows the PINs and patient codes on the sign-in page, for judged demos with throwaway PINs only.
- **DOCTOR_NAME** and **CLINIC_NAME** (optional): shown in the doctor portal header and greeting, for example `Dr. Meera Iyer` and `Iyer Clinic, Varanasi`. The demo uses those two sample values.
- **Telegram bot commands** from a registered chat: `/status`, `/report`, `/callnow`, `/bp 140/90`, `/sugar 120 fasting`, `/weight 64`. Unknown chats are ignored.

## Live demo and deploying
**Live demo (Vercel):** https://hello-health-ten.vercel.app. Click **Try the demo** on the sign-in page. No PIN needed.

The Vercel copy is a **demo only**, and it is serverless: there is no disk that lasts and no clock that keeps running. So there:
- the six sample people, the three dashboards, the exercise player with voice, the About page and every safeguard work;
- anything a visitor changes may be forgotten (use **Reset demo**), because each request can be answered by a different copy of the server;
- reminder calls, Telegram and the daily scheduler are **off**. They need a server that stays up.

For the real thing (calls, Telegram, real people's data) run `npm start` on a machine or a host with a persistent disk (Render, Railway, Fly) and set the keys in `.env`; use `ngrok http 3000` or the host's address for `BASE_URL`.

To deploy your own copy to Vercel: import the repository (or run `npx vercel`), and leave the settings as they are (`vercel.json` already sets them). Add no keys to run the demo. Optional: `DEMO_SECRET` to sign sample sign-ins with your own secret.

## Limits (demo, not a medical product)
- All visitors to a deployed link share the same data. Use the PINs to control who can see and change things.
- Data is kept in one file, `data/db.json`, which suits a pilot of tens of families. A database comes before any wider rollout. Older single-person files are migrated on first start.
- Sign-in uses shared family and doctor PINs; individual accounts come with the database.
- The QR code on the emergency card points at `BASE_URL`. Set it to your public address, or the code will not open on a phone.
- A person must check the schedule read from a photo before saving it.
- The app never gives medical advice. Urgent words trigger an alert and ask the person to get help.
- Twilio trial: calls only reach verified numbers (5 max) in your sign-up country, with 75 minutes of calling in total. Twilio's docs disagree on whether trial calls may use our own server, so test one call early.

## Checking that doctor, family and patient agree
One record feeds all three screens. `BASE=http://localhost:3000 node scripts/check-views.js` signs in as the doctor, the family and each of the six sample people, and compares medicines, confirmed reports, the next appointment with its time, open instructions and the latest doctor note. It prints any mismatch and exits non-zero.
