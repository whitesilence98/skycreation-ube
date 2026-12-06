# Design System: SimGirl Character Studio

## 1. Visual Theme & Atmosphere
A precision, ultra-clean AAA 3D character creation cockpit inspired by modern life-sim studios (*inZOI*, high-end digital fashion ateliers). The interface floats effortlessly over a full-bleed, edge-to-edge 3D viewport (`100vw × 100dvh`) with zero split seams, zero heavy chrome, and zero visible scrollbars.

- **Density:** Cockpit Balanced (6/10) — dense enough for precision morphs, sliders, and swatch grids without ever feeling crowded.
- **Variance:** Controlled Asymmetric (5/10) — the 3D character owns the center-right open canvas; controls live in a slim, floating left-rail inspector and a minimal floating bottom utility dock.
- **Motion:** Fluid Tactile (5/10) — crisp spring physics (`stiffness: 120, damping: 22`) on panel transitions, tab switches, and tile selections; zero gratuitous bounce.

---

## 2. Color Palette & Roles
Strict single-family cool neutral slate palette with **one** muted accent. Pure black (`#000000`), neon glows, and AI purple/blue gradients are strictly banned.

- **Obsidian Slate** (`#111318`) — Deep studio backdrop fallback and darkest recessed input wells.
- **Smoked Glass Panel** (`rgba(20, 22, 28, 0.78)` with `backdrop-filter: blur(18px)`) — Floating inspector rail, drawers, and bottom utility bar.
- **Elevated Surface** (`#1D2028`) — Interactive category cards, segmented control wells, and item tile backgrounds.
- **Hover Surface** (`#262A34`) — Subtle surface lift on pointer hover.
- **Alabaster Ink** (`#F2F4F8`) — Primary headings, active tab labels, and numerical readouts.
- **Cool Pewter** (`#949BA8`) — Secondary labels, slider names, and inactive tab text.
- **Muted Graphite** (`#5C6370`) — Disabled states, keycap borders, and subtle hints.
- **Hairline Divider** (`rgba(255, 255, 255, 0.08)`) — `1px` structural borders, panel edges, and section separators.
- **Warm Sand Accent** (`#D6B884`) — Single muted accent (< 45% saturation) reserved exclusively for active tab underlines, selected item tile borders, slider active tracks, and primary focus rings.

---

## 3. Typography Rules
Sans-serif + monospace dashboard pairing exclusively. `Inter` and all serif fonts are strictly banned.

- **Display / Category Titles:** `Satoshi` (fallback: `Geist`, sans-serif) — `16px–18px` (`1rem–1.125rem`), Medium (`500`), tight tracking (`-0.015em`), Alabaster Ink (`#F2F4F8`).
- **UI Labels & Controls:** `Satoshi` — `12px–13px` (`0.75rem–0.8125rem`), Regular/Medium (`400–500`), relaxed line-height (`1.4`). Minimum text floor across the entire app is `10px`.
- **Numerical Readouts & Keycaps:** `JetBrains Mono` (fallback: `Geist Mono`, monospace) — `11px–12px`, tabular numerals (`font-variant-numeric: tabular-nums`) for all slider percentages, cm heights, RGB/Hex values, and keyboard shortcut badges (`Q`, `E`, `Esc`, `Ctrl+Z`).

---

## 4. Component Stylings
Every component is modular, reusable across all customization categories, and respects a minimum `24px` hit target (`44px` for cards and primary buttons).

- **Top Navigation Bar (3-Step Studio Flow):** Slim, borderless floating bar centered at the top (`height: 44px`). Displays a clean 3-step progress stepper:
  1. `01 Preset` — Starting character selection
  2. `02 Customize` — Full face, body, hair, makeup, outfit, morph & sculpt studio
  3. `03 Pose & Export` — Pose/animation showcase, studio lighting, camera framing, and Unity JSON/GLB export
  Active step uses Alabaster Ink (`#F2F4F8`) with a crisp `2px` Warm Sand (`#D6B884`) bottom indicator; completed/upcoming steps use Cool Pewter (`#949BA8`) and are freely clickable. Inside Step 2 (`Customize`), a secondary compact sub-mode strip switches between `Appearance`, `Expressions`, `Morphs`, `3D Sculpt`, and `Body Paint` with `Q`/`E` keycaps.
