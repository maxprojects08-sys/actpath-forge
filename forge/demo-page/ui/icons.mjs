// The icons the panel uses, by the names UI Kit accepts. Old names are drawn with their replacement.
import { readdirSync } from 'node:fs';
import path from 'node:path';

const REPLACED = {
  activity: 'dashboard', 'add-circle': 'add', 'add-item': 'add', addon: 'app', 'app-access': 'person-added', archive: 'archive-box', 'arrow-down-circle': 'arrow-down',
  'arrow-left-circle': 'arrow-left', 'arrow-right-circle': 'arrow-right', 'arrow-up-circle': 'arrow-up', 'audio-circle': 'audio', book: 'book-with-bookmark',
  'bullet-list': 'list-bulleted', 'calendar-filled': 'calendar', 'camera-filled': 'camera', checkbox: 'checkbox-checked', 'check-circle': 'status-success',
  'check-circle-outline': 'check-circle', check: 'check-mark', 'chevron-down-circle': 'chevron-down', 'chevron-left-circle': 'chevron-left', 'chevron-left-large': 'chevron-left',
  'chevron-right-circle': 'chevron-right', 'chevron-right-large': 'chevron-right', 'chevron-up-circle': 'chevron-up', 'child-issues': 'child-work-items', code: 'angle-brackets',
  'creditcard-filled': 'credit-card', creditcard: 'credit-card', 'discover-filled': 'compass', discover: 'compass', 'document-filled': 'page', document: 'page', documents: 'pages',
  'drag-handler': 'drag-handle-vertical', 'edit-filled': 'edit', 'editor-add': 'add', 'editor-close': 'cross', 'editor-done': 'check-mark', 'editor-error': 'status-error', 'editor-help': 'question-circle',
  'editor-hint': 'lightbulb', 'editor-info': 'status-information', 'editor-link': 'link', 'editor-more': 'show-more-horizontal', 'editor-note': 'note', 'editor-open': 'link-external',
  'editor-recent': 'clock', 'editor-search': 'search', 'editor-success': 'status-success', 'editor-warning': 'status-warning', error: 'status-error', export: 'upload', folder: 'folder-closed',
  followers: 'people-group', 'graph-bar': 'chart-bar', 'graph-line': 'chart-trend', 'home-circle': 'home', info: 'status-information', 'invite-team': 'person-add', issue: 'work-item',
  'issue-raise': 'work-item', issues: 'work-items', label: 'tag', 'lightbulb-filled': 'lightbulb', like: 'thumbs-up', 'link-filled': 'link', 'lock-circle': 'lock-locked', 'lock-filled': 'lock-locked',
  lock: 'lock-locked', mobile: 'device-mobile', more: 'show-more-horizontal', 'more-vertical': 'show-more-vertical', 'notification-direct': 'notification', 'office-building-filled': 'office-building',
  open: 'link-external', overview: 'text', 'page-filled': 'page', people: 'people-group', 'person-circle': 'person-avatar', 'person-with-tick': 'person-added', preferences: 'customize',
  question: 'question-circle', questions: 'question-circle', queues: 'layout-one-column', quote: 'quotation-mark', recent: 'clock', 'room-menu': 'menu', 'schedule-filled': 'calendar', schedule: 'calendar',
  'select-clear': 'cross-circle', ship: 'release', shortcut: 'link-external', 'sign-in': 'log-in', 'sign-out': 'log-out', 'star-filled': 'star-starred', star: 'star-unstarred', 'star-large': 'star-unstarred',
  subtask: 'subtasks', switcher: 'app-switcher', trash: 'delete', unlink: 'link-broken', 'unlock-filled': 'lock-unlocked', unlock: 'lock-unlocked', 'user-avatar-circle': 'person-avatar',
  warning: 'status-warning', 'watch-filled': 'eye-open', watch: 'eye-open', world: 'globe', 'world-small': 'globe',
};
/** Every glyph name that can be drawn, with the package file that draws it. */
export function iconNames(modules) {
  const files = (pkg) => { try { return readdirSync(path.join(modules, pkg, 'core')).filter((f) => f.endsWith('.js')).map((f) => f.slice(0, -3)); } catch { return []; } };
  const found = new Map();
  for (const pkg of ['@atlaskit/icon', '@atlaskit/icon-lab']) for (const name of files(pkg)) if (!found.has(name)) found.set(name, `${pkg}/core/${name}`);
  for (const [name, replacement] of Object.entries(REPLACED)) if (!found.has(name) && found.has(replacement)) found.set(name, found.get(replacement));
  return found;
}
/** A module with the icons in `used`, by name. */
export function iconModule(modules, used) {
  const icons = [...iconNames(modules)].filter(([name]) => used.has(name));
  return `${icons.map(([, file], i) => `import i${i} from '${file}';`).join('\n')}
export default { ${icons.map(([name], i) => `'${name}': i${i}`).join(', ')} };`;
}
