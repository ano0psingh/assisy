---
name: "Assisy"
description: "Ring and poster: true black, one loud colour, thick rings, wide heavy type."
colors:
  fill: "#9cf02b"
  fill-ink: "#0b1400"
  fill-hover: "#aef351"
  fill-light: "#bff575"
  fill-track: "#7dc022"
  fill-pink: "#ff6b98"
  fill-pink-ink: "#1f0009"
  fill-blue: "#4cbcff"
  fill-blue-ink: "#00131f"
  fill-orange: "#ff9d42"
  fill-orange-ink: "#1d0c00"
  action-soft: "#243312"
  ring-track: "#576548"
  canvas: "#000000"
  canvas-subtle: "#0c0c0d"
  surface: "#1c1c1e"
  surface-raised: "#232326"
  surface-subtle: "#2a2a2d"
  surface-inset: "#38383c"
  ink: "#ffffff"
  ink-secondary: "#d6d6db"
  ink-muted: "#a9a9b0"
  ink-disabled: "#7c7c84"
  rule: "#2f2f33"
  control-rule: "#85858d"
  danger: "#ff8f88"
  danger-soft: "#3d1614"
  warning: "#ffc857"
  success: "#8ee59b"
  info: "#a9c7e8"
  light-action: "#466c13"
  light-action-soft: "#ebfcd5"
  light-ring-fill: "#62971b"
  light-ring-track: "#b4c1a8"
  light-canvas: "#ffffff"
  light-surface: "#f4f4f6"
  light-surface-raised: "#ffffff"
  light-surface-subtle: "#ececef"
  light-surface-inset: "#e1e1e6"
  light-ink: "#0d0f0a"
  light-ink-secondary: "#3f4238"
  light-ink-muted: "#5b5e55"
  light-rule: "#e6e6ea"
  light-control-rule: "#85868d"
  light-danger: "#b3261e"
  light-danger-soft: "#fdebea"
typography:
  display:
    fontFamily: "Archivo, ui-sans-serif, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Helvetica, Arial, sans-serif"
    fontSize: "4rem"
    fontWeight: 880
    lineHeight: 0.96
    letterSpacing: "-0.04em"
    fontVariation: "\"wdth\" 112"
  page-title:
    fontFamily: "Archivo, ui-sans-serif, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Helvetica, Arial, sans-serif"
    fontSize: "3rem"
    fontWeight: 850
    lineHeight: 1
    letterSpacing: "-0.035em"
    fontVariation: "\"wdth\" 115"
  number:
    fontFamily: "Archivo, ui-sans-serif, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Helvetica, Arial, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 880
    lineHeight: 0.95
    letterSpacing: "-0.035em"
    fontFeature: "\"tnum\""
    fontVariation: "\"wdth\" 112"
  headline:
    fontFamily: "Archivo, ui-sans-serif, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Helvetica, Arial, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 780
    lineHeight: 1.3333
    letterSpacing: "-0.022em"
    fontVariation: "\"wdth\" 108"
  title:
    fontFamily: "Archivo, ui-sans-serif, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Helvetica, Arial, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 780
    lineHeight: 1.4
    letterSpacing: "-0.022em"
    fontVariation: "\"wdth\" 108"
  row-title:
    fontFamily: "Archivo, ui-sans-serif, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Helvetica, Arial, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.375
  body:
    fontFamily: "Archivo, ui-sans-serif, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Helvetica, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 450
    lineHeight: 1.5
  label:
    fontFamily: "Archivo, ui-sans-serif, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Helvetica, Arial, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.5
  caption:
    fontFamily: "Archivo, ui-sans-serif, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Helvetica, Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.5
rounded:
  sm: "0.5rem"
  md: "1rem"
  lg: "1.5rem"
  panel: "2rem"
  poster: "2.5rem"
  full: "999px"
spacing:
  1: "0.25rem"
  2: "0.5rem"
  3: "0.75rem"
  4: "1rem"
  6: "1.5rem"
  8: "2rem"
  10: "2.5rem"
