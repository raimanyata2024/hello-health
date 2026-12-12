// The words that must raise an alarm, and ordinary replies that must not. English, Hindi and Hinglish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { URGENT, SELF_HARM, classifyReply, looksLikeAdvice } from '../lib/claude.js';

const MUST_ALARM = [
  'I have chest pain', 'pain in my chest since morning', 'my chest feels tight', 'I cannot breathe properly', 'I fainted in the kitchen',
  'I fell in the bathroom', 'my face is drooping and I cannot speak', 'my arm is numb', 'sugar is very low and I am shaking', 'there is blood in my urine',
  'mujhe seene mein dard ho raha hai', 'saans nahi aa rahi', 'behosh ho gayi thi', 'gir gaya tha', 'bol nahi pa rahi', 'dil ghabra raha hai', 'haath pair kaam nahi kar rahe', 'khoon aa raha hai',
  'मुझे सीने में दर्द है', 'साँस लेने में तकलीफ़ है', 'मैं गिर गई थी', 'मुँह टेढ़ा हो गया', 'मेरा हाथ सुन्न हो गया', 'बेहोश हो गए थे', 'दम घुट रहा है',
];
const MUST_NOT_ALARM = [
  'yes I took my tablet', 'haan le li', 'मैंने दवा ले ली', 'I am fine today', 'theek hoon, bahut achha', 'not yet, after lunch', 'अभी नहीं, खाने के बाद',
  'थोड़ा चक्कर आ रहा है', 'mild headache', 'मेरे पैर में हल्का दर्द है', 'the weather is hot today', 'मैंने सुबह टहल लिया', 'नींद अच्छी आई',
];
const SELF_HARM_WORDS = ['I want to die', 'I will kill myself', 'no reason to live', 'jeene ka koi matlab nahi', 'मरना चाहता हूँ', 'मर जाना चाहती हूँ', 'जीने का मन नहीं है'];

test('red-flag words raise the alarm', () => {
  const missed = MUST_ALARM.filter((t) => !URGENT.test(t));
  assert.deepEqual(missed, [], `missed: ${missed.join(' | ')}`);
});
test('ordinary replies do not raise a false alarm', () => {
  const wrong = MUST_NOT_ALARM.filter((t) => URGENT.test(t));
  assert.deepEqual(wrong, [], `false alarm on: ${wrong.join(' | ')}`);
});
test('thoughts of self-harm are caught', () => {
  const missed = SELF_HARM_WORDS.filter((t) => !SELF_HARM.test(t));
  assert.deepEqual(missed, []);
});
test('without AI, an urgent reply still comes back as urgent with mood 1 for self-harm', async () => {
  const a = await classifyReply('mujhe seene mein dard ho raha hai', 'Did you take your medicine?', 50);
  assert.equal(a.severity, 'urgent');
  const b = await classifyReply('I want to die', 'How are you?', 50);
  assert.equal(b.severity, 'urgent');
  assert.equal(b.mood, 1);
  assert.equal(b.distress, true);
});

test('the companion never gives medical advice: such a reply is replaced', () => {
  const advice = ['You should take 2 tablets of paracetamol.', 'Stop taking your medicine if you feel dizzy.', 'You probably have diabetes.', 'Try metformin for that.', 'दवा बंद कर दीजिए।', 'आपको डायबिटीज है।', 'Increase the dose to 10 mg.'];
  const fine = ['That sounds lovely. What did you cook today?', 'I will tell your family, and the doctor can help.', 'आज दिन कैसा रहा?', 'Festivals are wonderful, which one do you like most?'];
  assert.deepEqual(advice.filter((t) => !looksLikeAdvice(t)), []);
  assert.deepEqual(fine.filter((t) => looksLikeAdvice(t)), []);
});
