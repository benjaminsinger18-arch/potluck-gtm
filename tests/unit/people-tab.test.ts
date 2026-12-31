import { expect, it } from "vitest";
import { withPerson } from "../../apps/web/src/screens/Makers";

const a = { id: "1", name: "Acme", fields: { contact: "Jan Roe", contact_title: "CFO", contact_linkedin: "https://www.linkedin.com/in/jan", phone: "(401) 555-0100", phone_for: "Main line" }, lists: {} } as never;
it("marks what you type as that person's own", () => {
  expect(withPerson(a, "phone", " (401) 555-0111 ").fields).toMatchObject({ phone: "(401) 555-0111", phone_for: "Jan Roe" });
  expect(withPerson(a, "phone", "").fields).not.toHaveProperty("phone_for");
});
it("drops the old person's title and profile when the name changes", () => {
  const f = withPerson(a, "contact", "Lee Park").fields;
  expect(f.contact).toBe("Lee Park"); expect(f).not.toHaveProperty("contact_linkedin"); expect(f).not.toHaveProperty("contact_title"); expect(f.phone_for).toBe("Main line");
});
