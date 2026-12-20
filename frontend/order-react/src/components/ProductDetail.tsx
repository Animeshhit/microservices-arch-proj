import { useState } from 'react';
import { formatDate, formatMoney } from '../format';
import type { Product } from '../types';
import { Modal } from './Modal';

export function ProductDetail({ product, onClose }: { product: Product; onClose(): void }) {
  const [active, setActive] = useState(0);
  const image = product.images[active] ?? product.images[0];
  const attrs = Object.entries(product.attributes);

  return (
    <Modal title={product.name} onClose={onClose} wide>
      <div className="ord-detail">
        <div>
          {image ? (
            <img className="ord-hero" src={image.url} alt={image.name} />
          ) : (
            <div className="ord-hero ord-noimg">No image</div>
          )}
          {product.images.length > 1 && (
            <div className="ord-thumbs">
              {product.images.map((img, i) => (
                <button
                  type="button"
                  key={img.id}
                  className={`ord-thumb ord-thumb-btn${i === active ? ' ord-thumb-active' : ''}`}
                  onClick={() => setActive(i)}
                  aria-label={`Show ${img.name}`}
                >
                  <img src={img.url} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <dl className="ord-dl">
          <dt>Price</dt>
          <dd>{formatMoney(product.price, product.currency)}</dd>
          <dt>SKU</dt>
          <dd>{product.sku ?? '—'}</dd>
          <dt>Stock</dt>
          <dd>{product.stock}</dd>
          <dt>Status</dt>
          <dd>
            <span className={`ord-badge ord-badge-${product.status}`}>{product.status}</span>
            {product.isDeleted && <span className="ord-badge ord-badge-deleted">deleted</span>}
          </dd>
          <dt>Description</dt>
          <dd>{product.description ?? '—'}</dd>
          {attrs.length > 0 && (
            <>
              <dt>Attributes</dt>
              <dd>
                <ul className="ord-attrs">
                  {attrs.map(([key, value]) => (
                    <li key={key}>
                      <b>{key}</b>: {typeof value === 'string' ? value : JSON.stringify(value)}
                    </li>
                  ))}
                </ul>
              </dd>
            </>
          )}
          <dt>Created</dt>
          <dd>{formatDate(product.createdAt)}</dd>
          <dt>Updated</dt>
          <dd>{formatDate(product.updatedAt)}</dd>
          {product.deletedAt && (
            <>
              <dt>Deleted</dt>
              <dd>{formatDate(product.deletedAt)}</dd>
            </>
          )}
        </dl>
      </div>
    </Modal>
  );
}
