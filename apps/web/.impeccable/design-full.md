# Design System: NuraERP

---
name: NuraERP
description: Efficient, approachable, enterprise-grade operations for multi-business ERP.
colors:
  operational-beacon: "#2563eb"
  deep-navy: "#0b1f44"
  cloud: "#f8fafc"
  page-bg: "#f3f6fb"
  panel: "#ffffff"
  muted: "#edf2f8"
  muted-foreground: "#52627a"
  border: "#dce5f2"
  success: "#14745f"
  warning: "#92400e"
  danger: "#b42318"
typography:
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  title:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.5
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.25
  code:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  control: "8px"
  surface: "12px"
  overlay: "12px"
  panel: "18px"
spacing:
  page-x: "20px"
  page-y: "24px"
  section: "24px"
  control-height: "44px"
components:
  button-primary:
    backgroundColor: "{colors.operational-beacon}"
    textColor: "#ffffff"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  button-outline:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.deep-navy}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "44px"
  input:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.deep-navy}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
    height: "44px"
  card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.deep-navy}"
    rounded: "{rounded.surface}"
---

# Design System: NuraERP

## Overview

**Creative North Star: "The Operational Beacon"**

NuraERP is efficient, approachable, and enterprise-grade. Its visual system should feel like a clear operating surface: calm information hierarchy, confident navy and blue anchors, practical density, and predictable navigation across ERP and platform work. The design should illuminate the next action without distracting from the task.

**Key Characteristics:**
- Deep navy establishes trust and structure.
- Tech blue identifies primary actions and active information.
- Tonal panels and borders organize work more often than elevated surfaces.
- Consistent controls, tabular data, and clear status language support operational scanning.

## Colors

The palette combines deep navy for structure, bright tech blue for action and orientation, and restrained semantic colors for state.

### Primary
- **Operational Beacon** (#2563EB): Primary buttons, links, focus indicators, and active controls.
- **Deep Navy** (#0B1F44): Main foreground, accent surfaces, sidebar structure, and high-confidence emphasis.

### Secondary
- **Cloud** (#F8FAFC): Brand-adjacent light surface.
- **Panel** (#FFFFFF): Cards, dialogs, inputs, and primary surfaces.
- **Page Background** (#F3F6FB): Application canvas.

### Neutral
- **Muted** (#EDF2F8): Secondary surfaces, hover states, and neutral grouping.
- **Muted Foreground** (#52627A): Secondary text and placeholders.
- **Border** (#DCE5F2): Dividers and component boundaries.

### Semantic
- **Success** (#14745F): Confirmed, positive, or completed states.
- **Warning** (#92400E): Attention and pending states.
- **Danger** (#B42318): Errors, destructive actions, and invalid fields.

**The Operational Focus Rule.** Use color to name status or direct action; never use color alone to communicate meaning.

## Typography

**Body / Label / Code Fonts:** Inter with system sans-serif fallbacks for interface content; a neutral monospace stack for code and technical values.

The interface uses a compact 15px base size, clear weight changes, and tight but readable line heights. The visual scale favors operational scannability over decorative display typography.

### Hierarchy
- **Body** (400, 15px, 1.5): Default product copy, table content, and descriptions.
- **Title** (600, 16px, 1.5): Card titles, dialog titles, and concise section headings.
- **Label** (500, 14px, 1.25): Buttons and compact interface labels.
- **Code** (400, 14px, 1.5): Code and technical data.

## Layout

The application uses a persistent sidebar on desktop and a 64px header. The desktop sidebar is 256px wide and collapses to 72px. Content can extend to 1600px, while page padding is 20px on compact screens and 36px in the application header.

Use an 8px control rhythm, 24px section spacing, and clear grouping with borders instead of nested cards. Desktop navigation is fixed; mobile navigation becomes an accessible sidebar overlay.

## Elevation & Depth

NuraERP uses tonal layers with minimal shadows. Most hierarchy comes from the application canvas, white panels, muted fills, and 1px borders.

### Shadow Vocabulary
- **Menu** (`0 8px 24px rgba(15,23,42,0.12)`): Floating menus and tooltips.
- **Dialog** (`0 16px 48px rgba(15,23,42,0.18)`): Modal surfaces that interrupt protected tasks.

**The No-Shadow Organization Rule.** Do not add ambient shadows to routine cards or page sections. Reserve elevation for overlays and temporary focus surfaces.

## Shapes

Controls use gently rounded 8px corners. Panels and cards use 12px corners. The application uses 18px corners for large panels only. Borders are 1px and use the neutral border token.

Inputs, data tables, cards, dialogs, and navigation should appear crisp rather than ornamental. Circular or pill shapes are reserved for avatars and concise status indicators.

## Components

### Button
Buttons have a 44px minimum height, 8px radius, 14px medium text, and 16px horizontal padding. Primary buttons use tech blue; outline buttons use a white panel and border; ghost buttons use transparent fills with muted hover surfaces.

### Input
Inputs use 44px height, 8px radius, 1px border, 12px horizontal padding, and 2px focus rings. Invalid values use the danger border and subtle danger ring.

### Card
Cards use the white or panel surface, 12px radius, 1px neutral border, and 16px to 20px internal padding. Header, content, and footer regions are separated only when the structure benefits scanability.

### Dialog
Dialogs use a 12px radius, neutral border, 85dvh maximum height, and dialog shadow. Headers and footers use border separators, while content remains focused and scrollable.

### Data Table
Tables use tabular numerals, clear header cells, neutral borders, and 12px content grouping. Dense desktop tables switch to mobile data lists instead of allowing horizontal page overflow.

### Navigation
The sidebar and top header use navy in ERP/platform chrome, 44px controls, and clear active states. Mobile navigation preserves keyboard focus and labeled controls.

## Do's and Don'ts

### Do:
- **Do** use Inter or the existing system-sans fallback for interface copy.
- **Do** keep 44px minimum control targets and 8px spacing between related controls.
- **Do** use borders and tonal surfaces before decorative elevation.
- **Do** preserve active outlet, tenant, role, entitlement, and permission context.
- **Do** provide loading, empty, error, disabled, and focused states.

### Don't:
- **Don't** add gradients, glass decoration, or hard-offset shadows.
- **Don't** use system display faces or decorative monospace text.
- **Don't** rely on color alone to communicate status.
- **Don't** invent records or backend contracts.
- **Don't** hide accessible names or rely on hover as the only interaction cue.
