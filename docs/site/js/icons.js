/**
 * M3X UI Docs — Unified 24x24 Material Symbols Rounded SVG Icons & UI Helpers
 * Zero-dependency pure DOM construction (document.createElementNS + textContent).
 */

import { el, showSnackbar } from './m3x-shell.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Crisp 24x24 Material Symbols Rounded vector paths (all bounded cleanly within 0..24).
 */
export const ICON_PATHS = Object.freeze({
  menu: 'M4 18q-.425 0-.712-.288T3 17t.288-.712T4 16h16q.425 0 .713.288T21 17t-.288.713T20 18zm0-5q-.425 0-.712-.288T3 12t.288-.712T4 11h16q.425 0 .713.288T21 12t-.288.713T20 13zm0-5q-.425 0-.712-.288T3 7t.288-.712T4 6h16q.425 0 .713.288T21 7t-.288.713T20 8z',
  search:
    'M9.5 16q-2.725 0-4.612-1.888T3 9.5t1.888-4.612T9.5 3t4.613 1.888T16 9.5q0 1.1-.35 2.075T14.7 13.3l5.6 5.6q.275.275.275.7t-.275.7t-.7.275t-.7-.275l-5.6-5.6q-.75.6-1.725.95T9.5 16m0-2q1.875 0 3.188-1.312T14 9.5t-1.312-3.187T9.5 5T6.313 6.313T5 9.5t1.313 3.188T9.5 14',
  close:
    'm12 13.4l-4.9 4.9q-.275.275-.7.275t-.7-.275t-.275-.7t.275-.7l4.9-4.9l-4.9-4.9q-.275-.275-.275-.7t.275-.7t.7-.275t.7.275l4.9 4.9l4.9-4.9q.275-.275.7-.275t.7.275t.275.7t-.275.7L13.4 12l4.9 4.9q.275.275.275.7t-.275.7t-.7.275t-.7-.275z',
  chevronDown:
    'M12 14.95q-.2 0-.375-.062t-.325-.213l-4.6-4.6q-.275-.275-.275-.7t.275-.7t.7-.275t.7.275l3.9 3.9l3.9-3.9q.275-.275.7-.275t.7.275t.275.7t-.275.7l-4.6 4.6q-.15.15-.325.213t-.375.062',
  chevronRight:
    'M12.6 12L8.7 8.1q-.275-.275-.275-.7t.275-.7t.7-.275t.7.275l4.6 4.6q.15.15.213.325t.062.375t-.062.375t-.213.325l-4.6 4.6q-.275.275-.7.275t-.7-.275t-.275-.7t.275-.7z',
  palette:
    'M12 22q-2.05 0-3.875-.788t-3.187-2.15t-2.15-3.187T2 12q0-2.075.813-3.9t2.237-3.175T8.275 2.8T12.2 2q1.95 0 3.7.688t3.1 1.912t2.175 2.913T22 11.15q0 2.575-1.637 4.213T16.25 17h-1.85q-.425 0-.687.288t-.238.712q0 .225.15.55t.15.725q0 1.15-.775 1.938T12 22m-5.5-9q.65 0 1.075-.425T8 11.5t-.425-1.075T6.5 10t-1.075.425T5 11.5t.425 1.075T6.5 13m3-4q.65 0 1.075-.425T11 7.5t-.425-1.075T9.5 6T8.425 6.425T8 7.5t.425 1.075T9.5 9m5 0q.65 0 1.075-.425T16 7.5t-.425-1.075T14.5 6t-1.075.425T13 7.5t.425 1.075T14.5 9m3 4q.65 0 1.075-.425T19 11.5t-.425-1.075T17.5 10t-1.075.425T16 11.5t.425 1.075T17.5 13',
  sun:
    'M12 15q1.25 0 2.125-.875T15 12t-.875-2.125T12 9t-2.125.875T9 12t.875 2.125T12 15m0 2q-2.075 0-3.537-1.463T7 12t1.463-3.537T12 7t3.538 1.463T17 12t-1.463 3.538T12 17M2 13q-.425 0-.712-.288T1 12t.288-.712T2 11h2q.425 0 .713.288T5 12t-.288.713T4 13zm18 0q-.425 0-.712-.288T19 12t.288-.712T20 11h2q.425 0 .713.288T23 12t-.288.713T22 13zm-8-8q-.425 0-.712-.288T11 4V2q0-.425.288-.712T12 1t.713.288T13 2v2q0 .425-.288.713T12 5m0 18q-.425 0-.712-.288T11 22v-2q0-.425.288-.712T12 19t.713.288T13 20v2q0 .425-.288.713T12 23M5.65 7.05L4.575 6q-.3-.275-.288-.7t.288-.725t.7-.275t.7.275L7.05 5.65q.275.3.275.7t-.275.7t-.7.275t-.7-.275m12.375 12.375L16.95 18.35q-.275-.3-.275-.7t.275-.7t.7-.275t.7.275l1.075 1.05q.3.275.288.7t-.288.725t-.7.275t-.7-.275M16.95 7.05q-.275-.275-.275-.687t.275-.713L18 4.575q.275-.3.713-.287t.712.287q.275.275.275.7t-.275.7L18.35 7.05q-.3.275-.7.275t-.7-.275M4.575 19.425q-.275-.275-.275-.7t.275-.7L5.65 16.95q.3-.275.7-.275t.7.275t.275.7t-.275.7L6 19.425q-.275.3-.712.287t-.713-.287',
  moon:
    'M12.05 21q-3.75 0-6.375-2.625T3.05 12q0-3.325 2.088-5.85T10.55 3q.45-.075.738.225t.187.75q-.3.85-.462 1.713T10.85 7.5q0 3.125 2.188 5.313T18.35 15q.975 0 1.85-.162t1.675-.488q.45-.15.775.15t.2.75q-.625 2.7-2.85 4.225T12.05 21m0-2q2.2 0 3.95-1.213t2.55-3.162q-.5.125-1 .2t-1 .075q-3.075 0-5.238-2.163T9.15 7.5q0-.5.075-1t.2-1q-1.95.8-3.162 2.55T5.05 12q0 2.9 2.05 4.95T12.05 19',
  monitor:
    'M4 18q-.825 0-1.412-.587T2 16V5q0-.825.588-1.412T4 3h16q.825 0 1.413.588T22 5v11q0 .825-.587 1.413T20 18h-5v2h1q.425 0 .713.288T17 21t-.288.713T16 22H8q-.425 0-.712-.288T7 21t.288-.712T8 20h1v-2zm0-2h16V5H4zm0 0V5z',
  copy:
    'M9 18q-.825 0-1.412-.587T7 16V4q0-.825.588-1.412T9 2h9q.825 0 1.413.588T20 4v12q0 .825-.587 1.413T18 18zm0-2h9V4H9zm-4 6q-.825 0-1.412-.587T3 20V7q0-.425.288-.712T4 6t.713.288T5 7v13h10q.425 0 .713.288T16 21t-.288.713T15 22z',
  check:
    'm9.55 15.15l8.475-8.475q.3-.3.7-.3t.7.3t.3.713t-.3.712l-9.175 9.2q-.3.3-.7.3t-.7-.3L4.55 13q-.3-.3-.288-.712t.313-.713t.713-.3t.712.3z',
  external:
    'M5 21q-.825 0-1.412-.587T3 19V5q0-.825.588-1.412T5 3h6q.425 0 .713.288T12 4t-.288.713T11 5H5v14h14v-6q0-.425.288-.712T20 12t.713.288T21 13v6q0 .825-.587 1.413T19 21zm14-14.6l-8.6 8.6q-.275.275-.7.275t-.7-.275t-.275-.7t.275-.7L17.6 5H15q-.425 0-.712-.288T14 4t.288-.712T15 3h5q.425 0 .713.288T21 4v5q0 .425-.288.713T20 10t-.712-.288T19 9z',
  code:
    'm8 18l-5.3-5.3q-.3-.3-.3-.7t.3-.7L8 6q.3-.3.7-.3t.7.3t.3.713t-.3.712L4.825 12L9.4 16.575q.275.275.275.7t-.275.7t-.7.275t-.7-.275m8 0q-.275-.275-.275-.7t.275-.7L20.575 12L16 7.425q-.275-.275-.275-.7t.275-.7t.7-.275t.7.275l5.3 5.3q.3.3.3.7t-.3.7L17.4 18q-.3.3-.7.3t-.7-.3',
  reset:
    'M12 20q-3.35 0-5.675-2.325T4 12t2.325-5.675T12 4q1.725 0 3.3.712T18 6.75V5q0-.425.288-.712T19 4t.713.288T20 5v5q0 .425-.288.713T19 11h-5q-.425 0-.712-.288T13 10t.288-.712T14 9h3.2q-.8-1.4-2.187-2.2T12 6Q9.5 6 7.75 7.75T6 12t1.75 4.25T12 18q1.725 0 3.163-.862t2.262-2.313q.2-.375.588-.512t.737.012q.375.15.513.538t-.038.762q-1.125 2.025-3.05 3.2T12 20',
  doc:
    'M8 18h8q.425 0 .713-.288T17 17t-.288-.712T16 16H8q-.425 0-.712.288T7 17t.288.713T8 18m0-4h8q.425 0 .713-.288T17 13t-.288-.712T16 12H8q-.425 0-.712.288T7 13t.288.713T8 14m-2 8q-.825 0-1.412-.587T4 20V4q0-.825.588-1.412T6 2h7.175q.4 0 .763.15t.637.425l4.85 4.85q.275.275.425.638t.15.762V20q0 .825-.587 1.413T18 22zm7-14V4H6v16h12V9h-4q-.425 0-.712-.288T13 8',
  motion:
    'M12 20q-3.325 0-5.663-2.337T4 12t2.338-5.663T12 4q.425 0 .713.288T13 5t-.288.713T12 6Q9.5 6 7.75 7.75T6 12t1.75 4.25T12 18q2.275 0 3.963-1.462t1.962-3.688q.075-.425.413-.687t.762-.188q.425.075.675.413t.175.762q-.425 3.05-2.725 4.95T12 20m5-10q-1.25 0-2.125-.875T14 7t.875-2.125T17 4t2.125.875T20 7t-.875 2.125T17 10',
  expand:
    'm12 5.825l-2.1 2.1q-.275.275-.7.275t-.7-.275t-.275-.7t.275-.7l2.8-2.8q.3-.3.7-.3t.7.3l2.8 2.8q.275.275.275.7t-.275.7t-.7.275t-.7-.275zm0 12.35l2.1-2.1q.275-.275.7-.275t.7.275t.275.7t-.275.7l-2.8 2.8q-.3.3-.7.3t-.7-.3l-2.8-2.8q-.275-.275-.275-.7t.275-.7t.7-.275t.7.275z',
});

