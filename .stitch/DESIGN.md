---
name: Potluck
colors:
  background: '#f1f7ef'
  on-background: '#0f2419'
  surface: '#f1f7ef'
  surface-container-lowest: '#ffffff'
  surface-container: '#ffffff'
  surface-container-high: '#e6efe3'
  on-surface: '#0f2419'
  on-surface-variant: '#5b6e61'
  outline: '#9fb2a5'
  outline-variant: '#d6e3d1'
  primary: '#0b7d47'
  on-primary: '#ffffff'
  primary-container: '#3f9e3a'
  secondary: '#a86b00'
  on-secondary: '#ffffff'
  tertiary: '#ffdd6b'
  on-tertiary: '#0f2419'
  error: '#c8323b'
  on-error: '#ffffff'
  gold-face: '#f6c443'
  gold-edge: '#c98a06'
  gold-shine: '#fff1b8'
  pot-green: '#0b7d47'
  pot-rim: '#075a33'
  rainbow-red: '#e5484d'
  rainbow-orange: '#f5933a'
  rainbow-yellow: '#f5c542'
  rainbow-green: '#2fa86a'
  rainbow-blue: '#3b82d6'
  rainbow-violet: '#7c5cd6'
  dark-background: '#0c1611'
  dark-surface-container: '#132019'
  dark-on-surface: '#eef7f0'
  dark-primary: '#2fc27a'
  dark-tertiary: '#f5c542'
typography:
  display-lg:
    fontFamily: Bricolage Grotesque
    fontSize: 60px
    fontWeight: '800'
    lineHeight: 60px
    letterSpacing: -0.025em
  headline-md:
    fontFamily: Bricolage Grotesque
    fontSize: 18px
    fontWeight: '700'
    lineHeight: 28px
    letterSpacing: '0'
  stat-lg:
    fontFamily: Bricolage Grotesque
    fontSize: 30px
    fontWeight: '700'
    lineHeight: 36px
    letterSpacing: '0'
  body-base:
    fontFamily: Instrument Sans
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: '0'
  label:
    fontFamily: Instrument Sans
    fontSize: 13px
    fontWeight: '600'
    lineHeight: 18px
    letterSpacing: '0'
rounded:
  sm: 0.5rem
  DEFAULT: 0.75rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 20px
  xl: 24px
  gutter: 24px
  margin-mobile: 16px
  margin-desktop: 32px
---

# Design System: Potluck

## 1. Visual Theme & Atmosphere

Potluck is a free, local-first go-to-market app with a St. Patrick's Day spirit: a clover-mist page, crisp white paper panels, emerald actions and gold highlights. The one loud moment is the landing mark, a rainbow that draws itself in once and lands in a pot of gold between two clouds. Everything else stays calm: solid panels, hairline green-grey borders, no glow, no blur, no shadows.

The interface talks in as few words as possible. Labels, verbs, numbers and short titles only; no helper paragraphs. Light is the default; dark mode (forest night with mint and gold) is a switch in Settings.

## 2. Color Palette & Roles

### Primary Foundation
- **Clover Mist** `#f1f7ef`: page background.
- **Paper White** `#ffffff`: cards, panels, inputs.
- **Sunken Clover** `#e6efe3`: wells, chips, hover fills.
- **Hairline Sage** `#d6e3d1`: borders and dividers.

### Accent & Interactive
- **Emerald** `#0b7d47`: primary buttons, selected states, focus rings, tier A, the pot.
- **Leaf** `#3f9e3a`: gradient partner to emerald in bars and progress.
- **Gold Highlighter** `#ffdd6b`: active nav pill, command palette selection, `[verify]` marks in drafts (text stays Shamrock Ink).
- **Old Gold** `#a86b00`: gold text, tier B, the logo period.
- **Rainbow bands** red `#e5484d`, orange `#f5933a`, yellow `#f5c542`, green `#2fa86a`, blue `#3b82d6`, violet `#7c5cd6`: only in the landing rainbow and the audience place cards.

