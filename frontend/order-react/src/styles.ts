/**
 * Styles for the order remote. Colors come from the shell's CSS variables (olive/gray theme,
 * light + dark), with fallbacks so the remote also looks fine when run standalone.
 */
export const STYLES = /* css */ `
.ord-root { font-family: inherit; color: inherit; --o-card: var(--card, #fff); --o-border: var(--border, #e4e4e0); --o-muted: var(--muted, #f1f1ee); --o-muted-fg: var(--muted-foreground, #6b6b66); --o-primary: var(--primary, #6b7a2a); --o-primary-fg: var(--primary-foreground, #fff); --o-accent: var(--accent, #ececE8); --o-blue: var(--interactive, #6cb4ea); --o-danger: var(--destructive, #d33); }
.ord-root * { box-sizing: border-box; }
.ord-head { margin-bottom: 1rem; }
.ord-head h1 { font-size: 1.5rem; font-weight: 600; margin: 0; letter-spacing: -0.01em; }
.ord-sub { color: var(--o-muted-fg); font-size: .8125rem; margin: .15rem 0 0; }

.ord-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-bottom: .75rem; }
.ord-spacer { flex: 1; }
.ord-search { min-width: 220px; flex: 1 1 220px; max-width: 340px; }
.ord-check { display: inline-flex; align-items: center; gap: .35rem; font-size: .875rem; }

.ord-input { height: 2.25rem; padding: 0 .65rem; border: 1px solid var(--o-border); border-radius: .5rem; background: transparent; color: inherit; font: inherit; font-size: .875rem; box-shadow: 0 1px 1px rgb(0 0 0 / .03); transition: border-color .15s, box-shadow .15s; }
textarea.ord-input { height: auto; padding: .5rem .65rem; resize: vertical; }
select.ord-input { background: var(--o-card); }
.ord-input:focus-visible { outline: none; border-color: var(--o-blue); box-shadow: 0 0 0 3px color-mix(in oklab, var(--o-blue) 35%, transparent); }

.ord-btn { display: inline-flex; align-items: center; justify-content: center; gap: .4rem; height: 2.25rem; padding: 0 .9rem; border-radius: .5rem; border: 1px solid transparent; font: inherit; font-size: .875rem; font-weight: 500; cursor: pointer; color: inherit; background: transparent; white-space: nowrap; transition: background-color .15s, box-shadow .15s, border-color .15s; }
.ord-btn:disabled { opacity: .5; cursor: default; }
.ord-btn:focus-visible { outline: none; box-shadow: 0 0 0 3px color-mix(in oklab, var(--o-blue) 40%, transparent); }
.ord-btn-sm { height: 1.9rem; padding: 0 .6rem; font-size: .8125rem; }
.ord-icon { width: 2rem; height: 2rem; padding: 0; }
.ord-btn-primary { background-color: var(--o-primary); color: var(--o-primary-fg); background-image: linear-gradient(to bottom, rgb(255 255 255 / .16), rgb(255 255 255 / 0) 60%); box-shadow: inset 0 1px 0 rgb(255 255 255 / .28), 0 1px 2px rgb(0 0 0 / .2); }
.ord-btn-primary:hover:not(:disabled) { filter: brightness(1.06); }
.ord-btn-outline { border-color: var(--o-border); background: var(--o-card); }
.ord-btn-outline:hover:not(:disabled), .ord-btn-ghost:hover:not(:disabled) { background: var(--o-accent); }
.ord-btn-danger { color: var(--o-danger); }
.ord-btn-danger:hover:not(:disabled) { background: color-mix(in oklab, var(--o-danger) 12%, transparent); }
.ord-btn-danger-solid { background: var(--o-danger); color: #fff; }

.ord-card { background: var(--o-card); border: 1px solid var(--o-border); border-radius: .75rem; box-shadow: inset 0 1px 0 rgb(255 255 255 / .5), 0 1px 2px rgb(0 0 0 / .04), 0 6px 16px -8px rgb(0 0 0 / .1); }
.dark .ord-card { box-shadow: inset 0 1px 0 rgb(255 255 255 / .05), 0 1px 2px rgb(0 0 0 / .4), 0 8px 20px -10px rgb(0 0 0 / .6); }
.ord-table-wrap { overflow-x: auto; }
.ord-table { width: 100%; border-collapse: collapse; font-size: .875rem; }
.ord-table th { text-align: left; font-weight: 500; font-size: .75rem; text-transform: uppercase; letter-spacing: .04em; color: var(--o-muted-fg); padding: .65rem .75rem; border-bottom: 1px solid var(--o-border); }
.ord-table td { padding: .6rem .75rem; border-bottom: 1px solid var(--o-border); vertical-align: middle; }
.ord-table tbody tr:last-child td { border-bottom: 0; }
.ord-table tbody tr:hover { background: color-mix(in oklab, var(--o-accent) 45%, transparent); }
.ord-actions { text-align: right; white-space: nowrap; }
.ord-dim { opacity: .55; }
.ord-empty { text-align: center; color: var(--o-muted-fg); padding: 2rem !important; }
.ord-link { background: none; border: 0; padding: 0; font: inherit; font-weight: 500; color: inherit; cursor: pointer; text-align: left; }
.ord-link:hover { color: var(--o-primary); text-decoration: underline; text-underline-offset: 3px; }
.ord-cell-img { width: 2.5rem; height: 2.5rem; border-radius: .5rem; object-fit: cover; border: 1px solid var(--o-border); display: block; }
.ord-noimg { display: grid; place-items: center; background: var(--o-muted); color: var(--o-muted-fg); font-size: .75rem; }

.ord-badge { display: inline-block; padding: .1rem .55rem; border-radius: 999px; font-size: .72rem; font-weight: 500; text-transform: capitalize; background: var(--o-muted); color: var(--o-muted-fg); margin-right: .3rem; }
.ord-badge-active { background: color-mix(in oklab, var(--o-primary) 16%, transparent); color: var(--o-primary); }
.ord-badge-deleted { background: color-mix(in oklab, var(--o-danger) 14%, transparent); color: var(--o-danger); }

.ord-pager { display: flex; align-items: center; gap: .5rem; margin-top: .75rem; }
.ord-alert { margin: 0 0 .75rem; padding: .65rem .8rem; border-radius: .5rem; font-size: .875rem; border: 1px solid color-mix(in oklab, var(--o-danger) 40%, transparent); background: color-mix(in oklab, var(--o-danger) 10%, transparent); color: var(--o-danger); }

@keyframes ord-pulse { 50% { opacity: .5; } }
.ord-skel { height: .9rem; border-radius: .35rem; background: var(--o-accent); animation: ord-pulse 1.6s ease-in-out infinite; }
.ord-skel-thumb { width: 2.5rem; height: 2.5rem; border-radius: .5rem; }

.ord-overlay { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 1rem; background: rgb(0 0 0 / .5); backdrop-filter: blur(2px); }
.ord-modal { width: 100%; max-width: 420px; max-height: calc(100vh - 2rem); display: flex; flex-direction: column; background: var(--o-card); color: var(--foreground, inherit); border: 1px solid var(--o-border); border-radius: .85rem; box-shadow: 0 20px 50px -12px rgb(0 0 0 / .45); }
.ord-modal-wide { max-width: 760px; }
.ord-modal-head { display: flex; align-items: center; justify-content: space-between; padding: .85rem 1rem; border-bottom: 1px solid var(--o-border); }
.ord-modal-head h2 { margin: 0; font-size: 1.05rem; font-weight: 600; }
.ord-modal-body { padding: 1rem; overflow-y: auto; }
.ord-modal-foot { display: flex; justify-content: flex-end; gap: .5rem; padding: .75rem 1rem; border-top: 1px solid var(--o-border); }

.ord-form { display: grid; gap: .9rem; }
.ord-grid-2 { display: grid; grid-template-columns: 2fr 1fr; gap: .75rem; }
.ord-grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: .75rem; }
.ord-field { display: grid; gap: .3rem; font-size: .8125rem; font-weight: 500; }
.ord-field .ord-input { width: 100%; font-weight: 400; }
.ord-fieldset { border: 1px solid var(--o-border); border-radius: .6rem; padding: .75rem; margin: 0; display: grid; gap: .5rem; }
.ord-fieldset > .ord-btn { justify-self: start; }
.ord-fieldset legend { padding: 0 .35rem; font-size: .8125rem; font-weight: 500; }
.ord-hint { margin: 0; font-size: .75rem; color: var(--o-muted-fg); }
.ord-attr-row { display: grid; grid-template-columns: 1fr 1.4fr auto; gap: .5rem; }

.ord-thumbs { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .5rem; }
.ord-thumb { position: relative; width: 4.5rem; height: 4.5rem; border-radius: .55rem; overflow: hidden; border: 1px solid var(--o-border); background: var(--o-muted); padding: 0; }
.ord-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.ord-thumb-x { position: absolute; top: 2px; right: 2px; width: 1.25rem; height: 1.25rem; border-radius: 999px; border: 0; background: rgb(0 0 0 / .65); color: #fff; font-size: .65rem; cursor: pointer; line-height: 1; }
.ord-thumb-x:hover { background: var(--o-danger); }
.ord-thumb-tag { position: absolute; left: 3px; bottom: 3px; padding: 0 .3rem; border-radius: 999px; font-size: .6rem; background: var(--o-blue); color: #0b2538; }
.ord-thumb-add { display: grid; place-items: center; border-style: dashed; cursor: pointer; font-size: .8rem; color: var(--o-muted-fg); }
.ord-thumb-add:hover { border-color: var(--o-blue); color: inherit; }
.ord-thumb-btn { cursor: pointer; }
.ord-thumb-active { outline: 2px solid var(--o-blue); outline-offset: 1px; }

.ord-detail { display: grid; grid-template-columns: 1fr 1.2fr; gap: 1.25rem; }
.ord-hero { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: .7rem; border: 1px solid var(--o-border); display: grid; }
.ord-dl { display: grid; grid-template-columns: 6.5rem 1fr; gap: .5rem .75rem; margin: 0; font-size: .875rem; align-content: start; }
.ord-dl dt { color: var(--o-muted-fg); }
.ord-dl dd { margin: 0; overflow-wrap: anywhere; }
.ord-attrs { margin: 0; padding-left: 1rem; }

@media (max-width: 640px) {
  .ord-grid-2, .ord-grid-4, .ord-detail { grid-template-columns: 1fr 1fr; }
  .ord-detail { grid-template-columns: 1fr; }
  .ord-grid-2 { grid-template-columns: 1fr; }
}
`;