/**
 * Safely creates a 24x24 Material Symbols Rounded inline SVG element.
 * @param {keyof ICON_PATHS} name
 * @param {{ size?: number | null, className?: string, doc?: Document }} [options]
 * @returns {SVGSVGElement}
 */
export function createIconSvg(name, options = {}) {
  const doc = options.doc || document;
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', options.className ? `m3-icon ${options.className}` : 'm3-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  if (options.size !== null) {
    const resolvedSize = Number.isFinite(Number(options.size)) && Number(options.size) > 0
      ? String(Number(options.size))
      : '20';
    svg.setAttribute('width', resolvedSize);
    svg.setAttribute('height', resolvedSize);
  }
  svg.setAttribute('aria-hidden', 'true');
  const path = doc.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', ICON_PATHS[name] || ICON_PATHS.code);
  svg.appendChild(path);
  return svg;
}

/**
 * Copies text safely to clipboard with fallback for restricted contexts.
 * @param {string} text
 * @returns {Promise<boolean>}
 */
export async function copyTextToClipboard(text) {
  const value = String(text ?? '');
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.className = 'docs-clipboard-staging';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

/**
 * Builds a copy button with automatic transient check feedback and cleanup.
 * @param {{
 *   getText: string | (() => string),
 *   label?: string | (() => string),
 *   copiedLabel?: string | (() => string),
 *   icon?: keyof ICON_PATHS,
 *   iconSize?: number,
 *   className?: string,
 *   ariaLabel?: string,
 *   title?: string,
 *   snackbarMessage?: string | (() => string) | null,
 *   onCopy?: (() => void) | null,
 *   duration?: number,
 * }} opts
 */
export function createCopyButton({
  getText,
  label = 'Copy',
  copiedLabel = 'Copied',
  icon = 'copy',
  iconSize = 15,
  className = 'docs-action-pill m3-state-layer',
  ariaLabel = '',
  title = '',
  snackbarMessage = null,
  onCopy = null,
  duration = 1500,
}) {
  const read = (v) => (typeof v === 'function' ? v() : v);
  const btn = el(
    'button',
    {
      type: 'button',
      class: className,
      ...(ariaLabel ? { 'aria-label': ariaLabel } : {}),
      ...(title ? { title } : {}),
    },
    [createIconSvg(icon, { size: iconSize }), read(label)],
  );

  let timer = 0;
  const reset = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
    if (btn.isConnected) {
      btn.replaceChildren(createIconSvg(icon, { size: iconSize }), read(label));
    }
  };

  btn.addEventListener('click', async () => {
    const text = String(read(getText) ?? '');
    if (!(await copyTextToClipboard(text))) return;
    btn.replaceChildren(createIconSvg('check', { size: iconSize }), read(copiedLabel));
    if (timer) clearTimeout(timer);
    timer = setTimeout(reset, duration);
    if (typeof onCopy === 'function') {
      onCopy();
    } else if (snackbarMessage !== null) {
      const msg = typeof snackbarMessage === 'function' ? snackbarMessage() : snackbarMessage;
      if (msg) showSnackbar({ message: msg });
    }
  });

  btn.resetLabel = reset;
  btn._m3xCleanup = () => {
    if (timer) {
      clearTimeout(timer);
      timer = 0;
    }
  };
  return btn;
}

