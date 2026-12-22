// Stand-in for @forge/react drawn with the real Atlaskit components, the ones UI Kit's own renderer uses in Jira and
// Confluence. Components that are not in node_modules are look-alikes (see README.md).
import React from 'react';
import { token } from '@atlaskit/tokens/token';
import AkButton from '@atlaskit/button/default/button';
import AkLoadingButton from '@atlaskit/button/loading-button';
import AkLinkButton from '@atlaskit/button/link';
import AkButtonGroup from '@atlaskit/button/button-group';
import AkLozenge from '@atlaskit/lozenge/lozenge';
import AkBadge from '@atlaskit/badge/badge';
import AkHeading from '@atlaskit/heading/heading';
import AkSpinner from '@atlaskit/spinner/spinner';
import AkTextfield from '@atlaskit/textfield/text-field';
import AkTextArea from '@atlaskit/textarea/text-area';
import AkSelect from '@atlaskit/select/select';
import AkToggle from '@atlaskit/toggle/toggle';
import AkTile from '@atlaskit/tile/tile';
import AkTooltip from '@atlaskit/tooltip/Tooltip';
import { Popup as AkPopup } from '@atlaskit/popup/popup';
import AkPagination from '@atlaskit/pagination/pagination';
import AkCalendar from '@atlaskit/calendar/calendar';
import AkAvatar from '@atlaskit/avatar/avatar';
import AkInlineEdit from '@atlaskit/inline-edit/inline-edit';
import AkDynamicTable from '@atlaskit/dynamic-table';
import AkSectionMessage from '@atlaskit/section-message/message';
import AkSectionMessageAction from '@atlaskit/section-message/message-action';
import AkTabs, { Tab as AkTab, TabList as AkTabList, TabPanel as AkTabPanel } from '@atlaskit/tabs';
import AkTag from '@atlaskit/tag/removable-tag';
import AkTagGroup from '@atlaskit/tag-group';
import AkProgressBar, { SuccessProgressBar, TransparentProgressBar } from '@atlaskit/progress-bar';
import { ProgressTracker as AkProgressTracker } from '@atlaskit/progress-tracker';
import { Radio as AkRadio, RadioGroup as AkRadioGroup } from '@atlaskit/radio';
import AkBreadcrumbs, { BreadcrumbsItem as AkBreadcrumbsItem } from '@atlaskit/breadcrumbs';
import AkModal, { ModalBody as AkModalBody, ModalFooter as AkModalFooter, ModalHeader as AkModalHeader, ModalTitle as AkModalTitle, ModalTransition as AkModalTransition } from '@atlaskit/modal-dialog';
import { Label as AkLabel, HelperMessage as AkHelperMessage, ErrorMessage as AkErrorMessage, ValidMessage as AkValidMessage, RequiredAsterisk as AkRequiredAsterisk } from '@atlaskit/form';
import { Bleed as AkBleed } from '@atlaskit/primitives/compiled/bleed';
import { Inline as AkInline } from '@atlaskit/primitives/compiled/inline';
import { Stack as AkStack } from '@atlaskit/primitives/stack';
import { Text as AkText } from '@atlaskit/primitives/compiled/text';
import { DATA_NOTICE } from '../../src/frontend/components/model.js';
import { opensHere } from '../ticket-store.js';
import icons from 'demo:icons';

