import React, { useEffect, useState } from 'react';
import { invoke as bridgeInvoke, router } from '@forge/bridge';
import { Button, Inline, Link, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition, SectionMessage, Stack, Label, Text, TextArea } from '@forge/react';

/** Trigger a byte-preserving download where the frontend runtime permits DOM access.
 * UI Kit may not offer it: https://developer.atlassian.com/platform/forge/ui-kit/overview/
 * An attempted click does not establish that the sandbox allowed the download.
 */
export function downloadCsv(csv, filename) {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  let clicked = false;
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    try { a.click(); clicked = true; } finally { a.remove(); }
  } finally {
    // On a denied DOM operation, revoke immediately. Only an attempted
    // download needs the short delay for the browser to read its object URL.
    if (clicked) setTimeout(() => URL.revokeObjectURL(url), 1000);
    else URL.revokeObjectURL(url);
  }
}

/** Copying into an editor can change CRLF or remove the BOM. Base64 preserves the
 * exact signed file bytes even if the native UI/clipboard normalizes line ends.
 */
export function exactCsvBase64(csv) {
  const bytes = new TextEncoder().encode(csv);
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

/** @param {{ data: { csv: string, filename: string, rows: number }, close: () => void }} props */
function LocalCsvModal({ data, close }) {
  const [notice, setNotice] = useState('');
  const [encoded, setEncoded] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(data.csv);
      setNotice('CSV copied. Save as UTF-8 with the original BOM and line endings, then verify the signature.');
    } catch {
      setNotice('Clipboard access is unavailable here. Select and copy the text below manually, or use the exact-byte option.');
    }
  };
  const download = () => {
    try {
      downloadCsv(data.csv, data.filename);
      setNotice('If your browser did not save the file, use Copy CSV or the exact-byte option below.');
    } catch {
      setNotice('This Forge view cannot start a download. Use Copy CSV or the exact-byte option below.');
    }
  };
  return <ModalTransition>
    <Modal onClose={close} width="large">
      <ModalHeader><ModalTitle>Export evidence (CSV)</ModalTitle></ModalHeader>
      <ModalBody>
        <Stack space="space.100">
          <Text>{`${data.rows} ${data.rows === 1 ? 'AI system' : 'AI systems'} · ${data.filename}`}</Text>
          <Inline space="space.100" shouldWrap>
            <Button appearance="primary" onClick={download}>Download CSV</Button>
            <Button onClick={copy}>Copy CSV</Button>
          </Inline>
          {notice ? <SectionMessage appearance="information"><Text>{notice}</Text></SectionMessage> : null}
          <Label labelFor="actpath-local-csv">CSV text</Label>
          <TextArea id="actpath-local-csv" value={data.csv} isReadOnly isMonospaced minimumRows={6} spellCheck={false} />
          <Button appearance="subtle" onClick={() => setEncoded(!encoded)}>{encoded ? 'Hide exact-byte copy' : 'Show exact-byte copy (Base64)'}</Button>
          {encoded ? <Stack space="space.075">
            <Text size="small">For signature verification, copy all of the Base64 text into a file named evidence.b64. Decode it locally with Node.js to preserve the original bytes:</Text>
            <Text size="small">{`node -e "require('fs').writeFileSync('${data.filename}',Buffer.from(require('fs').readFileSync('evidence.b64','utf8'),'base64'))"`}</Text>
            <Label labelFor="actpath-local-base64">Exact signed bytes (Base64)</Label>
            <TextArea id="actpath-local-base64" value={exactCsvBase64(data.csv)} isReadOnly isMonospaced minimumRows={4} spellCheck={false} />
          </Stack> : null}
        </Stack>
      </ModalBody>
      <ModalFooter><Button onClick={close}>Close</Button></ModalFooter>
    </Modal>
  </ModalTransition>;
}

