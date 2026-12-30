import { norm, rootDomain } from "@potluck/core";
import { cachedJson, slugGuesses, type Source } from "./types";
import { cleanPhone, niceName } from "./discover/util";
import { jobFit } from "./contacts";
import { isName } from "./people";
import { plainName } from "./records";

const VEHICLES = /\b(?:automo\w*|autos?|cars?|vehicles?|trucks?|trailers?|motorcycles?|motor(?:s|homes?)?|bus(?:es)?|coach\w*|rvs?|tires?|tyres?|chassis|fire apparatus|ambulances?|golf carts?|manufactur\w*|machin\w*|equipment)\b/i;
type Maker = { Mfr_CommonName?: string | null; Mfr_Name?: string | null; City?: string | null; Country?: string | null; ContactEmail?: string | null; ContactPhone?: string | null; PrincipalFirstName?: string | null; PrincipalLastName?: string | null; PrincipalPosition?: string | null; VehicleTypes?: { Name?: string }[] };

/** Whoever builds cars, trucks, trailers or their parts for the US has to tell the government who runs the place and how to reach them. */
export const vehicleSource: Source = {
  id: "nhtsa", label: "Vehicle and parts makers", emoji: "🚚",
  blurb: "For makers of cars, trucks, trailers and parts: who runs it, a phone number, an email, and what they build.",
  sends: "The company name, to the US road safety agency's public API. Other kinds of company are skipped.",
  hosts: ["vpic.nhtsa.dot.gov"], browser: true,
  async run(a, ctx) {
    const name = plainName(a), key = norm(name);
    if (!VEHICLES.test(`${a.name} ${a.fields.industry ?? ""} ${a.fields.segment ?? ""}`) || key.length < 3) return {};
    const ask = name.replace(/,? (?:inc|llc|ltd|corp|co)\.?$/i, "").replace(/[^\p{L}\d &-]+/gu, " ").trim();
    const all = ((await cachedJson(ctx, `https://vpic.nhtsa.dot.gov/api/vehicles/getmanufacturerdetails/${encodeURIComponent(ask)}?format=json`)) as { Results?: Maker[] } | null)?.Results ?? [];
    const town = norm(String(a.fields.city ?? "")), same = all.filter((m) => norm(m.Mfr_Name ?? "") === key), here = same.filter((m) => town && norm(m.City ?? "") === town);
    // Many small shops share a name. Their own email address or the same town settles it.
    const m = same.find((x) => a.domain && rootDomain(x.ContactEmail?.split("@")[1] ?? "") === rootDomain(a.domain)) ?? (here.length === 1 ? here[0] : same.length === 1 && !town ? same[0] : undefined);
    if (!m) return {};
    const who = niceName([m.PrincipalFirstName, m.PrincipalLastName].filter(Boolean).join(" ").trim()), title = niceName((m.PrincipalPosition ?? "").trim()), phone = cleanPhone(m.ContactPhone), mail = m.ContactEmail?.trim().toLowerCase() ?? "";
    const own = !!a.domain && rootDomain(mail.split("@")[1] ?? "") === rootDomain(a.domain), builds = [...new Set((m.VehicleTypes ?? []).map((t) => t.Name).filter((n): n is string => !!n))];
    return {
      fields: {
        ...(isName(who) && title ? { contact: who, contact_title: title, contact_source: "US road safety agency", contact_backup: ctx.buyer && jobFit(title, ctx.buyer) >= 45 ? "" : `${who} runs the company and can point you to the right person.` } : {}),
        ...(phone ? { phone, phone_for: "Vehicle safety contact" } : {}), ...(own ? { email: mail, email_for: "Vehicle safety contact" } : {}),
      },
      ...(builds.length ? { lists: { builds } } : {}),
    };
  },
};

type Org = { fullname?: string; isVerified?: boolean; numModels?: number; numDatasets?: number; numUsers?: number } | null;

/** What a company publishes in the open for AI developers. */
export const aiModelsSource: Source = {
  id: "huggingface", label: "AI models", emoji: "🤗",
  blurb: "How many AI models and datasets they publish on Hugging Face, and the most used one. For selling to companies that build with AI.",
  sends: "The company's web name (like 'acme'), to Hugging Face's public API.",
  hosts: ["huggingface.co"], browser: true,
  async run(a, ctx) {
    for (const slug of slugGuesses(a).slice(0, 2)) {
      const o = (await cachedJson(ctx, `https://huggingface.co/api/organizations/${encodeURIComponent(slug)}/overview`)) as Org;
      // Anyone can take a name there. Verified, or it doesn't count.
      if (!o?.isVerified || !o.numModels || norm(o.fullname ?? "").replace(/ /g, "") !== norm(plainName(a)).replace(/ /g, "")) continue;
      const top = ((await cachedJson(ctx, `https://huggingface.co/api/models?${new URLSearchParams({ author: slug, sort: "downloads", limit: "1" })}`)) as { id?: string; downloads?: number }[] | null)?.[0];
      return { fields: { ai_models: o.numModels, ...(o.numDatasets ? { ai_datasets: o.numDatasets } : {}), ...(top?.id ? { ai_top: top.id.split("/")[1] ?? top.id } : {}), ...(top?.downloads ? { ai_downloads: top.downloads } : {}) } };
    }
    return {};
  },
};