/* ---- xcss ------------------------------------------------------------------------------------------------------- */
const TOKEN = /^(color|elevation|space|radius|border|font|opacity|motion|utility)\.[\w.[\]]+$/;
const tok = (value) => {
  if (value && typeof value === 'object' && 'light' in value) return `light-dark(${value.light}, ${value.dark})`;
  return typeof value === 'string' && TOKEN.test(value) ? token(value) : value;
};
const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const px = (name, value) => (typeof value === 'number' && !['opacity', 'flexGrow', 'zIndex', 'lineHeight'].includes(name) ? `${value}px` : value);
const classes = new Map();
const inBrowser = typeof document !== 'undefined';
let sheet;
let printed = '';
function addRules(text) {
  if (!inBrowser) { printed += text; return; }
  if (!sheet) { sheet = document.createElement('style'); sheet.id = 'uikit-xcss'; document.head.append(sheet); }
  sheet.append(text);
}
/** The rules of everything drawn in Node, for the page that is drawn there before it is served. */
export const printedRules = () => printed;
/** Turns an xcss object into a class, so that :hover, :focus-visible and media queries work as they do in the product. */
function classFor(styles) {
  const key = JSON.stringify(styles);
  if (classes.has(key)) return classes.get(key);
  // Two sets of names, because the page drawn in Node and the one drawn in the browser share a document for a moment.
  const name = `${inBrowser ? 'x' : 'p'}${classes.size.toString(36)}`;
  classes.set(key, name);
  const block = (object) => Object.entries(object).filter(([, v]) => v !== undefined && v !== null && typeof v !== 'object' || (v && typeof v === 'object' && 'light' in v))
    .map(([k, v]) => `${kebab(k)}:${px(k, tok(v))}`).join(';');
  const rules = [`.${name}{${block(styles)}}`];
  for (const [k, v] of Object.entries(styles)) {
    if (!v || typeof v !== 'object' || 'light' in v) continue;
    rules.push(k.startsWith('@') ? `${k}{.${name}{${block(v)}}}` : `.${name}${k}{${block(v)}}`);
  }
  addRules(`${rules.join('\n')}\n`);
  return name;
}
export const xcss = (styles) => styles;
const merge = (styles) => (Array.isArray(styles) ? Object.assign({}, ...styles.filter(Boolean)) : styles ?? {});
export const useTheme = () => ({ colorMode: 'light' });
const PADDING = ['padding', 'paddingBlock', 'paddingBlockStart', 'paddingBlockEnd', 'paddingInline', 'paddingInlineStart', 'paddingInlineEnd'];
const splitPadding = (props) => {
  const padding = {}; const rest = {};
  for (const [k, v] of Object.entries(props)) (PADDING.includes(k) ? padding : rest)[k] = v;
  return [padding, rest];
};

/* ---- layout ----------------------------------------------------------------------------------------------------- */
export function Box({ xcss: styles, children, testId, backgroundColor, role, ...props }) {
  const [padding] = splitPadding(props);
  return <div role={role} data-testid={testId} className={`uikit-box ${classFor({ ...(backgroundColor ? { backgroundColor } : {}), ...padding, ...merge(styles) })}`}>{children}</div>;
}
export function Pressable({ xcss: styles, children, testId, backgroundColor, onClick, isDisabled, ...props }) {
  const [padding, rest] = splitPadding(props);
  return (
    <button type="button" {...rest} data-testid={testId} disabled={isDisabled} onClick={onClick}
      className={`uikit-pressable ${classFor({ ...(backgroundColor ? { backgroundColor } : {}), ...padding, ...merge(styles) })}`}>{children}</button>
  );
}
export const Stack = ({ children, alignBlock, alignInline, grow, space, spread, testId }) => <AkStack {...{ alignBlock, alignInline, grow, space, spread, testId }}>{children}</AkStack>;
export const Inline = ({ children, alignBlock, alignInline, grow, space, rowSpace, shouldWrap, separator, spread, testId }) => <AkInline {...{ alignBlock, alignInline, grow, space, rowSpace, shouldWrap, separator, spread, testId }}>{children}</AkInline>;
export const Bleed = ({ children, ...props }) => <AkBleed {...props}>{children}</AkBleed>;

/* ---- text ------------------------------------------------------------------------------------------------------- */
/** The one sentence of the panel that is about Atlassian's site, said for this page. */
const PAGE_NOTICE = 'What leaves this page: the text being checked and your answers, sent to the ActPath API in the EU (Frankfurt) each time ActPath checks. E-mail addresses and links are replaced first. The text is not stored there, and the API calls no AI model.';
export const Text = ({ children, as, align, color, maxLines, size, weight, testId }) => (as === 'strike'
  ? <s>{children}</s>
  : <AkText {...{ as, align, color, maxLines, size, weight, testId }}>{children === DATA_NOTICE ? PAGE_NOTICE : children}</AkText>);
