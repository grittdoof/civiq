import { describe, expect, it } from "vitest";
import { versE164 } from "@/lib/notifications/telephone";

describe("versE164", () => {
  it("convertit un numéro français national", () => {
    expect(versE164("0682921234")).toBe("+33682921234");
    expect(versE164("06 82 92 12 34")).toBe("+33682921234");
    expect(versE164("06.82.92.12.34")).toBe("+33682921234");
  });
  it("garde un numéro international", () => {
    expect(versE164("+33 6 82 92 12 34")).toBe("+33682921234");
    expect(versE164("0033682921234")).toBe("+33682921234");
    expect(versE164("+32470123456")).toBe("+32470123456");
  });
  it("retire le 0 national après +33", () => {
    expect(versE164("+33 0682921234")).toBe("+33682921234");
  });
  it("refuse un numéro inexploitable", () => {
    expect(versE164("")).toBeNull();
    expect(versE164(null)).toBeNull();
    expect(versE164("06829")).toBeNull();
    expect(versE164("abc")).toBeNull();
  });
});
