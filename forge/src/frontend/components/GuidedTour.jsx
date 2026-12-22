import React, { useEffect, useRef, useState } from 'react';
import { Button, Inline, Popup, SectionMessage, Stack, Text } from '@forge/react';
import { invoke as bridgeInvoke } from '@forge/bridge';

const steps = [
  'On the Hiring assistant sample, read the verdict and open a duty’s cited article.',
  'Open the Customer support chatbot sample and answer the role question to get its decision.',
  'Save the hiring result and read the review box: a configured ActPath gate blocks Done until required review.',
  'Choose Plan the duties as sub-tasks on the hiring issue, review the dates and create the plan.',
  'Check and save a hiring design page in Confluence, create its system dossier, then export evidence from the AI Act register.',
];

/**
 * The tour as an element. A hook, so that the panel can show it under each new verdict without losing the step.
 * @param {(key: string, payload?: any) => Promise<any>} invoke
 */
export function useGuidedTour(invoke = bridgeInvoke) {
  const [step, setStep] = useState(-1);
  const [menu, setMenu] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [progressError, setProgressError] = useState(false);
  const [restartError, setRestartError] = useState(false);
  const [pending, setPending] = useState(false);
  const interacted = useRef(false);
  useEffect(() => {
    let active = true;
    invoke('tourState', {}).then((reply) => {
      if (active && !interacted.current && reply?.ok && reply.dismissed === false) {
        setStep(Number.isInteger(reply.step) && reply.step >= 0 && reply.step < steps.length ? reply.step : 0);
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [invoke]);

  /** @param {number} next */
  const move = async (next) => {
    interacted.current = true;
    setPending(true);
    setProgressError(false);
    try {
      const reply = await invoke('saveTourStep', { step: next });
      if (!reply?.ok) setProgressError(true);
    } catch {
      setProgressError(true);
    } finally {
      setStep(next);
      setPending(false);
    }
  };

  const dismiss = async () => {
    interacted.current = true;
    setStep(-1);
    setPending(true);
    setSaveError(false);
    setProgressError(false);
    setRestartError(false);
    try {
      const reply = await invoke('dismissTour', {});
      if (!reply?.ok) setSaveError(true);
    } catch {
      setSaveError(true);
    } finally {
      setPending(false);
    }
  };

  const reopen = async () => {
    interacted.current = true;
    setMenu(false);
    setSaveError(false);
    setProgressError(false);
    setRestartError(false);
    setPending(true);
    try {
      const reply = await invoke('restartTour', {});
      if (!reply?.ok) setRestartError(true);
    } catch {
      setRestartError(true);
    } finally {
      setStep(0);
      setPending(false);
    }
  };

  return (
    <Stack space="space.100">
      {step < 0 ? (
        <Inline alignBlock="center" space="space.075">
          <Popup
            isOpen={menu}
            onClose={() => setMenu(false)}
            placement="bottom-start"
            label="Panel menu"
            trigger={() => <Button appearance="subtle" spacing="compact" isDisabled={pending} onClick={() => setMenu((open) => !open)}>Panel menu</Button>}
            content={() => <Button appearance="subtle" onClick={reopen}>Show tour again</Button>}
          />
        </Inline>
      ) : null}
      {step >= 0 ? (
        <SectionMessage appearance="information" title={`Guided tour · ${step + 1} of ${steps.length}`}>
          <Stack space="space.100">
            <Text>{steps[step]}</Text>
            {restartError ? <Text size="small" color="color.text.subtle">Could not remember the restart; the tour may stay hidden on other issues.</Text> : null}
            {progressError ? <Text size="small" color="color.text.subtle">Could not remember this step; the tour may resume at an earlier step.</Text> : null}
            <Inline space="space.075" shouldWrap>
              {step > 0 ? <Button spacing="compact" isDisabled={pending} onClick={() => move(step - 1)}>Back</Button> : null}
              {step < steps.length - 1
                ? <Button appearance="primary" spacing="compact" isDisabled={pending} onClick={() => move(step + 1)}>Next</Button>
                : <Button appearance="primary" spacing="compact" isDisabled={pending} onClick={dismiss}>Finish</Button>}
              <Button appearance="subtle" spacing="compact" isDisabled={pending} onClick={dismiss}>Dismiss</Button>
            </Inline>
          </Stack>
        </SectionMessage>
      ) : saveError ? (
        <Text size="small" color="color.text.subtle">Could not remember the dismissal; the tour may appear next time.</Text>
      ) : null}
    </Stack>
  );
}

/** @param {{ invoke?: (key: string, payload?: any) => Promise<any> }} props */
export function GuidedTour({ invoke = bridgeInvoke }) {
  return useGuidedTour(invoke);
}