export const Heading = ({ children, as, size = 'medium', color, id, testId }) => <AkHeading {...{ as, size, color, id, testId }}>{children}</AkHeading>;
export const Strong = ({ children }) => <strong className="uikit-strong">{children}</strong>;
export const Em = ({ children }) => <em>{children}</em>;
export const Strike = ({ children }) => <s>{children}</s>;
export const Code = ({ children, testId }) => <code className="uikit-code" data-testid={testId}>{children}</code>;
export const CodeBlock = ({ text, language, shouldShowLineNumbers = true, showLineNumbers = shouldShowLineNumbers, testId }) => {
  const lines = String(text ?? '').replace(/\n$/, '').split('\n');
  return (
    <div className="uikit-codeblock" data-testid={testId} data-language={language}>
      {lines.map((line, i) => <div key={i} className="uikit-codeline">{showLineNumbers ? <span aria-hidden="true" className="uikit-lineno">{i + 1}</span> : null}<span>{line || ' '}</span></div>)}
    </div>
  );
};
/** A path such as /browse/HR-78 leads to a Jira site. This page has none, but it can open its own work items. */
export function Link({ href = '', children, openNewTab, testId }) {
  const address = href.startsWith('/') ? opensHere(href) : href;
  if (!address) return <span data-testid={testId}>{children}</span>;
  return <a href={address} data-testid={testId} target={openNewTab ? '_blank' : undefined} rel={openNewTab ? 'noopener noreferrer' : undefined}>{children}</a>;
}
export const List = ({ type = 'unordered', children, testId }) => React.createElement(type === 'ordered' ? 'ol' : 'ul', { className: 'uikit-list', 'data-testid': testId }, children);
export const ListItem = ({ children }) => <li>{children}</li>;

/* ---- icons ------------------------------------------------------------------------------------------------------ */
export function Icon({ glyph, label = '', color, primaryColor, size, testId }) {
  const Glyph = icons[glyph];
  if (!Glyph) { console.error(`The page has no icon "${glyph}"`); return null; }
  const chosen = color ?? primaryColor;
  return <Glyph label={label} color={chosen ? tok(chosen) : undefined} size={size === 'small' ? 'small' : undefined} testId={testId} />;
}
const iconProp = (glyph) => {
  if (!glyph) return undefined;
  if (typeof glyph !== 'string') return glyph;
  if (!icons[glyph]) console.error(`The page has no icon "${glyph}"`);
  return icons[glyph];
};

/* ---- buttons ---------------------------------------------------------------------------------------------------- */
const spacingOf = (spacing) => (spacing === 'none' ? 'compact' : spacing);
export const Button = ({ children, iconBefore, iconAfter, spacing, appearance, type, isDisabled, isSelected, autoFocus, shouldFitContainer, onClick, onBlur, onFocus, testId }) => (
  <AkButton {...{ appearance, type, isDisabled, isSelected, autoFocus, shouldFitContainer, onClick, onBlur, onFocus, testId }} spacing={spacingOf(spacing)} iconBefore={iconProp(iconBefore)} iconAfter={iconProp(iconAfter)}>{children}</AkButton>
);
export const LoadingButton = ({ children, isLoading, spacing, appearance, type, isDisabled, isSelected, autoFocus, shouldFitContainer, onClick, onBlur, onFocus, testId }) => (
  <AkLoadingButton {...{ appearance, type, isDisabled, isSelected, autoFocus, shouldFitContainer, onClick, onBlur, onFocus, testId, isLoading }} spacing={spacing}>{children}</AkLoadingButton>
);
export const LinkButton = ({ children, href = '', target, spacing, appearance, isDisabled, isSelected, autoFocus, shouldFitContainer, onClick, onBlur, onFocus, testId }) => (
  <AkLinkButton {...{ href, target, isDisabled, isSelected, autoFocus, shouldFitContainer, onClick, onBlur, onFocus, testId }} appearance={['link', 'subtle-link'].includes(appearance) ? 'subtle' : appearance} spacing={spacingOf(spacing)}>{children}</AkLinkButton>
);
export const ButtonGroup = ({ children, label, titleId, testId }) => <AkButtonGroup {...{ label, titleId, testId }}>{children}</AkButtonGroup>;

