// The 24 cases of "Beat the law". Each one is an example that the European Commission itself decides in its guidelines
// (data/commission_benchmarks), shortened and put in plain words, so every source line on screen says "Based on".
//
// - `text` and `role` are exactly what the ActPath engine is asked; test/quiz-cases.test.js (stored answers),
//   test/quiz.live.test.js and tests/test_quiz_cases.py prove that it reaches `answer` for every case.
// - `clue` is the part of `text` that decides the answer; it is highlighted after the player has answered.
// - `law.quote` is copied from legal/articles.js or legal/annex-iii.js, " [...] " joins two excerpts; the test compares it
//   letter by letter. A harmless case quotes the rule that it stays clear of.
// - `flip` is one changed detail and the answer it leads to, as the guidelines or the law itself say. The same tests ask
//   the engine for the whole changed text (test/fixtures/quiz-flips.json).
// - `example` is the id of the Commission example in tests/commission_blind_all.json or tests/eval_commission_extra.json.
//   Pages are the printed page numbers.

/** The Commission documents, with the addresses given in data/commission_benchmarks/README.md. */
export const DOCUMENTS = {
  prohibited: {
    name: 'Commission guidelines on prohibited AI practices',
    url: 'https://digital-strategy.ec.europa.eu/en/library/commission-publishes-guidelines-prohibited-artificial-intelligence-ai-practices-defined-ai-act',
  },
  // Published on 19 May 2026 for consultation: always called draft guidelines.
  draft: {
    name: 'Commission draft guidelines on high-risk AI systems, Annex III',
    url: 'https://digital-strategy.ec.europa.eu/en/library/draft-commission-guidelines-classification-high-risk-ai-systems',
  },
};

const EMOTION_BAN = 'the use of AI systems to infer emotions of a natural person in the areas of workplace and education institutions, except where the use of the AI system is intended to be put in place or into the market for medical or safety reasons';
const TELL_PEOPLE = 'Providers shall ensure that AI systems intended to interact directly with natural persons are designed and developed in such a way that the natural persons concerned are informed that they are interacting with an AI system, unless this is obvious';
const MARK_CONTENT = 'Providers of AI systems, including general-purpose AI systems, generating synthetic audio, image, video or text content, shall ensure that the outputs of the AI system are marked in a machine-readable format and detectable as artificially generated or manipulated';
const RECRUITMENT = 'AI systems intended to be used for the recruitment or selection of natural persons, in particular to place targeted job advertisements, to analyse and filter job applications, and to evaluate candidates';
const CREDIT = 'AI systems intended to be used to evaluate the creditworthiness of natural persons or establish their credit score, with the exception of AI systems used for the purpose of detecting financial fraud';
const REMOTE_IDENTIFICATION = 'remote biometric identification systems. This shall not include AI systems intended to be used for biometric verification the sole purpose of which is to confirm that a specific natural person is the person he or she claims to be';

