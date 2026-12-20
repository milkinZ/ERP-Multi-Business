# Design System: NuraERP

<!-- impeccable:design-map -->
Colors: primary: operational-beacon #2563eb; neutral: cloud #f8fafc; accent: deep-navy #0b1f44
North Star: "The Operational Beacon"
Rules:
- The Operational Focus Rule. Use color to name status or direct action; never use color alone to communicate meaning.
- The No-Shadow Organization Rule. Do not add ambient shadows to routine cards or page sections.
Elevation:
- Menu: 0 8px 24px rgba(15,23,42,0.12)
- Dialog: 0 16px 48px rgba(15,23,42,0.18)
Don't:
- Don't add gradients, glass decoration, or hard-offset shadows.
- Don't use system display faces or decorative monospace text.
- Don't rely on color alone to communicate status.
- Don't invent records or backend contracts.
- Don't hide accessible names or rely on hover as the only interaction cue.
Do:
- Do use Inter or the existing system-sans fallback for interface copy.
- Do keep 44px minimum control targets and 8px spacing between related controls.
- Do use borders and tonal surfaces before decorative elevation.
- Do preserve active outlet, tenant, role, entitlement, and permission context.
- Do provide loading, empty, error, disabled, and focused states.
Components (8): Button, Input, Card, Dialog, Data Table, Navigation, Primary Button, Outline Button
Full: .impeccable/design-full.md (read a section when you need its detail)
