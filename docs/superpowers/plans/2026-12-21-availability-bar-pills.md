# Availability Bar Pills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle `AvailabilityBar` as StayVista-style pills (dates range calendar, guests popover with rooms, dark SEARCH button).

**Architecture:** Pure date helpers in a tested lib file; two small client components (range calendar, guests popover); `AvailabilityBar` composes them and keeps submitting a GET form to `/book` through hidden inputs.

**Tech Stack:** Next.js 16 / React, Tailwind with `kr-*` tokens, lucide-react, vitest (unit, node env), Playwright (e2e).

**Spec:** `docs/superpowers/specs/2026-12-21-availability-bar-pills-design.md`

## Global Constraints

- No new dependencies; keep site colours/fonts (`kr-*` tokens, `font-kr-label`, `eyebrow`).
- Form keeps `aria-label="Suite availability search"` (the mobile dock observes it) and `action="/book" method="get"`.
- Submitted fields: `checkIn`, `checkOut` (YYYY-MM-DD), `adults` (1-6), `children` (0-6), `rooms` (1-4), optional `roomType`.
- Past dates disabled; check-out strictly after check-in.
- Do not touch `/book` or `hero-booking-bar.tsx`. Props of `AvailabilityBar` unchanged (`id`, `roomType`, `label`, `onDark`).

## Review Focus

- Clicking an earlier day than check-in while picking check-out restarts the range (test in Task 1).
- Submitting with no dates must be blocked (hidden inputs `required`-equivalent: SEARCH opens the calendar instead of submitting).
- Popover closes on outside click and Escape; keyboard can reach steppers.
- Guests label singular/plural: "1 Guest, 1 Room".
- Dock still works with the taller form (scrolls inside its 75svh panel).

---

### Task 1: Range logic

**Files:**
- Create: `src/features/website/lib/date-range-pick.ts`
- Test: `tests/unit/date-range-pick.test.ts`

**Interfaces:**
- Produces: `pickDate(range: {checkIn: string; checkOut: string}, day: string): {checkIn: string; checkOut: string}`; `guestsLabel(adults: number, children: number, rooms: number): string`; `monthGrid(year: number, month: number): (string | null)[]` (ISO days, null padding, Monday-first).

- [ ] **Step 1: Write failing tests** `pickDate` — empty range + day → `{checkIn: day, checkOut: ""}`; checkIn set + later day → sets checkOut; checkIn set + earlier-or-equal day → restarts with that day as checkIn, checkOut ""; complete range + any day → restarts. `guestsLabel(2,0,1)` → `"2 Guests, 1 Room"`; `(1,1,2)` → `"2 Guests, 2 Rooms"` (children count as guests); `(1,0,1)` → `"1 Guest, 1 Room"`. `monthGrid(2027,1)` has 28 days, first non-null entry `2027-02-01`, padding length 0 (Feb 1 2027 is a Monday).
- [ ] **Step 2:** Run `npx vitest run tests/unit/date-range-pick.test.ts` — expect FAIL (module missing).
- [ ] **Step 3:** Implement the three functions in `date-range-pick.ts` using string ISO comparison (no timezone conversion).
- [ ] **Step 4:** Run the same command — expect PASS.

### Task 2: Calendar and guests components

**Files:**
- Create: `src/features/website/home/range-calendar.tsx`, `src/features/website/home/guests-popover.tsx`

**Interfaces:**
- Consumes: Task 1 functions.
- Produces: `RangeCalendar({ checkIn, checkOut, min, onChange }: { checkIn: string; checkOut: string; min: string; onChange: (r: {checkIn: string; checkOut: string}) => void })` rendering two months with prev/next, past days (< `min`) disabled, selected range highlighted in `kr-navy`; `GuestsPopover({ adults, children, rooms, onChange })` with `onChange(next: {adults: number; children: number; rooms: number})` and steppers Adults 1-6, Children 0-6, Rooms 1-4, each stepper with `aria-label` like "Increase rooms".

- [ ] **Step 1:** Implement both as client components; day buttons labelled with the full date (`aria-label="10 February 2027"`).
- [ ] **Step 2:** `npx tsc --noEmit` — expect no errors.

### Task 3: Compose the bar

**Files:**
- Modify: `src/features/website/home/availability-bar.tsx`
- Modify: `tests/e2e/home.spec.ts` (test at line 19 "the hero availability bar opens the booking page with the chosen dates")

**Interfaces:**
- Consumes: `RangeCalendar`, `GuestsPopover`, `guestsLabel`.

- [ ] **Step 1: Update the e2e test first:** open the dates pill (`getByRole("button", {name: /Check-in/})`), click days labelled `10 February 2027` then `12 February 2027` (navigate months as needed), click button `SEARCH`, expect URL matching `/\/book\?.*checkIn=2027-02-10.*checkOut=2027-02-12.*adults=2.*rooms=1/`. Add a case: clicking SEARCH with no dates keeps URL on `/` and opens the calendar.
- [ ] **Step 2:** Rewrite `AvailabilityBar`: rounded-full pills (`bg-kr-sand/40`-style tint from existing tokens), dates pill "Check-in  →  Check-out" with "Select Date" placeholders, guests pill with `guestsLabel`, SEARCH button (`onDark` keeps `bg-kr-charcoal`, otherwise `bg-kr-navy`; text from `label` prop uppercased by `eyebrow` style — default label becomes "Search"). Hidden inputs for all submitted fields; SEARCH click with missing dates calls `preventDefault` and opens the calendar. Popovers close on outside click and Escape.
- [ ] **Step 3:** Run `npx tsc --noEmit && npx eslint src/features/website/home` — expect clean.
- [ ] **Step 4:** Run `npx playwright test tests/e2e/home.spec.ts` (uses the running dev server) — expect PASS; check the hero, bottom "reserve" section and mobile dock visually at 390px and 1280px.
