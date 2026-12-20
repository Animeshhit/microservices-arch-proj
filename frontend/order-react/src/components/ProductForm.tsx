import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { ProductsApi } from '../api';
import { errorMessage, formatBytes } from '../format';
import type { Product, ProductInput, ProductStatus } from '../types';
import { Modal } from './Modal';

const MAX_IMAGES = 10;
const MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];

interface AttrRow {
  id: number;
  key: string;
  value: string;
}

interface Props {
  api: ProductsApi;
  product: Product | null;
  onClose(): void;
  onSaved(): void;
}

/** Text -> number/boolean/JSON when it parses, otherwise a plain string. */
function parseAttrValue(raw: string): unknown {
  const text = raw.trim();
  if (text === '') return '';
  try {
    return JSON.parse(text);
  } catch {
    return raw;
  }
}

function attrToText(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

export function ProductForm({ api, product, onClose, onSaved }: Props) {
  // After a successful create we keep the dialog open (e.g. if image upload fails) and switch to edit mode.
  const [current, setCurrent] = useState<Product | null>(product);
  const [name, setName] = useState(product?.name ?? '');
  const [sku, setSku] = useState(product?.sku ?? '');
  const [price, setPrice] = useState(String(product?.price ?? 0));
  const [currency, setCurrency] = useState(product?.currency ?? 'INR');
  const [stock, setStock] = useState(String(product?.stock ?? 0));
  const [status, setStatus] = useState<ProductStatus>(product?.status ?? 'active');
  const [description, setDescription] = useState(product?.description ?? '');
  const nextRowId = useRef(1);
  const [attrs, setAttrs] = useState<AttrRow[]>(() =>
    Object.entries(product?.attributes ?? {}).map(([key, value]) => ({
      id: nextRowId.current++,
      key,
      value: attrToText(value),
    }))
  );
  const [removedImageIds, setRemovedImageIds] = useState<string[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const previews = useMemo(() => newFiles.map((file) => URL.createObjectURL(file)), [newFiles]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const keptImages = (current?.images ?? []).filter((img) => !removedImageIds.includes(img.id));
  const imageCount = keptImages.length + newFiles.length;

  function addFiles(list: FileList | null) {
    if (!list) return;
    const problems: string[] = [];
    const accepted: File[] = [];
    for (const file of Array.from(list)) {
      if (!IMAGE_TYPES.includes(file.type)) problems.push(`${file.name}: unsupported type`);
      else if (file.size > MAX_BYTES) problems.push(`${file.name}: larger than ${formatBytes(MAX_BYTES)}`);
      else if (imageCount + accepted.length >= MAX_IMAGES) problems.push(`Maximum ${MAX_IMAGES} images`);
      else accepted.push(file);
    }
    setError(problems.length > 0 ? problems.join(' · ') : null);
    if (accepted.length > 0) setNewFiles((prev) => [...prev, ...accepted]);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const attributes: Record<string, unknown> = {};
    for (const row of attrs) {
      const key = row.key.trim();
      if (!key) continue;
      if (key in attributes) return setError(`Duplicate attribute "${key}"`);
      attributes[key] = parseAttrValue(row.value);
    }

    const input: ProductInput = {
      name: name.trim(),
      sku: sku.trim() || null,
      description: description.trim() || null,
      price: Number(price) || 0,
      currency,
      stock: Math.max(0, Math.trunc(Number(stock) || 0)),
      status,
      attributes,
    };

    setSaving(true);
    try {
      let saved = current ? await api.update(current.id, input) : await api.create(input);
      setCurrent(saved);

      for (const imageId of removedImageIds) saved = await api.removeImage(saved.id, imageId);
      setRemovedImageIds([]);
      if (newFiles.length > 0) {
        saved = await api.uploadImages(saved.id, newFiles);
        setNewFiles([]);
      }
      setCurrent(saved);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  }

  const isEdit = current !== null;

  return (
    <Modal
      title={isEdit ? 'Edit product' : 'New product'}
      onClose={saving ? () => undefined : onClose}
      wide
      footer={
        <>
          <button type="button" className="ord-btn ord-btn-outline" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="ord-product-form" className="ord-btn ord-btn-primary" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create product'}
          </button>
        </>
      }
    >
      <form id="ord-product-form" onSubmit={onSubmit} className="ord-form">
        {error && (
          <div className="ord-alert" role="alert">
            {error}
          </div>
        )}

        <div className="ord-grid-2">
          <label className="ord-field">
            <span>Name *</span>
            <input className="ord-input" required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="ord-field">
            <span>SKU</span>
            <input className="ord-input" maxLength={100} value={sku} onChange={(e) => setSku(e.target.value)} />
          </label>
        </div>

        <div className="ord-grid-4">
          <label className="ord-field">
            <span>Price</span>
            <input className="ord-input" type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <label className="ord-field">
            <span>Currency</span>
            <select className="ord-input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {['INR', 'USD', 'EUR', 'GBP', 'AED'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="ord-field">
            <span>Stock</span>
            <input className="ord-input" type="number" min={0} step={1} value={stock} onChange={(e) => setStock(e.target.value)} />
          </label>
          <label className="ord-field">
            <span>Status</span>
            <select className="ord-input" value={status} onChange={(e) => setStatus(e.target.value as ProductStatus)}>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </label>
        </div>

        <label className="ord-field">
          <span>Description</span>
          <textarea className="ord-input" rows={3} maxLength={5000} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>

        <fieldset className="ord-fieldset">
          <legend>Custom attributes</legend>
          <p className="ord-hint">Any extra fields (grade, color, weight…). Values can be text, numbers, true/false or JSON.</p>
          {attrs.map((row) => (
            <div className="ord-attr-row" key={row.id}>
              <input
                className="ord-input"
                placeholder="name"
                aria-label="Attribute name"
                value={row.key}
                onChange={(e) => setAttrs((rows) => rows.map((r) => (r.id === row.id ? { ...r, key: e.target.value } : r)))}
              />
              <input
                className="ord-input"
                placeholder="value"
                aria-label="Attribute value"
                value={row.value}
                onChange={(e) => setAttrs((rows) => rows.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)))}
              />
              <button
                type="button"
                className="ord-btn ord-btn-ghost ord-icon"
                aria-label="Remove attribute"
                onClick={() => setAttrs((rows) => rows.filter((r) => r.id !== row.id))}
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            className="ord-btn ord-btn-outline ord-btn-sm"
            onClick={() => setAttrs((rows) => [...rows, { id: nextRowId.current++, key: '', value: '' }])}
          >
            + Add attribute
          </button>
        </fieldset>

        <fieldset className="ord-fieldset">
          <legend>
            Images ({imageCount}/{MAX_IMAGES})
          </legend>
          <div className="ord-thumbs">
            {keptImages.map((img) => (
              <div className="ord-thumb" key={img.id}>
                <img src={img.url} alt={img.name} />
                <button
                  type="button"
                  className="ord-thumb-x"
                  aria-label={`Remove ${img.name}`}
                  onClick={() => setRemovedImageIds((ids) => [...ids, img.id])}
                >
                  ✕
                </button>
              </div>
            ))}
            {newFiles.map((file, index) => (
              <div className="ord-thumb" key={`${file.name}-${index}`}>
                <img src={previews[index]} alt={file.name} />
                <span className="ord-thumb-tag">new</span>
                <button
                  type="button"
                  className="ord-thumb-x"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setNewFiles((files) => files.filter((_, i) => i !== index))}
                >
                  ✕
                </button>
              </div>
            ))}
            {imageCount < MAX_IMAGES && (
              <label className="ord-thumb ord-thumb-add">
                <span>+ Add</span>
                <input
                  type="file"
                  accept={IMAGE_TYPES.join(',')}
                  multiple
                  hidden
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </div>
          <p className="ord-hint">
            JPEG, PNG, WebP, GIF or AVIF, up to {formatBytes(MAX_BYTES)} each. Images are uploaded when you save.
          </p>
        </fieldset>
      </form>
    </Modal>
  );
}
