# Safety case: Hello Health!

Hello Health! is a **reminder and awareness tool**, not a medical device. It does not diagnose, prescribe or give medical advice. This page lists what could go wrong, what the code does about it, and which test proves it. Run all of them with `npm test`.

| # | Hazard | Harm if it happens | Safeguard in the code | Where | Test |
|---|---|---|---|---|---|
| 1 | The AI companion gives medical advice (a dose, a drug name, a diagnosis) | Elder follows unsafe advice | Fixed phone script; companion prompt forbids advice; a second filter discards any reply that sounds like advice | `lib/script.js`, `lib/claude.js` (`companionReply`, `looksLikeAdvice`) | `tests/safety.test.mjs` |
| 2 | Emergency words are missed (chest pain, breathlessness, fall, fainting, bleeding, stroke signs) | Delayed help | Word list in English, Hindi, Hinglish, Bengali, Marathi, Telugu, Tamil and Gujarati runs with or without AI; leans toward false alarms | `lib/claude.js` (`URGENT`) | phrases that must alarm and ordinary replies that must not (`tests/safety.test.mjs`) |
| 3 | Thoughts of self-harm are missed | Delayed help | Detected in three languages; mood forced to 1, family alerted, elder given Tele-MANAS 14416 | `lib/claude.js` (`SELF_HARM`), `lib/conversation.js` | `tests/safety.test.mjs` |
| 4 | A prescription or lab photo is misread | Wrong medicine schedule or wrong "normal" value | Result is a draft. Nothing is scheduled until a person checks every line; lab values stay "waiting for the doctor" until a doctor confirms | `routes/family.js` (`/prescription`, `/labs`) | roles are tested in `tests/api.test.mjs`; the photo reading itself is checked by hand |
| 5 | The elder does not answer or a dose is skipped | Missed medicine unnoticed | Retry after 10 or 15 minutes, then the family is alerted | `lib/conversation.js`, `server.js` scheduler | needs a real phone: checked by hand, not automated |
| 6 | Family edits a medicine by mistake | Wrong reminders | Every change logged with who and when; only the doctor writes what a medicine is for | `routes/family.js` (`logMedChanges`) | `tests/api.test.mjs` |
| 7 | A real person is called without agreeing | Harm to trust, legal risk | Phone calls to real people stay off until consent is recorded; withdrawing stops them | `server.js` (`ring`, `/api/call-now`) | `tests/api.test.mjs` |
| 8 | Someone guesses a PIN or 4-digit code | Private health data exposed | 8 wrong tries lock the address for 15 minutes; global cap on wrong codes; code sign-in can be turned off | `lib/guard.js`, `routes/family.js` | `tests/storage.test.mjs` |
| 9 | The data file is stolen or read | Private health data exposed | AES-256-GCM at rest for the record and scanned reports; wrong key never overwrites the file | `lib/store.js` | `tests/storage.test.mjs` |
| 10 | A crash during a save corrupts the record | Lost records | Save to a temporary file then swap in; one backup a day, 7 kept; save on shutdown | `lib/store.js` | `tests/storage.test.mjs` |
| 11 | A demo visitor reaches a real person | Real message or call | Demo sessions are fenced to sample people; calls and messages for them are suppressed | `lib/auth.js` (`demoScope`), `lib/alerts.js` | `tests/api.test.mjs` |
| 12 | Output is mistaken for medical advice | False reassurance | Reports say "a reminder summary, not medical advice"; conversation flags say "not a diagnosis" | `lib/stats.js` | read in the app |
| 13 | The camera coach gives a wrong correction, or the camera is read as surveillance | Confusing advice; privacy worry | Optional and off by default; pose is read on the device by a bundled model and video is never recorded or uploaded (`connect-src 'self'`); a correction needs several seconds of the same slip and is never repeated within 30 s; it says only what to adjust, never a diagnosis, and the stop-if-pain rule stays | `public/poseCoach.js`, `public/exercise.js` | thresholds and both languages in `tests/coach.test.mjs`; live camera checked by hand |
| 14 | A translation is wrong or unnatural in Bengali, Marathi, Telugu, Tamil or Gujarati, or a medical sentence changes meaning | An elder is confused or misled; a danger word is missed | Sentences are short, fixed and hand-checked for completeness (same keys, same numbers 108 and 14416 in every serious message); the AI only understands answers, never advises; danger words are listed in every language; keypad answers work in all of them | `lib/i18n/`, `public/i18n/`, `lib/claude.js` | `tests/langs.test.mjs` checks nothing is missing; **no native speaker has reviewed the wording yet** |
| 15 | The phone has no internet when the elder presses help, and she believes the family was told | Delayed help | The screen says plainly that the request is only saved, offers a one-tap call to 108 and to her family's numbers, and sends the alert (marked with how long ago it was pressed) the moment the internet returns; other answers are also saved and sent with their real time | `public/elder.js`, `public/offline.js`, `public/sw.js`, `routes/elder.js` | `tests/offline.test.mjs`; offline flow checked by hand in a real browser |
| 16 | A doctor adds a standing exercise for someone who should only sit, or takes out the wrong movement | A fall or strain | Only a doctor can change the exercise plan; the page warns when a standing movement is in a seated routine, a plan cannot remove every movement, the breathing parts always stay, only known exercise names are accepted, and the family is told what changed | `routes/doctor.js`, `lib/exercises.js`, `public/doctor.js` | `tests/prescription.test.mjs` |

## What this does not claim
- No clinical trial has been run. The safeguards above are engineering controls, not evidence of clinical benefit.
- Mood, loneliness and "conversation changed" are simple word cues meant to prompt a human, not validated scales.
- The chair exercises have not been reviewed by a physiotherapist. Every routine starts with "stop at once if you feel pain, dizziness or breathlessness".
- The camera form-check uses a general pose model. It can misjudge in poor light, with loose clothing, a cluttered background or a camera at a bad angle, and it checks simple things such as posture and range of movement. It has not been validated with older users.
- Speech recognition accuracy (Hindi and the other languages) varies with accent and line quality, and Twilio's voices for Marathi and Tamil are not confirmed; test a call in each language first. Keypad answers (1 yes, 2 no) work for the main questions.
- Individual user accounts are not built yet; the family and doctor portals use shared PINs.

## Before any real use
1. A clinician reviews the question wording, the exercise list and the alert thresholds.
2. A pilot under `PILOT.md`, with recorded consent, before anyone relies on it.
3. A data-protection review for India's Digital Personal Data Protection Act, 2023.
