# Accommodation Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the home page rooms as compact cards: three side by side on desktop, swipe on phones.

**Architecture:** Layout-only change to `SuitesSection` (server component) and the price box in `room-offer.tsx`. CSS grid from `md` up, CSS scroll-snap row below; no new JavaScript.

**Tech Stack:** Next.js 16.5 (see `node_modules/next/dist/docs/`), React 19, Tailwind 4, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-30-accommodation-cards-design.md`

## Global Constraints
- No change to booking logic, room data, the room page or the admin. No new libraries, colours or fonts.
- Keep `section#accommodation`, one `<article>` per room, the `<h3>` room name and the link text "Explore suite" (existing tests use them).
- E2e runs only on the local database: start Docker Desktop, `npx supabase start`, and stop any `npm run dev` first.
- Work on branch `feature-accommodation-cards`. Do not push `main` (it can deploy the live site) without the owner's yes.

## Review Focus
1. Phone: only the card row scrolls sideways, never the whole page (Task 1 test).
2. With dates chosen, one room sold out or "Only N left": buttons still line up (Task 2 test covers priced cards; check the other two states by eye).
3. A fourth room type: starts a second row on desktop, joins the swipe row on phones (check by eye).
4. A long description or amenity from the admin: clamps or wraps inside the card (check by eye).
5. Keyboard on a phone-width window: tabbing to an off-screen card brings it into view (check by hand).

---

### Task 1: Compact cards and responsive layout

**Files:**
- Modify: `src/features/website/home/suites-section.tsx`
- Test: `tests/e2e/home.spec.ts`

**Interfaces:**
- Consumes: `plural(n, one, many?)` from `@/shared/lib/format`; `RoomOffer({ slug })`, `SearchLink` (unchanged props).

- [ ] **Step 1: Add the failing tests** to `tests/e2e/home.spec.ts`

```ts
const names = ["Deluxe Sea View", "Garden Cottage", "Family Suite"];
const card = (page: Page, name: string) =>
  page.locator("#accommodation article").filter({ has: page.getByRole("heading", { name }) });

test("on desktop the three room cards sit side by side with lined-up links", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const cards = [], links = [];
  for (const name of names) {
    cards.push((await card(page, name).boundingBox())!);
    links.push((await card(page, name).getByRole("link", { name: "Explore suite" }).boundingBox())!);
  }
  for (const i of [1, 2]) {
    expect(Math.abs(cards[i].y - cards[0].y)).toBeLessThan(2);
    expect(Math.abs(cards[i].height - cards[0].height)).toBeLessThan(2);
    expect(Math.abs(links[i].y - links[0].y)).toBeLessThan(2);
    expect(cards[i].x).toBeGreaterThan(cards[i - 1].x);
  }
  expect(cards[0].height).toBeLessThan(650);
});

test("on a phone the room cards swipe sideways and the next one peeks in", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const first = (await card(page, names[0]).boundingBox())!;
  const second = (await card(page, names[1]).boundingBox())!;
  expect(Math.abs(second.y - first.y)).toBeLessThan(2);
  expect(second.x).toBeGreaterThan(first.x);
  expect(second.x).toBeLessThan(390);
  expect(second.x + second.width).toBeGreaterThan(390);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await card(page, names[2]).scrollIntoViewIfNeeded();
  await expect(card(page, names[2])).toBeInViewport({ ratio: 0.5 });
});
```

Change the first import to `import { expect, test, type Page } from "@playwright/test";`.

- [ ] **Step 2: Run** `npx playwright test tests/e2e/home.spec.ts` — the two new tests FAIL (cards are stacked); the others pass.

- [ ] **Step 3: Rebuild the card markup** in `SuitesSection()` with these values:
  - Section padding `py-14 md:py-16`; card row margin `mt-10`.
  - Row: `-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:px-0 lg:grid-cols-3`.
  - Article: `flex w-[82%] shrink-0 snap-start flex-col overflow-hidden rounded-media border border-kr-sand md:w-auto`.
  - Photo: `relative aspect-[3/2] bg-kr-sand`, `sizes="(min-width: 1024px) 370px, (min-width: 768px) 50vw, 82vw"`.
  - Body: `flex flex-1 flex-col p-5`. Name `ed-h3`; description `mt-2 line-clamp-2`, existing text styles.
  - One line replaces the `<dl>`: `Up to {plural(maxOccupancy, "guest")} · {plural(maxAdults, "adult")}, {plural(maxChildren, "child", "children")}`.
  - Amenities: `slice(0, 3)` as one wrapping row joined visually with " · ".
  - Bottom block `mt-auto` holding `<RoomOffer />` then the link (`mt-4`, `self-start`).
  - Remove the `flip` logic and the `0{i + 1}` label.

- [ ] **Step 4: Run** `npx playwright test tests/e2e/home.spec.ts` — all PASS. If the height assertion fails, tighten spacing; do not raise the limit.

- [ ] **Step 5: Commit**

```bash
git add src/features/website/home/suites-section.tsx tests/e2e/home.spec.ts
git commit -m "Show the home page rooms as compact cards"
```

### Task 2: Compact price box, and final checks

**Files:**
- Modify: `src/features/website/home/room-offer.tsx`
- Test: `tests/e2e/home.spec.ts`

**Interfaces:**
- Consumes: `card()` and `names` from Task 1's tests. `RoomOffer({ slug })` keeps its signature; all its wording stays.

- [ ] **Step 1: Add the failing test**

```ts
test("with dates chosen the priced cards keep their Book buttons lined up", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/?checkIn=2027-02-10&checkOut=2027-02-12&adults=2&children=0&rooms=1#accommodation");
  const boxes = [];
  for (const name of names) {
    const book = card(page, name).getByRole("button", { name: "Book", exact: true });
    await expect(book).toBeVisible();
    boxes.push((await book.boundingBox())!);
  }
  for (const b of boxes) expect(Math.abs(b.y - boxes[0].y)).toBeLessThan(2);
  expect((await card(page, names[0]).boundingBox())!.height).toBeLessThan(680);
});
```

- [ ] **Step 2: Run** `npx playwright test tests/e2e/home.spec.ts` — expected to FAIL on height or alignment. If it already passes, still do Step 3.

- [ ] **Step 3: Tighten the price box** in `room-offer.tsx`: `box` becomes `rounded-media bg-kr-mint/40 p-3 font-kr-label text-sm` (no top margin; the card's bottom block spaces it), priced grid `gap-2`, price `text-xl`.

- [ ] **Step 4: Run** `npx playwright test tests/e2e/home.spec.ts` — all PASS.

- [ ] **Step 5: Full checks:** `npm run lint && npm run typecheck && npm test && npm run build` — all pass.

- [ ] **Step 6: Look at it** at 1440x900, 820x1180 and 390x844, with and without dates, and go through Review Focus 2-5. On 1440x900 without dates, check heading and cards fit on one screen; report it if not.

- [ ] **Step 7: Commit**

```bash
git add src/features/website/home/room-offer.tsx tests/e2e/home.spec.ts
git commit -m "Make the room price box compact"
```
