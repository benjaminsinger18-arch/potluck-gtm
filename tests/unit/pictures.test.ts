import { describe, expect, it } from "vitest";
import { kindOf, pictureOf } from "../../apps/web/src/lib/pictures";
import { logoLinks } from "../../api/icon";

describe("every company has a picture", () => {
  it("draws what it does: the type counts before the name", () => {
    expect([kindOf("Prairie Junction State Bank"), kindOf("Main St Dental"), kindOf("Acme", "Trucking"), kindOf("River Bank Brewing", "Brewery"), kindOf("Second Harvest Food Bank"), kindOf("Zyx")]).toEqual(["bank", "health", "move", "beer", "good", "other"]);
    expect(kindOf("Harbor", "Credit union")).toBe("bank");
  });
  it("is always there, always the same, and varies inside a kind", () => {
    for (const n of ["", "?", "東京", "A".repeat(5000)]) expect(pictureOf(n)).toMatch(/^M/);
    expect(pictureOf("Elk State Bank")).toBe(pictureOf("Elk State Bank"));
    expect(new Set(Array.from({ length: 40 }, (_, i) => pictureOf(`Bank ${i}`, "bank"))).size).toBeGreaterThan(3);
  });
});

describe("the logo on a page", () => {
  const at = (html: string, d = "acme.com") => logoLinks(html, new URL("https://www.acme.com/x/"), d).map((u) => u.href);
  it("takes the company's own, surest first", () => {
    expect(at(`<img src="/a/old-logo.png"><img class="custom-logo" src='/i/b.png'><script type="application/ld+json">{"logo":{"@type":"ImageObject","url":"https:\\/\\/www.acme.com\\/ld.png"}}</script>`)).toEqual(["https://www.acme.com/ld.png", "https://www.acme.com/i/b.png", "https://www.acme.com/a/old-logo.png"]);
    expect(at(`<img data-src="real-logo.png" src="data:image/gif;base64,AA">`)).toEqual(["https://www.acme.com/x/real-logo.png"]);
  });
  it("leaves out seals, partners and shop buttons", () => expect(at(`<img src="/fdic-logo.png"><img src="/logo-ehl.png"><img alt="Facebook logo" src="/f.png"><img src="/partner-logo.png"><img src="/team.jpg">`)).toEqual([]));
});
