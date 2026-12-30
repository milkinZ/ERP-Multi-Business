
# ERP Multi-Business - Frontend Engineering Rules

## Product Identity
Build a professional, enterprise-grade multi-tenant SaaS ERP.

## Technology Stack
- Next.js
- TypeScript
- Tailwind CSS
- shadcn/ui
- React Hook Form
- Zod
- TanStack Query
- Zustand

## Design Principles
- Maintain a consistent design system.
- Prioritize usability and information hierarchy.
- Avoid generic AI-generated dashboard designs.
- Avoid unnecessary gradients and decorative elements.
- Use consistent typography, spacing and colors.
- Prefer reusable components.
- Support responsive layouts and accessibility.

## Engineering Principles
- Follow existing project architecture.
- Use strict TypeScript.
- Avoid unnecessary dependencies.
- Keep business logic separate from presentation.
- Reuse existing components.
- Never invent API endpoints or backend data.
- Preserve existing functionality.
- Avoid unrelated refactoring.

## Quality Assurance
- Review accessibility.
- Review responsive behavior.
- Review loading, empty and error states.
- Run lint and type checks.
- Verify changes before considering a task complete.

## Skill Usage
- For any task involving frontend UI structure, visual design, interaction, responsiveness, or UX/accessibility review, load and use the `ui-ux-pro-max` skill before making design decisions. Apply its search workflow when relevant; do not treat the skill as merely optional or claim it was used if it was not.
- If `ui-ux-pro-max` is not available or cannot be loaded in the current environment, say so explicitly and continue using the design and engineering rules in this file. Do not copy the skill's bundled data into the repository as a substitute.
- For explicit UI, accessibility, UX, or Web Interface Guidelines compliance reviews, load and use the `web-design-guidelines` skill. Read its bundled `references/command.md` before each review, do not fetch the rules from the network, and follow the skill's required findings format. If the skill or its bundled rules cannot be accessed, say so explicitly.
- For any UI planning, implementation, redesign, refinement, or critique, activate and follow the `impeccable` skill at `.github/skills/impeccable/SKILL.md`; it is not limited to design reviews.
  - Follow its setup and command-routing workflow, including loading project context once per session and the playbook appropriate to the request.
  - Inspect the target before editing and read `reference/craft-floor.md` immediately before every UI edit.
  - Verify the rendered result at the relevant shipped sizes using the skill's prescribed browser or screenshot workflow.
  - If the skill or launcher is unavailable, state that explicitly and follow the fallback described in the skill; do not claim a step ran when it did not.