const clock = (time) => `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;

/**
 * The register's toolbar: what the page puts on the left (`children`, the search field), and on the right the files for
 * an auditor. "Export evidence (CSV)" makes one file with every AI system in the register (or in the chosen risk
 * level), its verdict, articles, duties, dates, edit state, text fingerprint and decision-log check. The judged app
 * opens its download link and keeps it on screen for as long as it works; the local twin receives the CSV itself and
 * never needs a web trigger. `binder` is the second file, the audit binder, shown when an admin switched it on.
 * @param {{ riskLabel?: string | null, scope?: string, binder?: any, children?: any, invoke?: (key: string, payload?: any) => Promise<any>, open?: (url: string) => any }} props
 */
export function ExportEvidence({ riskLabel = null, scope = 'the whole register', binder = null, children, invoke = bridgeInvoke, open = (url) => router.open(url) }) {
  const [state, setState] = useState(/** @type {{ kind: string, data?: any, until?: string, message?: string }} */ ({ kind: 'idle' }));
  const [showBinder, setShowBinder] = useState(false);
  const minutes = state.kind === 'done' ? Number(state.data.minutes) || 0 : 0;
  // The link stops working after a few minutes: say so then, instead of leaving a dead link on the page.
  useEffect(() => {
    if (!minutes) return undefined;
    const timer = /** @type {any} */ (setTimeout(() => setState({ kind: 'expired' }), minutes * 60_000));
    timer.unref?.(); // in Node (the tests) a pending timer would keep the process alive
    return () => clearTimeout(timer);
  }, [minutes, state]);
  const run = async () => {
    setState({ kind: 'working' });
    try {
      const data = await invoke('exportEvidence', riskLabel ? { riskLabel } : {});
      if (!data?.ok) { setState({ kind: 'error', message: data?.error ?? 'The export did not finish.' }); return; }
      if (typeof data.csv === 'string') {
        setState({ kind: 'local', data });
        return;
      }
      setState({ kind: 'done', data, until: clock(new Date(Date.now() + data.minutes * 60_000)) });
      try { await open(data.url); } catch { /* the link below still works */ }
    } catch {
      setState({ kind: 'error', message: 'Forge did not answer. Try the export again in a moment.' });
    }
  };
  return (
    <Stack space="space.100">
      <Inline space="space.200" rowSpace="space.100" spread="space-between" alignBlock="end" shouldWrap>
        {children}
        <Inline space="space.100" rowSpace="space.100" shouldWrap>
          {binder ? <Button isSelected={showBinder} onClick={() => setShowBinder(!showBinder)}>{showBinder ? 'Hide audit binder' : 'Audit binder (PDF)'}</Button> : null}
          <Button appearance="primary" iconBefore="download" isDisabled={state.kind === 'working'} onClick={run}>
            {state.kind === 'working' ? 'Preparing the CSV…' : 'Export evidence (CSV)'}
          </Button>
        </Inline>
      </Inline>
      <Text size="small" color="color.text.subtle">
        {`The CSV is evidence for an auditor: one row per system with its verdict, articles, dates, review and decision log check. It covers ${scope}.`}
      </Text>
      {state.kind === 'done' ? (
        <SectionMessage appearance="success" title="Evidence file ready" testId="actpath-export-done">
          <Text>
            {`${state.data.rows} ${state.data.rows === 1 ? 'AI system' : 'AI systems'} exported. `}
            <Link href={state.data.url} openNewTab>{`Download ${state.data.filename}`}</Link>
          </Text>
          <Text>{`The link works for ${state.data.minutes} minutes, until ${state.until}.`}</Text>
        </SectionMessage>
      ) : null}
      {state.kind === 'expired' ? <Text testId="actpath-export-expired">The download link has expired. Export again for a new one.</Text> : null}
      {state.kind === 'local' ? <LocalCsvModal data={state.data} close={() => setState({ kind: 'idle' })} /> : null}
      {state.kind === 'error' ? (
        <SectionMessage appearance="warning" title="Not exported" testId="actpath-export-error"><Text>{state.message}</Text></SectionMessage>
      ) : null}
      {binder && showBinder ? binder : null}
    </Stack>
  );
}
