import { useCallback, useEffect, useMemo, useState } from 'react';
import { createProductsApi } from '../api';
import { errorMessage, formatMoney } from '../format';
import type { ListQuery, Paginated, Product, ShellContext } from '../types';
import { Modal } from './Modal';
import { ProductDetail } from './ProductDetail';
import { ProductForm } from './ProductForm';

const PAGE_SIZE = 10;

type Dialog =
  | { type: 'none' }
  | { type: 'create' }
  | { type: 'edit'; product: Product }
  | { type: 'view'; product: Product }
  | { type: 'delete'; product: Product };

export function ProductsPage({ ctx }: { ctx: ShellContext }) {
  const api = useMemo(() => createProductsApi(ctx), [ctx]);
  const isAdmin = ctx.user.role === 'admin';
  const canWrite = ctx.user.role === 'admin' || ctx.user.role === 'user';

  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState<ListQuery>({
    page: 1,
    limit: PAGE_SIZE,
    sort: 'createdAt',
    order: 'desc',
    deleted: 'exclude',
  });
  const [data, setData] = useState<Paginated<Product> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>({ type: 'none' });
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((n) => n + 1), []);
  const closeDialog = useCallback(() => setDialog({ type: 'none' }), []);

  // Debounce the search box.
  useEffect(() => {
    const timer = setTimeout(() => {
      const search = searchInput.trim() || undefined;
      setQuery((q) => (q.search === search ? q : { ...q, search, page: 1 }));
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api
      .list(query, controller.signal)
      .then((result) => {
        setData(result);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(errorMessage(err));
        setLoading(false);
      });
    return () => controller.abort();
  }, [api, query, reloadKey]);

  async function openView(product: Product) {
    setDialog({ type: 'view', product });
    // Refresh so presigned image URLs and data are current.
    const fresh = await api.get(product.id).catch(() => null);
    if (fresh) {
      setDialog((d) => (d.type === 'view' && d.product.id === product.id ? { type: 'view', product: fresh } : d));
    }
  }

  async function confirmDelete(product: Product) {
    setBusy(true);
    try {
      await api.remove(product.id);
      reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
      closeDialog();
    }
  }

  async function restore(product: Product) {
    try {
      await api.restore(product.id);
      reload();
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const items = data?.items ?? [];
  const showingTrash = query.deleted === 'only';
  const filtered = Boolean(query.search || query.status);

  return (
    <section className="ord-section">
      <div className="ord-toolbar">
        <input
          className="ord-input ord-search"
          type="search"
          placeholder="Search name, SKU, description…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          aria-label="Search products"
        />
        <select
          className="ord-input"
          aria-label="Filter by status"
          value={query.status ?? ''}
          onChange={(e) =>
            setQuery((q) => ({ ...q, status: (e.target.value || undefined) as ListQuery['status'], page: 1 }))
          }
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
        <select
          className="ord-input"
          aria-label="Sort"
          value={`${query.sort}:${query.order}`}
          onChange={(e) => {
            const [sort, order] = e.target.value.split(':') as [ListQuery['sort'], ListQuery['order']];
            setQuery((q) => ({ ...q, sort, order, page: 1 }));
          }}
        >
          <option value="createdAt:desc">Newest</option>
          <option value="createdAt:asc">Oldest</option>
          <option value="name:asc">Name A–Z</option>
          <option value="price:asc">Price low–high</option>
          <option value="price:desc">Price high–low</option>
          <option value="stock:asc">Stock low–high</option>
        </select>
        {isAdmin && (
          <label className="ord-check">
            <input
              type="checkbox"
              checked={showingTrash}
              onChange={(e) =>
                setQuery((q) => ({ ...q, deleted: e.target.checked ? 'only' : 'exclude', page: 1 }))
              }
            />
            Deleted
          </label>
        )}
        <span className="ord-spacer" />
        {canWrite && (
          <button type="button" className="ord-btn ord-btn-primary" onClick={() => setDialog({ type: 'create' })}>
            + New product
          </button>
        )}
      </div>

      {error && (
        <div className="ord-alert" role="alert">
          {error}
        </div>
      )}

      <div className="ord-card ord-table-wrap">
        <table className="ord-table">
          <thead>
            <tr>
              <th aria-label="Image" />
              <th>Product</th>
              <th>Price</th>
              <th>Stock</th>
              <th>Status</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {loading && items.length === 0
              ? Array.from({ length: 5 }, (_, i) => (
                  <tr key={i} aria-hidden="true">
                    <td><div className="ord-skel ord-skel-thumb" /></td>
                    <td><div className="ord-skel" style={{ width: '60%' }} /></td>
                    <td><div className="ord-skel" style={{ width: 60 }} /></td>
                    <td><div className="ord-skel" style={{ width: 30 }} /></td>
                    <td><div className="ord-skel" style={{ width: 56 }} /></td>
                    <td />
                  </tr>
                ))
              : items.map((p) => (
                  <tr key={p.id} className={loading ? 'ord-dim' : undefined}>
                    <td>
                      {p.images[0] ? (
                        <img className="ord-cell-img" src={p.images[0].url} alt="" />
                      ) : (
                        <div className="ord-cell-img ord-noimg">—</div>
                      )}
                    </td>
                    <td>
                      <button type="button" className="ord-link" onClick={() => openView(p)}>
                        {p.name}
                      </button>
                      <div className="ord-sub">{p.sku ?? 'No SKU'}</div>
                    </td>
                    <td>{formatMoney(p.price, p.currency)}</td>
                    <td>{p.stock}</td>
                    <td>
                      <span className={`ord-badge ord-badge-${p.status}`}>{p.status}</span>
                    </td>
                    <td className="ord-actions">
                      <button type="button" className="ord-btn ord-btn-ghost ord-btn-sm" onClick={() => openView(p)}>
                        View
                      </button>
                      {showingTrash ? (
                        <button type="button" className="ord-btn ord-btn-outline ord-btn-sm" onClick={() => restore(p)}>
                          Restore
                        </button>
                      ) : (
                        canWrite && (
                          <>
                            <button
                              type="button"
                              className="ord-btn ord-btn-ghost ord-btn-sm"
                              onClick={() => setDialog({ type: 'edit', product: p })}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="ord-btn ord-btn-danger ord-btn-sm"
                              onClick={() => setDialog({ type: 'delete', product: p })}
                            >
                              Delete
                            </button>
                          </>
                        )
                      )}
                    </td>
                  </tr>
                ))}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={6} className="ord-empty">
                  {showingTrash
                    ? 'No deleted products.'
                    : filtered
                      ? 'No products match your filters.'
                      : 'No products yet. Create your first one.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {data && data.total > 0 && (
        <div className="ord-pager">
          <span className="ord-sub">
            {data.total} product{data.total === 1 ? '' : 's'} · page {data.page} of {data.totalPages}
          </span>
          <span className="ord-spacer" />
          <button
            type="button"
            className="ord-btn ord-btn-outline ord-btn-sm"
            disabled={data.page <= 1}
            onClick={() => setQuery((q) => ({ ...q, page: (q.page ?? 1) - 1 }))}
          >
            Previous
          </button>
          <button
            type="button"
            className="ord-btn ord-btn-outline ord-btn-sm"
            disabled={data.page >= data.totalPages}
            onClick={() => setQuery((q) => ({ ...q, page: (q.page ?? 1) + 1 }))}
          >
            Next
          </button>
        </div>
      )}

      {(dialog.type === 'create' || dialog.type === 'edit') && (
        <ProductForm
          api={api}
          product={dialog.type === 'edit' ? dialog.product : null}
          onClose={closeDialog}
          onSaved={() => {
            closeDialog();
            reload();
          }}
        />
      )}
      {dialog.type === 'view' && <ProductDetail product={dialog.product} onClose={closeDialog} />}
      {dialog.type === 'delete' && (
        <Modal
          title="Delete product?"
          onClose={closeDialog}
          footer={
            <>
              <button type="button" className="ord-btn ord-btn-outline" onClick={closeDialog} disabled={busy}>
                Cancel
              </button>
              <button
                type="button"
                className="ord-btn ord-btn-danger-solid"
                onClick={() => confirmDelete(dialog.product)}
                disabled={busy}
              >
                {busy ? 'Deleting…' : 'Delete'}
              </button>
            </>
          }
        >
          <p>
            <b>{dialog.product.name}</b> will be moved to deleted items
            {isAdmin ? ' and can be restored from the "Deleted" filter' : ''}.
          </p>
        </Modal>
      )}
    </section>
  );
}