/**
 * Attaches roving ArrowLeft / ArrowRight / Home / End keyboard navigation to a tablist.
 * @param {HTMLButtonElement[]} buttons
 * @param {(index: number) => void} onSelect
 */
export function bindTablistKeys(buttons, onSelect) {
  buttons.forEach((btn, idx) => {
    btn.addEventListener('keydown', (e) => {
      let next = -1;
      if (e.key === 'ArrowRight') next = (idx + 1) % buttons.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + buttons.length) % buttons.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = buttons.length - 1;
      if (next !== -1) {
        e.preventDefault();
        onSelect(next);
        buttons[next].focus();
      }
    });
  });
}

/**
 * Builds a compact segmented button group using aria-pressed.
 * @param {string} label
 * @param {Array<{ id: string, label: string, icon?: keyof ICON_PATHS }>} options
 * @param {string} initialId
 * @param {(id: string) => void} onChange
 * @param {{ className?: string }} [opts]
 */
export function createSegGroup(label, options, initialId, onChange, { className = 'docs-seg-group' } = {}) {
  const root = el('div', { class: className, role: 'group', 'aria-label': label });
  const items = options.map((opt) => {
    const content = opt.icon ? [createIconSvg(opt.icon, { size: 14 }), opt.label] : [opt.label];
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'docs-seg-btn',
        'aria-pressed': opt.id === initialId ? 'true' : 'false',
      },
      content,
    );
    btn.addEventListener('click', () => {
      setValue(opt.id);
      onChange?.(opt.id);
    });
    root.appendChild(btn);
    return { id: opt.id, btn };
  });

  function setValue(activeId) {
    for (const item of items) {
      item.btn.setAttribute('aria-pressed', item.id === activeId ? 'true' : 'false');
    }
  }

  return { root, setValue, buttons: items.map((i) => i.btn) };
}

/**
 * Renders an inline CLI copy bar with transient check feedback.
 * @param {string} commandText
 * @returns {HTMLElement}
 */
export function createCliCopyBar(commandText) {
  const copyBtn = createCopyButton({
    getText: commandText,
    label: 'Copy',
    copiedLabel: 'Copied',
    iconSize: 15,
    ariaLabel: `Copy command: ${commandText}`,
    snackbarMessage: `Copied: ${commandText}`,
  });

  const bar = el('div', { class: 'docs-cli-bar' }, [
    el('code', {}, [commandText]),
    copyBtn,
  ]);
  bar._m3xCleanup = copyBtn._m3xCleanup;
  return bar;
}
