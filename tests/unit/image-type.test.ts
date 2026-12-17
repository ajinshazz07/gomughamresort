import { describe, expect, it } from "vitest";
import { sniffImageType } from "@/features/cms/lib/image-type";

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

describe("sniffImageType", () => {
  it("detects JPEG, PNG, WebP and AVIF from their first bytes", () => {
    expect(sniffImageType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(sniffImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(sniffImageType(bytes(...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP")))).toBe("image/webp");
    expect(sniffImageType(bytes(0, 0, 0, 0x1c, ...ascii("ftypavif")))).toBe("image/avif");
    expect(sniffImageType(bytes(0, 0, 0, 0x1c, ...ascii("ftypavis")))).toBe("image/avif");
  });

  it("rejects other files", () => {
    expect(sniffImageType(bytes(...ascii("GIF89a")))).toBeNull();
    expect(sniffImageType(bytes(...ascii("%PDF-1.7")))).toBeNull();
    expect(sniffImageType(new Uint8Array(ascii("hello")))).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});