### Typography & Text Hierarchy
- **Shamrock Ink** `#0f2419`: headings and body.
- **Moss Grey** `#5b6e61`: secondary text, captions.
- A zinc ladder remapped to green-greys (`#1b3326` to `#e8efe9`) for in-between steps.

### Functional States
- **Error Red** `#c8323b`: errors, blocked requests, Nuke. Never decorative.
- Success uses Emerald.

## 3. Typography Rules

### Hierarchy & Weights
- **Bricolage Grotesque** (display): a friendly, slightly quirky grotesque. Headlines at extra-bold with tight tracking (landing h1 ~60px), section titles ~18px bold, stats ~30px bold.
- **Instrument Sans** (body): clean humanist sans for body (14px), labels (13px semibold) and buttons.
- Sentence case everywhere. No all-caps eyebrows.

### Spacing Principles
- Headlines use leading near 1.0; body uses 1.4-1.5.
- One idea per line; text is never explanatory.

## 4. Component Stylings

### Buttons
- Rounded-xl (12px), semibold, 10px x 16px padding.
- Primary: solid Emerald with white text, brighter on hover.
- Ghost: Paper White with a Hairline Sage border.
- Disabled: lighter fill and a not-allowed cursor. Every clickable element shows a pointer cursor.

### Cards & Containers
- Paper White, 1px Hairline Sage border, rounded-2xl (16px), 20px padding, no shadow.
- Selected cards: Emerald border plus a 1px Emerald ring, with a check badge in the corner.

### Navigation
- Left sidebar on desktop: pot-of-gold mark plus "potluck." with a gold period.
- Active item: Gold Highlighter pill with Shamrock Ink text.
- Command palette (Cmd-K) uses the same gold selection.

### Inputs & Forms
- Paper White, Hairline Sage border, rounded-xl, focus turns the border Emerald with a soft Emerald ring.
- Switches are solid Emerald with a white knob.

### Pot of Gold Mark
- Green pot (`#0b7d47`, rim `#075a33`) heaped with gold coins (face `#f6c443`, edge `#c98a06`, shine `#fff1b8`) and a gold shamrock on the belly.
- One glint sparkles every ~4s; it is skipped under reduced motion.
- Landing variant: a six-band rainbow draws in once (about 1.1s, staggered) and lands in the pot, with clouds at both feet and two small shamrocks.

### Tier Badges
- A: Emerald tint. B: Old Gold tint. C: neutral. Overrides (Customer, Check, Excluded) have their own tints.

## 5. Layout Principles

### Grid & Structure
- App shell: fixed sidebar plus a content column (max ~1200px).
- Screens use 1-2 column card grids (`lg:grid-cols-2`); the landing page is a two-column split (headline and pillars on the left, the mark and vault card on the right).

### Whitespace Strategy
- 4px base unit; 24px gaps between cards; 20px card padding.

### Alignment & Visual Balance
- Left-aligned text; centered only for the landing mark and empty states.

### Responsive Behavior & Touch
- Mobile-first collapse to one column at <640px. Sidebar becomes a top bar. Controls are at least 36px tall.

## 6. Design System Notes for Stitch Generation

### Language to Use
"Clover-mist page, white paper cards, emerald buttons, gold highlighter, one rainbow-into-pot-of-gold moment, no shadows, minimal words."

### Color References
Clover Mist `#f1f7ef`, Paper White `#ffffff`, Emerald `#0b7d47`, Gold Highlighter `#ffdd6b`, Old Gold `#a86b00`, Shamrock Ink `#0f2419`, Error Red `#c8323b`.

### Component Prompts
- "A white card with a hairline sage border, 16px radius, Bricolage Grotesque title, emerald primary button, no shadow."
- "Sidebar nav with a gold highlighter pill marking the active item and a small pot-of-gold logo."
- "Accounts table with tier badges: emerald for A, gold for B."

### Incremental Iteration
Change one screen at a time; keep words to labels and verbs; keep the rainbow on the landing page only.
