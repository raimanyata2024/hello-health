# Hello Health: demo script (about 5 minutes)

Judges watch a video and then try the app themselves, so the video must show the real thing and the app must work without setup.

## Before you record
- [ ] `npm start` running. `.env` has the Gemini key, Telegram token and chat id, `APP_PIN`, `DOCTOR_PIN`. Add Twilio and ngrok (`BASE_URL`) for the phone scene and for the QR code to open on a phone.
- [ ] Start clean: stop the server, delete `data/db.json`, start again. Then open the app, sign in as **Family** and go to **Activity → Add sample data**. You get 30 days of history for Kamla and six more people with different stories.
- [ ] **Tick Consent** for the real person in *Care plan → Consent and your data*. Real calls stay off until it is ticked (the sample people are exempt). Keep your `DATA_KEY` safe: it opens the encrypted data file.
- [ ] Open `/about.html` in a tab for the questions on safety, privacy and cost, and run `npm test` once so you can say all checks pass.
- [ ] Telegram open on your phone and filmed or mirrored, notifications on.
- [ ] A verified phone on speaker for the real call.
- [ ] Two browser windows, each signed in separately from the sign-in page (`/`): **Family** and **Doctor**. For judges, point them to the **Try the demo** panel on that page: one click, no PIN, sample people only. On your phone, open the sign-in page and choose **I am the patient**, then type Kamla's 4-digit code (Care plan shows it).
- [ ] Practise the Hindi answers below. Record a backup take of each scene.
- [ ] Browser zoom 110%, other notifications off. Chrome for the microphone.

## Script

**0:00 The idea (20 s).** Show the sign-in page (three separate sign-ins), then the Overview. Say: "Kamla ji only has to talk. Her doctor and her children enter the numbers. Everyone sees the same health picture, explained simply, for body and for mind."

**0:20 The doctor sets things up (50 s).** Doctor portal, doctor PIN.
- Upload `samples/sample-prescription.png`. Write what each medicine is for ("BP के लिए", "शुगर के लिए"). Save. Point at the duplicate warning if you add a second metformin brand: "Two doctors, the same medicine, caught."
- Upload `samples/sample-lab-report.png`. "AI reads it, and the doctor checks every number before anyone sees it." Add a short note in plain words and press **Confirm**.

**Doctor's workspace (60 s, optional).** Doctor sign-in (Dr. Meera Iyer) opens on the **Doctor Dashboard** for Savitri Devi (overview, trend, highlights, flags, quick actions). **Work queue** is the list of everything waiting: the SOS banner for Mohan Lal, **Reports to review** with two scans, his family's appointment request, and today's four appointments on the right. Press **View scan** on Abdul Karim's report, then **Review and confirm**: compare each number with the scan (one value is amber, hard to read), confirm, and choose **Set next appointment** or **Give an instruction**. Both go to the family as a message. Open **Schedule** for the week. Open Ram Prasad's **Start consult**, then **End visit** with a note, the next appointment and one instruction: the family gets one summary. In the Family sign-in, **Overview → The doctor asked you to** shows the instruction with a tick box. Say: "The doctor sees summaries and flags, never the call recordings."

**1:10 Everyone sees the report simply (40 s).** Family portal → Lab reports: the coloured bars and trend. Then the elder's phone: **मेरी रिपोर्ट**. Press 🔊. "The meaning comes from a fixed glossary, never from the AI. The doctor's own note is on top."

**1:50 The family enters vitals (20 s).** BP, sugar, weight page: add BP 150/95. It is above the doctor's limit. Show the red dot and the Telegram alert arriving.

**2:10 The call (80 s).** The centrepiece. Care plan → set the town, then on the **Try a call** page press **Pretend it is a heat wave**. Then press **Call now** (phone on speaker) or **Start a call** in the browser. Reply in Hindi:
- "हाँ, ले ली" (hear the heat warning and "यह BP के लिए है")
- the side-effect question: "हाँ, पैरों में सूजन है"
- "मुझे अकेलापन लगता है, नींद भी ठीक नहीं आई" (warm reply, family told, 14416)
- "हाँ, कसरत कर ली", then the word game answer.

**3:30 What the family and doctor see (40 s).** Telegram: the lonely and side-effect alerts. Overview: the scores moved and say why. Mood and mind page: mood, word game trend, conversation watch. The doctor's patient list: Ram Prasad's conversations have changed from his usual, Mohan Lal is steady.

**4:10 The 10-minute exercise (30 s).** On the phone: **आज की 10 मिनट कसरत**. Show the figure, the timer and the spoken steps. Press Next a few times, then Stop → "चक्कर आया" and show the family alert.

**4:40 Close (20 s).** Print the visit summary and show the emergency card with the QR code. Say: "It is a reminder and wellbeing tool. It never diagnoses. The doctor confirms every medical fact."

## Hindi answers to practise
हाँ, ले ली · अभी नहीं, बाद में · हाँ, पैरों में सूजन है · मैं ठीक हूँ · मुझे अकेलापन लगता है · हाँ, कसरत कर ली · सोमवार

## Questions judges ask, and where the answer is
- *Is it safe?* `/about.html#safety` and `SAFETY.md`. Red-flag words are tested in English, Hindi and Hinglish.
- *Who sees the data?* `/about.html#privacy`: consent first, encrypted, downloadable, erasable, call text deleted after 90 days.
- *What does it cost?* `/about.html#cost`: about ₹1,200 a person a month on list prices, about ₹250 with keypad answers and an Indian provider.
- *Has it been tested with real people?* No, said plainly. `PILOT.md` sets the measures and bar before the first call.
- *Can it scale?* Pilot-sized today (one encrypted file); a database is the next step, named on the About page.

## If something goes wrong
- No microphone or a noisy room: use the quick-answer buttons on **Try a call**.
- The phone call fails: show the browser call and the recorded backup.
- AI rate limit (Gemini free tier, about 15 requests a minute): wait a minute. Replies fall back to keywords.
- Twilio trial: only verified numbers can be called, so keep the number verified.