/* ---- status ----------------------------------------------------------------------------------------------------- */
export const Lozenge = ({ children, appearance, isBold, maxWidth, testId }) => <AkLozenge {...{ appearance, isBold, maxWidth, testId }}>{children}</AkLozenge>;
export const Badge = ({ children, appearance, max, testId }) => <AkBadge {...{ appearance, max, testId }}>{children}</AkBadge>;
export const Tag = ({ text, appearance, color, elemBefore, href, testId, isRemovable = false, removeButtonLabel, onAfterRemoveAction, onBeforeRemoveAction }) => (
  <AkTag {...{ text, appearance, color, elemBefore, href, testId, isRemovable, removeButtonLabel, onAfterRemoveAction, onBeforeRemoveAction }} />
);
export const TagGroup = ({ children, alignment }) => <AkTagGroup alignment={alignment}>{children}</AkTagGroup>;
export const Spinner = ({ appearance, delay, label, size, testId }) => <AkSpinner {...{ appearance, delay, label, size, testId }} />;
export const SectionMessage = ({ children, appearance, title, actions, testId }) => <AkSectionMessage {...{ appearance, title, actions, testId }}>{children}</AkSectionMessage>;
export const SectionMessageAction = ({ children, onClick, href, testId }) => <AkSectionMessageAction {...{ onClick, href, testId }}>{children}</AkSectionMessageAction>;
export const EmptyState = ({ header, headingLevel = 4, description, primaryAction, secondaryAction, tertiaryAction, isLoading, width = 'wide', buttonGroupLabel = 'Button group', testId }) => (
  <div className={`uikit-empty uikit-empty-${width}`} data-testid={testId}>
    <div className="uikit-empty-header"><AkHeading as={`h${headingLevel}`} size="medium">{header}</AkHeading></div>
    {description ? <div className="uikit-empty-description">{description}</div> : null}
    {primaryAction || secondaryAction || isLoading ? (
      <div className="uikit-empty-actions">
        <AkButtonGroup label={buttonGroupLabel}>{primaryAction}{secondaryAction}</AkButtonGroup>
        <div className="uikit-empty-spinner">{isLoading ? <AkSpinner /> : null}</div>
      </div>
    ) : null}
    {tertiaryAction}
  </div>
);
export const ProgressBar = ({ appearance, ariaLabel, isIndeterminate, testId, value }) => {
  const Bar = { success: SuccessProgressBar, inverse: TransparentProgressBar }[appearance] ?? AkProgressBar;
  return <Bar {...{ ariaLabel, isIndeterminate, testId, value }} />;
};
export const ProgressTracker = ({ items, label, testId, animated, spacing }) => <AkProgressTracker {...{ items, label, testId, animated, spacing }} />;
export const Tile = ({ backgroundColor, label = '', size, children, hasBorder, isInset, testId }) => <AkTile {...{ backgroundColor, label, size, hasBorder, isInset, testId }}>{children}</AkTile>;
export const Image = ({ src, alt = '', width, height, size, testId }) => <img src={src} alt={alt} data-testid={testId} width={width} height={height} style={size ? { maxWidth: '100%', width: { xsmall: 80, small: 160, medium: 320, large: 640, xlarge: 1280 }[size] } : { maxWidth: '100%' }} />;
export const AtlassianIcon = Tile;
export const AtlassianTile = Tile;

