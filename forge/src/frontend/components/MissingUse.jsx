import React from 'react';
import { QuestionCard } from './QuestionCard.jsx';
import { Fold } from './Toggle.jsx';

const use = (value, label, point) => ({ value, label, facts: { annex_iii_points: [point] } });

/**
 * The uses with their own rules that a work item or page most often leaves out. Each carries facts, like an answer to
 * one of ActPath's questions, so the engine decides again with them.
 */
export const MISSING_USE = {
  id: 'missing_use',
  question: 'Does the AI do one of these?',
  options: [
    use('hiring', 'It helps choose who gets a job', '4(a)'),
    use('work', 'It rates people at work, or gives out tasks by how they work', '4(b)'),
    {
      value: 'feelings_at_work',
      label: 'It reads from a face or a voice how people feel at work or at school',
      note: 'Article 5(1)(f): banned, except for medical or safety reasons.',
      facts: { annex_iii_points: ['1(c)'], possible_prohibited_practices: ['emotion_workplace_or_school'] },
    },
    use('feelings', 'It reads from a face or a voice how other people feel, such as customers', '1(c)'),
    use('faces', 'It finds out who people are by their face or voice (more than a login check)', '1(a)'),
    use('credit', 'It checks if a person can pay a loan, or gives a credit score', '5(b)'),
    use('insurance', 'It sets the risk or the price of a person’s life or health insurance', '5(c)'),
    use('admission', 'It decides who gets into a school, a university or a training', '3(a)'),
    use('grades', 'It grades what students have learned', '3(b)'),
    use('benefits', 'It helps a public body decide on benefits or services for people', '5(a)'),
    {
      value: 'product',
      label: 'It keeps people safe in a product that a notified body has to assess, such as a medical device',
      note: 'Article 6(1): AI in the safety part of such a product is high-risk.',
      facts: { annex_i_product: true, annex_i_failure_endangers_safety: true },
    },
  ],
};

/**
 * "Minimal risk" holds for what the text says. When the text leaves the use out, a person can add it here, and "Change
 * answers" takes it back.
 * @param {{ onAdd: (option: any) => any, isBusy?: boolean }} props
 */
export function MissingUse({ onAdd, isBusy }) {
  return (
    <Fold show="Is something missing? Say what else the AI does" hide="Close this list">
      <QuestionCard question={MISSING_USE} onAnswer={onAdd} isBusy={isBusy} lead="ActPath read only what the text says"
        note="Your answer counts as a fact, and the result says that it came from you. “Change answers” takes it back." />
    </Fold>
  );
}
