// Fixed copy for the one-page home design. Placeholder wording until the owner supplies the final text; the CMS is not used for this page.

export const HERO_SLIDES = [
  { src: "/assets/images/seabg.avif", alt: "Sunrise over the sea and the beach at Kovalam", kicker: "Kovalam coast · Kerala", title: "A Quiet Escape by the Arabian Sea", text: "A small beachside retreat where the sea, the shade of old coconut palms and unhurried days come first." },
  { src: "/assets/images/hero-aerial-sanctuary.avif", alt: "Aerial view of a tiled-roof pavilion and infinity pool above a quiet cove", kicker: "The coast from above", title: "A Retreat Above the Cove", text: "A tiled-roof pavilion and a still pool set among palms above a sheltered beach." },
  { src: "/assets/images/herobg.jpg", alt: "Thatched villas over a turquoise lagoon", kicker: "Gomugham", title: "Where Gomugham Opens to the Sea", text: "Wake to the sound of the waves and walk to the lighthouse beach before breakfast." },
  { src: "/assets/images/veranda-nilavilakku.avif", alt: "A timber veranda with lit brass lamps overlooking still water at dusk", kicker: "Evenings at Gomugham", title: "Lamplight on the Veranda", text: "Brass lamps, carved teak and still water: the day ends slowly on the veranda." },
  { src: "/assets/images/hero-infinity-dawn.avif", alt: "An infinity pool beside palms and loungers in the early morning mist", kicker: "Dawn stillness", title: "Mornings Shaped by Mist and Shade", text: "Loungers by the pool, coconut palms and the first light moving over the water." },
  { src: "/assets/images/garden-cottage.jpg", alt: "A garden cottage among palms", kicker: "Rooms & cottages", title: "Rooms Shaped by Light and Shade", text: "Sea-view rooms, garden cottages and family suites, each with its own quiet veranda." },
] as const;

export const ABOUT = {
  eyebrow: "About Gomugham · The spirit of the veranda",
  title: "A Sanctuary of Sea & Slow Days",
  paragraphs: [
    "In Kerala homes the front veranda is where a household welcomes a traveller out of the sun and into easy conversation. Gomugham extends that welcome to the edge of the Kovalam coast.",
    "Twelve rooms sit among coconut palms a short walk from the lighthouse beach, built with local stone and timber and kept simple, so the sea and the light stay the centrepiece.",
  ],
  facts: [
    { value: "12", label: "Rooms, cottages & suites" },
    { value: "3", label: "Room categories" },
    { value: "5 min", label: "Walk to the lighthouse beach" },
    { value: "Kovalam", label: "Thiruvananthapuram · Kerala" },
  ],
};

export const EXPERIENCES = {
  eyebrow: "Experiences",
  title: "Following the Rhythm of the Coast",
  intro: "Days at Gomugham follow the tide. Nothing is scheduled for you; everything is within easy reach.",
  items: [
    { title: "Sunrise on the Beach", src: "/assets/images/seabg.avif", alt: "Kovalam beach in the early morning light", text: "Walk down before the heat for the quiet light, the fishing boats and a first coffee on the sand." },
    { title: "Lighthouse & Cliff Walk", src: "/assets/images/herobg.jpg", alt: "The Kovalam headland and coast", text: "A gentle walk along the headland to the lighthouse for the long view over the coast." },
    { title: "Fishing Village Morning", src: "/assets/images/seabg.avif", alt: "The Kovalam shoreline where the fishing boats land", text: "Meet the boats as they come in and see how the day's catch is sorted and sold." },
    { title: "Backwater & Temple Day Trips", src: "/assets/images/garden-cottage.jpg", alt: "Green gardens near the resort", text: "We arrange cars and guides for the backwaters, temples and Trivandrum's old streets." },
  ],
};

export const DINING = {
  eyebrow: "The kitchen · Open-air dining",
  title: "Kerala Breakfast & Sea-view Supper",
  paragraphs: [
    "A short menu built on what the coast brings in each morning: appam and stew at breakfast, fresh fish from the boats at supper, and a good cup of filter coffee in between.",
    "At supper the tables are set out in the open air, lit by lanterns, with the sea breeze for company.",
  ],
  image: { src: "/assets/images/dining-pavilion.avif", alt: "A lantern-lit teakwood dining pavilion with a table laid for supper beside the water" },
  hours: [
    { label: "Morning Veranda", time: "7:00 AM – 10:30 AM" },
    { label: "Sea-view Supper", time: "7:00 PM – 10:00 PM" },
  ],
};

