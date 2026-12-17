# LearnSelf Campus — "Mirror Glass" redesign (Nov 2026)

A visual and UX change only. No routes, queries, server actions, auth, permissions or Supabase code changed.
Every page kept every form action, field name and link it had before (checked file by file).

## Design system (app/globals.css)
- Palette: midnight #060A1C, indigo #161C52, electric blue #3D7BFF, violet #9A7BFF, cyan #52E5F2;
  magenta #FF4FA3 only for "mixed signals"/alerts; amber #FFB867 as the warm accent ("needs practice").
- Type: Bricolage Grotesque (variable, self-hosted). Wide/heavy for headlines, text cut for body. Mono only for real codes.
- Layers: 0 atmosphere (static gradients, no blur) · 1 glass panels · 2 rows/items/cards · 3 header, bottom bar, menus (the only blurred surfaces).
- Zones: each area has its own light and a faint motif (components/Zone.tsx):
  Home horizon · Academic benzene lattice · Personal constellation · Mirror reflection rings · Arena trajectories · Chat bubbles · Guide compass · Admin site plan.
- All previous class names still exist (panel, row, item, card, chip, out, tabs, btn, grid2, flag, next, msg…), restyled.

## New components
- Icon.tsx: stroke icon set for navigation · Mark.tsx: the LearnSelf mark (an L and its reflection) · app/icon.svg favicon
- Zone.tsx: per-area atmosphere · Interactions.tsx: cursor light, profile-menu closing, busy state on pressed submit buttons
- CampusScene.tsx: CSS-3D glass campus on the login page (no WebGL) · MirrorMeter.tsx: mirror outcomes as a ring
- app/error.tsx, app/not-found.tsx: styled error and missing-page states · lib/initials.ts: avatar initials

## Changed files
app/globals.css, app/layout.tsx, app/page.tsx, app/login/page.tsx, app/consent/page.tsx,
app/student/page.tsx (greeting, mode doorways, mirror ring), app/student/academic/page.tsx (mirror ring),
components/Shell.tsx (new header, avatar + profile menu with sign out, skip link), components/Nav.tsx (icons; bottom bar split out).

## Dependency added
- @fontsource-variable/bricolage-grotesque 5.3.0: self-hosted font files. No calls to Google Fonts, about 130 KB (Latin subset only, loaded on demand).

## Accessibility and performance
- Reduced motion, reduced transparency, forced colours, print and no-backdrop-filter fallbacks.
- Visible focus rings, skip link, aria-current on navigation, Escape closes the profile menu.
- No continuous animation except the login orb's slow float (stops with reduced motion). No images, no video, no WebGL.

## Known items
- Next.js 16.4.2 has moderate security advisories (npm audit). Fixed in 16.4.6. Not upgraded as part of this work.
- Live Supabase sign-in, magic links and server actions were not tested against a real database.