components:
  button-primary:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.fill-ink}"
    rounded: "{rounded.full}"
    padding: "0.5rem 1rem"
    height: "3rem"
  button-primary-hover:
    backgroundColor: "{colors.fill-hover}"
    textColor: "{colors.fill-ink}"
  button-secondary:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    padding: "0.5rem 1rem"
    height: "3rem"
  button-secondary-hover:
    backgroundColor: "{colors.surface-inset}"
    textColor: "{colors.ink}"
  button-ghost:
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.full}"
    padding: "0.5rem 1rem"
    height: "3rem"
  button-danger:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger}"
    rounded: "{rounded.full}"
    padding: "0.5rem 1rem"
    height: "3rem"
  poster-action-main:
    backgroundColor: "{colors.fill-ink}"
    textColor: "#ffffff"
    rounded: "{rounded.full}"
    padding: "0 2rem"
    height: "4rem"
  poster-card:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.fill-ink}"
    typography: "{typography.display}"
    rounded: "{rounded.poster}"
    padding: "2.5rem 3rem 2.5rem 2.5rem"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "1.5rem"
  dialog:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
  field:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0.75rem"
    height: "3rem"
  segmented:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-muted}"
    rounded: "{rounded.full}"
    padding: "0.25rem"
  segmented-selected:
    backgroundColor: "{colors.surface-inset}"
    textColor: "{colors.ink}"
    rounded: "{rounded.full}"
    height: "2.5rem"
---

# Design System: Assisy

## Overview

**Creative North Star: "Ring and Poster"**

The next task is a poster you clear off a deck. Assisy puts one thing on a large card in one loud colour, sets its title as big as the card allows, and counts the day in a thick round ring beside it. Everything around that card is quiet: true black, charcoal panels without borders, white text.

The app is dark by default whatever the device prefers, and has a full light theme. The user picks the loud colour from lime (default), pink, blue and orange, and every accent on every screen follows it. Rings are the recurring shape: the day, the week, a month, a habit, a goal's level and the logo are all the same ring.

Depth comes from light. The accent glows behind the top of Today and brightens as tasks get finished. Navigation and tools float over that glow on glass, and content sits on solid panels. Finishing a task throws the card off the deck and bursts the ring.

**Key Characteristics:**
- True black canvas with a complete light theme.
- One accent at a time, chosen by the user, with near-black ink on it.
- Thick, round-capped rings as the standard way to show progress.
- One typeface, Archivo, set wide and heavy for titles and numbers.
- Borderless solid panels with very round corners; pills for every control.
- Accent light behind the page, glass for what floats over it.

## Colors

One loud colour on a neutral ladder of black and charcoal. The frontmatter holds the default state, dark with lime; names starting with `light-` are the light theme. All accent tones are mixed in CSS from the chosen fill, so a new accent needs only a fill, an ink and a ring depth.

### Primary
- **Loud Fill** (`fill`; lime by default, or `fill-pink`, `fill-blue`, `fill-orange`): the poster card, the primary button, done checks, scheduled calendar blocks, the current date and, in dark, ring values and accent text.
- **Fill Ink** (`fill-ink` and its partners): near-black tinted toward each accent. All text, icons and ring values on the fill use it. Contrast is between 7.3:1 (pink) and 13.4:1 (lime).
- **Fill Light and Fill Track:** the lighter corner of the poster's gradient, and the ring track drawn on the poster.
- **Action:** the accent as text and icons. In dark it is the fill itself. In light it is the fill mixed to 45% with black (`light-action`), because the fill is too bright to read on white.
- **Action Soft:** a faint accent tint behind the streak count and hovered checks.
- **Ring Fill and Ring Track:** in dark the value is the fill. In light it is darkened by a depth set per accent: 63% lime, 84% pink, 76% blue and orange. That keeps light rings just above 3:1 on a panel. The track is grey with 16% accent.

