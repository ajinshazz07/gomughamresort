# Home page accommodation: compact room cards (approved 2026-12-30)

## Intent
Guests should compare the rooms and pick one without scrolling a full screen per room.
Today: section 2089px at 1440x900 (cards ~500px); 2849px at 390x844 (cards ~770px).

## Goals
- Desktop (1024px and up): three cards side by side, equal width and height. A fourth room starts a second row.
- Tablet (768-1023px): two per row.
- Phone (below 768px): swipe sideways; the edge of the next card shows.
- Card, top to bottom: 3:2 photo, name, description (max 2 lines), "Up to N guests · A adults, C children",
  up to 3 amenities, price box, "Explore suite". Price box and button sit at the bottom so they line up.
- Less space above the heading, so heading and cards should just fit 1440x900 without dates (estimate).
- Remove the 01/02/03 labels.

## Non-goals
No change to booking logic, room data, the room page or the admin. No new libraries, colours or fonts.

## Approaches
1. Three cards side by side (chosen): all rooms comparable at once; smaller photos.
2. Slim rows, small photo left: more text room; still scroll to compare.
3. Tabs, one room at a time: shortest; hides two rooms.
On phones, swipe (chosen) is shorter than stacking; some guests may not swipe.