/* ---- data ------------------------------------------------------------------------------------------------------- */
export const DynamicTable = ({ caption, head, rows, rowsPerPage, ...props }) => <AkDynamicTable {...props} caption={caption} head={head} rows={rows} rowsPerPage={rowsPerPage} />;
export const Pagination = (props) => <AkPagination {...props} />;
export const Tabs = ({ id = 'tabs', children, defaultSelected, selected, onChange, shouldUnmountTabPanelOnChange, testId }) => <AkTabs {...{ id, defaultSelected, selected, onChange, shouldUnmountTabPanelOnChange, testId }}>{children}</AkTabs>;
export const TabList = ({ children }) => <AkTabList>{children}</AkTabList>;
export const Tab = ({ children, testId }) => <AkTab testId={testId}>{children}</AkTab>;
export const TabPanel = ({ children, testId }) => <AkTabPanel testId={testId}>{children}</AkTabPanel>;
export const Breadcrumbs = ({ children, ...props }) => <AkBreadcrumbs {...props}>{children}</AkBreadcrumbs>;
export const BreadcrumbsItem = (props) => <AkBreadcrumbsItem {...props} />;
export const User = ({ accountId, hideDisplayName }) => (
  <span className="uikit-user"><AkAvatar size="small" name={accountId ? 'User' : 'Unknown user'} />{hideDisplayName ? null : <span>{accountId ? 'User' : 'Unknown user'}</span>}</span>
);
export const UserGroup = ({ children }) => <span className="uikit-usergroup">{children}</span>;

/* ---- forms ------------------------------------------------------------------------------------------------------ */
const event = (e) => e;
export const Label = ({ children, labelFor, id, testId }) => <AkLabel htmlFor={labelFor} id={id} testId={testId}>{children}</AkLabel>;
export const HelperMessage = ({ children, testId }) => <AkHelperMessage testId={testId}>{children}</AkHelperMessage>;
export const ErrorMessage = ({ children, testId }) => <AkErrorMessage testId={testId}>{children}</AkErrorMessage>;
export const ValidMessage = ({ children, testId }) => <AkValidMessage testId={testId}>{children}</AkValidMessage>;
export const RequiredAsterisk = () => <AkRequiredAsterisk />;
export const Form = ({ children, onSubmit }) => <form onSubmit={(e) => { e.preventDefault(); onSubmit?.({}); }}>{children}</form>;
export const FormHeader = ({ title, children }) => <div>{title ? <AkHeading as="h2" size="large">{title}</AkHeading> : null}{children}</div>;
export const FormSection = ({ children }) => <div style={{ marginTop: 24 }}>{children}</div>;
export const FormFooter = ({ children, align }) => <footer style={{ display: 'flex', marginTop: 24, justifyContent: align === 'start' ? 'flex-start' : 'flex-end' }}>{children}</footer>;
export const Textfield = ({ onChange, onBlur, onFocus, testId, ...props }) => <AkTextfield {...props} testId={testId} onChange={onChange && ((e) => onChange(event(e)))} onBlur={onBlur} onFocus={onFocus} />;
export const TextArea = ({ onChange, onBlur, onFocus, testId, ...props }) => <AkTextArea {...props} testId={testId} onChange={onChange && ((e) => onChange(event(e)))} onBlur={onBlur} onFocus={onFocus} />;
export const Select = ({ testId, ...props }) => <AkSelect {...props} testId={testId} />;
/** The browser's own date field: a tenth of the weight of Atlaskit's, and better on a phone. */
export const DatePicker = ({ onChange, testId, ...props }) => <AkTextfield {...props} type="date" testId={testId} onChange={onChange && ((e) => onChange(e.target.value))} />;
export const Calendar = (props) => <AkCalendar {...props} />;
export const Toggle = (props) => <AkToggle {...props} />;
export const Radio = (props) => <AkRadio {...props} />;
export const RadioGroup = (props) => <AkRadioGroup {...props} />;
export const Checkbox = ({ id, label, isChecked, defaultChecked, isDisabled, isInvalid, isIndeterminate, isRequired, onChange, onBlur, onFocus, value, name, testId, 'aria-labelledby': labelledBy }) => (
  <label className="uikit-checkbox" data-disabled={isDisabled || undefined} data-invalid={isInvalid || undefined}>
    <input id={id} type="checkbox" name={name} value={value} disabled={isDisabled} data-testid={testId} aria-labelledby={labelledBy} aria-invalid={isInvalid || undefined} required={isRequired}
      ref={(node) => { if (node) node.indeterminate = Boolean(isIndeterminate); }} onBlur={onBlur} onFocus={onFocus}
      {...(isChecked === undefined ? { defaultChecked, onChange } : { checked: Boolean(isChecked), onChange: onChange ?? (() => {}) })} />
    <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24"><rect x="5.5" y="5.5" width="13" height="13" rx="2" />{isIndeterminate ? <path d="M8.5 12h7" /> : <path d="M8.5 12.2 11 14.7l4.5-5" />}</svg>
    {label ? <span>{label}{isRequired ? <AkRequiredAsterisk /> : null}</span> : null}
  </label>
);
export function CheckboxGroup({ name, options = [], value, defaultValue = [], onChange, isDisabled }) {
  const [own, setOwn] = React.useState(defaultValue);
  const picked = value ?? own;
  const flip = (item) => { const next = picked.includes(item) ? picked.filter((v) => v !== item) : [...picked, item]; setOwn(next); onChange?.(next); };
  return <div>{options.map((item) => <Checkbox key={item.value} name={name} label={item.label} value={item.value} isDisabled={isDisabled || item.isDisabled} isChecked={picked.includes(item.value)} onChange={() => flip(item.value)} />)}</div>;
}
export const Range = ({ onChange, isDisabled, testId, min = 0, max = 100, ...props }) => {
  const share = ((Number(props.value ?? props.defaultValue ?? (min + max) / 2) - min) / (max - min)) * 100;
  return <input {...props} min={min} max={max} type="range" className="uikit-range" style={{ '--uikit-share': `${share}%` }} disabled={isDisabled} data-testid={testId} onChange={(e) => onChange?.(Number(e.target.value))} />;
};
export const InlineEdit = ({ ...props }) => <AkInlineEdit {...props} />;
export const UserPicker = ({ label, placeholder = 'Enter people or teams...', name, isRequired }) => <div><AkLabel htmlFor={`${name}-picker`}>{label}{isRequired ? <AkRequiredAsterisk /> : null}</AkLabel><AkSelect inputId={`${name}-picker`} placeholder={placeholder} options={[]} /></div>;

