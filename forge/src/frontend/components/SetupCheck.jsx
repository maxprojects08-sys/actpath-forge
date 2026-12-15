import React, { useEffect, useState } from 'react';
import { invoke as bridgeInvoke, router } from '@forge/bridge';
import { Button, Inline, Link, Lozenge, SectionMessage, Stack, Text } from '@forge/react';

const markers = {
  ok: { icon: '✓ Ready', appearance: 'success' },
  warning: { icon: '⚠ Check', appearance: 'moved' },
  error: { icon: '✗ Fix', appearance: 'removed' },
  info: { icon: 'Info', appearance: 'default' },
};

/** @param {{ invoke?: (key: string) => Promise<any> }} props */
export function SetupCheck({ invoke = bridgeInvoke }) {
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(/** @type {any} */ (null));
  const [failed, setFailed] = useState(false);
  const run = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const result = await invoke('setupCheck');
      if (result?.ok && Array.isArray(result.rows)) setReport(result);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Stack space="space.150">
      <Button isDisabled={busy} onClick={run}>{busy ? 'Checking setup…' : 'Check my setup'}</Button>
      {failed ? <SectionMessage appearance="error" title="Setup check did not finish"><Text>Try the check again.</Text></SectionMessage> : null}
      {!busy && !failed && report ? (
        <Stack space="space.150">
          {report.rows.map((row) => {
            const marker = markers[row.status];
            return (
              <Stack key={row.id} space="space.050">
                <Inline space="space.075" alignBlock="center">
                  <Lozenge appearance={marker.appearance}>{marker.icon}</Lozenge>
                  <Text weight="bold">{row.title}</Text>
                </Inline>
                <Text>{row.message}{' '}<Link href={row.href} openNewTab>{`Help with ${row.title}`}</Link></Text>
              </Stack>
            );
          })}
          <Text weight="bold">{report.fixCount === 0 ? 'Ready for the 3-click judge path'
            : report.fixCount === 1 ? '1 thing to fix' : `${report.fixCount} things to fix`}</Text>
        </Stack>
      ) : null}
    </Stack>
  );
}

export function SetupCheckLink() {
  const [href, setHref] = useState(null);
  useEffect(() => {
    router.getUrl?.({ target: 'module', moduleKey: 'actpath-settings' })
      .then((url) => { if (url) setHref(url.href); }).catch(() => {});
  }, []);
  return href ? <Link href={href}>New here? Check your setup</Link> : null;
}
