# Availability bar: StayVista-style pills (approved 2026-12-21)

## Intent
Make the home check-availability bar look and work like the StayVista reference: rounded pills for dates, guests and a dark search button. Keep the site's own colours and fonts.

## Goals
- One restyle of `AvailabilityBar` covers hero, "reserve" section and mobile dock.
- Dates pill: Check-in → Check-out, "Select Date" placeholders, range calendar popover (two months, past dates disabled). Self-written, no new dependency.
- Guests pill: "2 Guests, 1 Room"; popover with Adults (1-6), Children (0-6), Rooms (1+) steppers.
- SEARCH pill button submits GET to `/book` with checkIn, checkOut, adults, children, rooms (+ optional roomType).
- Mobile: pills stack; dock keeps working.

## Non-goals
- No change to `/book`, or to the CMS `HeroBookingBar`.
- No new colours/fonts, no new libraries.

## Approaches
1. Self-written calendar + popovers using existing Tailwind tokens (chosen).
2. Add react-day-picker: faster calendar, new dependency, styling overrides. Rejected.
3. Keep native date inputs, only restyle: doesn't match reference. Rejected.

## Builder's calls
- Rooms max 4 (my call). Check-out must be after check-in; picking an earlier check-out restarts the range.
- Hidden inputs keep the form working without JS state tricks.