- **Left Inspector Rail (`width: 310px`):** Floating Smoked Glass panel (`12px` inset from left edge, `8px` corner radius, `1px` Hairline Divider border) with a strict **two-level hierarchy**:
  - **Level 1 (Category Root Menu):** Category title at top, followed by a clean vertical stack of `44px`-tall rounded sub-category rows (`Elevated Surface #1D2028`, `6px` radius, `1px` Hairline Divider, label on left, subtle chevron `›` on right).
  - **Level 2 (Drill-Down Sub-Screen):** Clickable breadcrumb (`Category › Sub-Section` + `Esc` to return), compact segmented mode toggle (`BASIC` / `ADVANCED` or `BODYSLIDE` / `SKELETON`), and scrollable content area with **zero visible scrollbars** (`scrollbar-none`, smooth wheel/touch scroll only).
- **Item Tile Grid:** `3×3` or `4×4` CSS Grid (`8px` gap) of square portrait/swatch tiles (`6px` radius). Tile #1 is always `None` (`⊘`). Active tile gets a crisp `2px` Warm Sand (`#D6B884`) border with zero blurred outer neon glow.
- **Precision Sliders:** Label on top-left, tabular monospace live readout (`0–100%` or `cm`) on top-right, ultra-thin `3px` track (`rgba(255,255,255,0.12)`), Warm Sand (`#D6B884`) filled progress bar, and a crisp `12px` circular Alabaster thumb (`#F2F4F8`) that scales subtly on drag.
- **2D Color Studio (Hair / Eyes / Makeup):** Left `12px` vertical rainbow hue bar with circular white ring thumb; right `240px × 220px` 2D Saturation/Value canvas with precision reticle; bottom row with `Recently Used` swatches + `Reset` icon button.
- **Bottom Utility Dock:** Minimal floating horizontal strip along the bottom edge. Left side: `Return`, `Undo (Ctrl+Z)`, `Redo (Ctrl+Y)`, `Default (T)`. Right side: `Cam Lock`, `Import`, `Export` (upward-opening popover for JSON / GLB), and `Hide UI` toggle.
- **Right Edge Camera & Stage Strip:** Slim vertical floating pill on the right edge (`36px` wide) for quick camera framing (`Full`, `Upper`, `Face`, `Close-Up`), Pose/Animation drawer trigger, and Studio Lighting presets.
- **Loading States:** Subtle dark slate skeletal shimmer matching exact tile/slider dimensions. No generic circular spinners.

---

## 5. Layout Principles
- **Full-Bleed 3D Stage:** The Three.js canvas occupies `100%` of the viewport (`position: fixed; inset: 0`). HUD panels float above it with generous breathing room so at least 60% of the viewport remains unobstructed for the character.
- **Zero Overlapping Controls:** Top nav, left inspector, right camera strip, and bottom utility dock occupy distinct peripheral zones and never collide.
- **CSS Grid First:** Use CSS Grid for all tile galleries, segmented controls, and dual-column layouts. No `calc()` percentage hacks.
- **Responsive Collapse:** Below `1024px`, the left inspector narrows to `272px`. Below `768px`, the inspector docks as a collapsible bottom sheet (`max-height: 48dvh`) with `44px` minimum touch targets and zero horizontal overflow.

---

## 6. Motion & Interaction
- **Panel Drill-Down:** `180ms` horizontal slide (`translateX`) + opacity crossfade with spring deceleration (`cubic-bezier(0.22, 1, 0.36, 1)`).
- **Tactile Feedback:** Buttons and tiles depress `1px` (`scale(0.98)`) on active press.
- **Keyboard-First:** `Q`/`E` cycles top tabs, `Esc` steps back from drill-down to category root, `Ctrl+Z`/`Ctrl+Y` undo/redo, `H` toggles clean preview mode.
- **Hardware-Accelerated Only:** Animate strictly `transform` and `opacity` so the 3D WebGL stage stays locked at 60 FPS.

---

## 7. Anti-Patterns (Banned)
- **No pure black (`#000000`)** anywhere in the UI.
- **No neon glows**, cyberpunk cyan/magenta gradients, or purple AI accent buttons.
- **No `Inter` font** and **no serif fonts** anywhere in the HUD.
- **No emojis** in labels, buttons, or placeholders — use crisp `1.5px`-stroke vector icons (`Lucide` style).
- **No visible scrollbars** (tracks, thumbs, or native arrows) on any panel.
- **No cards-inside-cards-inside-cards** — use `1px` hairline dividers and negative space to group related sliders.
- **No filler marketing copy** ("Elevate your avatar", "Unleash creativity", "Scroll to explore").
- **No generic placeholder names** ("John Doe", "Preset 1") — use realistic studio labels (`Lyra`, `Soft Natural`, `Studio Key`, `BodySlide 0Necoco`).
