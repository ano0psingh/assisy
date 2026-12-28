---
version: 1
slug: "app-src-app-tsx"
primary_target: "app/src/App.tsx"
related_targets: ["app/src/index.css","app/src/components/layout/Layout.tsx","app/src/components/layout/Header.tsx","app/src/components/layout/BottomNav.tsx","app/src/pages/Dashboard.tsx","app/src/pages/Tasks.tsx","app/src/pages/Calendar.tsx","app/src/pages/Plan.tsx","app/src/pages/Progress.tsx"]
---

# Assisy whole-app redesign

Mode: Operate. Audience: individuals moving captured intentions through planning into completed daily work. Scope: the five primary hubs and shared shell. Preserve offline-first behavior, domain models, and accessibility.

## Direction contract

THESIS: One calm list answers "what do I do now?"; refuse decoration, themed styling and dashboard widgets. The user rejected the earlier newsroom look as ugly and chose this direction from three rendered mockups.

OWN-WORLD: White ground, pale grey side menu, one system typeface, one teal accent, a single tinted panel per screen, hairline row dividers. Red only for late or destructive.

STORY: See the next task, complete it, glance at what is left.

FIRST VIEWPORT: Side menu with Add on desktop, bottom tabs on phones; Today as a narrow centred column led by the next task, then plain rows, then done.

FORM: "Calm", user-selected from mockups (no seed roll). Today is built; Tasks, Calendar, Plan and Progress still need their layout pass.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