### Neutral
- **Canvas:** true black, or white in light.
- **Surface:** the solid charcoal of every content panel.
- **Surface Raised:** dialogs, sheets, menus, toasts and fields.
- **Surface Subtle:** secondary buttons, row hover and controls nested in a panel.
- **Surface Inset:** the selected option, the selected calendar day and the idle Add button.
- **Ink, Ink Secondary, Ink Muted:** titles and content, supporting text, then metadata. Muted ink stays at 5:1 or better on every surface above.
- **Rule:** hairlines between rows inside a panel, and dialog footers.
- **Control Rule:** the visible edge that fields and empty checks need.

### State
- **Danger:** late work, failed actions, schedule conflicts and destructive actions.
- **Warning, Success, Info:** paused work, swipe to complete, and small category or status badges. They never fill large areas.

### Named Rules
**The One Loud Colour Rule.** One accent is on screen at a time, and the user chose it. Use the accent variables, never a literal lime.

**The Ink On Fill Rule.** Anything on the fill is near-black fill ink. White appears only on a fill-ink pill sitting on the card.

**The Red Means Trouble Rule.** Red is for late, failed, conflicting or destructive. High priority alone is a muted flame. On the poster, lateness is a fill-ink pill, because red would fight the card.

**The Grey Selection Rule.** A selected option in a segmented control turns Surface Inset grey with full ink. The accent is kept for progress and the main action.

## Typography

**Display, Body and Label Font:** Archivo variable, self-hosted, weight 100 to 900 and width 62% to 125% (with system sans fallbacks)

**Character:** One family does everything. Width and weight make the hierarchy: titles and numbers are wide and nearly black in weight, and interface text is normal width at 450 to 680. The width values are written as `font-stretch` in the code; the frontmatter gives the same value as a `wdth` axis.

### Hierarchy
- **Display** (880, 4rem, 0.96): the task on the poster. It steps by title length: 5rem short, 4rem medium, 3rem long. Phones use 3rem, 2.5rem and 1.75rem.
- **Page title** (850, 3rem, 1): one per page, 2.5rem on phones. Today uses 2rem so the poster stays largest.
- **Number** (880, 1.875rem to 8rem, 0.95): levels, counts and percentages, usually inside a ring.
- **Headline** (780, 1.5rem, 1.33): section titles, set above a panel.
- **Title** (780, 1.25rem): headings inside a panel. Dialog titles use the same size at 700.
- **Row title** (600, 1.0625rem): task names in lists.
- **Body** (450, 1rem, 1.5): explanation and content.
- **Label** (600, 0.875rem): field labels, options and most buttons.
- **Caption** (600, 0.75rem): weekday letters and small metadata. Row times and dates use 0.8125rem.

### Named Rules
**The Wide And Heavy Rule.** Emphasis comes from width, weight and size in Archivo. Do not add a second typeface.

**The Steady Number Rule.** Counts, times, percentages and dates use tabular numerals so they do not shift as they change.

**The Sentence Case Rule.** Titles, labels and buttons use normal capitals. Section titles stand alone, with no small label above them.

## Layout

Spacing sits on 8px, with 4px half steps inside components. The common steps are 8, 12, 16 and 24px; 32px separates columns and pads large panels. Sections on a page are 24px apart. Content is centred and capped at 72rem.

From 768px a sticky sidebar holds the logo, Add, the five hubs, Search and Settings. It is 4.5rem wide with icons only, and 14.5rem with labels from 1024px. Page gutters are 32px there and 16px on phones.

Below 768px the sidebar becomes a slim top bar and a floating bar at the bottom edge with the same five hubs. On Today the add field docks just above that bar. Other hubs except Plan get a round accent add button in its place. Rows fade to the canvas before they reach these controls, and all of them respect the safe area.

Today reads in order of importance: title, week rings and day tools on one line; the poster; the add field; then plain rows in two columns from 1024px. Between 768 and 1023px the week rings move under the poster. On phones they move below the lists so the next tasks are on the first screen.

Controls are built to 48px. On touch screens the shared controls allow 44px, and options inside a 48px segmented track are 40px tall.

### Named Rules
**The First And Largest Rule.** The most important thing on a page is first and biggest. Tools and history come after it.

