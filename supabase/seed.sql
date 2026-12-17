-- Local development seed. Permissions are seeded by the migration, not here.
insert into public.resorts (name, slug, address)
values ('Gomugham', 'kovalam-resort', 'Kovalam, Thiruvananthapuram, Kerala')
on conflict (slug) do nothing;

-- Demo CMS pages (local only). Published pages carry a snapshot matching their sections,
-- as the Publish button would build it.
insert into public.cms_pages (id, title, slug, seo_description, show_in_nav, nav_order) values
  ('a1000000-0000-0000-0000-000000000001', 'Home', 'home', 'Beachside stays in Kovalam, Kerala.', false, 0),
  ('a1000000-0000-0000-0000-000000000002', 'About', 'about', 'Our story by the Arabian Sea.', true, 1),
  ('a1000000-0000-0000-0000-000000000003', 'Contact', 'contact', null, true, 2)
on conflict (slug) do nothing;

insert into public.cms_sections (id, page_id, section_type, content_json, sort_order) values
  ('b1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'hero',
   '{"heading":"Gomugham","subheading":"An intimate coastal retreat in Kovalam, Kerala.","eyebrow":"A quiet stay by the Arabian Sea","ctaLabel":"Discover Gomugham","ctaHref":"/about","animation":"zoom"}', 0),
  ('b1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001', 'text',
   '{"heading":"Stay with us","body":"Sea-view rooms, Kerala breakfast and the lighthouse beach a short walk away.\n\nOnline booking is coming soon."}', 1),
  ('b1000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000001', 'cta',
   '{"heading":"Planning a trip?","body":"Ask us about dates and rooms.","buttonLabel":"Contact us","buttonHref":"/contact"}', 3),
  ('b1000000-0000-0000-0000-000000000006', 'a1000000-0000-0000-0000-000000000001', 'room_cards',
   '{"heading":"Our rooms","roomTypeIds":["a3100000-0000-0000-0000-000000000001","a3100000-0000-0000-0000-000000000002","a3100000-0000-0000-0000-000000000003"]}', 2),
  ('b1000000-0000-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000002', 'text',
   '{"heading":"About Gomugham","body":"A family-run resort on the Kovalam coast."}', 0),
  ('b1000000-0000-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000003', 'text',
   '{"heading":"Contact","body":"Draft: contact details go here."}', 0)
on conflict (id) do nothing;

update public.cms_pages set status = 'published', published_at = now(), published_content = jsonb_build_object(
  'version', 1, 'title', 'Home',
  'seo', jsonb_build_object('title', 'Home', 'description', 'Beachside stays in Kovalam, Kerala.', 'canonicalUrl', null, 'ogImageId', null, 'noIndex', false),
  'nav', jsonb_build_object('show', false, 'order', 0),
  'sections', jsonb_build_array(
    jsonb_build_object('id', 'b1000000-0000-0000-0000-000000000001', 'type', 'hero', 'content', (select content_json from public.cms_sections where id = 'b1000000-0000-0000-0000-000000000001')),
    jsonb_build_object('id', 'b1000000-0000-0000-0000-000000000002', 'type', 'text', 'content', (select content_json from public.cms_sections where id = 'b1000000-0000-0000-0000-000000000002')),
    jsonb_build_object('id', 'b1000000-0000-0000-0000-000000000006', 'type', 'room_cards', 'content', (select content_json from public.cms_sections where id = 'b1000000-0000-0000-0000-000000000006')),
    jsonb_build_object('id', 'b1000000-0000-0000-0000-000000000003', 'type', 'cta', 'content', (select content_json from public.cms_sections where id = 'b1000000-0000-0000-0000-000000000003'))))
where id = 'a1000000-0000-0000-0000-000000000001' and status = 'draft';

update public.cms_pages set status = 'published', published_at = now(), published_content = jsonb_build_object(
  'version', 1, 'title', 'About',
  'seo', jsonb_build_object('title', 'About', 'description', 'Our story by the Arabian Sea.', 'canonicalUrl', null, 'ogImageId', null, 'noIndex', false),
  'nav', jsonb_build_object('show', true, 'order', 1),
  'sections', jsonb_build_array(
    jsonb_build_object('id', 'b1000000-0000-0000-0000-000000000004', 'type', 'text', 'content', (select content_json from public.cms_sections where id = 'b1000000-0000-0000-0000-000000000004'))))
