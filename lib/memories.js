// "यादें": one gentle question about their life now and then. The answers become chapters of a family memory book.
// Talking about the past is a well-known way to lift mood and keep company; it also leaves the family something to treasure.

import { P } from './i18n/index.js';

export const QUESTIONS = [
  { hi: 'बचपन का आपका गाँव या शहर कैसा था?', en: 'What was the place you grew up in like?' },
  { hi: 'आपकी शादी का दिन आपको कैसे याद है?', en: 'How do you remember your wedding day?' },
  { hi: 'आपका सबसे पसंदीदा त्योहार कौन सा है और क्यों?', en: 'Which festival is your favourite, and why?' },
  { hi: 'आपने अपनी पहली नौकरी या पहला काम कैसे शुरू किया?', en: 'How did you start your first job or work?' },
  { hi: 'आपकी माँ या पिताजी की कौन सी बात आपको सबसे ज़्यादा याद आती है?', en: 'What do you remember most about your mother or father?' },
  { hi: 'कौन सा पकवान आप सबसे अच्छा बनाती हैं? उसकी विधि बताइए।', en: 'What dish do you make best? Tell me how you make it.' },
  { hi: 'अपने बच्चों को पालते समय सबसे मज़ेदार बात क्या हुई थी?', en: 'What is a funny thing that happened while raising your children?' },
  { hi: 'अपने पोते-पोतियों को आप कौन सी सीख देना चाहेंगी?', en: 'What advice would you like to give your grandchildren?' },
  { hi: 'आपकी ज़िंदगी का सबसे ख़ुशी वाला दिन कौन सा था?', en: 'What was the happiest day of your life?' },
  { hi: 'कौन सा पुराना गाना आपको आज भी पसंद है?', en: 'Which old song do you still love?' },
];

// Ask on every other day, and pick the first question this person has not answered yet.
export function memoryQuestion(elder, dayNumber) {
  if (dayNumber % 2 !== 0) return null;
  const done = new Set(elder.memories.map((m) => m.qi));
  const qi = QUESTIONS.findIndex((_, i) => !done.has(i));
  if (qi === -1) return null;
  const q = { qi, ...QUESTIONS[qi] };
  for (const l in P) q[l] = P[l].mem[qi];
  return q;
}