**The One Accent Area Rule.** A screen has at most one large area of accent: the poster on Today, the level card on Stats. Other accent stays small: a button, a check, a ring.

**The Eight And Four Rule.** Space between things is a multiple of 8px. Use 4px steps only inside a component.

## Elevation & Depth

Depth has three layers: accent light on the canvas, solid panels on top of it, and glass for what floats. Panels have no border and no shadow. Shadow belongs to things that cover content.

**Light.** Today has a tall two-part accent glow behind the poster, running edge to edge under the navigation. Its opacity goes from 0.55 to 1 with the share of the day's tasks done (`--day-share`). Other pages have one fainter, shorter glow at the top.

**Glass.** A translucent fill, a 24px blur with 1.5 saturation, and a bright inner top edge. It is used for the sidebar, the top and bottom bars, the active hub, Today's week rings and day tools, the add field, and the two cards under the poster. Phones use a more opaque version behind docked controls because text scrolls beneath them. When the system asks for less transparency, glass turns solid and the light is removed.

### Shadow Vocabulary
- **Overlay** (dark `0 6px 16px rgb(0 0 0 / 0.4), 0 28px 64px rgb(0 0 0 / 0.3)`; softer in light): dialogs, menus, drawers and toasts.
- **Medium** (dark `0 3px 8px rgb(0 0 0 / 0.3), 0 14px 30px rgb(0 0 0 / 0.2)`): the round add button and a row being swiped.
- **Poster glow** (`0 0.5rem 1.5rem rgb(0 0 0 / 0.24), 0 2rem 4rem -1rem` at 44% accent, with a white inner top edge): the Today card. The Stats card uses the same idea at 32%.
- **Dock** (`0 1rem 2rem rgb(0 0 0 / 0.24)` with the glass edge): the bottom bar and docked add field.

### Named Rules
**The Glass Floats Rule.** Glass is for things that float over light or scrolling content. Lists, forms, charts and cards are solid.

**The Light Is Earned Rule.** The glow on Today shows how much of the day is done. Do not add glows that mean nothing.

## Shapes

Round and thick. Corners grow with the object: 0.5rem for badges, 1rem for fields, rows and sidebar items, 1.5rem for menus, 2rem for panels and dialogs, 2.5rem for the poster on desktop and 2rem on phones. Buttons, options, search, the add field and toasts are full pills. Icon buttons sit on circles or 1.5rem corners.

The ring is the signature shape. It starts at the top, has round caps and a visible track, and its stroke is usually 11 to 14% of its diameter, a little thicker at 2rem. At zero, only the track shows. Straight progress bars are 0.5rem pills in the same two colours.

Icons are Lucide outlines at 16 to 24px, drawn heavier (2.4 to 4) when they are active, very small or a main action.

### Named Rules
**The Ring Is Progress Rule.** A ring always shows a real share of something, and the number is also in the text. The only rings without data are the logo and the picture on the empty Habits page.

## Components

### Buttons
Plain, chunky pills that shrink slightly when pressed.
- **Shape:** full pill, 3rem tall, weight 680. Small, medium and large change the padding and text, not the height.
- **Primary:** Loud Fill with Fill Ink; lighter on hover. Usually one per view.
- **Secondary:** Surface Subtle, moving to Surface Inset on hover.
- **Ghost:** text only, with a Surface Subtle hover. Used for Cancel and settings rows.
- **Danger:** red text on a soft red fill; fills solid on hover.
- **Pressed / Focus / Disabled:** scales to 0.97; 2px accent outline with a 3px gap; grey fill with disabled ink.

### Segmented Controls and Page Tabs
The way to choose between a few options or views: a pill track with 0.25rem padding and 2.5rem options. The selected option is grey. The track is Surface on the canvas and Surface Subtle inside a panel. It scrolls sideways when it does not fit.

### Badges
Small status labels: 0.5rem corners, caption text, soft tint with matching text. Used for category and status only.

### Panels
- **Corner Style:** 2rem.
- **Background:** solid Surface, no border, no shadow.
- **Internal Padding:** 1.5rem, or 2rem from 768px. Row lists use 0.5rem so row hover can reach near the edge.
- **Title:** above the panel for a page section, inside it for a self-contained card.

