import React from 'react';
import { Link, SectionMessage, Stack, Strong, Text } from '@forge/react';
import { formatDate } from './model.js';

/** Short name of an Annex I act: "Regulation (EU) 2017/745 … on medical devices" -> "Regulation (EU) 2017/745 on medical devices". */
export function actName(title) {
  const text = String(title ?? '');
  const number = text.match(/^(?:Directive|Regulation)\s+(?:\((?:EU|EC)\)\s+)?(?:No\s+)?\d+(?:\/\d+)*(?:\/(?:EC|EU|EEC))?/)?.[0];
  const subject = text.match(/\bon (?:the )?(.+?)(?:,| and repealing| amending|$)/)?.[1];
  return number && subject ? `${number} on ${subject}` : text;
}

function Quote({ part }) {
  return (
    <Stack space="space.025">
      <Text>{part.summary ? <><Strong>{`${part.article}: `}</Strong>{part.summary} </> : null}
        <Link href={part.eurlex_url} openNewTab>{`${part.article} (EUR-Lex)`}</Link>
      </Text>
      <Text size="small" color="color.text.subtle">{part.quote}</Text>
    </Stack>
  );
}

/** Article 6(1) results: which Annex I product law applies and how its conformity route works. */
export function ProductRoute({ route }) {
  if (!route) return null;
  const act = route.act;
  const actLine = act ? `Annex I, Section ${act.section}, point ${act.point}: ${actName(act.title)}` : null;
  if (route.section === 'B') {
    return (
      <SectionMessage appearance="information" title="Product route: Annex I, Section B" testId="actpath-product-route">
        <Stack space="space.100">
          {actLine ? <Text><Strong>Product law: </Strong>{actLine}</Text> : null}
          {(route.candidates ?? []).length ? (
            <Text>{`Product laws that may apply: ${route.candidates.map((c) => `point ${c.point}, ${actName(c.title)}`).join('; ')}`}</Text>
          ) : null}
          <Text>{route.note}</Text>
          <Quote part={route.scope} />
        </Stack>
      </SectionMessage>
    );
  }
  const date = route.application_date?.date;
  return (
    <SectionMessage appearance="information" title="Product route: Annex I, Section A" testId="actpath-product-route">
      <Stack space="space.100">
        <Text><Strong>Product law: </Strong>{actLine ?? route.note}</Text>
        {date ? <Text><Strong>Applies from: </Strong>{`${formatDate(date) ?? date} (${route.application_date.article})`}</Text> : null}
        <Quote part={route.conformity} />
        <Quote part={route.documentation} />
      </Stack>
    </SectionMessage>
  );
}
