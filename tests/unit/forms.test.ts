import { describe, expect, it } from "vitest";
import { formFor } from "../../packages/sources/src/forms";

const l = (path: string, text: string) => ({ url: new URL(path, "https://acme.com/"), text });
describe("the form a seller should use", () => {
  it("takes vendor, partner and business forms before the general one", () => {
    expect(formFor([l("/contact", "Contact"), l("/become-a-supplier", "Suppliers")], [])).toEqual({ url: "https://acme.com/become-a-supplier", what: "Vendor page" });
    expect(formFor([l("/contact-us", "Contact us"), l("/partner-with-us", "Partner with us")], [])!.what).toBe("Partnerships page");
    expect(formFor([l("/contact", "Contact"), l("/contact/business-inquiries", "Business inquiries")], [])!.what).toBe("Business contact page");
    expect(formFor([l("/contact/", "Contact"), l("/contact/ohio/dayton", "Contact Dayton")], [])).toEqual({ url: "https://acme.com/contact/", what: "General contact page" });
  });
  it("never takes one meant for their customers", () => {
    for (const [p, t] of [["/contact-support", "Contact support"], ["/customer-service/contact", "Customer service"], ["/contact/admissions", "Admissions"], ["/supplier-login", "Supplier login"], ["/contact/returns", "Returns"], ["/book-appointment", "Contact a stylist"], ["/products/procurement", "Procurement"], ["/news/big-partnership", "Partnership"], ["/loans", "Become our partner"], ["/headsets/contact-center", "Contact center"], ["https://kb.acme.com/contact", "Contact"]]) expect(formFor([l(p!, t!)], []), p).toBeUndefined();
    const desk = { path: "contact", html: "<p>Please enter your order number and we'll look into it." };
    expect(formFor([l("/contact", "Contact")], [desk])).toBeUndefined();
    expect(formFor([l("/contact", "Contact")], [{ ...desk, html: `${desk.html}<p>General inquiries: write to us here.` }])!.what).toBe("General contact page");
  });
});
