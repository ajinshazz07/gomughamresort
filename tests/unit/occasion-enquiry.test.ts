import { describe, expect, it } from "vitest";
import { enquirySchema } from "@/features/contact/schemas/enquiry";
import { occasionSchema, toEnquiry } from "@/features/website/occasions/enquiry";
import { OCCASION_PAGES, occasionPage } from "@/features/website/occasions/content";

const wedding = occasionPage("wedding-celebrations")!;
const filled = { name: "Asha", phone: "9847000000", email: "asha@example.test", celebration: "Wedding", checkIn: "2027-02-10", checkOut: "2027-02-12", guests: "180", budget: "", notes: "Beach side", website: "" };

describe("occasion enquiries", () => {
  it("has the four pages", () => {
    expect(OCCASION_PAGES.map((p) => p.slug)).toEqual(["corporate-offsites", "wedding-celebrations", "events-and-experiences", "gift-card"]);
    expect(occasionPage("nothing")).toBeUndefined();
  });

  it("asks for the required answers, and for check-out after check-in", () => {
    const schema = occasionSchema(wedding.fields);
    expect(schema.safeParse(filled).success).toBe(true);
    expect(schema.safeParse({ ...filled, name: " ", guests: "" }).error?.issues.map((i) => i.path[0])).toEqual(["name", "guests"]);
    expect(schema.safeParse({ ...filled, checkOut: "2027-02-10" }).error?.issues[0].path).toEqual(["checkOut"]);
  });

  it("turns the answers into an enquiry the server accepts, even for more than 30 guests", () => {
    const enquiry = toEnquiry(wedding, filled);
    expect(enquirySchema.safeParse(enquiry).success).toBe(true);
    expect(enquiry).toMatchObject({ name: "Asha", checkIn: "2027-02-10", guests: "" });
    expect(enquiry.message).toBe("Weddings & Celebrations enquiry\nWhat are you celebrating?: Wedding\nNumber of guests: 180\nAnything else?: Beach side");
  });
});
