// A tiny helper to build DOM elements without a framework.
//
//   el('button', { class: 'primary', onclick: save }, 'Opslaan')
//
// Text is always inserted as text, never as HTML, so names typed by the user
// can't inject markup.

export type Child = Node | string | number | null | undefined | false | Child[];

type Handler = (event: Event) => void;

export type Props = Record<string, string | number | boolean | Handler | null | undefined>;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props | null = null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === null || value === undefined || value === false) continue;
      if (key.startsWith('on') && typeof value === 'function') {
        node.addEventListener(key.slice(2), value);
      } else if (key === 'class') {
        node.className = String(value);
      } else if (key === 'value' && 'value' in node) {
        (node as HTMLInputElement).value = String(value);
      } else if (key === 'checked' && 'checked' in node) {
        (node as HTMLInputElement).checked = Boolean(value);
      } else if (value === true) {
        node.setAttribute(key, '');
      } else {
        node.setAttribute(key, String(value));
      }
    }
  }
  append(node, children);
  return node;
}

function append(parent: Node, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(parent, child);
    else if (child instanceof Node) parent.appendChild(child);
    else parent.appendChild(document.createTextNode(String(child)));
  }
}

/** Replaces everything inside `parent`. */
export function mount(parent: HTMLElement, ...children: Child[]): void {
  parent.replaceChildren();
  append(parent, children);
}

/** A short message at the bottom of the screen that disappears by itself. */
export function toast(message: string): void {
  const node = el('div', { class: 'toast', role: 'status' }, message);
  document.body.appendChild(node);
  setTimeout(() => node.classList.add('toast-hide'), 2200);
  setTimeout(() => node.remove(), 2600);
}