export const WELLNESS = {
  eyebrow: "Stillness",
  title: "Rest, Restored",
  text: "Simple, unhurried care in a quiet corner of the garden. Treatments can be arranged at the front desk during your stay.",
  image: { src: "/assets/images/lotus-courtyard-detail.avif", alt: "A quiet stone courtyard with a lotus pond framed by dark teak pillars", caption: "The courtyard · A quiet place to begin or end the day" },
  items: [
    { title: "Warm Oil Massage", length: "60 minutes", text: "Long, steady strokes with warm herbal oil to ease a long journey." },
    { title: "Head & Shoulder Care", length: "45 minutes", text: "A focused treatment for tired necks and shoulders after travel." },
    { title: "Morning Yoga", length: "45 minutes", text: "A gentle practice on the lawn as the sea breeze comes in." },
  ],
};

export const PRINCIPLES = {
  eyebrow: "Guest experience",
  title: "A Quiet Commitment to Honest Stays",
  items: [
    { n: "01", title: "Unhurried Arrival", text: "No queues. You are welcomed on the veranda with a cold drink and registered in your room." },
    { n: "02", title: "Local Hands", text: "Furniture, linen and lamps are made by craftspeople from around Kerala." },
    { n: "03", title: "Clear Pricing", text: "Direct bookings show the full price, taxes included, before you pay." },
  ],
};

export const POLICY = {
  eyebrow: "Resort policy & house rules",
  title: "Stewardship & Quiet Etiquette",
  intro: "To keep the property quiet and comfortable for everyone, all stays at Gomugham follow these house guidelines.",
  facts: [
    { label: "Check-in", value: "From 2:00 PM" },
    { label: "Check-out", value: "By 11:00 AM" },
    { label: "Quiet hours", value: "10:00 PM – 7:00 AM" },
    { label: "Smoking & drones", value: "Not allowed indoors" },
  ],
  rules: [
    { n: "01", group: "Arrivals & identification", title: "Check-in, check-out & ID", text: "A valid government photo ID is needed for every adult at check-in. Early check-in and late check-out depend on availability." },
    { n: "02", group: "Rooms & visitors", title: "Guests & visitors", text: "Each room has a maximum number of guests. Day visitors may join in the dining area with a word to the front desk." },
    { n: "03", group: "Quiet & privacy", title: "Quiet & privacy", text: "Please keep voices low between 10 PM and 7 AM. Rooms are non-smoking, and drones are not allowed over the property." },
    { n: "04", group: "Reservations", title: "Cancellations", text: "Unpaid bookings expire automatically. Refunds for paid bookings are decided by the resort and returned to the original payment method." },
  ],
};

export const GALLERY = [
  { src: "/assets/images/hero-aerial-sanctuary.avif", title: "The Pavilion Above the Cove", caption: "Cliffside pool & veranda", alt: "Aerial view of a tiled-roof pavilion with an infinity pool above a quiet cove" },
  { src: "/assets/images/lotus-courtyard-detail.avif", title: "The Lotus Courtyard", caption: "Courtyard & teak pillars", alt: "A courtyard with a lotus pond framed by dark teak pillars" },
  { src: "/assets/images/kettuvallam-cruise.avif", title: "Morning on the Water", caption: "Backwater boat", alt: "A traditional thatched boat gliding along a palm-lined waterway at dawn" },
  { src: "/assets/images/dining-pavilion.avif", title: "Supper by Lantern Light", caption: "Open-air dining", alt: "A table laid for supper beneath a teakwood pavilion at dusk" },
  { src: "/assets/images/hero-infinity-dawn.avif", title: "Dawn at the Pool", caption: "Infinity pool", alt: "An infinity pool beside palms and loungers in the early morning mist" },
  { src: "/assets/images/veranda-nilavilakku.avif", title: "The Evening Veranda", caption: "Brass lamps at dusk", alt: "A timber veranda with lit brass lamps overlooking still water at dusk" },
] as const;
