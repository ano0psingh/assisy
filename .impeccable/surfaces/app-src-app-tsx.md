---
version: 1
slug: "app-src-app-tsx"
primary_target: "app/src/App.tsx"
related_targets: ["app/src/index.css","app/src/components/layout/Layout.tsx","app/src/components/layout/Header.tsx","app/src/components/layout/BottomNav.tsx","app/src/pages/Dashboard.tsx","app/src/pages/Tasks.tsx","app/src/pages/Calendar.tsx","app/src/pages/Plan.tsx","app/src/pages/Progress.tsx"]
---

# Assisy whole-app redesign

Mode: Operate. Audience: a Gen Z owner-user who wants to be pulled back daily to add and finish things. Scope: the five primary hubs and shared shell. Preserve offline-first behavior, domain models, and accessibility.

## Direction contract

THESIS: The next task is a poster you clear off a deck; refuse equal-weight dashboard cards and plain grey lists.

OWN-WORLD: True black, one loud accent (lime by default; pink, blue or orange by choice) with near-black ink on it, thick round rings, heavy wide Archivo, borderless charcoal panels. Red only for late or destructive.

STORY: See one thing, finish it, feel it land, see the ring grow, add the next.

LIGHT AND GLASS (user-requested, sanctioned): one pool of accent light sits edge to edge behind the top of Today, under the sidebar and header, and brightens as the day's tasks are finished (`--day-share`). Other pages carry a quiet version. Glass is for things that float over that light: navigation, week rings, day tools, the add field, the deck's lower layers. Content panels stay solid.

HIERARCHY AND GRID (user-requested): the most important thing is first and largest, one accent area per screen. Spacing sits on 8px, with 4px half steps inside components; tap targets are 48px.

FIRST VIEWPORT: Title and seven day rings, then the accent card holding the task, its actions and today's ring, with the remaining deck peeking below; an always-open add field; plain rows after.

FORM: "Ring and poster", user-selected from five rendered options and refined in `.impeccable/mocks/fitness/v2.html` (seed d2e49413). Memorable moment: finishing a task throws the card and bursts the ring.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
