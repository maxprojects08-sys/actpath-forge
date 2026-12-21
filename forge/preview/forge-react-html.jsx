// Preview double for @forge/react: maps UI Kit components to plain HTML styled like the Atlassian Design System,
// so the real panel components can be rendered to a static page for design review and screenshots.
// It is an approximation of UI Kit, not the real renderer.
import React from 'react';
// The colours are the ones Jira and Confluence use today: the package comes with @forge/react's own prop types.
import lightTheme from '../node_modules/@atlaskit/tokens/dist/esm/artifacts/themes/atlassian-light-brand-refresh.js';

const COLORS = Object.fromEntries([...lightTheme.matchAll(/--ds-([a-z0-9-]+): ([^;]+);/g)].map(([, name, value]) => [name, value]));
const SPACE = {
  'space.0': 0, 'space.025': 2, 'space.050': 4, 'space.075': 6, 'space.100': 8, 'space.150': 12, 'space.200': 16, 'space.250': 20,
  'space.300': 24, 'space.400': 32, 'space.500': 40, 'space.600': 48, 'space.800': 64, 'space.1000': 80,
};
const TOKENS = {
  'radius.xsmall': 2, 'radius.small': 4, 'radius.medium': 6, 'radius.large': 8, 'radius.xlarge': 12, 'radius.xxlarge': 16, 'radius.full': 9999, 'radius.tile': '25%',
  'border.width': 1, 'border.width.selected': 2, 'border.width.focused': 2,
};
const tok = (v) => {
  if (v in TOKENS) return TOKENS[v];
  if (v in SPACE) return SPACE[v];
  // color.background.warning -> --ds-background-warning; elevation.surface.raised -> --ds-surface-raised.
  return COLORS[String(v).replace(/^(color|elevation)\./, '').replaceAll('.', '-')] ?? v;
};
const css = (o) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, v && typeof v === 'object' ? css(v) : tok(v)]));

