export const css = `
  * { box-sizing: border-box; }
  /* WebKitGTK defaults to letting a click-drag inside a text field start a
     native OS (XDND) drag-out of the field's content instead of just
     extending the text selection, which shows up as a "copy" cursor/ghost
     instead of a highlight. This is a GTK/X11-embedding quirk, not
     something Chrome/Firefox/Safari do — disable it so drag-to-select
     behaves like every other input the user has ever used. */
  input, textarea { -webkit-user-drag: none; }
  /* App shell: #root is pinned to the viewport and scrolling happens INSIDE the
     columns, never on the page. This avoids all vh units, which mis-measure
     under the app's CSS zoom (UI scale != 100%) and Windows/WebView2 fractional
     DPI scaling — the cause of the app under/over-shooting the window bottom. */
  html, body { margin: 0; height: 100%; background: var(--paper); }
  body { overflow: hidden; }
  /* Settings → Appearance → Hide vertical scrollbars — cosmetic only,
     toggled via a class on <html> so it reaches every scroll container
     app-wide (the main column, the sidebar, modal lists) without threading
     a prop through each one. Every one of those containers keeps scrolling
     normally via wheel/trackpad; only the visual track/thumb disappears.
     Defaults on. */
  html.hide-v-scrollbars ::-webkit-scrollbar { display: none; }
  /* The tab strip's horizontal scrollbar is hidden unconditionally, no
     toggle — it has its own wheel-redirect, click-drag panning, and
     explicit scroll buttons (see .tabstrip-scroll-btn), so a visible bar
     never adds anything and only risks the "overlaps the tab content
     below" layout bug it caused earlier. */
  .tabstrip-row::-webkit-scrollbar { display: none; }
  #root { position: fixed; inset: 0; overflow: hidden; display: flex; flex-direction: column; background: var(--paper); }
  /* Theming has two independent axes: Light/Dark (data-theme) sets the
     lightness ramp, and the color (data-accent) sets --hue, which all the
     neutral surfaces below derive from via hsl(). Money colors (surplus/
     deficit) and the warning amber are kept fixed/semantic, not hue-derived. */
  :root {
    color-scheme: light;
    --hue: 142;                    /* default green; overridden per data-accent */
    --paper:      hsl(var(--hue) 30% 90%);
    --card:       hsl(var(--hue) 35% 94%);
    --paper-line: hsl(var(--hue) 28% 76%);
    --ink:        hsl(var(--hue) 40% 14%);
    --ink-soft:   hsl(var(--hue) 22% 36%);
    --control-bg: #fff;            /* light inputs stay near-white */
    --stamp: #B8862E;
    --surplus: #2E6B4D;
    --deficit: #A93E2C;
    --warn-bg: #FBF3E0;
    --warn-line: #E8D6A8;
    /* Accent is hand-tuned per color theme below (green by default here). */
    --accent: #2E6B4D;
    --accent-hover: #21503A;
    --accent-ink: #FFFFFF;
    /* Corner-rounding scale — same regardless of theme/accent. Collapses what
       used to be ~11 near-duplicate one-off px values (2/3/4/5/6/7/8/10/12/13/14)
       scattered across selectors into 5 deliberate steps, so two visually-
       unrelated things never happen to round slightly differently by accident.
       --radius-pill is 999px rather than a fixed px so it stays a true full
       capsule regardless of the element's own height (old fixed values like
       8/10/12/13/14 were really just "half of whatever this thing's height is",
       computed by hand and prone to drifting out of sync with it). */
    --radius-xs: 2px;   /* dense table-row inputs/cards: bill rows, goal/debt cards */
    --radius-sm: 3px;   /* the default control radius — buttons, panels, cards */
    --radius-md: 6px;   /* slightly larger controls: swatches, segmented buttons */
    --radius-lg: 10px;  /* elevated surfaces: modals, tour/help panels, banners */
    --radius-pill: 999px; /* badges, chips, tags, progress-bar fills */
  }
  :root[data-theme="dark"] {
    /* color-scheme tells the engine to render native controls (select
       popups, checkboxes, range slider, date pickers, scrollbars) dark. */
    color-scheme: dark;
    --paper:      hsl(var(--hue) 22% 9%);
    --card:       hsl(var(--hue) 20% 14%);
    --paper-line: hsl(var(--hue) 18% 26%);
    --ink:        hsl(var(--hue) 18% 90%);
    --ink-soft:   hsl(var(--hue) 14% 62%);
    --control-bg: hsl(var(--hue) 25% 6%);
    --stamp: #D9A847;
    --surplus: #6FCF97;
    --deficit: #E07A68;
    --warn-bg: #2E2716;
    --warn-line: #4A3D1E;
  }

  /* Color themes: each sets the surface hue + a hand-tuned accent (so
     contrast is guaranteed regardless of the hsl-generated neutrals). Works
     in both Light and Dark. Yellow needs dark accent ink. */
  :root[data-accent="red"]    { --hue:6;   --accent:#C0392B; --accent-hover:#9E2E22; --accent-ink:#fff; }
  :root[data-accent="orange"] { --hue:28;  --accent:#C96A1E; --accent-hover:#A85617; --accent-ink:#fff; }
  :root[data-accent="yellow"] { --hue:46;  --accent:#C99A12; --accent-hover:#A87F0C; --accent-ink:#241E08; }
  :root[data-accent="green"]  { --hue:142; --accent:#2E6B4D; --accent-hover:#21503A; --accent-ink:#fff; }
  :root[data-accent="blue"]   { --hue:208; --accent:#2C6EA5; --accent-hover:#235984; --accent-ink:#fff; }
  :root[data-accent="purple"] { --hue:280; --accent:#6B4D9E; --accent-hover:#573E82; --accent-ink:#fff; }

  :root[data-theme="dark"] input,
  :root[data-theme="dark"] select,
  :root[data-theme="dark"] textarea { background: var(--control-bg); color: var(--ink); }
  :root[data-theme="dark"] .progress-fill,
  :root[data-theme="dark"] .cat-bar-fill { opacity: 0.4; }
  :root[data-theme="dark"] .scroll-panel,
  :root[data-theme="dark"] .per-account-chip,
  :root[data-theme="dark"] .pay-block,
  :root[data-theme="dark"] .progress-track,
  :root[data-theme="dark"] .cat-bar-track,
  :root[data-theme="dark"] .balance-chip:not(.consolidated),
  :root[data-theme="dark"] .check,
  :root[data-theme="dark"] .chip { background: var(--control-bg); }
  :root[data-theme="dark"] .month-title-input:focus { background: var(--control-bg); }
  .app { flex: 1; min-height: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; color: var(--ink); background: var(--paper); display:grid; grid-template-columns: 216px 1fr; }
  /* Block layouts (loading/error/classic) have no column split, so the whole
     .app scrolls instead of an inner column. */
  .app.app-plain { display:block; overflow-y:auto; padding:24px 20px 60px; }

  /* Classic layout: the original stacked top bands + horizontal tabs. */
  .app.layout-classic { display:block; overflow-y:auto; padding:24px 20px 60px; }
  .app.layout-classic .app-main { height:auto; overflow:visible; padding:0; min-width:0; }
  .app.layout-classic .app-header .due-chip { margin-left:auto; }
  .layout-classic .tabs { flex-direction:row; flex-wrap:wrap; gap:4px; border-bottom:1px solid var(--paper-line); margin-bottom:22px; }
  .layout-classic .tab-btn { width:auto; border-radius:0; padding:9px 14px; border-bottom:2px solid transparent; }
  .layout-classic .tab-btn:not(.active):hover { background:none; }
  .layout-classic .tab-btn.active { background:none; color:var(--ink); border-bottom:2px solid var(--stamp); }
  .layout-classic .tab-btn .tab-label { display:inline; }
  .screen-loading { padding: 60px 20px; text-align: center; font-family: ui-sans-serif, system-ui; }

  /* "grouped" layout: same sidebar rail as "sidebar", but the nav list is
     always clustered under permanent section headings (no ad-hoc drag-to-
     group). Reuses .sidebar/.tabs/.tab-btn — only the heading is new. */
  .nav-group-heading { font-size:10px; text-transform:uppercase; letter-spacing:0.6px; color:var(--ink-soft); font-weight:600; padding:12px 10px 4px; }
  .nav-group-heading:first-child { padding-top:2px; }
  /* flex-shrink:0 on the chevron + flex:1/min-width:0/text-align:left on
     the label span — without these, the longest heading ("Insights &
     reports", especially once it wraps to 2 lines in the sidebar's fixed
     216px column at low UI scale) sized its own box to its content rather
     than the remaining row width, and a wrapped line inside that undersized
     box rendered flush right instead of left. */
  .nav-group-heading-toggle { display:flex; align-items:center; gap:4px; width:100%; background:none; border:none; cursor:pointer; font-family:inherit; text-align:left; }
  .nav-group-heading-toggle svg { flex-shrink:0; }
  .nav-group-heading-toggle span { flex:1; min-width:0; text-align:left; }
  .nav-group-heading-toggle:hover { color:var(--ink); }

  /* "minimal" and "tabstrip" layouts: no sidebar column at all, single
     block-flow main column, thin top bar. */
  .app.layout-minimal, .app.layout-tabstrip { display:block; overflow-y:auto; padding:0; }
  .app.layout-minimal .app-main, .app.layout-tabstrip .app-main { height:auto; overflow:visible; padding:18px 24px 60px; }
  /* The topbar (and tabstrip's row) must span full-bleed and sit flush
     against the actual window edge when it sticks — but it lives inside
     .app-main's padded box like the rest of the tab content, so pull it
     back out to the edges with a negative margin rather than un-padding
     .app-main itself (that padding is still what spaces every tab's
     content below it). */
  .app.layout-minimal .minimal-topbar,
  .app.layout-tabstrip .tabstrip-sticky { margin: -18px -24px 18px; }
  .minimal-topbar { display:flex; align-items:center; gap:14px; padding:12px 24px; border-bottom:2px solid var(--ink); background:var(--card); position:sticky; top:0; z-index:20; }
  .minimal-brand { display:flex; align-items:center; gap:7px; font-family: Georgia, 'Iowan Old Style', serif; font-size:14.5px; flex-shrink:0; }
  .minimal-current-tab { font-size:12.5px; color:var(--ink-soft); padding-left:14px; border-left:1px solid var(--paper-line); }
  .minimal-palette-trigger { display:flex; align-items:center; gap:7px; background:var(--paper); border:1px solid var(--paper-line); border-radius:var(--radius-pill); padding:6px 12px; font-size:12.5px; color:var(--ink-soft); cursor:pointer; margin-left:auto; }
  .minimal-palette-trigger:hover { border-color:var(--accent); color:var(--ink); }
  .minimal-palette-trigger .kbd-hint { font-size:10.5px; opacity:0.6; }
  .minimal-total { font-size:14px; font-weight:700; }

  /* "tabstrip" layout: the minimal bar plus a scrollable horizontal row of
     the same icon+label tabs Classic uses, with a fade hint at each edge
     when the row overflows. Its scrollbar is always hidden (see the
     .tabstrip-row::-webkit-scrollbar rule near the top of this file) — it
     still scrolls via overflow-x:auto plus App.jsx's wheel-redirect,
     click-drag, and explicit scroll buttons. */
  /* Wraps the tabstrip's topbar + tab row as one sticky unit, so the two
     bars scroll together without a hardcoded pixel offset between them
     drifting out of sync (font/zoom changes would break a fixed top:Npx). */
  .tabstrip-sticky { position:sticky; top:0; z-index:20; }
  .tabstrip-sticky .minimal-topbar { position:static; }
  .tabstrip-row { flex:1; min-width:0; display:flex; gap:4px; overflow-x:auto; padding:8px 10px; border-bottom:1px solid var(--paper-line); background:var(--card); -webkit-mask-image:linear-gradient(to right, transparent, black 16px, black calc(100% - 16px), transparent); mask-image:linear-gradient(to right, transparent, black 16px, black calc(100% - 16px), transparent); }
  .tabstrip-row .tab-btn { width:auto; flex-shrink:0; border-radius:var(--radius-pill); padding:7px 13px; }
  .tabstrip-row .tab-btn .tab-label { display:inline; }
  /* Explicit left/right scroll buttons — a guaranteed way to move the row
     that doesn't depend on wheel-redirect or drag-panning both working in
     every WebKitGTK build/input setup; harmless (just a no-op click) when
     the row doesn't actually overflow. */
  .tabstrip-row-wrap { display:flex; align-items:stretch; border-bottom:1px solid var(--paper-line); background:var(--card); }
  .tabstrip-row-wrap .tabstrip-row { border-bottom:none; }
  .tabstrip-scroll-btn { flex:0 0 auto; display:flex; align-items:center; justify-content:center; width:28px; background:none; border:none; color:var(--ink-soft); cursor:pointer; padding:0 6px; }
  .tabstrip-scroll-btn:hover { color:var(--ink); background:var(--paper); }

  /* Layout shell: sticky sidebar rail + scrolling main column. */
  .sidebar { height:100%; overflow-y:auto; display:flex; flex-direction:column; background:var(--card); border-right:1px solid var(--paper-line); padding:16px 10px; z-index:20; }
  .brand { display:flex; align-items:center; gap:8px; padding:4px 4px 14px; }
  .brand-name { font-family: Georgia, 'Iowan Old Style', serif; font-size:15px; line-height:1.2; flex:1; min-width:0; }
  .sidebar-toggle { background:none; border:none; cursor:pointer; color:var(--ink-soft); padding:4px; border-radius:var(--radius-md); display:flex; }
  .sidebar-toggle:hover { background:var(--paper); color:var(--ink); }
  .sidebar-balances { margin-top:auto; padding-top:14px; border-top:1px solid var(--paper-line); display:flex; flex-direction:column; gap:9px; }
  .sb-balance { display:flex; align-items:center; gap:8px; }
  .sb-badge { flex:0 0 30px; width:30px; height:30px; border-radius:var(--radius-md); background:var(--paper); border:1px solid var(--paper-line); display:flex; align-items:center; justify-content:center; font-size:11px; font-weight:600; color:var(--ink); }
  .sb-badge.card { color:var(--accent); border-color:var(--accent); }
  .sb-balance-body { display:flex; flex-direction:column; gap:1px; min-width:0; }
  .sb-balance-name { font-size:11px; color:var(--ink-soft); display:flex; align-items:center; gap:5px; }
  .sb-balance-amt { font-size:14px; }
  .sb-balance-excl { font-size:10px; color:var(--ink-soft); }

  .app-main { height:100%; overflow-y:auto; min-width:0; padding:22px 24px 60px; }
  .topbar { display:flex; align-items:flex-start; justify-content:space-between; gap:16px; border-bottom:2px solid var(--ink); padding-bottom:14px; margin-bottom:14px; }
  .topbar-total { display:flex; flex-direction:column; gap:1px; }
  .topbar-total-label { font-size:10.5px; text-transform:uppercase; letter-spacing:0.5px; color:var(--ink-soft); }
  .topbar-total-amt { font-size:24px; font-weight:700; font-family: Georgia, 'Iowan Old Style', serif; }
  .topbar-total-excl { font-size:11px; color:var(--ink-soft); }
  .topbar-status { display:flex; align-items:center; gap:10px; flex-wrap:wrap; justify-content:flex-end; }

  /* Collapsed sidebar: icons only. Toggled by the button in the brand row. */
  .app.sidebar-collapsed { grid-template-columns: 58px 1fr; }
  .app.sidebar-collapsed .brand-name,
  .app.sidebar-collapsed .brand-icon,
  .app.sidebar-collapsed .tab-label,
  .app.sidebar-collapsed .nav-group-heading,
  .app.sidebar-collapsed .sb-balance-body { display:none; }
  .app.sidebar-collapsed .brand { justify-content:center; padding-left:0; padding-right:0; }
  .app.sidebar-collapsed .tab-btn { justify-content:center; gap:0; padding-left:0; padding-right:0; }
  /* Collapsed rail is short (icons only), so let it overflow visibly — an
     overflow-y:auto sidebar also clips x, which would cut off the tooltip. */
  .app.sidebar-collapsed .sidebar { overflow: visible; }
  .app.sidebar-collapsed .sb-balance { justify-content:center; position:relative; }
  /* Custom tooltip for collapsed account badges — avoids the native title
     tooltip, which leaves a grey artifact in the WebKitGTK webview. Faded
     in on a delay (matching how a native tooltip only appears after
     lingering, rather than popping instantly on every pass of the mouse)
     via opacity + transition-delay: the element exists at all times at
     opacity:0 so the delayed transition has something to animate from —
     :hover just reveals it after --tooltip-delay (Settings → Appearance,
     0.7s default; set from App.jsx), while leaving reverts to the base
     rule's undelayed transition so it disappears immediately. */
  .app.sidebar-collapsed .sb-balance::after {
    content: attr(data-tip);
    position:absolute; left:calc(100% + 10px); top:50%; transform:translateY(-50%);
    background:var(--ink); color:var(--paper); font-size:11.5px; white-space:nowrap;
    padding:5px 9px; border-radius:var(--radius-md); z-index:100; pointer-events:none;
    box-shadow:0 2px 8px rgba(0,0,0,0.25);
    opacity:0; transition:opacity .1s ease;
  }
  .app.sidebar-collapsed .sb-balance:hover::after { opacity:1; transition-delay:var(--tooltip-delay, .7s); }

  .app-header { display:flex; gap:14px; align-items:flex-start; border-bottom:2px solid var(--ink); padding-bottom:16px; margin-bottom:16px; }
  .app-header h1 { font-family: Georgia, 'Iowan Old Style', serif; font-size:26px; margin:0 0 4px; letter-spacing:0.2px; }
  .app-version { font-family: ui-monospace, monospace; font-size:12px; font-weight:400; color:var(--ink-soft); vertical-align:middle; margin-left:6px; }
  .update-badge { vertical-align:middle; margin-left:8px; background:var(--accent); color:#fff; border:none; border-radius:var(--radius-pill); padding:3px 10px; font-size:11.5px; font-weight:600; cursor:pointer; }
  .update-badge:hover { filter:brightness(1.06); }
  .tab-activity { margin:2px 2px 10px; font-size:11.5px; color:var(--ink-soft); font-style:italic; }
  .first-run-banner { display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; background:var(--card); border:1px solid var(--accent); border-radius:var(--radius-lg); padding:14px 16px; margin-bottom:16px; }
  .first-run-banner p { margin:4px 0 0; font-size:13px; color:var(--ink-soft); }
  .first-run-actions { display:flex; gap:8px; flex-wrap:wrap; }
  .shortcut-row { display:flex; align-items:center; gap:12px; padding:5px 0; }
  .shortcut-keys { display:flex; align-items:center; gap:4px; flex:0 0 150px; }
  .shortcut-plus { color:var(--ink-soft); font-size:11px; }
  .kbd { display:inline-block; min-width:18px; text-align:center; padding:2px 6px; font-family:ui-monospace, monospace; font-size:11px; color:var(--ink); background:var(--control-bg); border:1px solid var(--paper-line); border-bottom-width:2px; border-radius:var(--radius-md); }
  .debt-actions { display:flex; gap:8px; flex-wrap:wrap; }
  .balance-chip-excl { display:block; margin-top:3px; font-size:10.5px; color:var(--ink-soft); }
  .balance-chip-excl .mono { font-size:11px; }
  .tour-ring { position:fixed; z-index:10000; border-radius:var(--radius-lg); border:2px solid var(--accent); box-shadow:0 0 0 4px color-mix(in srgb, var(--accent) 28%, transparent), 0 0 0 9999px color-mix(in srgb, black 8%, transparent); transition:top .18s, left .18s, width .18s, height .18s; pointer-events:none; }
  .tour-card { position:fixed; max-width:calc(100vw - 16px); background:var(--card); color:var(--ink); border:1px solid var(--paper-line); border-radius:var(--radius-lg); padding:0 16px 12px; box-shadow:0 12px 40px rgba(0,0,0,0.35); z-index:10001; }
  .tour-drag { display:flex; align-items:center; gap:6px; margin:0 -16px 8px; padding:7px 12px; border-bottom:1px solid var(--paper-line); color:var(--ink-soft); font-size:11.5px; cursor:grab; user-select:none; }
  .tour-drag:active { cursor:grabbing; }
  .tour-close { position:absolute; top:5px; right:8px; background:none; border:none; color:var(--ink-soft); cursor:pointer; }
  .tour-progress { height:4px; background:var(--paper-line); border-radius:var(--radius-xs); overflow:hidden; margin-bottom:8px; }
  .tour-progress-fill { height:100%; background:var(--accent); border-radius:var(--radius-xs); transition:width .25s ease; }
  .tour-step-count { font-size:11px; text-transform:uppercase; letter-spacing:0.5px; color:var(--ink-soft); display:flex; align-items:center; gap:8px; }
  .tour-section { background:var(--accent); color:#fff; border-radius:var(--radius-pill); padding:2px 8px; font-size:10px; letter-spacing:0.3px; }
  .tour-chips { display:flex; flex-wrap:wrap; gap:4px; margin-bottom:8px; }
  .tour-chip { font-size:10px; padding:3px 8px; border-radius:var(--radius-pill); border:1px solid var(--paper-line); background:none; color:var(--ink-soft); cursor:pointer; }
  .tour-chip.active { background:var(--accent); color:#fff; border-color:var(--accent); }
  .tour-kbd-hint { color:var(--ink-soft); opacity:0.7; text-transform:none; letter-spacing:0; }
  .help-btn { width:22px; height:22px; border-radius:50%; border:1px solid var(--paper-line); background:var(--card); color:var(--ink-soft); font-size:12px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; }
  .help-btn:hover { border-color:var(--accent); color:var(--accent); }
  .layout-classic .app-header .help-btn { margin-left:8px; align-self:center; }
  .help-panel { position:fixed; top:70px; right:24px; width:300px; max-width:calc(100vw - 32px); background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-lg); padding:16px; box-shadow:0 12px 40px rgba(0,0,0,0.35); z-index:60; }
  .help-panel-close { position:absolute; top:8px; right:10px; background:none; border:none; color:var(--ink-soft); cursor:pointer; font-size:13px; }
  .help-panel-title { font-family:Georgia, serif; font-size:16px; margin:0 0 6px; }
  .help-panel-body { font-size:13px; line-height:1.5; color:var(--ink); margin:0 0 12px; }
  .tour-title { margin:4px 0 6px; font-family:Georgia, serif; font-size:17px; }
  .tour-body { margin:0 0 14px; font-size:13px; line-height:1.5; color:var(--ink); }
  .tour-actions { display:flex; align-items:center; gap:8px; }
  .changelog-preview { margin:8px 0; padding:10px 12px; background:var(--paper); border:1px solid var(--paper-line); border-radius:var(--radius-lg); }
  .changelog-body { margin:0; font-family:inherit; font-size:12.5px; line-height:1.5; color:var(--ink); white-space:pre-wrap; word-break:break-word; }
  .changelog-toggle { display:flex; align-items:center; gap:6px; margin-top:12px; cursor:pointer; user-select:none; }
  .changelog-history { margin-top:8px; max-height:340px; overflow:auto; }
  .changelog-entry { padding:8px 0; border-top:1px solid var(--paper-line); }
  .changelog-version { font-weight:600; margin-bottom:4px; color:var(--accent); }
  .update-progress { display:flex; align-items:center; gap:10px; margin-top:8px; }
  .update-progress-bar { flex:1; height:6px; background:var(--paper-line); border-radius:var(--radius-sm); overflow:hidden; }
  .update-progress-fill { width:40%; height:100%; background:var(--accent); border-radius:var(--radius-sm); animation:indeterminate 1.1s ease-in-out infinite; }
  @keyframes indeterminate { 0% { margin-left:-40%; } 100% { margin-left:100%; } }
  .due-chip { align-self:center; background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-pill); padding:6px 12px; font-size:12.5px; cursor:pointer; color:var(--ink); }
  .due-chip:hover { border-color:var(--stamp); }
  .due-chip-over { color:var(--deficit); font-weight:600; }
  .due-chip-soon { color:var(--stamp); }
  .due-chip-pace { color:var(--stamp); font-weight:600; }
  .overdue-pill { font-size:9.5px; text-transform:uppercase; letter-spacing:0.4px; color:var(--deficit); border:1px solid var(--deficit); border-radius:var(--radius-pill); padding:1px 6px; margin-left:6px; }
  .tagline { margin:0; color: var(--ink-soft); font-size:13px; }

  .balance-strip { display:flex; gap:10px; margin-bottom:18px; flex-wrap:wrap; }
  .balance-chip { display:flex; flex-direction:column; gap:2px; background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-sm); padding:8px 14px; min-width:140px; }
  .balance-chip.consolidated { background:var(--accent); border-color:var(--accent); text-align:center; align-items:center; }
  .balance-chip.consolidated .balance-chip-label { color:#C3D0B7; }
  .balance-chip.consolidated .balance-chip-excl { color:#C3D0B7; }
  .balance-chip.consolidated .surplus { color:#9FE3BC; }
  .balance-chip.consolidated .deficit { color:#F2A38F; }
  .balance-chip-label { font-size:10.5px; text-transform:uppercase; letter-spacing:0.5px; color:var(--ink-soft); }

  .tabs { display:flex; flex-direction:column; gap:2px; }
  .tab-btn { display:flex; align-items:center; gap:9px; width:100%; text-align:left; padding:9px 10px; background:none; border:none; border-radius:var(--radius-md); cursor:pointer; font-size:13.5px; color:var(--ink-soft); font-family: ui-sans-serif, system-ui; }
  .tab-btn:not(.active):hover { background:var(--paper); }
  .tab-btn.active { background:var(--accent); color:#fff; font-weight:600; }
  .tabs.reorder-mode { outline: 1px dashed var(--stamp); outline-offset: 4px; border-radius: 6px; }
  .tab-btn.reorderable { cursor: grab; }
  .tab-btn.reorderable:active { cursor: grabbing; }
  .tab-btn.dragging { opacity: 0.35; }
  .tab-btn.drag-over { box-shadow: inset 0 0 0 1.5px var(--accent); }
  .tab-grip { color: var(--stamp); flex-shrink: 0; }
  .tab-group { position:relative; }
  .tab-group-btn { position:relative; }
  .tab-group-chevron { margin-left:auto; flex-shrink:0; opacity:0.6; }
  .app.sidebar-collapsed .tab-group-chevron { display:none; }
  .tab-group-members { display:flex; flex-direction:column; gap:2px; padding-left:14px; margin-top:2px; }
  .app.sidebar-collapsed .tab-group-members { padding-left:0; }
  .tab-group-member { opacity:0.9; }
  .tab-group-rename-input { position:absolute; top:0; left:0; z-index:20; width:180px; font-size:13px; padding:7px 10px; border-radius:var(--radius-md); border:1px solid var(--accent); background:var(--card); color:var(--ink); font-family:inherit; box-shadow:0 4px 14px rgba(0,0,0,0.25); }

  .section-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; }
  .section-head h2 { font-family: Georgia, serif; font-size:19px; margin:0; }

  .btn-primary { display:flex; align-items:center; gap:6px; background:var(--accent); color:var(--accent-ink); border:none; padding:8px 13px; border-radius:var(--radius-sm); cursor:pointer; font-size:13px; }
  .btn-primary:hover { background: var(--accent-hover); }
  .btn-secondary { display:flex; align-items:center; gap:6px; background:none; border:1px dashed var(--ink-soft); color:var(--ink-soft); padding:6px 12px; border-radius:var(--radius-sm); cursor:pointer; font-size:12.5px; margin-top:6px; }
  .btn-secondary:hover { border-color: var(--ink); color: var(--ink); }
  .icon-btn { background:none; border:none; cursor:pointer; color:var(--ink-soft); padding:4px; display:flex; }
  .icon-btn:hover { color: var(--deficit); }
  .icon-btn:disabled { opacity:0.3; cursor:default; }
  .icon-btn:disabled:hover { color: var(--ink-soft); }

  .empty { color: var(--ink-soft); font-size:13.5px; font-style:italic; }
  .empty.small { font-size:12px; margin:4px 0 8px; }

  /* Small, out-of-the-way controls inline with "Add next month" — same
     pill language as the minimal layout's "Jump to a tab…" palette trigger,
     not a full-width search bar that's visible (and in the way) even when
     nobody's searching. Padding/font-size match .btn-primary so all three
     sit at the same height in the header row. */
  .month-header-actions { display:flex; align-items:center; gap:8px; }
  .month-search-trigger { box-sizing:border-box; height:33px; display:flex; align-items:center; gap:6px; background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-pill); padding:0 13px; font-size:13px; color:var(--ink-soft); cursor:pointer; font-family:inherit; }
  .month-search-trigger:hover { border-color:var(--accent); color:var(--ink); }
  .month-search-box { box-sizing:border-box; height:33px; display:flex; align-items:center; gap:6px; background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-pill); padding:0 8px 0 13px; max-width:280px; color:var(--ink-soft); }
  .month-search-box input { flex:1; min-width:0; border:none; background:none; font-size:13px; color:var(--ink); outline:none; font-family: ui-sans-serif, system-ui; }
  .month-search-box input::placeholder { color:var(--ink-soft); }
  /* Padding alone doesn't line a native <select> up with a <button> at the
     same padding/font-size — the platform select adds its own chrome (the
     dropdown arrow's reserved space, a UA-set min-height) on top. Strip
     that with appearance:none and a fixed height instead, plus a manual
     chevron since appearance:none also drops the native arrow. */
  /* Vertical padding doesn't reliably center a native <select>'s own text
     the way it does a <button> — use line-height matched to the box height
     instead (33px height minus the 1px top+bottom border). */
  .month-select { -webkit-appearance:none; appearance:none; box-sizing:border-box; height:33px; line-height:31px; font-size:13px; text-align:center; text-align-last:center; padding:0 26px 0 13px; border:1px solid var(--paper-line); border-radius:var(--radius-pill); background:var(--card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10' viewBox='0 0 10 10'%3E%3Cpath d='M2 3.5 L5 6.5 L8 3.5' stroke='%23888' stroke-width='1.3' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat right 10px center; color:var(--ink-soft); max-width:160px; cursor:pointer; }
  .month-select:hover { border-color:var(--accent); color:var(--ink); }
  .month-limit-row { display:flex; align-items:center; justify-content:space-between; gap:10px; margin:-6px 0 14px; font-size:12.5px; color:var(--ink-soft); }
  .month-limit-field { display:flex; align-items:center; gap:6px; }
  .month-limit-input { width:52px; padding:3px 6px; border:1px solid var(--paper-line); border-radius:var(--radius-sm); background:var(--card); color:var(--ink); font-size:12.5px; text-align:center; }
  .month-limit-showall { font-size:12px; padding:4px 10px; margin-top:0; }

  .stub-summary { display:flex; gap:6px; margin-right:12px; }
  .stub-summary-chip { font-size:11px; color:var(--ink-soft); background:var(--paper); border:1px solid var(--paper-line); border-radius:var(--radius-pill); padding:2px 8px; font-family:ui-monospace, monospace; }

  .btn-apply-debt { font-size:11px; padding:3px 8px; background:var(--accent); color:var(--accent-ink); border:none; border-radius:var(--radius-sm); cursor:pointer; white-space:nowrap; }
  .btn-apply-debt:hover { background:var(--accent-hover); }
  .debt-applied-badge { display:flex; align-items:center; gap:3px; font-size:11px; color:var(--surplus); white-space:nowrap; }

  .sticky-totals { background:var(--card); border-top:1px solid var(--paper-line); padding-top:4px; margin-top:16px; }

  .stub-row { display:flex; flex-direction:column; gap:10px; }
  .stub { background: var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-xs); }
  .stub-head { display:flex; align-items:center; gap:10px; padding:12px 14px; cursor:pointer; }
  .stub-title { display:flex; flex-direction:column; flex:1; }
  .stub-eyebrow { font-size:10.5px; letter-spacing:1px; text-transform:uppercase; color:var(--stamp); }
  .month-title-input {
    font-family: ui-sans-serif, system-ui, sans-serif; font-weight:700; font-size:15px; color:var(--ink);
    background:none; border:1px solid transparent; border-radius:var(--radius-sm); padding:2px 4px; margin:-2px -4px; width:220px;
  }
  .month-title-input:hover { border-color: var(--paper-line); }
  .month-title-input:focus { border-color: var(--stamp); background:var(--control-bg); outline:none; }
  .stub-balance { display:flex; flex-direction:column; align-items:flex-end; margin-right:8px; }
  .stub-label { font-size:10.5px; color:var(--ink-soft); }
  .amount { font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-weight:600; font-size:15px; }
  .amount.surplus, .surplus { color: var(--surplus); }
  .amount.deficit, .deficit { color: var(--deficit); }

  .stub-body { padding:6px 14px 18px 14px; border-top:1px solid var(--paper-line); }
  .block-title { display:flex; align-items:center; gap:6px; font-size:12.5px; text-transform:uppercase; letter-spacing:0.6px; color:var(--ink-soft); margin:16px 0 8px; }
  .block-title-row { display:flex; align-items:center; justify-content:space-between; margin:16px 0 0; }
  .block-title-row .block-title { margin:0 0 8px; }
  .sub-title { display:flex; align-items:center; gap:5px; font-size:11px; text-transform:uppercase; letter-spacing:0.4px; color:var(--stamp); margin:10px 0 6px; }

  .per-account-row { display:flex; gap:10px; margin:6px 0 14px; flex-wrap:wrap; }
  .per-account-chip { display:flex; flex-direction:column; background:var(--control-bg); border:1px solid var(--paper-line); border-radius:var(--radius-sm); padding:7px 12px; font-size:13px; gap:2px; }

  .pay-grid { display:grid; grid-template-columns:1fr 1fr; gap:16px; margin:14px 0; }
  .pay-stack { display:flex; flex-direction:column; gap:8px; margin:14px 0; }
  .month-section { background:var(--control-bg); border:1px solid var(--paper-line); border-radius:var(--radius-sm); margin-top:14px; }
  .pay-block { background:var(--control-bg); border:1px solid var(--paper-line); border-radius:var(--radius-sm); }
  .pay-block-head { display:flex; align-items:center; gap:8px; padding:10px 12px; cursor:pointer; user-select:none; }
  .pay-block-head:hover { background: var(--card); border-radius:var(--radius-sm); }
  .pay-block-label { flex:1; font-size:13px; font-weight:600; text-transform:uppercase; letter-spacing:0.5px; color:var(--ink-soft); }
  .pay-block-total { font-size:14px; color:var(--ink); }
  .pay-block-body { padding:0 12px 12px; border-top:1px solid var(--paper-line); }

  .grid-2 { display:grid; grid-template-columns:1fr 1fr; gap:12px; margin:10px 0; }
  .grid-3 { display:grid; grid-template-columns:1fr 1fr 1fr; gap:12px; margin:10px 0; }
  .field { display:flex; flex-direction:column; font-size:12px; color:var(--ink-soft); gap:4px; }
  .field input, .field select { font-family: ui-monospace, monospace; padding:7px 8px; border:1px solid var(--paper-line); border-radius:var(--radius-xs); background:var(--control-bg); font-size:13px; }

  .ledger-row { display:flex; align-items:center; gap:8px; padding:7px 0; border-bottom:1px solid var(--paper-line); }
  .ledger-row.totals-row { font-size:13px; justify-content:space-between; border-bottom:none; border-top:1px dashed var(--paper-line); padding-top:9px; }
  .ledger-row.totals-row.final { font-weight:700; border-top:2px solid var(--ink); margin-top:4px; }
  .row-name { flex:1; font-size:13.5px; display:flex; align-items:center; gap:6px; }
  .mono { font-family: ui-monospace, monospace; }
  .small-label { font-size:11px; color:var(--ink-soft); }
  .link-btn { background:none; border:none; padding:0; font:inherit; color:var(--ink); cursor:pointer; border-radius:var(--radius-xs); }
  .link-btn:hover { color:var(--accent); text-decoration:underline; }

  .slot-pill { font-size:10px; background:var(--paper); border:1px solid var(--paper-line); border-radius:var(--radius-pill); padding:1px 6px; color:var(--ink-soft); }
  .chip-slot { font-size:9.5px; opacity:0.6; }

  .check { width:22px; height:22px; border:2px solid var(--ink-soft); border-radius:var(--radius-md); background:var(--control-bg); display:flex; align-items:center; justify-content:center; cursor:pointer; color:var(--surplus); flex-shrink:0; }
  .check:hover { border-color:var(--surplus); }
  .check.checked { background:var(--surplus); border-color:var(--surplus); color:#fff; }
  .check svg { flex-shrink:0; }

  .scroll-panel {
    max-height: 260px;
    overflow-y: auto;
    border: 1px solid var(--paper-line);
    border-radius: 3px;
    padding: 2px 8px;
    background: var(--control-bg);
    scrollbar-width: thin;
  }
  .scroll-panel .ledger-row:last-child { border-bottom: none; }
  .scroll-panel::-webkit-scrollbar { width: 8px; }
  .scroll-panel::-webkit-scrollbar-thumb { background: var(--paper-line); border-radius: 4px; }
  /* Overview's cards scroll (still contained by the setting above) but skip
     the visible track — a small dashboard card looks cluttered with one. */
  .overview-scroll { border: none; padding: 0; background: none; scrollbar-width: none; }
  .overview-scroll::-webkit-scrollbar { display: none; }
  .scroll-panel-empty { padding: 6px 0; }
  .scroll-panel-label { display:flex; align-items:center; gap:4px; font-size:10.5px; color:var(--ink-soft); text-transform:uppercase; letter-spacing:0.4px; padding:4px 0 2px; }
  .amount-input { width:90px; font-family:ui-monospace, monospace; text-align:right; padding:6px 7px; border:1px solid var(--paper-line); border-radius:var(--radius-xs); background:var(--control-bg); }
  /* Custom popup calendar (DateInput in Shared.jsx) — not the native
     <input type="date">, which pulls up WebKitGTK's own GTK-styled picker
     rather than anything resembling a Windows-style calendar flyout. */
  .date-input { width:148px; flex-shrink:0; display:flex; align-items:center; gap:6px; font-family:ui-monospace, monospace; font-size:12px; padding:6px 8px; border:1px solid var(--paper-line); border-radius:var(--radius-xs); background:var(--control-bg); color:var(--ink); cursor:pointer; text-align:left; }
  .date-input:hover { border-color:var(--accent); }
  .date-input span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .date-input-placeholder { color:var(--ink-soft); }
  /* Portalled to document.body (see DateInput in Shared.jsx) and positioned
     via inline top/left in viewport coordinates — position:fixed, not
     relative to whatever card happens to contain the trigger button, so it
     floats above every other surface instead of getting clipped by a
     scrollable/overflow-hidden ancestor. */
  .date-picker-popup { position:fixed; z-index:200; width:236px; background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-lg); box-shadow:0 12px 32px rgba(0,0,0,0.28); padding:10px; }
  .date-picker-header { display:flex; align-items:center; justify-content:space-between; margin-bottom:8px; }
  .date-picker-month { font-size:12.5px; font-weight:600; color:var(--ink); }
  .date-picker-nav { background:none; border:none; color:var(--ink-soft); cursor:pointer; padding:3px; border-radius:var(--radius-sm); display:flex; }
  .date-picker-nav:hover { background:var(--paper); color:var(--ink); }
  .date-picker-weekdays { display:grid; grid-template-columns:repeat(7, 1fr); font-size:10px; text-transform:uppercase; letter-spacing:0.3px; color:var(--ink-soft); text-align:center; margin-bottom:2px; }
  .date-picker-grid { display:grid; grid-template-columns:repeat(7, 1fr); gap:1px; }
  .date-picker-day { aspect-ratio:1; display:flex; align-items:center; justify-content:center; font-size:12px; background:none; border:none; border-radius:50%; color:var(--ink); cursor:pointer; }
  .date-picker-day:hover:not(:disabled) { background:var(--paper); }
  .date-picker-day.outside { color:var(--ink-soft); opacity:0.4; cursor:default; }
  .date-picker-day.today:not(.selected) { border:1px solid var(--accent); color:var(--accent); }
  .date-picker-day.selected { background:var(--accent); color:var(--accent-ink); font-weight:600; }
  .date-picker-footer { display:flex; justify-content:space-between; margin-top:8px; padding-top:8px; border-top:1px solid var(--paper-line); }
  .date-picker-today-btn, .date-picker-clear-btn { background:none; border:none; color:var(--accent); font-size:12px; cursor:pointer; padding:2px 4px; }
  .date-picker-clear-btn { color:var(--ink-soft); }
  .date-picker-today-btn:hover, .date-picker-clear-btn:hover { text-decoration:underline; }
  .day-input { width:60px; font-family:ui-monospace, monospace; text-align:center; padding:6px; border:1px solid var(--paper-line); border-radius:var(--radius-xs); background:var(--control-bg); }
  .text-input { flex:1; width:100%; padding:6px 8px; border:1px solid var(--paper-line); border-radius:var(--radius-xs); background:var(--control-bg); font-size:13px; box-sizing:border-box; }
  .tag-input { flex:0 0 110px; }
  .account-select { font-size:12px; padding:6px 7px; border:1px solid var(--paper-line); border-radius:var(--radius-xs); background:var(--control-bg); max-width:150px; }

  .quick-add { display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-top:8px; font-size:12px; color:var(--ink-soft); }
  .chip { display:flex; align-items:center; gap:4px; background:var(--control-bg); border:1px solid var(--paper-line); border-radius:var(--radius-pill); padding:4px 10px; font-size:12px; cursor:pointer; color:var(--ink); }
  .chip:hover { border-color: var(--stamp); }
  .chip.active { background:var(--accent); color:#fff; border-color:var(--accent); }

  .card-list { display:flex; flex-direction:column; gap:10px; }
  .bill-card { display:grid; grid-template-columns:1fr 1fr 92px 90px 120px 100px 36px 28px; gap:8px; align-items:center; background:var(--card); border:1px solid var(--paper-line); padding:10px; border-radius:var(--radius-xs); }
  .due-day-cell { display:flex; flex-direction:column; gap:4px; }
  .due-day-slot { display:flex; align-items:center; gap:4px; }
  .due-day-tag { font-size:10px; font-weight:600; color:var(--ink-soft); width:16px; flex:0 0 16px; }
  .due-day-cell .day-input { width:56px; }
  .bill-card-header { background:none; border:none; font-size:11px; color:var(--ink-soft); text-transform:uppercase; letter-spacing:0.4px; padding:0 10px; }
  .bill-card select { padding:6px; border:1px solid var(--paper-line); border-radius:var(--radius-xs); background:var(--control-bg); font-size:12.5px; width:100%; }
  .slot-checks { display:flex; flex-direction:column; gap:2px; font-size:11.5px; color:var(--ink-soft); }
  .slot-checks label { display:flex; align-items:center; gap:5px; cursor:pointer; }
  .slot-checks input { cursor:pointer; }
  .bill-group { margin-bottom:6px; }
  .bill-group-head { display:flex; align-items:center; gap:8px; padding:8px 10px; cursor:pointer; user-select:none; font-weight:600; font-size:13px; }
  .bill-group-head:hover { background:var(--card); border-radius:var(--radius-sm); }
  .bill-group-name { flex:1; }
  .bill-group-count { font-size:11px; color:var(--ink-soft); background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-pill); padding:1px 8px; }

  .goal-card, .debt-card { background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-xs); padding:14px; }
  .consolidated-card { background:var(--accent); border-color:var(--accent); color:#fff; }
  .consolidated-card .amount.surplus { color:#9FE3BC; }
  .consolidated-card .amount.deficit { color:#F2A38F; }
  .debt-top { display:flex; gap:8px; align-items:center; margin-bottom:4px; }

  .progress-track { position:relative; height:26px; background:var(--control-bg); border:1px solid var(--paper-line); border-radius:var(--radius-pill); overflow:hidden; margin-top:6px; }
  .progress-fill { position:absolute; left:0; top:0; bottom:0; background:var(--stamp); opacity:0.55; }
  .progress-label { position:relative; z-index:1; font-size:12px; line-height:26px; padding-left:10px; color:var(--ink); }

  .history-table { width:100%; margin-top:12px; font-size:12.5px; border-collapse:collapse; }
  .history-table th { text-align:right; color:var(--ink-soft); font-weight:500; padding:5px 6px; border-bottom:1px solid var(--ink); }
  .history-table th:first-child, .history-table td:first-child { text-align:left; }
  .history-table td { text-align:right; padding:5px 6px; border-bottom:1px solid var(--paper-line); }
  .history-total-row td { font-weight:700; border-top:2px solid var(--ink); border-bottom:none; }
  .history-total-row td:first-child { text-align:left; }
  .history-group-row { cursor:pointer; }
  .history-group-row td { font-weight:600; color:var(--ink); border-top:1px solid var(--paper-line); }
  .history-group-row:hover td { background:var(--control-bg); }
  .history-group-label { display:flex; align-items:center; gap:5px; text-align:left; }

  .insight-card { background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-sm); padding:14px; margin-bottom:18px; }
  .overview-eyebrow { font-size:11px; letter-spacing:.05em; text-transform:uppercase; color:var(--ink-soft); font-weight:600; }
  .overview-heading { margin:4px 0 0; font-size:26px; font-family: Georgia, serif; }
  .overview-grid-top { display:grid; grid-template-columns:2fr 1fr; gap:16px; margin-bottom:2px; }
  .overview-grid-bottom { display:grid; grid-template-columns:repeat(auto-fill, minmax(240px, 1fr)); gap:16px; margin-top:16px; }
  .overview-card-wide { display:flex; flex-direction:column; }
  .overview-card-label { font-size:11px; letter-spacing:.04em; text-transform:uppercase; color:var(--ink-soft); font-weight:600; }
  .collapsible { background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-sm); margin-bottom:12px; }
  .collapsible-head { display:flex; align-items:center; gap:8px; width:100%; background:none; border:none; cursor:pointer; padding:11px 14px; color:var(--ink); text-align:left; }
  .collapsible-title { display:flex; align-items:center; gap:6px; font-size:12.5px; text-transform:uppercase; letter-spacing:0.6px; color:var(--ink-soft); }
  .collapsible.open .collapsible-title { color:var(--ink); }
  .collapsible-right { margin-left:auto; font-size:12.5px; color:var(--ink-soft); }
  .collapsible-body { padding:0 14px 14px; }
  .cat-group { margin:0 0 10px; background:var(--paper); }
  .cat-group .collapsible-head { padding:8px 12px; }
  .cat-group .collapsible-body { padding:0 12px 10px; }
  .cat-group-dropzone { border-radius:var(--radius-sm); transition:outline-color 0.1s; outline:1.5px dashed transparent; outline-offset:2px; }
  .cat-group-dropzone.drag-over { outline-color:var(--accent); }
  .cat-drag-handle { cursor:grab; color:var(--ink-soft); display:flex; }
  .cat-drag-handle:active { cursor:grabbing; }
  .cat-row-dragging { opacity:0.4; }
  .month-summary { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; }
  .ms-cell { display:flex; flex-direction:column; gap:1px; flex:1 1 90px; background:var(--paper); border:1px solid var(--paper-line); border-radius:var(--radius-md); padding:8px 12px; }
  .ms-cell.ms-end { background:var(--card); border-color:var(--stamp); }
  .ms-label { font-size:10px; text-transform:uppercase; letter-spacing:0.5px; color:var(--ink-soft); }
  .ms-val { font-size:15px; }
  .networth-row { display:flex; align-items:stretch; gap:10px; margin-bottom:18px; flex-wrap:wrap; }
  .networth-card { display:flex; flex-direction:column; gap:4px; background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-sm); padding:10px 16px; min-width:120px; }
  .networth-card.networth-total { background:var(--accent); border-color:var(--accent); }
  .networth-total .networth-label { color:#C3D0B7; }
  .networth-total .surplus { color:#9FE3BC; }
  .networth-total .deficit { color:#F2A38F; }
  .networth-label { font-size:10.5px; text-transform:uppercase; letter-spacing:0.5px; color:var(--ink-soft); }
  .networth-op { display:flex; align-items:center; font-size:18px; color:var(--ink-soft); }
  /* aspect-ratio (matching the 640x120 viewBox exactly) instead of a fixed
     height lets the default uniform SVG scaling fill the full width with
     no distortion and no letterboxing — width alone still drives the
     rendered size, height just follows proportionally. Replaces a fixed
     height:120px that was paired with preserveAspectRatio="none" on the
     <svg> itself; that combination is exactly what stretched every dot
     into an ellipse whenever the container's actual width didn't happen to
     equal 640px (see Sparkline's comment in Shared.jsx). */
  .spark-wrap { position:relative; }
  .sparkline { width:100%; aspect-ratio: 640 / 120; display:block; }
  .spark-dot-hit { fill:transparent; cursor:default; }
  .spark-tooltip { position:absolute; transform:translate(-50%, -130%); background:var(--ink); color:var(--paper); font-size:11.5px; white-space:nowrap; padding:5px 9px; border-radius:var(--radius-md); pointer-events:none; box-shadow:0 2px 8px rgba(0,0,0,0.25); z-index:5; }
  .spark-line { stroke:var(--stamp); stroke-width:2; vector-effect:non-scaling-stroke; }
  .spark-zero { stroke:var(--paper-line); stroke-width:1; stroke-dasharray:3 3; vector-effect:non-scaling-stroke; }
  .spark-dot { fill:var(--stamp); }
  .spark-dot.deficit-dot { fill:var(--deficit); }
  .spark-legend { display:flex; justify-content:space-between; font-size:12px; color:var(--ink-soft); margin-top:8px; }
  .spark-line-projected { stroke:var(--accent); stroke-dasharray:5 4; opacity:0.75; }
  .spark-dot-projected { opacity:0.55; }
  .spark-divider { stroke:var(--paper-line); stroke-width:1; vector-effect:non-scaling-stroke; }
  .spark-line-secondary { stroke:color-mix(in srgb, var(--accent) 55%, transparent); stroke-width:1.75; stroke-dasharray:2 3; vector-effect:non-scaling-stroke; }
  .spark-dot-secondary { fill:color-mix(in srgb, var(--accent) 55%, transparent); }
  .spark-series-legend { display:flex; gap:14px; font-size:11px; color:var(--ink-soft); margin-top:4px; }
  .spark-legend-swatch { display:inline-block; width:12px; height:2px; background:var(--stamp); margin-right:4px; vertical-align:middle; }
  .spark-legend-swatch-secondary { background:color-mix(in srgb, var(--accent) 55%, transparent); }
  .forecast-table { margin-top:10px; }
  .forecast-table .ledger-row { display:flex; justify-content:space-between; }
  .cat-row { display:flex; align-items:center; gap:12px; padding:5px 0; }
  .cat-row-group { border-bottom:1px solid var(--paper-line); }
  .cat-row-group:last-child { border-bottom:none; }
  .cat-row-group .cat-row { border-bottom:none; padding-bottom:2px; }
  .budget-trend-row { display:flex; align-items:center; gap:10px; padding:0 0 6px 152px; }
  .cat-name-group { display:flex; align-items:center; gap:3px; background:none; border:none; padding:0; cursor:pointer; color:inherit; text-align:left; }
  .budget-group-members { padding:0 0 8px 152px; display:flex; flex-direction:column; gap:3px; }
  .budget-group-member { display:flex; justify-content:space-between; gap:10px; font-size:12px; color:var(--ink-soft); max-width:260px; }
  .budget-history-dots { display:inline-flex; gap:3px; }
  .budget-history-dot { width:7px; height:7px; border-radius:50%; display:inline-block; background:var(--surplus); }
  .budget-history-dot.over { background:var(--deficit); }
  .pace-alert-banner { background:color-mix(in srgb, var(--deficit) 12%, var(--card)); border:1px solid color-mix(in srgb, var(--deficit) 35%, transparent); border-radius:var(--radius-lg); padding:12px 14px; margin-bottom:16px; }
  .table-scroll { overflow-x:auto; -webkit-overflow-scrolling:touch; }
  .budget-grid { border-collapse:collapse; font-size:12px; }
  .budget-grid th, .budget-grid td { padding:5px 8px; border:1px solid var(--paper-line); text-align:center; white-space:nowrap; }
  .budget-grid th { color:var(--ink-soft); font-weight:600; font-size:11px; text-transform:uppercase; letter-spacing:0.3px; }
  .budget-grid th:first-child, .budget-grid td.budget-grid-cat { text-align:left; position:sticky; left:0; background:var(--card); z-index:1; }
  .budget-grid-input { width:70px; text-align:right; background:var(--control-bg); border:1px solid var(--paper-line); border-radius:var(--radius-sm); padding:3px 5px; font-size:12px; color:var(--ink); }
  .budget-grid-actual { display:block; font-size:10px; color:var(--ink-soft); margin-top:2px; }
  .budget-grid-cell.over .budget-grid-actual { color:var(--deficit); font-weight:600; }
  .cat-name { flex:0 0 140px; font-size:13px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .cat-bar-track { flex:1; height:14px; background:var(--control-bg); border:1px solid var(--paper-line); border-radius:var(--radius-pill); overflow:hidden; }
  .cat-bar-fill { height:100%; background:var(--stamp); opacity:0.55; }
  .cat-bar-fill.under { background:var(--surplus); }
  .cat-bar-fill.over { background:var(--deficit); opacity:0.7; }
  .budget-add { gap:8px; margin-top:10px; padding-top:10px; border-top:1px dashed var(--paper-line); }
  .budget-add .text-input { flex:0 0 160px; }
  .budget-add .btn-secondary { margin-top:0; }
  /* "Monthly $" placeholder was clipped in the default 90px .amount-input —
     wide enough to actually show it plus a real amount alongside it. */
  .budget-add .amount-input { width:120px; }
  .combined-budget-mode { flex-shrink:0; }
  .cat-amount { flex:0 0 90px; text-align:right; font-size:13px; }
  .cat-total { border-top:1px solid var(--ink); margin-top:6px; padding-top:8px; font-weight:700; }

  .backup-row { display:flex; align-items:center; gap:10px; margin-bottom:6px; }
  .backup-folder { display:flex; align-items:center; gap:10px; margin:10px 0 4px; color:var(--ink-soft); flex-wrap:wrap; }
  .backup-folder .btn-secondary { margin-top:0; }
  .seg-group { display:flex; gap:0; border:1px solid var(--paper-line); border-radius:var(--radius-md); overflow:hidden; }
  .seg-btn { display:flex; align-items:center; gap:5px; padding:6px 11px; background:var(--card); border:none; border-right:1px solid var(--paper-line); cursor:pointer; font-size:12.5px; color:var(--ink-soft); font-family:ui-sans-serif, system-ui; }
  .seg-btn:last-child { border-right:none; }
  .seg-btn:hover { color:var(--ink); }
  .seg-btn.selected { background:var(--accent); color:var(--accent-ink); }
  .transfer-row { display:flex; align-items:center; gap:8px; }
  .transfer-arrow { color:var(--ink-soft); flex-shrink:0; }
  .transfer-arrow.warn { color:var(--deficit); }
  .transfer-savings-tag { display:flex; align-items:center; justify-content:center; flex:0 0 110px; color:var(--accent); }
  .goal-group { margin-bottom:6px; }
  .goal-group-head { display:flex; justify-content:space-between; align-items:center; gap:8px; padding:4px 2px; font-weight:600; font-size:13px; border-bottom:1px solid var(--paper-line); margin-bottom:2px; }
  .contribution-row { padding-left:14px; }
  /* Purely informational ("this account isn't counted"), not a warning or
     a status to flag — no pill/border/background at all now, just a small
     muted label, same treatment as .balance-chip-excl/.sb-balance-excl
     right next to it rather than a badge that reads as an alert. */
  .excluded-tag { font-size:9.5px; text-transform:uppercase; letter-spacing:0.4px; color:var(--stamp); margin-left:6px; vertical-align:middle; }
  .cat-source-badges { display:flex; gap:6px; flex-wrap:wrap; padding:0 0 6px 0; }
  .source-badge { font-size:9.5px; text-transform:uppercase; letter-spacing:0.3px; color:var(--ink-soft); background:var(--control-bg); border:1px solid var(--paper-line); border-radius:var(--radius-pill); padding:1px 7px; }
  .exclude-toggle { display:flex; align-items:center; gap:6px; font-size:12px; color:var(--ink-soft); cursor:pointer; padding:7px 0; }
  .tab-visibility-groups { margin-top:6px; }
  .tab-visibility-row { display:flex; align-items:center; gap:12px; padding:7px 0; border-bottom:1px solid var(--paper-line); }
  .tab-visibility-row:last-child { border-bottom:none; }
  .tab-visibility-heading { flex:0 0 110px; font-size:10px; text-transform:uppercase; letter-spacing:0.4px; color:var(--ink-soft); }
  .tab-visibility-chips { display:flex; flex-wrap:wrap; gap:8px; flex:1; }
  .tab-visibility-chip { opacity:0.55; }
  .tab-visibility-chip.active { opacity:1; }
  .cat-row.selectable { cursor:pointer; border-radius:var(--radius-sm); }
  .cat-row.selectable:hover { background:var(--card); }
  .cat-row.selected { background:var(--card); }
  .cat-row.selected .cat-name { font-weight:600; color:var(--ink); }
  .cat-row.selected .cat-amount { font-weight:700; color:var(--accent); font-size:15px; }
  /* When enabled, scrolling stays inside a section instead of chaining to the page. */
  :root[data-contain-scroll="true"] .scroll-panel { overscroll-behavior: contain; }
  .drag-handle { display:inline-flex; align-items:center; color:var(--ink-soft); cursor:grab; padding:2px; flex-shrink:0; }
  .drag-handle:active { cursor:grabbing; color:var(--accent); }
  .goal-card.dragging, .debt-card.dragging { opacity:0.4; }
  .goal-card.drag-over, .debt-card.drag-over { box-shadow:0 -3px 0 var(--accent); }
  :root[data-dragging="1"] { cursor:grabbing; }
  :root[data-dragging="1"] * { user-select:none !important; }
  .profile-pick-row { display:flex; gap:14px; justify-content:center; flex-wrap:wrap; margin-top:6px; }
  .profile-pick { min-width:140px; padding:18px 22px; font-size:15px; font-weight:600; font-family:Georgia, serif; background:var(--card); color:var(--ink); border:1px solid var(--paper-line); border-radius:var(--radius-md); cursor:pointer; }
  .profile-pick:hover { border-color:var(--accent); color:var(--accent); }
  .swatch-row { display:flex; gap:8px; }
  .swatch { width:26px; height:26px; border-radius:var(--radius-md); border:2px solid var(--paper-line); cursor:pointer; padding:0; transition:transform 0.08s; }
  .swatch:hover { transform:scale(1.1); }
  .swatch.selected { border-color:var(--ink); box-shadow:0 0 0 2px var(--paper), 0 0 0 4px var(--ink); }
  .backup-folder-path { font-size:12px; max-width:360px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-sm); padding:4px 8px; }
  .backup-msg { font-size:12px; color:var(--ink-soft); }
  .backup-group { margin-top:12px; }
  .backup-group-label { display:flex; align-items:center; gap:8px; font-family: Georgia, serif; font-size:14px; margin:0; color:var(--ink); border-bottom:1px solid var(--paper-line); padding-bottom:3px; }
  .backup-group-toggle { display:flex; align-items:center; gap:6px; flex:1; cursor:pointer; user-select:none; }
  .backup-group-toggle:hover { color:var(--stamp); }
  .backup-group-label .btn-secondary { margin-top:0; }
  .backup-group-count { font-family: ui-monospace, monospace; font-size:11px; color:var(--ink-soft); background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-pill); padding:1px 8px; }
  .backup-archive-icon { color:var(--ink-soft); }
  .retention-toggle { display:flex; align-items:center; gap:6px; font-size:13px; color:var(--ink-soft); cursor:pointer; }
  .ledger-row.over { box-shadow:inset 3px 0 0 var(--deficit); padding-left:8px; }
  .bank-row-desc { flex:2 1 180px; min-width:0; font-size:12.5px; color:var(--ink-soft); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .history-search { display:flex; align-items:center; gap:8px; max-width:340px; color:var(--ink-soft); }
  .history-day { font-size:12px; font-weight:600; color:var(--ink-soft); margin:18px 0 2px; }
  .history-entry { display:flex; align-items:center; gap:10px; padding:6px 0; border-bottom:1px solid var(--paper-line); flex-wrap:wrap; }
  .history-time { font-size:11.5px; color:var(--ink-soft); flex:0 0 42px; }
  .history-title { flex:1 1 260px; min-width:0; display:flex; align-items:center; gap:6px; background:none; border:none; padding:3px 0; font:inherit; font-size:13px; color:var(--ink); text-align:left; cursor:pointer; }
  .history-title:disabled { cursor:default; }
  .history-text { overflow-wrap:anywhere; }
  .history-entry.reverted .history-text { text-decoration:line-through; color:var(--ink-soft); }
  .history-actions { display:flex; gap:6px; }
  .history-actions .btn-secondary { margin-top:0; padding:4px 9px; font-size:11.5px; }
  .history-details { margin:0; padding:6px 0 8px 70px; border-bottom:1px solid var(--paper-line); font-size:12px; color:var(--ink-soft); }
  .history-details li { margin:2px 0; overflow-wrap:anywhere; }
  .due-date-hint { font-size:12px; color:var(--stamp); background:var(--warn-bg); border:1px solid var(--warn-line); border-radius:var(--radius-sm); padding:6px 10px; margin:10px 0 0; }
  .month-toolbar { display:flex; gap:8px; margin:10px 0 0; }
  .month-toolbar .btn-secondary { margin-top:0; }
  .saving-pill { position:fixed; top:12px; right:14px; z-index:50; background:var(--ink); color:var(--paper); font-size:12px; padding:5px 12px; border-radius:var(--radius-pill); opacity:0.9; box-shadow:0 1px 4px rgba(0,0,0,0.2); }

  .toast-stack { position:fixed; bottom:18px; right:18px; z-index:100; display:flex; flex-direction:column; gap:8px; max-width:360px; }
  .toast { display:flex; align-items:center; gap:8px; background:var(--ink); color:var(--paper); font-size:13px; padding:10px 12px; border-radius:var(--radius-md); box-shadow:0 2px 8px rgba(0,0,0,0.25); cursor:pointer; }
  .toast span { flex:1; }
  .toast-close { opacity:0.6; }
  .toast-action { background:rgba(255,255,255,0.18); color:inherit; border:1px solid rgba(255,255,255,0.45); border-radius:var(--radius-sm); padding:3px 10px; font-size:12px; font-weight:600; cursor:pointer; white-space:nowrap; }
  .toast-action:hover { background:rgba(255,255,255,0.3); }
  .toast-success { background:var(--surplus); }
  .toast-error { background:var(--deficit); }

  .modal-backdrop { position:fixed; inset:0; z-index:110; background:rgba(30,43,34,0.45); display:flex; align-items:center; justify-content:center; padding:20px; }
  .modal-card { background:var(--card); border:1px solid var(--paper-line); border-radius:var(--radius-lg); padding:20px; max-width:440px; box-shadow:0 6px 24px rgba(0,0,0,0.3); }
  .modal-message { margin:0 0 16px; font-size:14px; color:var(--ink); line-height:1.5; }
  .modal-actions { display:flex; justify-content:flex-end; gap:10px; }
  .update-modal-card { max-width:520px; max-height:80vh; overflow-y:auto; }
  .palette-backdrop { align-items:flex-start; padding-top:14vh; }
  .palette-card { padding:0; width:100%; max-width:420px; overflow:hidden; }
  .palette-search { display:flex; align-items:center; gap:8px; padding:12px 14px; border-bottom:1px solid var(--paper-line); color:var(--ink-soft); }
  .palette-input { flex:1; background:none; border:none; outline:none; font-size:14px; color:var(--ink); font-family:inherit; }
  .palette-list { max-height:320px; overflow-y:auto; padding:6px; }
  .palette-item { display:flex; align-items:center; gap:10px; width:100%; text-align:left; padding:8px 10px; border-radius:var(--radius-lg); background:none; border:none; cursor:pointer; font-size:13px; color:var(--ink); }
  .palette-item.active, .palette-item:hover { background:var(--accent); color:var(--accent-ink); }
  .palette-empty { padding:10px 14px; margin:0; }
  .update-modal-head { display:flex; align-items:center; justify-content:space-between; gap:12px; font-size:15px; }
  .update-modal-close { background:none; border:none; cursor:pointer; color:var(--ink-soft); padding:2px; display:flex; }
  .update-modal-close:hover { color:var(--ink); }
  .btn-danger { display:flex; align-items:center; gap:6px; background:var(--deficit); color:#fff; border:none; padding:8px 14px; border-radius:var(--radius-sm); cursor:pointer; font-size:13px; }
  .btn-danger:hover { background:#8f3322; }
  .block-hint { font-size:11px; font-weight:400; text-transform:none; letter-spacing:0; color:var(--ink-soft); }
  .withdrawal-pill { font-size:9.5px; text-transform:uppercase; letter-spacing:0.4px; color:var(--deficit); border:1px solid var(--deficit); border-radius:var(--radius-pill); padding:1px 6px; margin-left:6px; }
  .backup-list { list-style:none; padding:0; margin:6px 0 0; font-size:12px; }
  .backup-list li { display:flex; justify-content:space-between; align-items:center; padding:5px 0; border-bottom:1px solid var(--paper-line); }

`;
