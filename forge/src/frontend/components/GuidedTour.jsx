// The guided tour: a card on the sample work items that says what to do now, why it matters and where to go next. On
// every other work item it shows nothing, so a real verdict always comes first.
import React, { useEffect, useState } from 'react';
import { Box, Button, Heading, Inline, Link, LinkButton, ProgressBar, Stack, Text, xcss } from '@forge/react';
import { invoke as bridgeInvoke } from '@forge/bridge';
import { SAMPLE_GUIDE, TOUR_STEPS, issueUrl, tourStepFor } from './sampleGuide.js';

const card = xcss({
  backgroundColor: 'elevation.surface.sunken',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  padding: 'space.200',
});
const LAST = TOUR_STEPS.length - 1;

/** Where a step happens: its work item, or the register for the last one. `null` when ActPath does not know the address. */
const urlOf = (step, state) => (step.role === 'register' ? state.registerUrl : issueUrl(state.sample.keys?.[step.role]));
const guideOf = (step) => SAMPLE_GUIDE.find(({ role }) => role === step.role);

/** @param {{ step: any, index: number, state: any, busy: boolean, onNext: () => void, onEnd: () => void }} props */
function TourStep({ step, index, state, busy, onNext, onEnd }) {
  const next = TOUR_STEPS[index + 1];
  const nextUrl = next ? urlOf(next, state) : null;
  const progress = `Guided tour, step ${index + 1} of ${TOUR_STEPS.length}`;
  const registerUrl = index === LAST ? state.registerUrl : null;
  return (
    <Box xcss={card} testId="actpath-tour">
      <Stack space="space.150">
        <Stack space="space.075">
          <Inline spread="space-between" alignBlock="center" space="space.100">
            <Text size="small" weight="medium" color="color.text.subtle">{progress}</Text>
            <Button appearance="subtle" spacing="compact" isDisabled={busy} onClick={onEnd}>{index === LAST ? 'Finish' : 'End tour'}</Button>
          </Inline>
          <ProgressBar value={(index + 1) / TOUR_STEPS.length} ariaLabel={progress} />
        </Stack>
        <Stack space="space.075">
          <Heading as="h2" size="xsmall">{step.title}</Heading>
          <Text>{step.todo}</Text>
          <Text size="small" color="color.text.subtle">{step.why}</Text>
          {step.tip ? <Text size="small" color="color.text.subtle">{step.tip}</Text> : null}
        </Stack>
        <Inline space="space.100" rowSpace="space.100" shouldWrap alignBlock="center">
          {registerUrl ? <LinkButton href={registerUrl}>Open the AI Act register</LinkButton> : null}
          {index === LAST && !registerUrl ? <Text size="small">Open it from Apps in the Jira navigation.</Text> : null}
          {next?.role === 'register' ? <Button isDisabled={busy} onClick={onNext}>Next: the AI Act register</Button> : null}
          {next && next.role !== 'register' && nextUrl ? <LinkButton href={nextUrl}>{`Next: ${guideOf(next).short ?? guideOf(next).title}`}</LinkButton> : null}
          {next && next.role !== 'register' && !nextUrl ? <Text size="small">{`Next: open the sample work item "${guideOf(next).title}".`}</Text> : null}
        </Inline>
      </Stack>
    </Box>
  );
}

/** A sample the tour does not stop at: what it shows, and the way into the tour. */
/** @param {{ sample: any }} props */
function OtherSample({ sample }) {
  const guide = SAMPLE_GUIDE.find(({ role }) => role === sample.role);
  const start = issueUrl(sample.keys?.[TOUR_STEPS[0].role]);
  if (!guide) return null;
  return (
    <Box xcss={card} testId="actpath-tour">
      <Stack space="space.075">
        <Text size="small" weight="medium" color="color.text.subtle">Sample work item</Text>
        <Text>{guide.shows}</Text>
        {start ? <Text><Link href={start}>Start the guided tour</Link></Text> : null}
      </Stack>
    </Box>
  );
}

/**
 * The tour as an element, or null when there is nothing to show. A hook, so that the panel can place it next to each
 * new verdict or question without asking for its state again or losing the step.
 * @param {(key: string, payload?: any) => Promise<any>} invoke
 */
export function useGuidedTour(invoke = bridgeInvoke) {
  const [state, setState] = useState(/** @type {any} */ (null));
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  useEffect(() => {
    let active = true;
    invoke('tourState', {}).then((reply) => {
      if (!active || !reply?.ok || !reply.sample) return;
      setState(reply);
      setIndex(Math.max(tourStepFor(reply.sample.role), 0));
      setOpen(!reply.dismissed);
    }).catch(() => {});
    return () => { active = false; };
  }, [invoke]);
  // Not a sample, or not known: an ordinary work item never shows the tour.
  if (!state) return null;

  /** Close or reopen now, then remember it. The tour must react even when the preference cannot be stored. */
  const change = async (show, key) => {
    setOpen(show);
    setForgot(false);
    setBusy(true);
    const reply = await invoke(key, {}).catch(() => null);
    setForgot(!reply?.ok && !show);
    setBusy(false);
  };
  if (!open) {
    return (
      <Inline space="space.100" alignBlock="center" shouldWrap testId="actpath-tour-closed">
        <Button appearance="subtle" spacing="compact" iconBefore="lightbulb" isDisabled={busy} onClick={() => change(true, 'restartTour')}>Show the guided tour</Button>
        {forgot ? <Text size="small" color="color.text.subtle">ActPath could not remember this, so the tour may open again.</Text> : null}
      </Inline>
    );
  }
  const own = tourStepFor(state.sample.role);
  if (own < 0) return <OtherSample sample={state.sample} />;
  return (
    <TourStep step={TOUR_STEPS[index]} index={index} state={state} busy={busy}
      onNext={() => setIndex(index + 1)} onEnd={() => change(false, 'dismissTour')} />
  );
}

/** @param {{ invoke?: (key: string, payload?: any) => Promise<any> }} props */
export function GuidedTour({ invoke = bridgeInvoke }) {
  return useGuidedTour(invoke);
}