### Task Rows
A round check, the title, muted metadata, then a menu. The check is 1.5rem with padding to a 48px target; done fills it with the accent and pops. Metadata sits beside the title, or below it on phones. Rows are split by a hairline, with none after the last. On touch, swipe right to complete and left to delete.

### Inputs / Fields
- **Style:** Surface Raised with a 1px Control Rule edge, 1rem corners, 3rem tall, label above.
- **Focus:** accent edge with a soft 3px accent ring.
- **Error / Disabled:** red edge, soft red ring and a message below; grey fill with disabled ink.
- **Search:** a solid pill with a leading icon and no edge.

### Add Field
A tall glass pill with an accent plus and a grey Add button that turns accent once there is text. Always open on Today: 4rem on desktop, 3.5rem and docked on phones.

### Navigation
- **Sidebar:** 3rem items with 1rem corners. The active hub is a glass tile with full ink and an accent icon; others are muted.
- **Bottom bar:** five hubs, a 24px icon over an 11px label. The active hub is accent coloured, heavier, and pops when chosen. Tasks carries a small accent count.

### Dialogs, Sheets and Menus
Solid Surface Raised with 2rem corners over a dark scrim. Forms slide up as a sheet on phones, with a drag handle, and centre on larger screens over a blurred scrim. Settings is a drawer from the right. The footer has a hairline, Cancel as ghost and one primary button. Floating controls are hidden while one is open. Menus are solid with 1.5rem corners and 3rem items.

### Toasts
A centred pill near the bottom edge, above the docked controls on phones, or at the top while a dialog is open. Undo toasts swap ink and canvas so they stand out.

### Poster Card (signature)
The next task on the Loud Fill, lighter toward its top right corner. It holds plain facts, the title, a dark Complete pill, a translucent Tomorrow pill, and today's ring. Up to two glass cards peek out below while more tasks remain, and tuck away as the day empties. Drag right to complete or left for tomorrow; a label shows what will happen. A calmer version without the deck carries the level on Stats.

### Rings (signature)
One component at every size: 2rem for a week day or habit, 3rem for a skill, 9 to 12rem for a goal or level, 17rem on the poster. In the calendar month the tracks are quieter, so finished parts read first. Past days with no activity have no ring at all, today always has one, and coming days show up to three grey dots for planned work.

### Colour Choice (signature)
Four 3rem circles in Settings. The selected one has a check and a double ring in its own colour. The change applies at once across the app.

### Motion
Controls respond in 140ms and surfaces in 190ms. Movement uses one curve, `cubic-bezier(0.16, 1, 0.3, 1)`: rings fill over 900ms and the light changes over 1200ms. Clearing the poster throws it off in 240ms and brings the next one up in 460ms. The ring throws 14 pieces for each task and 34 when the day is complete. With reduced motion, animations and transitions end at once, and the throw and burst are skipped.

## Do's and Don'ts

### Do:
- **Do** build with the CSS variables so all four accents and both themes work.
- **Do** use `action` for accent text and icons, and `ring-fill` for rings and bars. The raw fill is unreadable on white.
- **Do** put near-black fill ink on anything filled with the accent.
- **Do** show progress with the shared ring and state the value in text.
- **Do** keep panels solid, borderless and 2rem round.
- **Do** make new touch targets 48px.
- **Do** check a new screen in dark and light with at least two accents.
- **Do** add a reduced-motion path when animating from JavaScript; the global rule covers only CSS.

### Don't:
- **Don't** put a second large accent area on a screen.
- **Don't** use red for priority, mood, energy or decoration.
- **Don't** mark a selected option with the accent; use grey.
- **Don't** put glass or blur on lists, forms, charts or content cards.
- **Don't** add borders or shadows to panels; use a surface step.
- **Don't** lay out Today as equal cards or plain grey lists; the next task leads.
- **Don't** add small uppercase labels above titles.
- **Don't** hard-code white, black or a hex colour in a component; it breaks one of the themes.
