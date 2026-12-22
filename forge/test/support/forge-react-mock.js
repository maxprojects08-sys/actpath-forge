// Test double for @forge/react: every UI Kit component becomes a host element with its own name, so a rendered
// panel can be inspected with react-test-renderer (type, props, text) without the Forge runtime.
import React from 'react';

const host = (name) => {
  const Component = (props) => React.createElement(name, props, props.children);
  Component.displayName = name;
  return Component;
};

export const Box = host('Box');
export const Button = host('Button');
export const Em = host('Em');
export const EmptyState = (props) => React.createElement('EmptyState', props, props.header, props.description, props.primaryAction);
export const Heading = host('Heading');
export const Inline = host('Inline');
export const Link = host('Link');
export const List = host('List');
export const ListItem = host('ListItem');
export const Lozenge = host('Lozenge');
export const SectionMessage = (props) => React.createElement('SectionMessage', props, props.title, props.children, props.actions);
export const SectionMessageAction = host('SectionMessageAction');
export const Skeleton = host('Skeleton');
export const Spinner = host('Spinner');
export const Stack = host('Stack');
export const Strong = host('Strong');
export const Tag = (props) => React.createElement('Tag', props, props.text);
export const TagGroup = host('TagGroup');
export const Text = host('Text');
export const Code = host('Code');
export const DonutChart = host('DonutChart');
export const DynamicTable = (props) => React.createElement('DynamicTable', props, ...(props.rows ?? []).flatMap((r) => r.cells.map((c) => React.createElement('Cell', { key: r.key + c.key }, c.content))));
export const xcss = (style) => style;

export const rendered = [];
const ForgeReconciler = { render: (element) => { rendered.push(element); } };
export default ForgeReconciler;
export const Label = host('Label');
export const Textfield = host('Textfield');
export const Select = host('Select');
export const User = host('User');
export const Toggle = host('Toggle');
export const DatePicker = host('DatePicker');

export const LinkButton = host('LinkButton');
export const Popup = (props) => React.createElement('Popup', props, props.trigger(), props.isOpen ? props.content() : null);

export const Modal = host('Modal');
export const ModalTransition = host('ModalTransition');
export const ModalHeader = host('ModalHeader');
export const ModalTitle = host('ModalTitle');
export const ModalBody = host('ModalBody');
export const ModalFooter = host('ModalFooter');
export const TextArea = host('TextArea');

// Tabs mount a panel the first time it is opened and keep it afterwards, as Atlaskit does, so a test sees which
// calls a hidden tab makes. Choose a tab with its `Tab` element's onClick.
const TabsContext = React.createContext(null);
export const Tabs = ({ children, defaultSelected = 0, selected, onChange, shouldUnmountTabPanelOnChange, ...props }) => {
  const [own, setOwn] = React.useState(defaultSelected);
  const current = selected ?? own;
  const visited = React.useRef(new Set());
  if (shouldUnmountTabPanelOnChange) visited.current = new Set();
  visited.current.add(current);
  const [list, ...panels] = React.Children.toArray(children).filter(Boolean);
  const choose = (index) => { setOwn(index); onChange?.(index); };
  return React.createElement('Tabs', { ...props, selected: current },
    React.createElement(TabsContext.Provider, { value: { current, choose } }, list),
    ...panels.map((panel, index) => (visited.current.has(index) ? React.cloneElement(panel, { key: index, hidden: index !== current }) : null)));
};
export const TabList = ({ children, ...props }) => {
  const { current, choose } = React.useContext(TabsContext);
  return React.createElement('TabList', props, ...React.Children.toArray(children).filter(Boolean)
    .map((tab, index) => React.cloneElement(tab, { key: index, isSelected: index === current, onClick: () => choose(index) })));
};
export const Tab = host('Tab');
export const TabPanel = host('TabPanel');

export const useTheme = () => ({ colorMode: 'light' });
export const Icon = host('Icon');
export const Image = host('Image');
export const Badge = host('Badge');
export const Bleed = host('Bleed');
export const BarChart = host('BarChart');
export const Breadcrumbs = host('Breadcrumbs');
export const BreadcrumbsItem = (props) => React.createElement('BreadcrumbsItem', props, props.text);
export const ButtonGroup = host('ButtonGroup');
export const Checkbox = (props) => React.createElement('Checkbox', props, props.label);
export const CheckboxGroup = host('CheckboxGroup');
export const CodeBlock = (props) => React.createElement('CodeBlock', props, props.text);
export const ErrorMessage = host('ErrorMessage');
export const HelperMessage = host('HelperMessage');
export const HorizontalBarChart = host('HorizontalBarChart');
export const HorizontalStackBarChart = host('HorizontalStackBarChart');
export const LineChart = host('LineChart');
// Someone using a panel sees a button, so a LoadingButton can be found as a Button too; isLoading stays on both.
export const LoadingButton = (props) => React.createElement('LoadingButton', props, React.createElement('Button', props, props.children));
export const Pagination = host('Pagination');
export const PieChart = host('PieChart');
export const Pressable = host('Pressable');
export const ProgressBar = host('ProgressBar');
export const ProgressTracker = (props) => React.createElement('ProgressTracker', props, ...(props.items ?? []).map((item) => React.createElement('Stage', { key: item.id, ...item }, item.label)));
export const Radio = (props) => React.createElement('Radio', props, props.label);
export const RadioGroup = host('RadioGroup');
export const Range = host('Range');
export const RequiredAsterisk = host('RequiredAsterisk');
export const StackBarChart = host('StackBarChart');
export const Tile = host('Tile');
export const Tooltip = host('Tooltip');
export const UserGroup = host('UserGroup');
export const UserPicker = host('UserPicker');
export const ValidMessage = host('ValidMessage');