/* ---- overlays --------------------------------------------------------------------------------------------------- */
export const Tooltip = ({ children, content, position, mousePosition, truncate, testId, delay }) => (
  <AkTooltip {...{ content, position, mousePosition, truncate, testId, delay }}>{(props) => <span {...props} style={{ display: 'inline-flex' }}>{children}</span>}</AkTooltip>
);
export const Popup = ({ trigger, content, isOpen, onClose, placement, testId, ...props }) => (
  <AkPopup {...props} isOpen={isOpen} onClose={onClose} placement={placement} testId={testId} content={() => content()}
    trigger={({ ref, ...aria }) => <span ref={ref} {...aria} style={{ display: 'inline-block' }}>{trigger()}</span>} />
);
export const ModalTransition = ({ children }) => <AkModalTransition>{children}</AkModalTransition>;
export const Modal = ({ children, ...props }) => <AkModal {...props}>{children}</AkModal>;
export const ModalHeader = ({ children, hasCloseButton }) => <AkModalHeader hasCloseButton={hasCloseButton}>{children}</AkModalHeader>;
export const ModalTitle = ({ children, appearance }) => <AkModalTitle appearance={appearance}>{children}</AkModalTitle>;
export const ModalBody = ({ children }) => <AkModalBody>{children}</AkModalBody>;
export const ModalFooter = ({ children }) => <AkModalFooter>{children}</AkModalFooter>;

/* ---- charts ----------------------------------------------------------------------------------------------------- */
export { BarChart, DonutChart, HorizontalBarChart, HorizontalStackBarChart, LineChart, PieChart, StackBarChart } from './charts.jsx';

export default { render: () => {}, addConfig: () => {} };
