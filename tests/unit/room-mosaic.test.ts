import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RoomGallery } from "@/features/rooms/components/website/room-gallery";

const photos = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, url: `/p${i}.jpg`, alt: `Photo ${i + 1}`, width: 4, height: 3 }));
const html = (n: number) => renderToStaticMarkup(createElement(RoomGallery, { images: photos(n), name: "Deluxe" }));

describe("room photo mosaic", () => {
  it("says how many photos the five tiles leave out", () => {
    expect(html(14)).toContain("+9 more");
  });
  it("has no '+ more' when every photo is on screen", () => {
    expect(html(5)).not.toContain("more</span>");
  });
  it("offers a View photos button", () => {
    expect(html(14)).toContain("View photos");
  });
});