export const xcss = (o) => o;
export const useTheme = () => ({ colorMode: 'light' });
const FLEX = { start: 'flex-start', center: 'center', end: 'flex-end', baseline: 'baseline', stretch: 'stretch' };
const grow = (value) => (value === 'fill' ? { flexGrow: 1 } : {});
export const Box = ({ xcss: x, children, testId, role, backgroundColor, ...rest }) => {
  const padding = Object.fromEntries(Object.entries(rest).filter(([k]) => k.startsWith('padding')));
  return <div role={role} data-testid={testId} style={css({ ...(backgroundColor ? { backgroundColor } : {}), ...padding, ...x })}>{children}</div>;
};
export const Pressable = ({ xcss: x, children, testId, onClick, isDisabled, backgroundColor, ...rest }) => {
  const padding = Object.fromEntries(Object.entries(rest).filter(([k]) => k.startsWith('padding')));
  return (
    <button type="button" data-testid={testId} disabled={isDisabled} onClick={onClick} aria-label={rest['aria-label']} aria-pressed={rest['aria-pressed']}
      style={{ font: 'inherit', textAlign: 'start', border: 0, background: 'transparent', cursor: 'pointer', ...css({ ...(backgroundColor ? { backgroundColor } : {}), ...padding, ...x }) }}>
      {children}
    </button>
  );
};
export const Bleed = ({ all, inline, block, children, testId }) => <div data-testid={testId} style={{ marginInline: -(SPACE[inline ?? all] ?? 0), marginBlock: -(SPACE[block ?? all] ?? 0) }}>{children}</div>;
export const Stack = ({ space, children, alignInline, alignBlock, spread, grow: g, testId }) => <div data-testid={testId} style={{ display: 'flex', flexDirection: 'column', gap: SPACE[space] ?? 0, alignItems: FLEX[alignInline], justifyContent: spread ?? FLEX[alignBlock], minWidth: 0, ...grow(g) }}>{children}</div>;
export const Inline = ({ space, rowSpace, children, shouldWrap, alignBlock = 'start', alignInline, spread, separator, grow: g, testId }) => {
  const items = separator ? React.Children.toArray(children).filter(Boolean).flatMap((child, i) => (i ? [<span key={`s${i}`} style={{ color: tok('color.text.subtle') }}>{separator}</span>, child] : [child])) : children;
  return <div data-testid={testId} style={{ display: 'flex', columnGap: SPACE[space] ?? 0, rowGap: SPACE[rowSpace ?? space] ?? 0, flexWrap: shouldWrap ? 'wrap' : 'nowrap', alignItems: FLEX[alignBlock], justifyContent: spread ?? FLEX[alignInline], minWidth: 0, ...grow(g) }}>{items}</div>;
};
const TEXT = { small: [12, '16px'], medium: [14, '20px'], large: [16, '24px'] };
const WEIGHT = { regular: 400, medium: 500, semibold: 600, bold: 653 };
// Text inside Text is a span in UI Kit too; a paragraph cannot hold another one.
const InText = React.createContext(false);
export const Text = ({ children, color, size, weight, align, as, maxLines, testId }) => {
  const nested = React.useContext(InText);
  const Tag = as && as !== 'strike' ? as : nested ? 'span' : 'p';
  const font = nested && !size ? {} : { fontSize: (TEXT[size] ?? TEXT.medium)[0], lineHeight: (TEXT[size] ?? TEXT.medium)[1] };
  const clamp = maxLines ? { display: '-webkit-box', WebkitLineClamp: maxLines, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : {};
  return (
    <InText.Provider value>
      <Tag data-testid={testId} style={{ margin: 0, ...(weight || !nested ? { fontWeight: WEIGHT[weight] ?? 400 } : {}), ...(color || !nested ? { color: color ? tok(color) : 'inherit' } : {}), textAlign: align, ...font, ...clamp }}>{children}</Tag>
    </InText.Provider>
  );
};
export const Strong = ({ children }) => <strong style={{ fontWeight: 653 }}>{children}</strong>;
export const Em = ({ children }) => <em>{children}</em>;
export const Code = ({ children }) => <code style={{ background: '#0515240F', padding: '0 4px', borderRadius: 3, fontSize: 12 }}>{children}</code>;
const HSIZE = { xxlarge: 32, xlarge: 28, large: 24, medium: 20, small: 16, xsmall: 14, xxsmall: 12 };
export const Heading = ({ as = 'h2', size = 'medium', color, id, testId, children }) => React.createElement(as, { id, 'data-testid': testId, style: { margin: 0, fontSize: HSIZE[size], fontWeight: 653, lineHeight: 1.25, color: color ? tok(color) : 'inherit' } }, children);
export const Link = ({ href, children, openNewTab }) => {
  const inText = React.useContext(InText);
  return <a href={href} target={openNewTab ? '_blank' : undefined} rel={openNewTab ? 'noopener noreferrer' : undefined} style={{ color: '#1868DB', textDecoration: 'underline', ...(inText ? {} : { fontSize: 14, lineHeight: '20px' }) }}>{children}</a>;
};
export const List = ({ children }) => <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>{children}</ul>;
export const ListItem = ({ children }) => <li>{children}</li>;
const LOZ = {
  removed: ['#FFECEB', '#AE2E24', '#C9372C'], moved: ['#FFF5DB', '#7F5F01', '#E2B203'], inprogress: ['#E9F2FE', '#1558BC', '#1868DB'],
  new: ['#F8EEFE', '#803FA5', '#964AC0'], success: ['#EFFFD6', '#4C6B1F', '#4C6B1F'], default: ['#0515240F', '#505258', '#7D818A'],
};
export const Lozenge = ({ appearance = 'default', isBold, children }) => {
  const [bg, fg, bold] = LOZ[appearance] ?? LOZ.default;
  return <span style={{ display: 'inline-block', alignSelf: 'flex-start', padding: '0 4px', borderRadius: 3, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', lineHeight: '16px', background: isBold ? bold : bg, color: isBold ? (appearance === 'moved' ? '#292A2E' : '#fff') : fg }}>{children}</span>;
};
const previewChartColors = {
  '--ds-chart-danger': '#C9372C',
  '--ds-chart-danger-bold': '#AE2E24',
  '--ds-chart-warning': '#CF9F02',
  '--ds-chart-information': '#1868DB',
  '--ds-chart-discovery': '#6E5DC6',
  '--ds-chart-success-bold': '#216E4E',
  '--ds-chart-success': '#22A06B',
  '--ds-chart-neutral': '#626F86',
  '--ds-chart-gray-bold': '#44546F',
};

export const DonutChart = ({ data, colorPalette }) => {
  const total = data.reduce((sum, row) => sum + row.count, 0);
  let angle = 0;
  const segments = data.map((row, i) => {
    const start = angle;
    angle += row.count * 360 / total;
    const color = colorPalette[i]?.value?.match(/^var\((--[^)]+)\)$/)?.[1];
    return `${previewChartColors[color] ?? '#5E6C84'} ${start}deg ${angle}deg`;
  });
  return <div aria-hidden="true" style={{
    width: 145, height: 145, borderRadius: '50%', background: `conic-gradient(${segments.join(',')})`,
    mask: 'radial-gradient(transparent 46%, black 47%)',
  }} />;
};

// Just enough of an icon to show that one is there and how wide it is; the real glyphs come from Jira and Confluence.
export const Icon = ({ glyph, label, color, size }) => {
  const side = size === 'small' ? 12 : 16;
  return <span role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'} data-glyph={glyph}
    style={{ display: 'inline-block', flexShrink: 0, width: side, height: side, borderRadius: 4, border: `1.5px solid ${tok(color) ?? tok('color.icon')}`, boxSizing: 'border-box' }} />;
};
const BUTTON = {
  primary: ['#1868DB', '#fff'], subtle: ['transparent', '#505258'], default: ['#0515240F', '#292A2E'], warning: ['#FBC828', '#292A2E'],
  danger: ['#C9372C', '#fff'], discovery: ['#964AC0', '#fff'],
};
export const Button = ({ appearance = 'default', children, spacing, isSelected, isDisabled, onClick, iconBefore, iconAfter, shouldFitContainer, testId }) => {
  const s = isDisabled ? ['#17171708', '#080F214A'] : isSelected ? ['#E9F2FE', '#1558BC'] : BUTTON[appearance] ?? BUTTON.default;
  return (
    <button type="button" data-testid={testId} disabled={isDisabled} onClick={onClick} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, width: shouldFitContainer ? '100%' : undefined, background: s[0], color: s[1], border: 0, borderRadius: 3, padding: spacing === 'compact' ? '2px 6px' : '6px 12px', fontSize: 14, fontWeight: 500, cursor: 'pointer' }}>
      {iconBefore ? <Icon glyph={iconBefore} label="" color={s[1]} /> : null}{children}{iconAfter ? <Icon glyph={iconAfter} label="" color={s[1]} /> : null}
    </button>
  );
};
export const LoadingButton = ({ isLoading, isDisabled, children, ...props }) => <Button {...props} isDisabled={isDisabled || isLoading}>{isLoading ? <Spinner /> : null}{children}</Button>;
export const ButtonGroup = ({ children, label, titleId, testId }) => <div role="group" data-testid={testId} aria-label={label} aria-labelledby={titleId} style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4 }}>{children}</div>;
export const Badge = ({ appearance = 'default', children, max = 99, testId }) => {
  const [bg, fg] = {
    added: ['#DCFFF1', '#216E4E'], success: ['#DCFFF1', '#216E4E'], removed: ['#FFECEB', '#AE2E24'], danger: ['#FFECEB', '#AE2E24'], important: ['#C9372C', '#fff'],
    dangerBold: ['#C9372C', '#fff'], primary: ['#1868DB', '#fff'], information: ['#E9F2FE', '#1558BC'], warning: ['#FFF5DB', '#7F5F01'], discovery: ['#F8EEFE', '#803FA5'],
  }[appearance] ?? ['#0515240F', '#292A2E'];
  const shown = max !== false && Number(children) > max ? `${max}+` : children;
  return <span data-testid={testId} style={{ display: 'inline-block', minWidth: 12, textAlign: 'center', padding: '0 6px', borderRadius: 8, fontSize: 12, lineHeight: '16px', background: bg, color: fg }}>{shown}</span>;
};
export const Tag = ({ text, href }) => <span style={{ display: 'inline-block', background: '#0515240F', borderRadius: 3, padding: '2px 6px', fontSize: 12, color: '#292A2E' }}>{href ? <a href={href} style={{ color: '#1868DB' }}>{text}</a> : text}</span>;
export const TagGroup = ({ children }) => <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{children}</div>;
export const Spinner = () => <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: '50%', border: '2px solid #1868DB', borderRightColor: 'transparent', display: 'inline-block' }} />;
const SM = { error: ['#FFECEB', '#C9372C'], information: ['#E9F2FE', '#1868DB'], warning: ['#FFF5DB', '#E06C00'], success: ['#EFFFD6', '#4C6B1F'] };
export const SectionMessage = ({ appearance = 'information', title, children, actions }) => (
  <div style={{ background: SM[appearance][0], borderRadius: 6, padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
    <strong style={{ fontSize: 14 }}>{title}</strong>{children}
    {actions ? <div style={{ display: 'flex', gap: 12 }}>{actions}</div> : null}
  </div>
);
export const SectionMessageAction = ({ children }) => <a href="#" style={{ color: '#1868DB', fontSize: 14 }}>{children}</a>;
export const EmptyState = ({ header, description, primaryAction }) => (
  <div style={{ textAlign: 'center', padding: 24, display: 'flex', flexDirection: 'column', gap: 12, alignItems: 'center' }}>
    <h4 style={{ margin: 0, fontSize: 16 }}>{header}</h4><p style={{ margin: 0, color: '#505258', fontSize: 14, maxWidth: 360 }}>{description}</p>{primaryAction}
  </div>
);
export const DynamicTable = ({ caption, head, rows }) => (
  <table style={{ width: '100%', alignSelf: 'stretch', borderCollapse: 'collapse', fontSize: 14 }}>
    <caption style={{ position: 'absolute', left: -9999 }}>{caption}</caption>
    <thead><tr>{head.cells.map((c) => <th key={c.key} style={{ textAlign: 'left', color: '#505258', fontSize: 12, fontWeight: 653, padding: '4px 8px', borderBottom: '2px solid #0B120E24' }}>{c.content}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr key={r.key}>{r.cells.map((c) => <td key={c.key} style={{ padding: '8px', borderBottom: '1px solid #0B120E24', verticalAlign: 'middle' }}>{c.content}</td>)}</tr>)}</tbody>
  </table>
);
export default { render: () => {} };
export const Label = ({ children, labelFor }) => <label htmlFor={labelFor} style={{ fontSize: 12, fontWeight: 653, color: '#505258' }}>{children}</label>;
const typed = (value, onChange) => (onChange ? { value: value ?? '', onChange } : { defaultValue: value });
export const Textfield = ({ id, placeholder, value, onChange, testId, 'aria-label': label }) => <input id={id} data-testid={testId} aria-label={label} placeholder={placeholder} {...typed(value, onChange)} style={{ width: 320, maxWidth: '100%', boxSizing: 'border-box', padding: '6px 8px', border: '1px solid #8C8F97', borderRadius: 3, fontSize: 14 }} />;
export const Select = ({ inputId, value, options, onChange, isDisabled }) => (
  <select id={inputId} value={value?.value} disabled={isDisabled} onChange={(event) => onChange?.(options?.find((o) => o.value === event.target.value))} style={{ width: 320, padding: '6px 8px', border: '1px solid #8C8F97', borderRadius: 3, fontSize: 14 }}>
    {(options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
  </select>
);
export const User = ({ accountId }) => <span style={{ fontWeight: 653 }}>{accountId ? 'User' : 'Unknown user'}</span>;
export const Toggle = ({ id, isChecked, isDisabled, label, onChange }) => <input id={id} type="checkbox" checked={isChecked} disabled={isDisabled} aria-label={label} onChange={onChange} />;

export const DatePicker = ({ id, name, value, maxDate, isDisabled, onChange }) =>
  <input id={id} name={name} type="date" value={value} max={maxDate} disabled={isDisabled} onChange={(event) => onChange?.(event.target.value)} />;

// Native UI Kit LinkButton has a button-sized target, while still navigating as an anchor.
export const LinkButton = ({ href, target, children }) => (
  <a href={href} target={target} rel={target === '_blank' ? 'noopener noreferrer' : undefined}
    style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box',
      minHeight: 32, minWidth: 32, padding: '6px 12px', borderRadius: 3, background: '#0515240F',
      color: '#292A2E', fontSize: 14, fontWeight: 500, textDecoration: 'none' }}>
    {children}
  </a>
);

export const Popup = ({ trigger, content, isOpen }) => <div style={{ position: 'relative' }}>{trigger()}{isOpen ? <div style={{ position: 'absolute', top: '100%', background: 'white', boxShadow: '0 2px 6px #0003', zIndex: 2 }}>{content()}</div> : null}</div>;

// Native UI Kit modal/textarea approximation for offline evidence export preview.
export const ModalTransition = ({ children }) => children;
export const Modal = ({ children }) => <div role="dialog" aria-modal="true" style={{ background: '#fff', border: '1px solid #8C8F97', borderRadius: 6, padding: 16, maxWidth: 800, display: 'flex', flexDirection: 'column', gap: 12 }}>{children}</div>;
export const ModalHeader = ({ children }) => <header>{children}</header>;
export const ModalTitle = ({ children }) => <h2>{children}</h2>;
export const ModalBody = ({ children }) => <div>{children}</div>;
export const ModalFooter = ({ children }) => <footer>{children}</footer>;
export const TextArea = ({ id, value, isReadOnly, minimumRows }) => <textarea id={id} value={value} readOnly={isReadOnly} rows={minimumRows} style={{ width: '100%', fontFamily: 'monospace' }} />;

// Tabs mount a panel the first time it is opened and keep it afterwards, as Atlaskit does.
const TabsContext = React.createContext(null);
export const Tabs = ({ id = 'tabs', children, defaultSelected = 0, selected, onChange, shouldUnmountTabPanelOnChange, testId }) => {
  const [own, setOwn] = React.useState(defaultSelected);
  const current = selected ?? own;
  const visited = React.useRef(new Set());
  if (shouldUnmountTabPanelOnChange) visited.current = new Set();
  visited.current.add(current);
  const [list, ...panels] = React.Children.toArray(children).filter(Boolean);
  const choose = (index) => { setOwn(index); onChange?.(index); };
  return (
    <div data-testid={testId}>
      <TabsContext.Provider value={{ id, current, choose, count: panels.length }}>{list}</TabsContext.Provider>
      {panels.map((panel, index) => (visited.current.has(index) ? (
        <div key={index} role="tabpanel" id={`${id}-${index}-tab`} aria-labelledby={`${id}-${index}`} hidden={index !== current} style={{ padding: '8px 0' }}>{panel}</div>
      ) : null))}
    </div>
  );
};
export const TabList = ({ children }) => {
  const { id, current, choose, count } = React.useContext(TabsContext);
  const move = (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = (current + step + count) % count;
    choose(next);
    document.getElementById(`${id}-${next}`)?.focus();
  };
  return (
    <div role="tablist" onKeyDown={move} style={{ display: 'flex', borderBottom: '2px solid #0B120E24' }}>
      {React.Children.toArray(children).filter(Boolean).map((tab, index) => (
        <div key={index} role="tab" id={`${id}-${index}`} aria-controls={`${id}-${index}-tab`} aria-selected={index === current} tabIndex={index === current ? 0 : -1} onClick={() => choose(index)}
          style={{ padding: '4px 8px', marginBottom: -2, cursor: 'pointer', fontSize: 14, fontWeight: 500, color: index === current ? '#1868DB' : '#505258', borderBottom: `2px solid ${index === current ? '#1868DB' : 'transparent'}` }}>{tab}</div>
      ))}
    </div>
  );
};
export const Tab = ({ children }) => <>{children}</>;
export const TabPanel = ({ children }) => <>{children}</>;

const BAR = { default: '#1868DB', success: '#4C6B1F', inverse: '#fff' };
export const ProgressBar = ({ value = 0, appearance = 'default', ariaLabel, isIndeterminate, testId }) => (
  <div role="progressbar" data-testid={testId} aria-label={ariaLabel} aria-valuemin={0} aria-valuemax={1} aria-valuenow={isIndeterminate ? undefined : value} style={{ height: 6, borderRadius: 3, background: '#0515240F', overflow: 'hidden' }}>
    <div style={{ height: '100%', width: `${isIndeterminate ? 40 : Math.min(1, Math.max(0, value)) * 100}%`, background: BAR[appearance] ?? BAR.default }} />
  </div>
);
export const ProgressTracker = ({ items, label = 'Progress', testId }) => (
  <ol aria-label={label} data-testid={testId} style={{ display: 'flex', margin: 0, padding: 0, listStyle: 'none' }}>
    {items.map((item) => (
      <li key={item.id} aria-current={item.status === 'current' ? 'step' : undefined} style={{ flex: 1, textAlign: 'center', fontSize: 14, fontWeight: item.status === 'current' ? 653 : 400, color: item.status === 'unvisited' || item.status === 'disabled' ? '#505258' : '#292A2E' }}>
        <div style={{ height: 8, marginBottom: 8, background: item.status === 'unvisited' || item.status === 'disabled' ? '#0515240F' : '#1868DB' }} />
        {item.onClick ? <button type="button" onClick={item.onClick} style={{ font: 'inherit', color: '#1868DB', background: 'none', border: 0, cursor: 'pointer' }}>{item.label}</button> : item.label}
      </li>
    ))}
  </ol>
);
export const Tooltip = ({ content, children }) => <span title={typeof content === 'string' ? content : undefined}>{children}</span>;
export const Image = ({ src, alt, width, height, size, testId }) => <img src={src} alt={alt ?? ''} data-testid={testId} width={width} height={height} style={{ maxWidth: '100%', width: { xsmall: 80, small: 160, medium: 320, large: 640, xlarge: 1280 }[size] }} />;
export const Tile = ({ children, label, backgroundColor = 'color.background.neutral', size = 'medium', hasBorder, testId }) => {
  const side = { xxsmall: 16, xsmall: 20, small: 24, medium: 32, large: 40, xlarge: 48 }[size];
  return <span role={label ? 'img' : undefined} data-testid={testId} aria-label={label || undefined} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: side, height: side, borderRadius: '25%', background: tok(backgroundColor), border: hasBorder ? '1px solid #0B120E24' : undefined }}>{children}</span>;
};
export const CodeBlock = ({ text, testId }) => <pre data-testid={testId} tabIndex={0} style={{ margin: 0, padding: 12, background: '#F8F8F8', borderRadius: 3, fontSize: 12, overflowX: 'auto' }}>{text}</pre>;
export const HelperMessage = ({ children }) => <div style={{ fontSize: 12, color: '#505258' }}>{children}</div>;
export const ErrorMessage = ({ children }) => <div style={{ fontSize: 12, color: '#AE2E24' }}>{children}</div>;
export const ValidMessage = ({ children }) => <div style={{ fontSize: 12, color: '#4C6B1F' }}>{children}</div>;
export const RequiredAsterisk = () => <span aria-hidden="true" style={{ color: '#AE2E24' }}>*</span>;
export const Checkbox = ({ id, label, isChecked, defaultChecked, isDisabled, onChange, value, name }) => (
  <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 14 }}>
    <input id={id} type="checkbox" name={name} value={value} disabled={isDisabled} {...(onChange ? { checked: Boolean(isChecked), onChange } : { defaultChecked: isChecked ?? defaultChecked })} />{label}
  </label>
);
const picked = (value, item) => (Array.isArray(value) ? value.includes(item.value) : value === item.value);
export const CheckboxGroup = ({ name, options = [], value, onChange, isDisabled }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    {options.map((item) => <Checkbox key={item.value} name={name} label={item.label} isDisabled={isDisabled || item.isDisabled} isChecked={picked(value, item)}
      onChange={() => onChange?.(picked(value, item) ? value.filter((v) => v !== item.value) : [...(value ?? []), item.value])} />)}
  </div>
);
export const Radio = ({ label, name, value, isChecked, isDisabled, onChange }) => (
  <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 14 }}>
    <input type="radio" name={name} value={value} disabled={isDisabled} checked={Boolean(isChecked)} onChange={onChange ?? (() => {})} />{label}
  </label>
);
export const RadioGroup = ({ name, options = [], value, onChange, isDisabled, 'aria-label': label, 'aria-labelledby': labelledBy }) => (
  <div role="radiogroup" aria-label={label} aria-labelledby={labelledBy} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
    {options.map((item) => <Radio key={item.value} name={name ?? item.name} label={item.label} value={item.value} isChecked={picked(value, item)} isDisabled={isDisabled || item.isDisabled} onChange={onChange} />)}
  </div>
);
export const Range = ({ id, min, max, step, value, onChange, isDisabled, 'aria-labelledby': labelledBy }) => <input id={id} type="range" min={min} max={max} step={step} value={value} aria-labelledby={labelledBy} disabled={isDisabled} onChange={(event) => onChange?.(Number(event.target.value))} style={{ width: '100%' }} />;
export const UserPicker = ({ name, label, placeholder }) => <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 653, color: '#505258' }}>{label}<input name={name} placeholder={placeholder} style={{ width: 320, maxWidth: '100%', boxSizing: 'border-box', padding: '6px 8px', border: '1px solid #8C8F97', borderRadius: 3, fontSize: 14 }} /></label>;
export const UserGroup = ({ children }) => <span style={{ display: 'inline-flex', gap: 4 }}>{children}</span>;
export const Breadcrumbs = ({ children, label = 'Breadcrumbs' }) => <nav aria-label={label}><ol style={{ display: 'flex', gap: 8, margin: 0, padding: 0, listStyle: 'none', fontSize: 14 }}>{children}</ol></nav>;
export const BreadcrumbsItem = ({ text, href }) => <li>{href ? <a href={href} style={{ color: '#505258' }}>{text}</a> : text}</li>;
export const Pagination = ({ pages = [], selectedIndex = 0, onChange, label = 'Pagination' }) => <nav aria-label={label} style={{ display: 'flex', gap: 4 }}>{pages.map((page, index) => <Button key={page} appearance="subtle" isSelected={index === selectedIndex} onClick={(event) => onChange?.(event, page)}>{page}</Button>)}</nav>;

