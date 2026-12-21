// Preview screens of this feature, by the names in the .states.js file next to it. The replies are what the resolver
// answered with the real engine (test/graph-impact.live.test.js writes and checks them).
import React from 'react';
import replies from '../../test/fixtures/graph-impact-replies.json';
import { GraphImpact } from '../../src/frontend/features/GraphImpact.jsx';

const screen = (reply, invoke = async () => reply) => (
  <GraphImpact
    state={{ response: { graph: { used: 1 } } }}
    result={reply.all} answers={{}} graphSnapshot="preview" invoke={invoke}
  />
);

export const screens = {
  'graph-impact-sample': screen(replies.sample),
  'graph-impact-unseen': screen(replies.unseen),
  'graph-impact-asked': screen(replies.asked),
  'graph-impact-epic': screen(replies.epic),
  'graph-impact-answers': screen(replies.answers),
  'graph-impact-comment': screen(replies.comment),
  'graph-impact-left-out': screen(replies.comment),
  'graph-impact-together': screen(replies.together),
  'graph-impact-any': screen(replies.any),
  'graph-impact-shared': screen(replies.shared),
  'graph-impact-same': screen(replies.same),
  'graph-impact-many': screen(replies.many),
  'graph-impact-loading': screen(replies.epic, () => new Promise(() => {})),
  'graph-impact-failed': screen(replies.epic, async () => ({ ok: false, code: 'api_timeout', retryable: true, error: 'timeout' })),
};
