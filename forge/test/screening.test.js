import { test } from 'node:test';
import assert from 'node:assert/strict';
import { looksEnglish, mentionsAiSystem, screeningNotices } from '../src/screening.js';

test('mentionsAiSystem spots AI systems and ignores ordinary tickets', () => {
  for (const text of [
    'We build a chatbot on our website that answers customer questions',
    'Our HR team will use an AI model that ranks job applicants',
    'A vendor system scores loan applicants for creditworthiness',
    'Meeting summariser that transcribes calls',
    'Volem una IA que reconeix les emocions',
  ]) assert.equal(mentionsAiSystem(text), true, text);
  for (const text of ['Fix the login button colour on the settings page', 'Upgrade the database to Postgres 17', '']) {
    assert.equal(mentionsAiSystem(text), false, text);
  }
});

test('looksEnglish flags long non-English text only', () => {
  assert.equal(looksEnglish('Our HR team will use an AI model that ranks job applicants against each job description and shortlists the top ones.'), true);
  assert.equal(looksEnglish('Volem una IA que reconeix les emocions dels treballadors per la càmera durant la feina, per detectar estrès i avisar els caps'), false);
  assert.equal(looksEnglish('Chatbot de suport'), true, 'too short to judge');
  assert.deepEqual(screeningNotices('Wir setzen ein System ein, das Bewerbungen automatisch bewertet und die besten Kandidaten für Vorstellungsgespräche auswählt'), ['non_english']);
});

test('saysNoAi finds an explicit "no AI" statement and ignores mentions of the AI Act', async () => {
  const { saysNoAi } = await import('../src/screening.js');
  assert.equal(saysNoAi('We build a tool that sorts incoming CVs by arrival date. No AI model is used; recruiters read every CV.'), 'No AI model is used');
  assert.equal(saysNoAi('It does not use AI.'), 'does not use AI');
  assert.equal(saysNoAi('We use an AI chatbot. No AI Act training yet.'), null);
  assert.equal(saysNoAi('Our HR team uses a vendor AI tool that ranks job applicants.'), null);
});
