// The first block of the settings page: is this site ready for ActPath, and if not, what to do about it. It runs by
// itself when the page opens. Problems come first, and checks that passed stay folded.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { invoke as bridgeInvoke, router } from '@forge/bridge';
import { Box, Button, Heading, Icon, Inline, Link, LinkButton, LoadingButton, Spinner, Stack, Text, xcss } from '@forge/react';
import { plural } from './model.js';

const card = xcss({
  backgroundColor: 'elevation.surface.sunken',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  padding: 'space.200',
});
const tile = xcss({
  backgroundColor: 'elevation.surface',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'radius.large',
  padding: 'space.150',
});
const fill = xcss({ flexGrow: 1, minWidth: '0px' });
const iconBox = xcss({ paddingBlockStart: 'space.025' });

/** @type {Record<string, { glyph: any, color: any, label: string }>} */
const MARKERS = {
  error: { glyph: 'status-error', color: 'color.icon.danger', label: 'To fix' },
  warning: { glyph: 'status-warning', color: 'color.icon.warning', label: 'To fix' },
  ok: { glyph: 'status-success', color: 'color.icon.success', label: 'Passed' },
  info: { glyph: 'status-information', color: 'color.icon.information', label: 'Good to know' },
};
const ORDER = ['error', 'warning', 'info', 'ok'];
const isProblem = ({ status }) => status === 'error' || status === 'warning';

/** @param {{ marker: { glyph: any, color: any, label: string }, children: any }} props */
function Marked({ marker, children }) {
  return (
    <Inline space="space.100" alignBlock="start">
      <Box xcss={iconBox}><Icon glyph={marker.glyph} color={marker.color} label={marker.label} /></Box>
      <Box xcss={fill}>{children}</Box>
    </Inline>
  );
}

/** One check: its name, what ActPath found and where to go. */
/** @param {{ row: any }} props */
function CheckRow({ row }) {
  return (
    <Box xcss={tile} testId={`actpath-setup-${row.id}`}>
      <Marked marker={MARKERS[row.status] ?? MARKERS.info}>
        <Stack space="space.050">
          <Text weight="semibold">{row.title}</Text>
          <Text>{row.message}{' '}<Link href={row.href} openNewTab>{row.link ?? `Help with ${row.title}`}</Link></Text>
        </Stack>
      </Marked>
    </Box>
  );
}

/** What the report adds up to, for the card's title and first line. */
function summary(report) {
  const passed = report.rows.filter(({ status }) => status === 'ok').length;
  return report.fixCount
    ? { marker: MARKERS.warning, title: plural(report.fixCount, 'thing to fix', 'things to fix'), text: passed ? `${plural(passed, 'other check')} passed.` : null }
    : { marker: { ...MARKERS.ok, label: 'Ready' }, title: 'Ready', text: `${plural(passed, 'check')} passed. ActPath works on this site.` };
}

/** `refreshKey` runs the check again when it changes, for example after the settings were saved. */
/** @param {{ invoke?: (key: string) => Promise<any>, refreshKey?: any }} props */
export function SetupCheck({ invoke = bridgeInvoke, refreshKey }) {
  const [busy, setBusy] = useState(true);
  const [report, setReport] = useState(/** @type {any} */ (null));
  const [showAll, setShowAll] = useState(false);
  const latest = useRef(0);
  const run = useCallback(async () => {
    latest.current += 1;
    const mine = latest.current;
    setBusy(true);
    let reply = null;
    try { reply = await invoke('setupCheck'); } catch { /* shown as "did not finish" below */ }
    if (mine !== latest.current) return;
    setReport(reply?.ok && Array.isArray(reply.rows) ? reply : null);
    setBusy(false);
  }, [invoke]);
  useEffect(() => {
    run();
    return () => { latest.current += 1; };
  }, [run, refreshKey]);

  if (busy && !report) {
    return (
      <Box xcss={card} testId="actpath-setup">
        <Stack space="space.075">
          <Inline space="space.100" alignBlock="center">
            <Spinner size="medium" label="Checking your setup" />
            <Heading as="h2" size="small">Checking your setup…</Heading>
          </Inline>
          <Text color="color.text.subtle">ActPath tries its own service, Jira, Confluence and the review gate. This takes a few seconds and changes nothing.</Text>
        </Stack>
      </Box>
    );
  }
  const again = <LoadingButton isLoading={busy} onClick={run}>Check again</LoadingButton>;
  if (!report) {
    return (
      <Box xcss={card} testId="actpath-setup" role="status">
        <Marked marker={{ ...MARKERS.error, label: 'Problem' }}>
          <Stack space="space.150">
            <Stack space="space.075">
              <Heading as="h2" size="small">The setup check did not finish</Heading>
              <Text>Your settings below still work. Try the check again in a moment.</Text>
            </Stack>
            <Inline>{again}</Inline>
          </Stack>
        </Marked>
      </Box>
    );
  }
  const { marker, title, text } = summary(report);
  const rows = [...report.rows].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
  const problems = rows.filter(isProblem);
  const rest = rows.filter((row) => !isProblem(row));
  return (
    <Box xcss={card} testId="actpath-setup" role="status">
      <Marked marker={marker}>
        <Stack space="space.150">
          <Stack space="space.075">
            <Heading as="h2" size="small">{title}</Heading>
            {text ? <Text>{text}</Text> : null}
          </Stack>
          {problems.length ? <Stack space="space.100">{problems.map((row) => <CheckRow key={row.id} row={row} />)}</Stack> : null}
          {showAll ? <Stack space="space.100">{rest.map((row) => <CheckRow key={row.id} row={row} />)}</Stack> : null}
          <Inline space="space.100" rowSpace="space.100" shouldWrap>
            {!report.fixCount && report.registerUrl ? <LinkButton href={report.registerUrl}>Open the AI Act register</LinkButton> : null}
            {again}
            {rest.length ? (
              <Button appearance="subtle" iconAfter={showAll ? 'chevron-up' : 'chevron-down'} onClick={() => setShowAll(!showAll)}>
                {showAll ? 'Hide the details' : report.fixCount ? 'Show the other checks' : 'Show all checks'}
              </Button>
            ) : null}
          </Inline>
        </Stack>
      </Marked>
    </Box>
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
