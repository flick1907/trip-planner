# Design System

Tailwind theme + CSS variables (shadcn/ui convention). Tokens are the only source of colour/spacing; no hardcoded hex in components.

## Colour tokens
| Token | Hex | Use |
|---|---|---|
| `--bg` | `#FAF8F4` | app background (warm off-white) |
| `--bg-subtle` | `#F3F0EA` | sidebars, zebra, inset areas |
| `--surface` | `#FFFFFF` | cards, panels, inputs |
| `--border` | `#E6E1D8` | default borders |
| `--border-strong` | `#CFC8BB` | inputs, dividers needing emphasis |
| `--text` | `#26292B` | primary charcoal |
| `--text-muted` | `#5E6468` | secondary (contrast ≥ 4.5:1 on bg) |
| `--text-faint` | `#80868A` | placeholders/meta, non-essential only |
| `--primary` | `#5F7D6B` | muted sage (buttons, active) |
| `--primary-hover` | `#4F6B5B` | |
| `--primary-soft` | `#E4ECE6` | selected rows, badges |
| `--primary-fg` | `#FFFFFF` | text on primary (verify ≥4.5:1; if not, darken primary to `#557260`) |
| `--accent` | `#C98B5E` | warm secondary (terracotta/sand): highlights, "proposed" markers |
| `--accent-soft` | `#F6E9DE` | |
| `--success` | `#4C7A5A` | |
| `--warning` | `#B7791F` | |
| `--danger` | `#B3443C` | |
| `--info` | `#4B6A88` | |
| `--focus-ring` | `#3E5E4C` | 2px outline, 2px offset |
Dark mode: not in MVP.

Day colours for map/itinerary (muted, distinguishable, colour-blind safe with number labels): `#5F7D6B, #C98B5E, #4B6A88, #8A6F9E, #B7791F, #6B8E8E, #9A5B5B`. Day number text is always shown; colour is never the sole signal. Exposed as CSS tokens `--day-1`… (first three defined so far).

## Typography
Headings: Fraunces (variable, optical size) for H1/H2/display; UI/body: Inter (variable). Self-hosted via Fontsource (DECISIONS D-022); fallbacks `Georgia, serif` / `system-ui`.
| Role | Size/Line | Weight |
|---|---|---|
| Display (landing) | 44/52 → 32/40 mobile | 600 |
| H1 | 30/38 | 600 |
| H2 | 22/30 | 600 |
| H3 | 18/26 | 600 |
| Body | 15/24 | 400 |
| Small | 13/20 | 400 |
| Caption/label | 12/16 uppercase tracking 0.04em only for section labels | 500 |
Money and dates use tabular numerals (`font-variant-numeric: tabular-nums`).

## Spacing, radius, elevation
- Spacing scale (4px base): 4, 8, 12, 16, 20, 24, 32, 48, 64.
- Radius: `sm 6px` (inputs, chips), `md 10px` (cards, buttons), `lg 14px` (modals/sheets). Avoid fully round except avatars and map markers.
- Borders: 1px `--border`. Shadows: none by default; `--shadow-pop: 0 4px 16px rgba(38,41,43,.08)` for popovers/menus/modals only.
- Max content width 1120px; reading width 680px.

## Breakpoints
`sm 640`, `md 768`, `lg 1024`, `xl 1280`. Mobile-first. Trip workspace: ≥1024 side nav + content; <1024 bottom tab bar (Overview, Itinerary, Map, Money, More).

## Components
- **Buttons**: primary (sage fill), secondary (white, strong border), ghost, destructive (danger fill, only in confirm dialogs), link. Heights 36 (default) / 44 (touch on mobile). Loading state replaces label with spinner, keeps width. Disabled at 50% with `aria-disabled`.
- **Form controls**: label above, helper text below, error text with icon + `aria-describedby`; inputs 40px height, white surface, strong border, sage focus ring. Money input is a text input with currency adornment; date input uses accessible date picker; select via shadcn Select/Combobox.
- **Modal/Dialog**: for short confirmations and forms (≤ 5 fields), focus trapped, ESC closes. **Drawer/Sheet**: side drawer on desktop, bottom sheet on mobile for detail panels (place, expense, poll). No stacked modals.
- **Lists/tables**: lists for mobile and content-first screens; tables only for dense comparative data (expense ledger on ≥md), converting to stacked rows on mobile. Row hover `--bg-subtle`. No zebra by default.
- **Badges**: rectangular `sm` radius (not pills). Status mapping: Suggested (outline sage), Voted/Shortlisted (soft sage), Confirmed (filled sage + check icon), Proposed (accent-soft), Rejected/Void (muted strike).
- **Navigation**: top bar (logo, trip switcher, avatar menu); trip tabs; breadcrumbs minimal. Active item = sage text + soft background, not just colour (also weight/indicator).
- **Toasts**: bottom-center (mobile) / bottom-right; success auto-dismiss 4s, errors persist with action.
- **Empty states**: one-line explanation, one primary action, simple line illustration optional (single-colour, sage); no emoji.
- **Skeletons** for loading; spinners only inside buttons.
- **Icons**: Lucide, 16/20 px, stroke 1.75.
- **Motion**: 120–180ms ease-out for hover/focus/open-close; reorder drag uses transform; respect `prefers-reduced-motion`.

## Accessibility baseline
WCAG 2.2 AA: contrast, visible focus, 44px touch targets on mobile, labelled controls, semantic landmarks, keyboard-operable drag-and-drop (alternative "Move up/down/to day" menu), live regions for toasts and realtime updates, no information by colour alone.
