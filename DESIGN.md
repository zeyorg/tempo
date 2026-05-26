# Tempo — Design system

## Color (Tailwind tokens — `mobile/tailwind.config.js`)
- `paper` `#f7f4f0` — base surface
- `paper-lift` `#fbfaf7` — raised surface (cards, inputs)
- `ink` `#2a2521` — primary text
- `ink-mute` `#6a635d` — secondary text (passes AA on paper)
- `ink-faint` `#867f78` — tertiary text (passes AA at body sizes)
- `rule` `#d1cabf` — borders, dividers, idle progress
- `ember` `#c75a2c` — primary accent: CTAs, active states, urgency
- `ember-deep` `#a8431f` — pressed/dark variant of ember
- `sage` `#5c8567` — success, reset, "good" state
- `clay` `#a37a4f` — urge / warning (not red, intentionally softer)
- `rust` `#b04a2a` — destructive / emergency

Strategy: **Restrained**. Tinted-warm neutrals carry the surface. `ember` is the only saturated color and stays under ~10% by area. `sage` and `clay` are used semantically, never decoratively.

## Typography
- **Body / UI**: system sans (`System` stack via React Native default).
- **Display**: Georgia. Used on hero numbers (15 min, 14:58), the rep counter intro, and the primary CTAs ("Start Rep", "Save Rep", "Start Reset"). Earned editorial character — do NOT spread to labels, secondary buttons, or data tables.
- Scale: 11/13/14/15/16/18/24/30/36/72px. Eyebrows are 10–11px UPPERCASE with `tracking-widest` and `ink-faint`.
- Numerals that tick should use `fontVariant: ['tabular-nums']`.

## Spacing
- Token scale: 2 / 3 / 4 / 5 / 6 / 8. Cards typically `p-5`; sections separated by `mb-5` or `mb-6`. Avoid one-off pixel values.

## Components
- `Button` ([components/index.tsx](mobile/src/components/index.tsx)) — variants: `primary` (ember), `secondary` (paper-lift outlined), `ghost`, `teal` (sage), `danger`. Min height 48px. Always use over custom Pressable for any CTA-like element.
- `Card` — `rounded-lg bg-paper-lift p-5`. No shadows.
- `Pill` (in-screen pattern) — `rounded-lg border px-3 py-2`. Active = `border-ember bg-ember/15 text-ember`. Inactive = `border-rule bg-paper-lift text-ink-mute`.
- `StatLabel` — uppercase eyebrow. Use for every form/section header.
- `BottomNav` — 5 items with active orange pill indicator at top of each cell.

## Motion
- Easing: `Easing.out(...)` exponential family. No bouncy springs on layout.
- Durations: 180–280ms for transitions. 4s breathing loop on the urge/timer halos.
- Animate transform/opacity only. Never animate layout properties.

## Iconography
- Lucide React Native, stroke weight 1.5–2, sized 14/16/18/20/22 depending on context.

## Established flow shapes
- Multi-step actions = full-screen route (not modal). Modal/sheet reserved for global overlays: emergency urge sheet, rep-complete celebration.
- Confirmation for destructive or irreversible actions = native `Alert.alert` with destructive-styled action.
- "Inferred" outcomes shown plainly ("We'll log this as Quick check-in.") with `+ Add detail` as opt-in disclosure.