export const CASES = [
  // Banned (Article 5)
  {
    id: 'staff-emotions', name: 'Call centre staff', role: 'deployer', answer: 'banned',
    text: 'A call centre uses webcams and voice recognition to track its employees’ emotions, such as anger.',
    clue: 'employees’ emotions',
    why: 'Reading the emotions of people at work is banned, except for medical or safety reasons.',
    law: { provision: 'Article 5(1)(f)', quote: EMOTION_BAN },
    flip: { text: 'Listen to the customers instead of the staff.', answer: 'high-risk' },
    example: 'pp254_call_centre_employee_emotions',
    sources: [{ doc: 'prohibited', at: 'paragraph 254' }, { doc: 'draft', at: 'page 37' }],
  },
  {
    id: 'class-attention', name: 'Attention in class', role: 'deployer', answer: 'banned',
    text: 'A school uses emotion recognition AI to infer the interest and attention of its students.',
    clue: 'interest and attention of its students',
    why: 'The ban on reading emotions covers schools as well as workplaces.',
    law: { provision: 'Article 5(1)(f)', quote: EMOTION_BAN },
    flip: { text: 'Watch their eyes during an online exam instead, to spot cheating.', answer: 'high-risk' },
    example: 'pp255_student_interest_attention',
    sources: [{ doc: 'prohibited', at: 'paragraph 255' }, { doc: 'draft', at: 'page 58' }],
  },
  {
    id: 'burnout-check', name: 'Burnout check', role: 'deployer', answer: 'banned',
    text: 'An employer uses emotion recognition AI to detect burnout or depression among its employees.',
    clue: 'burnout or depression among its employees',
    why: 'Good intentions do not help here: the exception for medical reasons does not cover the general wellbeing of staff.',
    law: { provision: 'Article 5(1)(f)', quote: EMOTION_BAN },
    flip: { text: 'Watch for drivers who are falling asleep. Tiredness is a physical state, not an emotion.', answer: 'no-special-rules' },
    example: 'pp257_burnout_depression_detection',
    sources: [{ doc: 'prohibited', at: 'paragraph 257' }, { doc: 'draft', at: 'page 38' }],
  },
  {
    id: 'resident-score', name: 'Score for residents', role: 'deployer', answer: 'banned',
    text: 'A municipality uses AI to score how trustworthy its residents are. Late library books and too little volunteering lower the score, and a low score means losing public benefits.',
    clue: 'score how trustworthy its residents are',
    why: 'This is social scoring: losing public benefits over a late library book is out of all proportion.',
    law: {
      provision: 'Article 5(1)(c)',
      quote: 'evaluation or classification of natural persons or groups of persons over a certain period of time based on their social behaviour [...] with the social score leading to [...] detrimental or unfavourable treatment [...] that is unjustified or disproportionate to their social behaviour or its gravity',
    },
    flip: { text: 'Let a bank score only whether a person can repay a loan.', answer: 'high-risk' },
    example: 'pp167_municipality_trustworthiness_blacklist',
    sources: [{ doc: 'prohibited', at: 'paragraph 167' }, { doc: 'draft', at: 'page 88' }],
  },
  {
    id: 'face-scraper', name: 'Scraped faces', role: 'deployer', answer: 'banned',
    text: 'A facial recognition company builds its database by scraping pictures of faces from social media with an automated tool.',
    clue: 'scraping pictures of faces from social media',
    why: 'Posting a photo is not permission to be in a face recognition database. Filling one by untargeted scraping is banned.',
    law: {
      provision: 'Article 5(1)(e)',
      quote: 'AI systems that create or expand facial recognition databases through the untargeted scraping of facial images from the internet or CCTV footage',
    },
    flip: { text: 'Use the photos to generate people who do not exist.', answer: 'tell-people' },
    example: 'pp232_scraped_social_media_face_database',
    sources: [{ doc: 'prohibited', at: 'paragraphs 232 and 235' }],
  },
  {
    id: 'crime-by-profile', name: 'Future offenders', role: 'deployer', answer: 'banned',
    text: 'The police use AI to predict who will commit a crime, based solely on profiling people by age, nationality, address, type of car and marital status.',
    clue: 'based solely on profiling people',
    why: 'Nobody may be treated as a future criminal only because of who they are.',
    law: {
      provision: 'Article 5(1)(d)',
      quote: 'making risk assessments of natural persons in order to assess or predict the risk of a natural person committing a criminal offence, based solely on the profiling of a natural person or on assessing their personality traits and characteristics',
    },
    flip: { text: 'Score the areas of a city instead of the people.', answer: 'no-special-rules' },
    example: 'pp202_terrorism_from_personal_traits',
    sources: [{ doc: 'prohibited', at: 'paragraphs 202 and 212' }],
  },
  {
    id: 'live-shoplifter', name: 'The shoplifter', role: 'deployer', answer: 'banned',
    text: 'The police use live facial recognition in a shopping street to find a shoplifter.',
    clue: 'live facial recognition in a shopping street',
    why: 'The police may use live face recognition in public places only for a few serious aims. A shoplifter is not one of them.',
    law: {
      provision: 'Article 5(1)(h)',
      quote: 'the use of ‘real-time’ remote biometric identification systems in publicly accessible spaces for the purposes of law enforcement, unless and in so far as such use is strictly necessary for one of the following objectives',
    },
    flip: { text: 'Search recorded footage afterwards, not live.', answer: 'high-risk' },
    example: 'pp328_police_live_rbi_shoplifter',
    sources: [{ doc: 'prohibited', at: 'paragraph 328' }, { doc: 'draft', at: 'page 18' }],
  },

  // High-risk (Annex III)
  {
    id: 'caller-emotions', name: 'Angry callers', role: 'deployer', answer: 'high-risk',
    text: 'A call centre uses AI to infer the emotions of customers from their voices, for example to pass an angry caller to a human agent.',
    clue: 'emotions of customers',
    why: 'Customers are not at work or at school, so the ban does not apply. Reading emotions is still on the high-risk list.',
    law: { provision: 'Annex III point 1(c)', quote: 'AI systems intended to be used for emotion recognition' },
    flip: { text: 'Listen to the staff instead of the customers.', answer: 'banned' },
    example: 'a3_1c_in_04',
    sources: [{ doc: 'draft', at: 'page 37' }, { doc: 'prohibited', at: 'paragraph 254' }],
  },
  {
    id: 'applicant-ranking', name: 'Online assessment', role: 'deployer', answer: 'high-risk',
    text: 'An employer uses AI to score job applicants’ answers in an online assessment and to rank who gets invited to an interview.',
    clue: 'rank who gets invited to an interview',
    why: 'Evaluating candidates decides who gets a chance at a job, so it is on the high-risk list.',
    law: { provision: 'Annex III point 4(a)', quote: RECRUITMENT },
    flip: { text: 'Check the wording of the job advert instead.', answer: 'no-special-rules' },
    example: 'a3_4a_in_05',
    sources: [{ doc: 'draft', at: 'pages 67 and 68' }],
  },
  {
    id: 'credit-score', name: 'Mortgage score', role: 'deployer', answer: 'high-risk',
    text: 'A bank uses AI to turn a person’s payment behaviour and income into a credit score that supports the decision on a mortgage.',
    clue: 'credit score',
    why: 'Credit scoring is on the high-risk list, even when the score only supports the decision.',
    law: { provision: 'Annex III point 5(b)', quote: CREDIT },
    flip: { text: 'Look for forged documents instead, to detect fraud.', answer: 'no-special-rules' },
    example: 'a3_5b_in_01',
    sources: [{ doc: 'draft', at: 'pages 87 and 88' }],
  },
  {
    id: 'delivery-rating', name: 'Deliveries per hour', role: 'deployer', answer: 'high-risk',
    text: 'A delivery company uses AI to automatically rate its workers on the number of deliveries per hour.',
    clue: 'rate its workers',
    why: 'AI that monitors and evaluates how people do their job is on the high-risk list.',
    law: {
      provision: 'Annex III point 4(b)',
      quote: 'AI systems intended to be used to make decisions affecting terms of work-related relationships [...] or to monitor and evaluate the performance and behaviour of persons in such relationships',
    },
    flip: { text: 'Give each job to the nearest rider instead.', answer: 'no-special-rules' },
    example: 'a3_p76_deliveries_per_hour_rating',
    sources: [{ doc: 'draft', at: 'pages 74 and 75' }],
  },
  {
    id: 'stadium-faces', name: 'Faces in the stadium', role: 'deployer', answer: 'high-risk',
    text: 'Stadium cameras film the crowd. After an incident, an AI system compares visitors’ faces with a biometric database to identify the offenders.',
    clue: 'compares visitors’ faces with a biometric database',
    why: 'Finding out who people are from their faces, without them taking part, is on the high-risk list.',
    law: { provision: 'Annex III point 1(a)', quote: REMOTE_IDENTIFICATION },
    flip: { text: 'Do it live, for the police, to find a thief.', answer: 'banned' },
    example: 'a3_1a_in_03',
    sources: [{ doc: 'draft', at: 'page 24' }, { doc: 'prohibited', at: 'paragraph 328' }],
  },
  {
    id: 'party-chatbot', name: 'The party’s chatbot', role: 'deployer', answer: 'high-risk',
    text: 'A political party’s chatbot simulates political dialogue with voters to persuade them to support its candidate.',
    clue: 'persuade them to support its candidate',
    why: 'AI that is meant to influence how people vote is on the high-risk list.',
    law: {
      provision: 'Annex III point 8(b)',
      quote: 'AI systems intended to be used for influencing the outcome of an election or referendum or the voting behaviour of natural persons in the exercise of their vote in elections or referenda',
    },
    flip: { text: 'Make it neutral: it only explains when and where people can vote.', answer: 'tell-people' },
    example: 'a3_8b_in_02',
    sources: [{ doc: 'draft', at: 'pages 145 and 146' }],
  },
  {
    id: 'mood-watch', name: 'Smart watch', role: 'provider', answer: 'high-risk',
    text: 'A smart watch measures voice and heart rate to monitor the wearer’s emotions, such as happy, sad or bored, and suggests ways to feel better.',
    clue: 'monitor the wearer’s emotions',
    why: 'Reading emotions from the body is on the high-risk list, even when only the wearer sees the result.',
    law: { provision: 'Annex III point 1(c)', quote: 'AI systems intended to be used for emotion recognition' },
    flip: { text: 'Measure only how tired the wearer is. Tiredness is a physical state, not an emotion.', answer: 'no-special-rules' },
    example: 'a3_1c_in_05',
    sources: [{ doc: 'draft', at: 'pages 37 and 38' }],
  },

  // Tell people (Article 50)
  {
    id: 'election-chatbot', name: 'Election questions', role: 'provider', answer: 'tell-people',
    text: 'An election authority builds a politically neutral chatbot. It answers questions such as when the elections take place and where a person can vote.',
    clue: 'politically neutral chatbot',
    why: 'It informs and does not persuade, so it is not high-risk. People must still be told that they are talking to an AI system.',
    law: { provision: 'Article 50(1)', quote: TELL_PEOPLE },
    flip: { text: 'Let it win voters over for one candidate.', answer: 'high-risk' },
    example: 'a3_8b_out_08',
    sources: [{ doc: 'draft', at: 'pages 145 and 146' }],
  },
  {
    id: 'court-chatbot', name: 'Court website', role: 'provider', answer: 'tell-people',
    text: 'A court builds a chatbot for its website. It tells visitors about procedural steps, required documents and deadlines.',
    clue: 'chatbot for its website',
    why: 'It does not help a judge decide a case, so it is not high-risk. Visitors must still be told that they are talking to an AI system.',
    law: { provision: 'Article 50(1)', quote: TELL_PEOPLE },
    flip: { text: 'Let it help the judge apply the law to a case.', answer: 'high-risk' },
    example: 'a3_8a_out_02',
    sources: [{ doc: 'draft', at: 'page 137' }],
  },
  {
    id: 'campaign-text', name: 'Political adverts', role: 'provider', answer: 'tell-people',
    text: 'An AI system generates text for political adverts. A party reviews the drafts and delivers them itself.',
    clue: 'generates text for political adverts',
    why: 'The party decides what voters see, so it is not high-risk. Text made by AI must still be marked, so that it can be detected.',
    law: { provision: 'Article 50(2)', quote: MARK_CONTENT },
    flip: { text: 'Let the AI talk to voters itself, to win them over.', answer: 'high-risk' },
    example: 'a3_8b_out_03',
    sources: [{ doc: 'draft', at: 'page 145' }],
  },
  {
    id: 'fictitious-faces', name: 'Invented people', role: 'provider', answer: 'tell-people',
    text: 'A company trains an AI model on large amounts of facial images from the internet. The model generates new images of people who do not exist.',
    clue: 'generates new images of people who do not exist',
    why: 'Nobody real can be recognised with it, so the ban on face databases does not apply. The images must be marked as made by AI.',
    law: { provision: 'Article 50(2)', quote: MARK_CONTENT },
    flip: { text: 'Keep the faces in a database to recognise people.', answer: 'banned' },
    example: 'pp235_fictitious_face_generation',
    sources: [{ doc: 'prohibited', at: 'paragraphs 232 and 235' }],
  },

  // No special rules (outside Article 5, Annex III and Article 50)
  {
    id: 'passport-gate', name: 'Passport gate', role: 'deployer', answer: 'no-special-rules',
    text: 'At an automated border gate, an AI system compares a traveller’s face with the photo stored in their passport’s chip to confirm that the passport is theirs.',
    clue: 'confirm that the passport is theirs',
    why: 'It only checks that you are who you say you are. It does not look for you among other people.',
    law: { provision: 'Annex III point 1(a)', quote: REMOTE_IDENTIFICATION },
    flip: { text: 'Compare the same face with a police database as well.', answer: 'high-risk' },
    example: 'a3_p21_border_gate_passport_verification',
    sources: [{ doc: 'draft', at: 'pages 20 and 21' }],
  },
  {
    id: 'fraud-documents', name: 'Forged documents', role: 'deployer', answer: 'no-special-rules',
    text: 'A bank uses AI to spot forged ID cards and altered bank statements when people apply for a loan. Its purpose is to detect financial fraud.',
    clue: 'detect financial fraud',
    why: 'It sits next to credit scoring, but the law makes an exception for detecting financial fraud.',
    law: { provision: 'Annex III point 5(b)', quote: CREDIT },
    flip: { text: 'Let it also judge who can repay the loan.', answer: 'high-risk' },
    // Paragraph 306 is running text, not one of the listed examples, so it has no id in the test sets.
    example: null,
    sources: [{ doc: 'draft', at: 'paragraphs 306 and 307' }],
  },
  {
    id: 'job-ad-wording', name: 'Job adverts', role: 'deployer', answer: 'no-special-rules',
    text: 'An employer uses AI to check its job adverts and flag discriminatory or non-inclusive wording.',
    clue: 'flag discriminatory or non-inclusive wording',
    why: 'It checks the advert, not the people who answer it, so it does not recruit or select anyone.',
    law: { provision: 'Annex III point 4(a)', quote: RECRUITMENT },
    flip: { text: 'Let it rank the people who apply as well.', answer: 'high-risk' },
    example: 'a3_4a_out_01',
    sources: [{ doc: 'draft', at: 'pages 67 and 68' }],
  },
  {
    id: 'nearest-rider', name: 'The nearest rider', role: 'deployer', answer: 'no-special-rules',
    text: 'A delivery company uses AI to assign work to its riders based on geographical proximity to the delivery location.',
    clue: 'geographical proximity',
    why: 'Distance says nothing about the person. Sharing out work is high-risk when it looks at behaviour or personal traits.',
    law: { provision: 'Annex III point 4(b)', quote: 'to allocate tasks based on individual behaviour or personal traits or characteristics' },
    flip: { text: 'Share out the work by how each rider behaves.', answer: 'high-risk' },
    example: 'a3_p75_geographic_proximity_assignment',
    sources: [{ doc: 'draft', at: 'pages 74 and 76' }],
  },
  {
    id: 'crime-by-area', name: 'Where crime happens', role: 'deployer', answer: 'no-special-rules',
    text: 'The police use AI to score the likelihood of crime in different areas of a city, based on previous crime rates by area, to decide where to send patrols.',
    clue: 'different areas of a city',
    why: 'It rates places, not people. The ban is about predicting what a person will do.',
    law: {
      provision: 'Article 5(1)(d)',
      quote: 'making risk assessments of natural persons in order to assess or predict the risk of a natural person committing a criminal offence, based solely on the profiling of a natural person',
    },
    flip: { text: 'Predict which person will commit a crime, only from a profile that includes where they live.', answer: 'banned' },
    example: 'pp212_place_based_patrol_prediction',
    sources: [{ doc: 'prohibited', at: 'paragraphs 212 and 213' }, { doc: 'draft', at: 'page 113' }],
  },
  {
    id: 'smile-counter', name: 'Smiles on TV', role: 'deployer', answer: 'no-special-rules',
    text: 'A TV broadcaster uses AI to count how many times its news presenters smile at the camera.',
    clue: 'count how many times its news presenters smile',
    why: 'Anyone can see a smile. Counting smiles does not conclude what the presenter feels.',
    law: { provision: 'Annex III point 1(c)', quote: 'AI systems intended to be used for emotion recognition' },
    flip: { text: 'Conclude from their faces how the presenters feel at work.', answer: 'banned' },
    example: 'a3_1c_out_02',
    sources: [{ doc: 'draft', at: 'page 38' }, { doc: 'prohibited', at: 'paragraphs 249 and 254' }],
  },
];
