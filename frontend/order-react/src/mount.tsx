import { createRoot } from 'react-dom/client';
import { OrderApp } from './OrderApp';
import { STYLES } from './styles';
import type { ShellContext } from './types';

/** Entry exposed to the shell as `order/app`. Returns an unmount function. */
export function mount(el: HTMLElement, ctx: ShellContext): () => void {
  // Styles are injected from JS so the remote stays a single self-contained bundle.
  const style = document.createElement('style');
  style.setAttribute('data-order-react', '');
  style.textContent = STYLES;
  document.head.appendChild(style);

  const root = createRoot(el);
  root.render(<OrderApp ctx={ctx} />);

  return () => {
    root.unmount();
    style.remove();
  };
}