// Charts: bars are drawn with the values given; the axes are left out. A table with the numbers goes next to each chart.
const rowsOf = ({ data = [], xAccessor, yAccessor, colorAccessor }) => data.map((row) => ({ x: row[xAccessor], y: Number(row[yAccessor]) || 0, group: colorAccessor === undefined ? undefined : row[colorAccessor] }));
const PALETTE = ['#357DE8', '#82B536', '#BF63F3', '#FCA700', '#42B2D7', '#8C8F97'];
const barColor = (colorPalette, row, index) => {
  const named = colorPalette?.find?.((entry) => entry?.key === (row.group ?? row.x))?.value ?? (typeof colorPalette?.[index] === 'string' ? colorPalette[index] : undefined);
  const color = String(named ?? '').match(/^var\((--[^),]+)/)?.[1];
  return previewChartColors[color] ?? COLORS[String(color ?? '').replace('--ds-', '')] ?? (named && !color ? tok(named) : PALETTE[index % PALETTE.length]);
};
function Bars({ horizontal, title, subtitle, height = 400, colorPalette, ...props }) {
  const rows = rowsOf(props);
  const groups = [...new Set(rows.map((row) => row.group ?? row.x))];
  const categories = [...new Set(rows.map((row) => row.x))];
  const totals = categories.map((x) => rows.filter((row) => row.x === x).reduce((sum, row) => sum + row.y, 0));
  const top = Math.max(1, ...totals);
  return (
    <figure aria-hidden="true" style={{ margin: 0, border: props.showBorder === false ? 0 : '1px solid #0B120E24', borderRadius: 6, padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {title ? <strong style={{ fontSize: 14 }}>{title}</strong> : null}{subtitle ? <span style={{ fontSize: 12, color: '#505258' }}>{subtitle}</span> : null}
      <div style={{ display: 'flex', flexDirection: horizontal ? 'column' : 'row', alignItems: horizontal ? 'stretch' : 'flex-end', gap: 8, height: horizontal ? undefined : Math.min(height, 400) - 60 }}>
        {categories.map((x, i) => (
          <div key={String(x)} style={{ display: 'flex', flexDirection: horizontal ? 'row' : 'column', alignItems: horizontal ? 'center' : 'stretch', justifyContent: 'flex-end', gap: 4, flex: horizontal ? undefined : 1, height: horizontal ? undefined : '100%', fontSize: 11, color: '#505258' }}>
            {horizontal ? <span style={{ width: 120, flexShrink: 0 }}>{String(x)}</span> : null}
            <div style={{ display: 'flex', flexDirection: horizontal ? 'row' : 'column-reverse', ...(horizontal ? { width: `${(totals[i] / top) * 80}%`, height: 18 } : { height: `${(totals[i] / top) * 85}%` }) }}>
              {rows.filter((row) => row.x === x).map((row, j) => <span key={j} style={{ flexGrow: row.y, background: barColor(colorPalette, row, groups.indexOf(row.group ?? row.x)) }} />)}
            </div>
            {horizontal ? <span>{totals[i]}</span> : <span style={{ textAlign: 'center' }}>{String(x)}</span>}
          </div>
        ))}
      </div>
    </figure>
  );
}
export const BarChart = (props) => <Bars {...props} />;
export const StackBarChart = (props) => <Bars {...props} />;
export const HorizontalBarChart = (props) => <Bars {...props} horizontal />;
export const HorizontalStackBarChart = (props) => <Bars {...props} horizontal />;
export const LineChart = (props) => <Bars {...props} />;
export const PieChart = ({ data, valueAccessor, colorAccessor, colorPalette }) => <DonutChart data={data.map((row) => ({ count: Number(row[valueAccessor]) || 0 }))} colorPalette={data.map((row, index) => ({ value: colorPalette?.find?.((entry) => entry?.key === row[colorAccessor])?.value ?? colorPalette?.[index]?.value }))} />;
