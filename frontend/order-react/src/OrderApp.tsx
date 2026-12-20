import { ProductsPage } from './components/ProductsPage';
import type { ShellContext } from './types';

export function OrderApp({ ctx }: { ctx: ShellContext }) {
  return (
    <main className="ord-root">
      <header className="ord-head">
        <h1>Order Frontend</h1>
        <p className="ord-sub">Products</p>
      </header>
      <ProductsPage ctx={ctx} />
    </main>
  );
}
