/** The pages under Occasions: their words, photo and form questions. Fixed in code, like the rest of the home page. */

export type OccasionField = {
  /** name, phone, email, checkIn and checkOut fill the enquiry's own columns; every other answer goes into its message. */
  key: string;
  label: string;
  type: "text" | "tel" | "email" | "date" | "number" | "select" | "textarea";
  required?: boolean;
  options?: string[];
};

export type OccasionPage = {
  slug: string;
  title: string;
  intro: string;
  image: { src: string; alt: string };
  steps: string[];
  formTitle: string;
  submit: string;
  fields: OccasionField[];
};

const contact = (name: string): OccasionField[] => [
  { key: "name", label: name, type: "text", required: true },
  { key: "phone", label: "Your phone", type: "tel", required: true },
  { key: "email", label: "Your email", type: "email", required: true },
];
const dates: OccasionField[] = [
  { key: "checkIn", label: "Check-in", type: "date" },
  { key: "checkOut", label: "Check-out", type: "date" },
];
const guests: OccasionField = { key: "guests", label: "Number of guests", type: "number", required: true };
const notes = (label: string): OccasionField => ({ key: "notes", label, type: "textarea" });

const steps = (last: string) => ["Send us the form on this page.", "The front desk replies with what is possible and what it costs.", last];

export const OCCASION_PAGES: OccasionPage[] = [
  {
    slug: "corporate-offsites",
    title: "Corporate Offsite",
    intro: "Take your team out of the office and down to the coast. Tell us who is coming and what you want to get done, and we will plan the stay around it.",
    image: { src: "/assets/images/corporate-offsites.jpeg", alt: "Colleagues around a table planning together" },
    steps: steps("Confirm your dates and the plan."),
    formTitle: "Plan your offsite",
    submit: "Send offsite enquiry",
    fields: [
      { key: "company", label: "Company name", type: "text", required: true },
      ...contact("Contact person"),
      ...dates,
      guests,
      { key: "groupType", label: "Type of gathering", type: "select", options: ["Team retreat", "Conference or training", "Annual party", "Other"] },
      notes("Special requirements"),
    ],
  },
  {
    slug: "wedding-celebrations",
    title: "Weddings & Celebrations",
    intro: "Mark the day beside the sea. Share your date, your guest list and the kind of celebration you picture.",
    image: { src: "/assets/images/wedding-celebrations.jpeg", alt: "A flower-covered wedding stage facing the sea at sunset" },
    steps: steps("Confirm your date and the arrangements."),
    formTitle: "Tell us about your celebration",
    submit: "Ask for a quote",
    fields: [
      ...contact("Your name"),
      { key: "celebration", label: "What are you celebrating?", type: "select", required: true, options: ["Wedding", "Engagement", "Anniversary", "Birthday", "Other"] },
      ...dates,
      guests,
      { key: "budget", label: "Budget (₹)", type: "number" },
      notes("Anything else?"),
    ],
  },
  {
    slug: "events-and-experiences",
    title: "Events and Experiences",
    intro: "Birthdays, family gatherings and private dinners. Tell us the evening you have in mind.",
    image: { src: "/assets/images/events-and-experiences.jpeg", alt: "A birthday wall with flower lights and sunflowers" },
    steps: steps("Confirm the date and we get it ready."),
    formTitle: "Plan your event",
    submit: "Send event enquiry",
    fields: [
      ...contact("Your name"),
      { key: "eventType", label: "Type of event", type: "select", required: true, options: ["Birthday", "Family gathering", "Private dinner", "Other"] },
      { key: "checkIn", label: "Date", type: "date" },
      guests,
      notes("What do you have in mind?"),
    ],
  },
  {
    slug: "gift-card",
    title: "Gift Card",
    intro: "Give someone a stay by the sea. Send us a request and we will arrange the gift with you.",
    image: { src: "/assets/images/gift-card.jpeg", alt: "A gift box tied with a ribbon beside a blank card" },
    steps: ["Send us the request on this page. Nothing is charged here.", "The front desk contacts you to arrange payment.", "We prepare the gift for your receiver."],
    formTitle: "Request a gift card",
    submit: "Request gift card",
    fields: [
      { key: "amount", label: "Gift amount (₹)", type: "number", required: true },
      { key: "receiverName", label: "Receiver's name", type: "text", required: true },
      { key: "receiverPhone", label: "Receiver's phone", type: "tel" },
      { key: "receiverEmail", label: "Receiver's email", type: "email" },
      ...contact("Your name"),
      notes("Message for the receiver"),
    ],
  },
];

export const occasionPage = (slug: string): OccasionPage | undefined => OCCASION_PAGES.find((p) => p.slug === slug);
