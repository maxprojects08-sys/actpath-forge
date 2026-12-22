import React, { useEffect, useState } from 'react';
import { rovo as bridgeRovo } from '@forge/bridge';
import { Button, Text, Tooltip } from '@forge/react';
import { hasOwnSectorLaw } from '../../legal/penalties.js';
import { Lines } from './ActionCard.jsx';

/** ActPath's own agent, as manifest.yml declares it. The bridge opens agents of the same app only. */
export const AGENT = { type: 'forge', agentKey: 'actpath-agent', agentName: 'ActPath EU AI Act' };

const ROLE = { provider: 'We built this AI. ', deployer: 'We use an AI built by someone else. ' };

/**
 * The first question of the chat. It carries the item and the role the person already gave, so the agent does not ask
 * for them again.
 * @param {{ item: string, label?: string, plainLabel?: string, role?: string }} about `item` is a work item key or "this Confluence page"
 */
export function rovoQuestion({ item, label, plainLabel, role }) {
  const start = `Use ActPath on ${item}. ${ROLE[role] ?? ''}`;
  if (label === 'PROHIBITED') return `${start}Which words led to Article 5, and which facts would change the answer?`;
  if (label === 'HIGH-RISK' && ROLE[role] && !hasOwnSectorLaw(plainLabel)) return `${start}Which duties come first, and what changes if we ${role === 'provider' ? 'buy it instead' : 'build it ourselves'}?`;
  return `${start}Why this verdict, and which facts would change it?`;
}

/**
 * Opens Rovo chat on ActPath's agent with a first question about the item on screen. Needs no scope and no manifest
 * change. `isEnabled` speaks for the whole site, not for this product, so it can be true where the chat cannot open: the
 * button then says how to open the agent by hand.
 * @param {{ question: string, rovo?: any }} props
 */
export function AskRovo({ question, rovo = bridgeRovo }) {
  const [available, setAvailable] = useState(true);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.resolve().then(() => rovo.isEnabled()).then((on) => { if (live && on === false) setAvailable(false); }).catch(() => {});
    return () => { live = false; };
  }, [rovo]);
  const ask = async () => {
    try { await rovo.open({ ...AGENT, prompt: question }); setFailed(false); } catch { setFailed(true); }
  };
  if (!available) return null;
  return (
    <Lines space="space.050" testId="actpath-ask-rovo">
      <Tooltip content="Opens Rovo chat with the ActPath agent and a question about this verdict.">
        <Button iconBefore="comment" onClick={ask}>Ask Rovo</Button>
      </Tooltip>
      {failed ? <Text size="small">{`Rovo chat did not open. Open Rovo from the top bar and choose the agent ${AGENT.agentName}.`}</Text> : null}
    </Lines>
  );
}
