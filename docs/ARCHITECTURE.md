# Architecture

Hello Health! is one small Node.js (Express 5) server with a plain HTML/JS front end. There is no build step and no database server: the data lives in one file, encrypted at rest. That keeps it cheap to run, easy to audit, and easy for a judge to start with `npm start`.

All diagrams are [Mermaid](https://mermaid.js.org/) and render on GitHub.

## 1. System context

Four kinds of people use it, and only one of them needs a smartphone: nobody. The elder just answers a phone call.

```mermaid
flowchart LR
  subgraph People
    E["👵 Elder<br/><i>talks on a phone call<br/>or taps big buttons</i>"]
    F["👨‍👩‍👧 Family<br/><i>dashboard + Telegram alerts</i>"]
    D["🩺 Doctor<br/><i>patient dashboard + work queue</i>"]
  end

  subgraph HH["Hello Health! server (Node.js · Express 5)"]
    API["REST API<br/>+ static pages"]
    CALL["Call engine<br/>(one conversation engine)"]
    SAFE["Safety layer<br/>(urgent words, no-advice filter)"]
    STORE[("Encrypted data file<br/>AES-256-GCM")]
    API --- CALL
    CALL --- SAFE
    API --- STORE
    CALL --- STORE
  end

  subgraph Free["Free or pay-as-you-go services"]
    TW["Twilio Voice<br/>(speech to text, Polly voice)"]
    AI["Claude / Gemini<br/>(understand the answer,<br/>read lab-report photos)"]
    TG["Telegram Bot<br/>(family and doctor alerts)"]
    TTS["Gemini voice / local voice<br/>(exercise steps)"]
  end

  E <-- "phone call (Hindi / English)" --> TW
  TW <-- "webhooks /voice/*" --> CALL
  CALL -- "classify reply" --> AI
  API -- "read report scan" --> AI
  API -- "/api/tts" --> TTS
  CALL -- "missed dose, SOS" --> TG
  TG --> F
  F <-- "HTTPS" --> API
  D <-- "HTTPS" --> API
  E <-- "elder.html (private link / 4-digit code)" --> API
```

## 2. One reminder call, step by step

A call is a short list of steps built for that person and that day. The same engine also powers the "Talk in browser" practice call and the elder's chat screen, so it is tested once.

```mermaid
sequenceDiagram
  autonumber
  participant S as Scheduler (every 20 s)
  participant C as Call engine
  participant T as Twilio
  participant P as Elder's phone
  participant A as Claude / Gemini
  participant N as Alerts (Telegram)
  participant DB as Data file

  S->>C: a dose time has arrived, and the person has consented
  C->>T: place call (Polly Kajal voice, Hindi or English)
  T->>P: rings
  loop for each step: medicine → side effect → mood → exercise → word game → memory
    C->>T: say question (gather speech + keypad)
    P->>T: spoken or keypad answer
    T->>C: /voice/answer
    C->>C: urgent words? (chest pain, fall, self-harm…)
    alt urgent
      C->>N: high-severity alert to family now
    else normal
      C->>A: classify the reply (yes / no / not yet / mood score)
      C->>C: AI cannot give medical advice (filter)
    end
    C->>DB: save the answer
  end
  alt no answer or "not yet"
    C->>S: one retry, 10 to 15 minutes later
  end
  alt still no dose after the retry
    C->>N: "Savitri did not take Losartan at 09:00"
  end
  C->>DB: call summary (mood, doses, exercise, voice trend)
```

## 3. Modules

```mermaid
flowchart TB
  subgraph FE["public/ (no build step)"]
    SI["index.html + signin.js<br/>one-click demo"]
    FA["family.html + family.js"]
    DO["doctor.html + doctor.js"]
    EL["elder.html + elder.js<br/>+ figure.js, exercise.js"]
    PG["about · card · visit · memories"]
  end

  subgraph BE["server.js + routes/"]
    RF["routes/family.js"]
    RD["routes/doctor.js"]
    RE["routes/elder.js"]
    VX["/voice/* webhooks"]
  end

  subgraph LIB["lib/ (domain logic)"]
    CV["conversation.js · script.js<br/>the call engine"]
    CL["claude.js<br/>AI + safety rules"]
    ST["stats.js · inbox.js<br/>scores, work queue"]
    DM["meds.js · sideEffects.js<br/>exercises.js · brain.js · pain.js"]
    AL["alerts.js · twilio.js<br/>telegram-bot.js"]
    SE["auth.js · guard.js · audit.js<br/>PINs, lockout, who-did-what"]
    SO["store.js<br/>encrypt, backup, retention"]
    TT["tts.js · weather.js · records.js"]
    DEMO["demo.js<br/>six sample people"]
  end

  FA --> RF
  DO --> RD
  EL --> RE
  SI --> RF
  RF & RD & RE & VX --> SE
  RF & RD & RE --> ST
  VX --> CV
  RE --> CV
  CV --> CL
  CV --> DM
  CV --> AL
  RD --> CL
  RF & RD & RE & CV --> SO
  RE --> TT
  DEMO --> SO
```

## 4. Who sees what

```mermaid
flowchart LR
  subgraph In["What goes in"]
    A1["Calls: medicines, mood, sleep,<br/>exercise, word game"]
    A2["Family entries: BP, sugar, weight,<br/>reports, appointments"]
    A3["Doctor: scanned reports,<br/>instructions, visit notes"]
  end
  subgraph Rec["One record per person"]
    R[("Single shared record")]
  end
  subgraph Out["Each role sees a different view"]
    O1["Elder: big buttons,<br/>only their own answers"]
    O2["Family: everything,<br/>alerts, care plan, consent,<br/>export, erase"]
    O3["Doctor: summaries and flags<br/>never call text"]
  end
  A1 & A2 & A3 --> R
  R --> O1 & O2 & O3
```

Family and doctor always read the same data (`familyFeed`, vitals, medicines), so the two screens never disagree. `scripts/check-views.js` checks that for all six sample people.

## 5. Security and privacy design

| Layer | What it does | Where |
|---|---|---|
| Sign-in | Separate PINs for family and doctor; elder uses a private link or a 4-digit code | `lib/auth.js` |
| Brute-force defence | 8 wrong tries per 15 minutes locks an address; a global cap on wrong elder codes | `lib/guard.js` |
| Encryption at rest | AES-256-GCM (`DATA_KEY`); uploads and backups sealed too; atomic writes | `lib/store.js` |
| Consent | No real call is placed until the family records the person's consent | `server.js` `ring()` |
| Data rights | Download everything, delete call text, erase the person | `routes/family.js` |
| Retention | Word-for-word call text deleted after 90 days (`RETENTION_DAYS`) | `lib/store.js` |
| Audit trail | Who changed what, in plain words (not for sample people) | `lib/audit.js` |
| Web hardening | Strict CSP (`script-src 'self'`), no framing, nosniff, no referrer | `server.js`, `vercel.json` |
| Demo fence | Demo sessions can only reach the six sample people; nothing is sent | `lib/auth.js` `demoScope` |
| Safety | Urgent-word detection (English, Hindi, Hinglish), self-harm path, no-advice filter, doctor confirms every AI-read report before the family sees it | `lib/claude.js`, [SAFETY.md](../SAFETY.md) |

## 6. Deployment

```mermaid
flowchart LR
  subgraph Local["Your own server (full product)"]
    L1["npm start<br/>Node 22+"]
    L2[("data/db.json<br/>encrypted")]
    L3["Scheduler + Telegram bot"]
    L1 --- L2
    L1 --- L3
  end
  NG["ngrok or a host with a disk<br/>(BASE_URL for Twilio webhooks)"]
  TW2["Twilio"]
  L1 --- NG --- TW2

  subgraph Vercel["Vercel (demo only)"]
    V1["Static pages from /public<br/>(CDN)"]
    V2["api/index.js<br/>one serverless function"]
    V3[("/tmp (per copy)<br/>six sample people")]
    V1 -.-> V2
    V2 --- V3
  end
  GH["GitHub<br/>push to main"] --> Vercel
```

The Vercel copy has no scheduler, no calls and no Telegram. It builds the six sample people on demand, and sample sign-in keys are signed rather than remembered, so any copy of the function accepts any key. See [the README](../README.md#live-demo-and-deploying) for the details.

## 7. Design decisions

| Decision | Why |
|---|---|
| The phone call is the product | Many older people have no smartphone and cannot type. A call works on any phone. |
| One conversation engine for call, browser and chat | One set of safety rules and tests, not three. |
| AI only *understands* answers; it never advises | Wrong medical advice is the biggest risk. The reply wording is fixed, and an output filter blocks advice-like text. |
| Doctor confirms before the family sees AI-read reports | OCR can misread a digit. Hard-to-read values are flagged amber. |
| A JSON file, encrypted, not a database | The pilot is a handful of people. Fewer moving parts and nothing to host. The next step (PILOT.md) is a managed database. |
| Plain JS front end, no framework | Loads fast on cheap phones, no build, and the strict CSP is easy to keep. |
| Free tiers and local voices | Runs on a student budget; the cost per person is on the About page. |
