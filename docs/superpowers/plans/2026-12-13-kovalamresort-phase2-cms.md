# KovalamResort Phase 2 — Public Website and CMS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Staff with `cms.*` permissions can build and publish the public website (pages made of structured sections, photos, facilities, contact details, SEO) from the admin panel, and the site shows a change right after Publish, never before.

**Architecture:** Each page keeps two copies of its content. Editors change the draft (`cms_sections` rows plus page fields). **Publish** validates every section with Zod and writes a frozen snapshot to `cms_pages.published_content`. The public site reads only that snapshot (anon can't read drafts), inside `'use cache'` functions tagged `cms`; publish actions call `updateTag('cms')`. Photos live in a public Supabase Storage bucket `media`. Pages refer to photos by `media_library.id`, so replacing a photo never breaks a page.

**Tech Stack:** As Phase 1 — Next.js 16.5 (Cache Components on), Supabase, Zod, React Hook Form, shadcn/ui (Base UI), Vitest, Playwright, pgTAP.

**Spec:** `/Users/ajinsha/Downloads/KovalamResort_Full_System_Design.pdf` §5 (CMS bullets on page 1), §7 (cms_pages, cms_sections, media_library, site_settings), §10, §12 Phase 2, §13; and `docs/architecture/roles-and-permissions.md` §5 Phase 2 rows, §6, §8, §9 (updated on this branch).

## Global Constraints

- "Use structured content blocks such as hero, text, image, room cards, gallery, FAQ and CTA. Avoid an unrestricted page builder in version one."
- "Save edits as draft. Preview the page. Publish only after validation."
- "Store image files in Supabase Storage and store their bucket/path/metadata in the database."
- "Use a published flag or status and published_at timestamp so the public website never displays unfinished drafts."
- "Keep SEO fields per page: slug, title, meta description, canonical URL where needed, Open Graph image and index/no-index setting."
- The spec's **room cards** block needs `room_types`, which arrive in Phase 3; Phase 3 adds a `room_cards` section type. Banners are `hero` sections and FAQs are `faq` sections (no separate tables), per the roles doc §5.
- Every admin page calls `requirePagePermission(...)` and every admin server action calls `requirePermission(...)` itself (layouts don't re-run on client navigation).
- Access rules exactly as `roles-and-permissions.md` §5 Phase 2 rows; audited actions as §8 (CMS publish/unpublish, media delete, site settings changes).
- Text is plain text, rendered by React (no HTML injection, no rich-text editor in v1). Link fields accept only same-site paths, `https://`, `mailto:`, `tel:`.
- Images: JPEG, PNG, WebP, AVIF; max 5 MB; type checked from the file's first bytes, not its name.
- Cache Components rules from Phase 1: request-bound reads inside `<Suspense>`; no `[WebServer] Error` lines in e2e output.
- Next.js 16 APIs: read `node_modules/next/dist/docs/` (`use-cache`, `cacheTag`, `updateTag`, `generateMetadata`, `sitemap`, `robots`) before using them.

## Review Focus

1. **Editing a published page doesn't change the live site.** The site shows the old content until Publish, including after a page reload. (Task 6 e2e)
2. **Replacing a photo used on a published page:** the page shows the new photo with no broken image, and no republish is needed. (Task 4 e2e)
3. **A non-image renamed `.jpg`, or a file over 5 MB:** refused with a clear message, and nothing is stored. (Task 4 unit + e2e)
4. **A reserved or duplicate address (`admin`, `login`, an existing slug), or renaming a published page's address:** refused with a clear message. A published page's slug is locked: unpublish first. (Task 5 e2e)
5. **`<script>` in a text field, or `javascript:` in a button link:** shown as plain text or refused, and never runs. (Task 2 unit + Task 3 e2e)

---

## File structure

```
supabase/migrations/20261213000001_cms.sql          # tables, triggers, RLS, storage bucket + policies, settings keys
supabase/tests/database/cms.test.sql
supabase/seed.sql                                    # + local demo pages
src/lib/cms/sections.ts                              # SECTION_TYPES, Zod schema per type, defaults, safeHref
src/lib/cms/page-meta.ts                             # slug rules, page meta schema
src/lib/cms/publish.ts                               # PublishedContent type, buildPublishedContent()
src/lib/cms/image-type.ts                            # sniffImageType()
src/lib/settings/settings.ts                         # SETTING_KEYS, settingsSchema
src/lib/supabase/public.ts                           # anon client without cookies (for 'use cache')
src/lib/media-url.ts                                 # mediaPublicUrl()
src/services/cms/public-cms.service.ts               # cached public reads
src/services/cms/pages.service.ts                    # editor CRUD, publish/unpublish
src/services/cms/media.service.ts
src/services/cms/facilities.service.ts
src/services/settings/settings.service.ts
src/components/website/{site-header,site-footer}.tsx
src/components/website/sections/{section-renderer,hero,text,image,gallery,faq,cta,facilities}.tsx
src/components/admin/cms/...                         # forms, media picker, section editors
src/app/(website)/{layout,page}.tsx, [slug]/page.tsx, sitemap.ts, robots.ts (in src/app/)
src/app/admin/(panel)/cms/{page.tsx,new/,pages/[id]/,pages/[id]/preview/,media/,facilities/}
src/app/admin/(panel)/settings/page.tsx
tests/unit/{sections,page-meta,publish,image-type,settings}.test.ts
tests/e2e/{cms-public,cms-media,cms-editor,cms-facilities,settings,cms-permissions}.spec.ts
tests/e2e/helpers/staff.ts, tests/e2e/fixtures/{sample.jpg,not-an-image.jpg}
```

---

### Task 1: CMS database — tables, publish guard, RLS, storage

**Files:**
- Create: `supabase/migrations/20261213000001_cms.sql`, `supabase/tests/database/cms.test.sql`
- Modify: `src/types/database.ts` (regenerate)

**Interfaces — Produces (SQL):**
- `private.set_updated_at()` trigger function (sets `updated_at = now()`)
- `public.media_library (id uuid pk, storage_bucket text not null default 'media', storage_path text unique not null, file_name text not null, mime_type text not null check in ('image/jpeg','image/png','image/webp','image/avif'), size_bytes int not null check (size_bytes between 1 and 5242880), width int, height int, alt_text text not null default '' check (char_length(alt_text) <= 250), uploaded_by uuid references profiles on delete set null, created_at, updated_at)`
- `public.cms_pages (id uuid pk, title text not null (1–120), slug text unique not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 60), status text not null default 'draft' check in ('draft','published'), seo_title text (≤70), seo_description text (≤160), canonical_url text, og_image_id uuid references media_library on delete set null, no_index boolean not null default false, show_in_nav boolean not null default false, nav_order int not null default 0, published_content jsonb, published_at timestamptz, created_by uuid references profiles on delete set null, updated_by uuid references profiles on delete set null, created_at, updated_at)`, plus check `(status = 'published') = (published_content is not null and published_at is not null)`
- `public.cms_sections (id uuid pk, page_id uuid not null references cms_pages on delete cascade, section_type text not null check in ('hero','text','image','gallery','faq','cta','facilities'), content_json jsonb not null default '{}', sort_order int not null default 0, created_at, updated_at)`, index on `(page_id, sort_order)`
- `public.facilities (id uuid pk, name text not null (1–80), description text not null default '' (≤500), icon text not null default 'sparkles', image_id uuid references media_library on delete set null, sort_order int not null default 0, is_published boolean not null default false, created_at, updated_at)`
- `public.site_settings (setting_key text pk, setting_value text not null default '' (≤500), is_public boolean not null default true, updated_by uuid references profiles on delete set null, updated_at)`, seeded in the migration with keys `resort_name` ('Kovalam Resort'), `tagline`, `phone`, `whatsapp`, `email`, `address`, `check_in_time` ('14:00'), `check_out_time` ('11:00'), `google_maps_url`, `instagram_url`, `facebook_url`, all `is_public = true`
- Trigger `guard_cms_publish` (BEFORE INSERT OR UPDATE on `cms_pages`, SECURITY INVOKER, trust rule identical to Phase 1's `protect_profile_role`): non-trusted callers without `cms.publish` cannot insert a published row, or change `status`, `published_content` or `published_at` → `42501`. Same for `facilities.is_published` (trigger `guard_facility_publish`).
- `public.media_usage(p_media_id uuid) returns table (kind text, label text)`, SECURITY INVOKER, executable by `authenticated`. It returns one row per use: `('page', title)` when `og_image_id` matches or `published_content::text` contains the id; `('section', page title)` when a draft section's `content_json::text` contains the id; `('facility', name)`; `('setting', setting_key)` when a setting value equals the id.
- Storage: bucket `media` inserted with `public = true`, `file_size_limit = 5242880`, `allowed_mime_types = '{image/jpeg,image/png,image/webp,image/avif}'`. `storage.objects` policies for `authenticated` on insert, update and delete, each requiring `bucket_id = 'media' and (select public.has_permission('media.manage'))`.
- Grants/RLS exactly per `roles-and-permissions.md` §5. Anon on `cms_pages`: `grant select (slug, published_content, published_at, show_in_nav, nav_order) to anon`, with policy `status = 'published'`.

- [ ] **Step 1: Write failing pgTAP tests** in `supabase/tests/database/cms.test.sql`. Copy Phase 1's setup pattern, including isolating from existing data. Assertions:
  - RLS is enabled on all five tables, and the `media` bucket exists, is public, and has a 5 MB limit
  - anon: selecting `slug, published_content` returns only published pages; `select title from cms_pages` → throws 42501; `cms_sections` → throws 42501; `site_settings` returns only `is_public` rows; `facilities` returns only `is_published` rows
  - editor: can insert a draft page and sections, and can publish (has `cms.publish`)
  - with `cms.publish` removed from `editor` inside the transaction (`delete from role_permissions where role='editor' and permission='cms.publish'`): editor updating `status='published'` → throws 42501; editing `title` still works
  - front_desk: insert into `cms_pages` → throws 42501; select from `cms_sections` → 0 rows
  - editor can insert into `media_library`; front_desk cannot (42501)
  - `media_usage()` returns a `facility` row for a facility that uses the image, and a `section` row for a draft section that contains its id
  - editor `update site_settings` → 0 rows changed (no `settings.manage`); admin → changes 1 row
  - the status check constraint refuses `status='published'` with `published_content` null

- [ ] **Step 2: Run** `npm run test:db` — Expected: FAIL (`relation "public.cms_pages" does not exist`).

- [ ] **Step 3: Write the migration.** `updated_at` triggers on all five tables. RLS checks are written as `(select public.has_permission('x'))`.

- [ ] **Step 4: Run** `npx supabase db reset && npm run test:db` — Expected: PASS (Phase 1 tests too).

- [ ] **Step 5: Regenerate types** (`npm run gen:types`); `npm run typecheck` passes.

- [ ] **Step 6: Commit** `git add -A && git commit -m "add CMS tables, publish guard, media bucket and site settings"`

---

### Task 2: Content rules — section schemas, page rules, publish snapshot, image sniffing, settings schema

**Files:**
- Create: `src/lib/cms/sections.ts`, `src/lib/cms/page-meta.ts`, `src/lib/cms/publish.ts`, `src/lib/cms/image-type.ts`, `src/lib/settings/settings.ts`
- Test: `tests/unit/{sections,page-meta,publish,image-type,settings}.test.ts`

**Interfaces — Produces:**
- `SECTION_TYPES = ['hero','text','image','gallery','faq','cta','facilities'] as const`; `type SectionType`
- `SECTION_LABELS: Record<SectionType, string>` ('Hero banner', 'Text', 'Image', 'Gallery', 'FAQ', 'Call to action', 'Facilities list')
- `safeHrefSchema`: accepts `/path` (via Phase 1 `safeRedirectPath(v) === v`), `https://…`, `mailto:…`, `tel:…`; anything else gives the error "Use a page path like /contact, or an https://, mailto: or tel: link."
- `sectionSchemas: { [T in SectionType]: z.ZodType }` with content shapes:
  - `hero { heading (1–120), subheading? (≤240), imageId? uuid, ctaLabel? (≤40), ctaHref? safeHref }`, refined so `ctaLabel` and `ctaHref` are both set or both empty
  - `text { heading? (≤120), body (1–5000) }`
  - `image { imageId uuid, caption? (≤200) }`
  - `gallery { heading? (≤120), imageIds uuid[] (1–48) }`
  - `faq { heading? (≤120), items { question (1–200), answer (1–2000) }[] (1–50) }`
  - `cta { heading (1–120), body? (≤500), buttonLabel (1–40), buttonHref safeHref }`
  - `facilities { heading? (≤120) }`
- `defaultSectionContent(type: SectionType): unknown` — starter content for a new section (it does **not** have to pass validation, e.g. an empty gallery)
- `parseSectionContent(type, content): { ok: true; data } | { ok: false; errors: string[] }`
- `RESERVED_SLUGS = ['admin','api','auth','login','register','forgot-password','reset-password','my-bookings','rooms','book','sitemap.xml','robots.txt']`
- `slugSchema` (regex as in the DB, ≤60, not reserved: "That address is reserved. Choose another."); `slugify(title: string): string`
- `pageMetaSchema { title (1–120), slug, seoTitle? (≤70), seoDescription? (≤160), canonicalUrl? https URL, ogImageId? uuid, noIndex boolean, showInNav boolean, navOrder int 0–99 }`
- `type PublishedContent = { version: 1; title: string; seo: { title: string; description: string | null; canonicalUrl: string | null; ogImageId: string | null; noIndex: boolean }; sections: { id: string; type: SectionType; content: unknown }[] }`
- `buildPublishedContent(page: { title; seo_title; seo_description; canonical_url; og_image_id; no_index }, sections: { id; section_type; content_json; sort_order }[]): { ok: true; content: PublishedContent } | { ok: false; errors: { sectionId: string; position: number; messages: string[] }[] }` — sorts by `sort_order`; `seo.title` falls back to `title`; fails when there are no sections ("Add at least one section before publishing.")
- `sniffImageType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | 'image/avif' | null` — magic bytes: JPEG `FF D8 FF`; PNG `89 50 4E 47 0D 0A 1A 0A`; WebP `RIFF????WEBP`; AVIF `????ftypavif` or `????ftypavis`
- `SETTING_KEYS` (the 11 keys from Task 1, `as const`), `type SettingKey`, `type SettingsInput`, `SETTING_LABELS`, `settingsSchema` (all optional strings ≤500; `email` must be an email if set; `*_url` keys must be https if set; `phone`/`whatsapp` match Phase 1's phone regex; `check_in_time`/`check_out_time` match `^([01]\d|2[0-3]):[0-5]\d$`)

- [ ] **Step 1: Write failing tests.** Key cases:

```ts
// sections.test.ts
expect(parseSectionContent('text', { body: '<script>alert(1)</script>' }).ok).toBe(true); // stored as plain text; renderer escapes it
expect(parseSectionContent('cta', { heading: 'Book', buttonLabel: 'Go', buttonHref: 'javascript:alert(1)' }).ok).toBe(false);
expect(parseSectionContent('cta', { heading: 'Book', buttonLabel: 'Go', buttonHref: '//evil.example' }).ok).toBe(false);
expect(parseSectionContent('cta', { heading: 'Book', buttonLabel: 'Go', buttonHref: '/contact' }).ok).toBe(true);
expect(parseSectionContent('hero', { heading: 'Hi', ctaLabel: 'Book' }).ok).toBe(false);        // label without link
expect(parseSectionContent('gallery', { imageIds: [] }).ok).toBe(false);
expect(parseSectionContent('faq', { items: [{ question: 'Pets?', answer: 'Yes' }] }).ok).toBe(true);
// page-meta.test.ts
expect(slugSchema.safeParse('admin').success).toBe(false);
expect(slugSchema.safeParse('About Us').success).toBe(false);
expect(slugify('About Us & Contact!')).toBe('about-us-contact');
// publish.test.ts
//  - sections come out in sort_order; seo.title falls back to title
//  - an invalid section returns its position (1-based) and messages
//  - no sections → ok false, "Add at least one section before publishing."
// image-type.test.ts — the real header bytes for each of the four types, plus 'GIF89a' and '%PDF' → null
// settings.test.ts — email 'nope' fails; check_in_time '25:00' fails; instagram_url 'http://x' fails
```

- [ ] **Step 2: Run** `npx vitest run tests/unit` — Expected: the new files FAIL (modules missing).
- [ ] **Step 3: Implement the five modules.**
- [ ] **Step 4: Run** `npx vitest run` — Expected: all pass.
- [ ] **Step 5: Commit** `git commit -m "add CMS section schemas, page rules, publish snapshot and image checks"`

---

### Task 3: Public website — cached reads, section renderers, pages, SEO

**Files:**
- Create: `src/lib/supabase/public.ts`, `src/lib/media-url.ts`, `src/services/cms/public-cms.service.ts`, `src/components/website/**`, `src/app/(website)/layout.tsx`, `src/app/(website)/[slug]/page.tsx`, `src/app/sitemap.ts`, `src/app/robots.ts`
- Modify: `src/app/(website)/page.tsx`, `next.config.ts`, `supabase/seed.sql`
- Test: `tests/e2e/cms-public.spec.ts`, `tests/e2e/helpers/cms.ts`

**Interfaces:**
- Consumes: `PublishedContent`, `SectionType` (Task 2); the tables (Task 1)
- Produces:
  - `createPublicClient()` — anon `@supabase/supabase-js` client with no cookies and no session (safe inside `'use cache'`)
  - `mediaPublicUrl(storagePath: string): string` → `${NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${storagePath}`
  - `type MediaItem = { id; url; alt; width: number | null; height: number | null }`
  - In `public-cms.service.ts` (each `'use cache'` + `cacheTag('cms')`):
    - `getPublishedPage(slug: string): Promise<PublishedContent | null>`
    - `getNavPages(): Promise<{ slug: string; title: string }[]>` — published, `show_in_nav`, ordered by `nav_order`
    - `getPublicSettings(): Promise<Record<SettingKey, string>>`
    - `getPublishedFacilities(): Promise<{ id; name; description; icon; image: MediaItem | null }[]>`
    - `getMediaByIds(ids: string[]): Promise<Record<string, MediaItem>>`
    - `getPublishedSlugs(): Promise<{ slug: string; publishedAt: string; noIndex: boolean }[]>` (anon cannot read `no_index`, so it comes from `published_content.seo.noIndex`)
  - `<SectionRenderer content={PublishedContent} />` — collects the image ids, loads media and facilities, and renders each section component. A missing image renders nothing (never a broken `<img>`). Text bodies are split on blank lines into `<p>` elements as plain text.
  - Test helper `publishTestPage(input: { slug; title; sections: { type; content }[]; showInNav?: boolean }): Promise<string>` in `tests/e2e/helpers/cms.ts` — service-role inserts of a page plus sections and a valid snapshot built with `buildPublishedContent`; returns the page id. `createDraftPage(...)` does the same without publishing.

Behaviour:
- `/` shows the published page with slug `home`. If none exists, it shows a simple welcome built from `resort_name` and `tagline`.
- `/[slug]` shows a published page; drafts and unknown slugs → `notFound()`; `/home` → redirect to `/`.
- `generateMetadata` on both routes: `title` = `seo.title`, `description`, `alternates.canonical`, `openGraph.images` (from `ogImageId`), and `robots: { index: false }` when `noIndex` is set.
- `sitemap.ts`: published pages that are not no-index (`/` for `home`). `robots.ts`: disallow `/admin`, `/my-bookings`, `/api`; points to the sitemap.
- The site layout has a header (resort name, nav pages, Login link) and a footer (address, phone, email, WhatsApp, check-in/out times, social links; only the ones that are set).
- `next.config.ts`: `images.remotePatterns` built from `NEXT_PUBLIC_SUPABASE_URL` for path `/storage/v1/object/public/media/**`.
- `seed.sql` (local only): a published `home` page (hero + text + cta), a published `about` page (`show_in_nav`), and a draft `contact` page.

- [ ] **Step 1: Write the failing e2e test** `cms-public.spec.ts`:
  - a published page at `/e2e-<ts>` shows its hero heading, text body and CTA link; the page `<title>` is its SEO title
  - a draft page at `/e2e-draft-<ts>` → 404
  - a `show_in_nav` published page appears in the header nav
  - a text body `<script>window.__pwned=1</script>` is shown as visible text, and `window.__pwned` is `undefined`
  - a published page with `noIndex` has `<meta name="robots" content="noindex…">` and is missing from `/sitemap.xml`; an indexable one is listed
  - `/robots.txt` contains `Disallow: /admin`

- [ ] **Step 2: Run** `npx playwright test tests/e2e/cms-public.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command plus `npx playwright test tests/e2e/guards.spec.ts` (the home page still has its Login link) — Expected: PASS, with no `[WebServer] Error` lines.
- [ ] **Step 5: Commit** `git commit -m "render published CMS pages on the public website with SEO"`

---

### Task 4: Media library — upload, alt text, replace, delete; admin permission guard

**Files:**
- Create: `src/services/cms/media.service.ts`, `src/app/admin/(panel)/cms/media/{page.tsx,actions.ts}`, `src/components/admin/cms/{media-grid,media-upload,media-picker,cms-tabs}.tsx`, `tests/e2e/helpers/staff.ts`, `tests/e2e/fixtures/{sample.jpg,not-an-image.jpg}`
- Modify: `src/services/auth/session.ts`, `src/app/admin/(panel)/dashboard/page.tsx`, `src/components/admin/admin-sidebar.tsx`, `next.config.ts`
- Test: `tests/e2e/cms-media.spec.ts`, `tests/e2e/cms-permissions.spec.ts`

**Interfaces:**
- Consumes: `sniffImageType` (Task 2), `mediaPublicUrl`, `MediaItem` (Task 3), `requirePermission`, `logAdminAction`
- Produces:
  - `requirePagePermission(p: Permission): Promise<CurrentUser>` in `session.ts` — like `requirePermission`, but when the permission is missing it redirects to `/admin/dashboard?error=forbidden`. The dashboard then shows "You don't have access to that section." (inside Suspense)
  - `toActionError(e: unknown): { ok: false; error: string }` in `src/lib/action-error.ts` — `ForbiddenError` → "You don't have permission to do that."; known `Error` → its message; else the generic text
  - `listMedia(): Promise<(MediaItem & { fileName; sizeBytes; createdAt })[]>` (newest first)
  - `uploadMedia(input: { file: File; altText: string; width: number | null; height: number | null }): Promise<{ id: string }>` — needs `media.manage`; size 1..5 MB else "Images must be 5 MB or smaller."; `sniffImageType` else "Upload a JPEG, PNG, WebP or AVIF image."; stored at `YYYY/MM/<uuid>.<ext>` using the **user's** server client (storage RLS applies); if the row insert fails, the stored object is removed
  - `updateAltText(id: string, altText: string): Promise<void>` (≤250)
  - `replaceMedia(id: string, file: File, dims): Promise<void>` — same checks; uploads a new object, points the row at it, then deletes the old object (same id, so pages keep working)
  - `deleteMedia(id: string): Promise<{ ok: true } | { ok: false; usedBy: { kind; label }[] }>` — refuses while `media_usage` returns rows; otherwise deletes the object and row and logs `media.deleted`
  - Every media server action calls `updateTag('cms')` after a change
  - `<MediaPicker value={string | string[]} multiple? onChange />` for Tasks 5 and 7
  - `<CmsTabs />`: Pages | Media | Facilities
  - e2e helper `loginAsStaff(page, role): Promise<{ id; email; fullName }>` (creates the user and signs in at `/admin/login`)
- Sidebar: CMS links to `/admin/cms` and Settings to `/admin/settings` (no "soon").
- `next.config.ts`: `experimental.serverActions.bodySizeLimit = '6mb'` (check the option name in the bundled docs).
- Browser side: the upload form reads width/height with `createImageBitmap` before sending; nulls are allowed.

- [ ] **Step 1: Make fixtures.** A real ~10 KB JPEG at `tests/e2e/fixtures/sample.jpg` (generate with `sips` or a 1×1 base64), and `not-an-image.jpg` (the text "hello").
- [ ] **Step 2: Write failing e2e tests:**
  - `cms-media.spec.ts` (editor):
    - uploading `sample.jpg` with alt "Pool at sunset" shows it in the grid, and the alt text is saved
    - uploading `not-an-image.jpg` → "Upload a JPEG, PNG, WebP or AVIF image." and the grid count is unchanged
    - an image used by a published page (via `publishTestPage` with a `gallery` section) cannot be deleted: the message names the page
    - **replace:** replacing that image's file keeps the public page showing an `<img>` whose URL returns 200 (fetch it), without republishing
    - an unused image can be deleted, and its old public URL returns 400/404 afterwards
  - `cms-permissions.spec.ts`: front_desk at `/admin/cms/media` → `/admin/dashboard?error=forbidden` with "You don't have access to that section."; the front_desk sidebar has no CMS link; editor sidebar CMS → `/admin/cms`
- [ ] **Step 3: Run** `npx playwright test tests/e2e/cms-media.spec.ts tests/e2e/cms-permissions.spec.ts` — Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run the same command** — Expected: PASS, with no `[WebServer] Error` lines.
- [ ] **Step 6: Commit** `git commit -m "add media library with upload, replace, safe delete and admin page guard"`

---

### Task 5: Page editor — pages list, create, page settings, sections

**Files:**
- Create: `src/services/cms/pages.service.ts`, `src/app/admin/(panel)/cms/{page.tsx,new/page.tsx,pages/[id]/page.tsx,actions.ts}`, `src/components/admin/cms/{pages-table,page-settings-form,section-list,section-editor}.tsx`, `src/components/admin/cms/section-forms/{hero,text,image,gallery,faq,cta,facilities}-form.tsx`
- Test: `tests/e2e/cms-editor.spec.ts`

**Interfaces:**
- Consumes: `sectionSchemas`, `defaultSectionContent`, `pageMetaSchema`, `slugSchema`, `slugify` (Task 2); `MediaPicker`, `CmsTabs`, `requirePagePermission`, `toActionError` (Task 4)
- Produces (in `pages.service.ts`; all `requirePermission`, user's own client):
  - `listPages(): Promise<{ id; title; slug; status: 'draft' | 'published'; hasUnpublishedChanges: boolean; updatedAt }[]>` — `hasUnpublishedChanges` = published and (`updated_at` > `published_at` or a section updated after `published_at`)
  - `createPage(input: { title: string; slug: string }): Promise<{ id: string }>` (`cms.edit`; duplicate slug → "Another page already uses that address.")
  - `getPageForEditor(id): Promise<EditorPage | null>` with page fields and sections in order
  - `updatePageMeta(id, input: PageMetaInput): Promise<void>` (`cms.edit`; changing the slug of a published page → "Unpublish this page before changing its address.")
  - `addSection(pageId, type: SectionType): Promise<{ id }>` (appended at max(sort_order)+1, with default content)
  - `updateSection(sectionId, content: unknown): Promise<void>` (validated with `parseSectionContent`; invalid → error listing the messages)
  - `moveSection(sectionId, direction: 'up' | 'down'): Promise<void>` (swaps `sort_order` with the neighbour)
  - `deleteSection(sectionId): Promise<void>`
  - `deletePage(id): Promise<void>` (`cms.publish`, drafts only, "Unpublish this page before deleting it.")
  - Every change sets `cms_pages.updated_by` and touches `updated_at` (so "unpublished changes" shows)
- UI: the pages list at `/admin/cms` shows status badges "Draft", "Published" and "Published · unpublished changes", plus a "New page" button (`cms.edit`). `/admin/cms/new` has title and slug (slug auto-filled from the title). The editor has a page settings card (title, slug, SEO fields with character counters, OG image picker, no-index, show in nav, nav order) and a sections list. Each section has its own form, Save, Move up/down and Delete (with confirm), plus an "Add section" type menu.

- [ ] **Step 1: Write failing e2e tests** (`cms-editor.spec.ts`, editor role):
  - create page "Spa <ts>" → the slug field auto-fills `spa-<ts>`; it lands in the editor; the list shows it as Draft
  - creating a page with slug `admin` → "That address is reserved. Choose another."; with an existing slug → "Another page already uses that address."
  - add Hero + Text, fill and save each; reload; values persist in the same order; Move up on Text puts it first
  - a CTA with button link `javascript:alert(1)` → field error "Use a page path like /contact, or an https://, mailto: or tel: link." and nothing is saved
  - on a page published via `publishTestPage`, changing the slug → "Unpublish this page before changing its address."
- [ ] **Step 2: Run** `npx playwright test tests/e2e/cms-editor.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add CMS page editor with structured sections"`

---

### Task 6: Preview, publish, unpublish — the Phase 2 acceptance flow

**Files:**
- Create: `src/app/admin/(panel)/cms/pages/[id]/preview/page.tsx`, `src/components/admin/cms/publish-bar.tsx`
- Modify: `src/services/cms/pages.service.ts`, `src/app/admin/(panel)/cms/actions.ts`
- Test: `tests/e2e/cms-editor.spec.ts` (add the acceptance tests)

**Interfaces:**
- Consumes: `buildPublishedContent` (Task 2), `SectionRenderer` (Task 3), `logAdminAction`
- Produces:
  - `publishPage(id): Promise<{ ok: true } | { ok: false; errors: { position: number; messages: string[] }[] }>` — `cms.publish`; builds the snapshot from the draft; on success sets `status='published'`, `published_content`, `published_at=now()`, and logs `cms.page_published` with `{ slug }`
  - `unpublishPage(id): Promise<void>` — `cms.publish`; sets `status='draft'`, `published_content=null`, `published_at=null`; logs `cms.page_unpublished`
  - The publish/unpublish server actions call `updateTag('cms')`
  - Preview route: `requirePagePermission('cms.view')`; builds a snapshot **without** requiring it to be valid (invalid sections show a red "This section has errors: …" box); shows a sticky "Preview — not published" bar; `robots: noindex`
  - `<PublishBar>` in the editor: Preview (new tab), Publish (with confirm), Unpublish, the status and `published_at` (shown in Asia/Kolkata). If publish fails, it lists "Section 2: …" errors.

- [ ] **Step 1: Write failing e2e tests** (add to `cms-editor.spec.ts`):
  - **acceptance:** editor creates a page, adds a hero "Sunrise yoga", clicks Publish → `/<slug>` shows "Sunrise yoga"
  - **Review Focus #1:** edit the hero to "Sunset yoga" and save (no publish) → `/<slug>` (fresh page load) still shows "Sunrise yoga"; Preview shows "Sunset yoga" and the "not published" bar; Publish → the site shows "Sunset yoga"
  - publish with an empty gallery section → "Section 2: …" error and the site unchanged
  - Unpublish → `/<slug>` returns 404; the list shows Draft
  - one `cms.page_published` audit row exists for the page (check via service role)
- [ ] **Step 2: Run** `npx playwright test tests/e2e/cms-editor.spec.ts` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add CMS preview, publish and unpublish"`

---

### Task 7: Facilities

**Files:**
- Create: `src/services/cms/facilities.service.ts`, `src/app/admin/(panel)/cms/facilities/{page.tsx,actions.ts}`, `src/components/admin/cms/facility-form.tsx`, `src/lib/cms/facility-icons.ts`
- Test: `tests/e2e/cms-facilities.spec.ts`, `tests/unit/facility-icons.test.ts`

**Interfaces:**
- Produces:
  - `FACILITY_ICONS` — a fixed list of lucide icon names (`waves`, `utensils`, `wifi`, `car`, `dumbbell`, `flower-2`, `sun`, `coffee`, `baby`, `dog`, `sparkles`, `shield-check`) with a component map; an unknown name falls back to `sparkles`
  - `listFacilities()`, `createFacility(input)`, `updateFacility(id, input)`, `deleteFacility(id)`, `moveFacility(id, dir)`, `setFacilityPublished(id, published: boolean)` (needs `cms.publish`); each action calls `updateTag('cms')`
  - `facilityInputSchema { name (1–80), description (≤500), icon in FACILITY_ICONS, imageId? uuid }`
- The `facilities` section renderer (Task 3) shows published facilities in `sort_order`.

- [ ] **Step 1: Write failing tests:** a unit test (unknown icon → `sparkles`; the schema refuses an icon outside the list); e2e (editor creates "Infinity pool" with icon `waves`, leaves it unpublished → not on a published page that has a facilities section; publishes it → shown; moves it above another facility → order changes on the site)
- [ ] **Step 2: Run** `npx vitest run tests/unit/facility-icons.test.ts && npx playwright test tests/e2e/cms-facilities.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add facilities management"`

---

### Task 8: Site settings (contact details, times, social links)

**Files:**
- Create: `src/services/settings/settings.service.ts`, `src/app/admin/(panel)/settings/{page.tsx,actions.ts}`, `src/components/admin/settings-form.tsx`
- Test: `tests/e2e/settings.spec.ts`

**Interfaces:**
- Consumes: `SETTING_KEYS`, `settingsSchema` (Task 2)
- Produces: `getSettings(): Promise<Record<SettingKey, string>>` (`settings.view`); `updateSettings(values: SettingsInput): Promise<void>` (`settings.manage`; writes only changed keys; one `settings.updated` audit row listing the changed keys, not the values); the action calls `updateTag('cms')`
- Page: `requirePagePermission('settings.view')`. A manager sees the form read-only with "Only an admin can change these settings."; an admin can edit and save.

- [ ] **Step 1: Write failing e2e tests:** admin sets phone "+91 98470 12345" and check-in "13:00" → the public footer shows both; an invalid email shows a field error; manager sees read-only fields and no Save button; editor at `/admin/settings` → forbidden redirect
- [ ] **Step 2: Run** `npx playwright test tests/e2e/settings.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "add site settings management"`

---

### Task 9: Phase 2 verification

**Files:** Modify `README.md` (Phase 2 section: what works, the local demo pages, how to publish), `docs/superpowers/plans/2026-12-12-kovalamresort-roadmap.md` (mark Phase 2 done; note offers/blogs/testimonials moved to after launch)

- [ ] **Step 1: Run the full suite from clean:**

```bash
npx supabase db reset && npm run lint && npm run typecheck && npm test && npm run test:db && npm run test:e2e && npm run build
```
Expected: everything passes, with no `[WebServer] Error` lines except the known dev-only "could not validate `instant`" redirect log from Phase 1.

- [ ] **Step 2: Check by hand on the dev server** (`npm run dev`), signed in as an editor: upload two photos, build the home page (hero with photo, text, gallery, FAQ, CTA to `/contact`), Preview, Publish, then open `/` signed out. Expected: it looks right on a phone-width window (DevTools 390px), no layout overflow, images load.
- [ ] **Step 3: Check the bundle:** `grep -r "service_role" .next/static || echo clean` — Expected: `clean`.
- [ ] **Step 4: Commit** `git commit -m "document Phase 2 and verify"`