where id = 'a1000000-0000-0000-0000-000000000002' and status = 'draft';

-- ============================================================ Phase 3 placeholder rooms and rates (local only)
-- Placeholders until the owner answers (plan: 2026-12-14-kovalamresort-phase3-pms.md, "Assumptions").
-- Prices are per room per night before GST; Friday and Saturday are ₹1,000 higher.
insert into public.room_types (id, name, slug, description, max_adults, max_children, max_occupancy, amenities, sort_order, active) values
  ('a3100000-0000-0000-0000-000000000001', 'Deluxe Sea View', 'deluxe-sea-view',
   'A bright room with a balcony facing the Arabian Sea.', 2, 1, 3, '{"Sea view","Balcony","Air conditioning","Wi-Fi"}', 1, true),
  ('a3100000-0000-0000-0000-000000000002', 'Garden Cottage', 'garden-cottage',
   'A quiet cottage among coconut palms, a short walk from the beach.', 2, 2, 4, '{"Garden view","Private sit-out","Air conditioning","Wi-Fi"}', 2, true),
  ('a3100000-0000-0000-0000-000000000003', 'Family Suite', 'family-suite',
   'Two connected rooms with space for the whole family.', 4, 2, 5, '{"Sea view","Two bedrooms","Air conditioning","Wi-Fi"}', 3, true)
on conflict (id) do nothing;

insert into public.rooms (room_type_id, room_number, floor)
select 'a3100000-0000-0000-0000-000000000001'::uuid, n::text, '1' from generate_series(101, 106) n
union all select 'a3100000-0000-0000-0000-000000000002'::uuid, n::text, 'Ground' from generate_series(201, 204) n
union all select 'a3100000-0000-0000-0000-000000000003'::uuid, n::text, '3' from generate_series(301, 302) n
on conflict do nothing;

insert into public.rate_plans (id, room_type_id, name, meal_plan, cancellation_policy, sort_order) values
  ('e3100000-0000-0000-0000-000000000001', 'a3100000-0000-0000-0000-000000000001', 'Room only', 'room_only', 'Free cancellation up to 7 days before arrival.', 1),
  ('e3100000-0000-0000-0000-000000000002', 'a3100000-0000-0000-0000-000000000001', 'Bed and breakfast', 'breakfast', 'Free cancellation up to 7 days before arrival.', 2),
  ('e3100000-0000-0000-0000-000000000003', 'a3100000-0000-0000-0000-000000000002', 'Room only', 'room_only', 'Free cancellation up to 7 days before arrival.', 1),
  ('e3100000-0000-0000-0000-000000000004', 'a3100000-0000-0000-0000-000000000002', 'Bed and breakfast', 'breakfast', 'Free cancellation up to 7 days before arrival.', 2),
  ('e3100000-0000-0000-0000-000000000005', 'a3100000-0000-0000-0000-000000000003', 'Room only', 'room_only', 'Free cancellation up to 14 days before arrival.', 1),
  ('e3100000-0000-0000-0000-000000000006', 'a3100000-0000-0000-0000-000000000003', 'Bed and breakfast', 'breakfast', 'Free cancellation up to 14 days before arrival.', 2)
on conflict (id) do nothing;

-- Base price per plan in paise; Fri (5) and Sat (6) add ₹1,000.
insert into public.daily_rates (rate_plan_id, stay_date, price_minor)
select p.id, d::date, p.base + case when extract(isodow from d) in (5, 6) then 100000 else 0 end
from (values
  ('e3100000-0000-0000-0000-000000000001'::uuid, 650000), ('e3100000-0000-0000-0000-000000000002'::uuid, 750000),
  ('e3100000-0000-0000-0000-000000000003'::uuid, 550000), ('e3100000-0000-0000-0000-000000000004'::uuid, 650000),
  ('e3100000-0000-0000-0000-000000000005'::uuid, 900000), ('e3100000-0000-0000-0000-000000000006'::uuid, 1050000)
) as p(id, base)
cross join generate_series(current_date, current_date + 364, interval '1 day') d
on conflict (rate_plan_id, stay_date) do nothing;
