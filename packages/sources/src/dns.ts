import type { Source } from "./types";
import { cachedJson } from "./types";

/** TXT verification records and SPF includes reveal which SaaS tools a company uses. */
export const TXT_SIGNATURES: [RegExp, string][] = [
  [/_spf\.google\.com/i, "Google Workspace"],
  [/^MS=|spf\.protection\.outlook\.com/i, "Microsoft 365"],
  [/atlassian-domain-verification/i, "Atlassian"],
  [/hubspot|hs-site-verification|_spf\.hubspotemail\.net/i, "HubSpot"],
  [/salesforce|_spf\.salesforce\.com|exacttarget/i, "Salesforce"],
  [/docusign/i, "DocuSign"],
  [/stripe-verification/i, "Stripe"],
  [/zoom-domain-verification|zoom\.us/i, "Zoom"],
  [/slack-domain-verification/i, "Slack"],
  [/facebook-domain-verification/i, "Meta Business"],
  [/apple-domain-verification/i, "Apple Business"],
  [/adobe-idp-site-verification|adobe-sign-verification/i, "Adobe"],
  [/mailchimp|servers\.mcsv\.net/i, "Mailchimp"],
  [/sendgrid/i, "SendGrid"],
  [/mailgun/i, "Mailgun"],
  [/amazonses/i, "Amazon SES"],
  [/zendesk/i, "Zendesk"],
  [/freshdesk/i, "Freshdesk"],
  [/intercom/i, "Intercom"],
  [/marketo|mktomail/i, "Marketo"],
  [/pardot/i, "Pardot"],
  [/klaviyo/i, "Klaviyo"],
  [/dropbox-domain-verification/i, "Dropbox"],
  [/(?<!drop)box-domain-verification/i, "Box"],
  [/notion(?!al)/i, "Notion"],
  [/miro-verification/i, "Miro"],
  [/figma/i, "Figma"],
  [/onetrust/i, "OneTrust"],
  [/knowbe4/i, "KnowBe4"],
  [/okta/i, "Okta"],
  [/1password/i, "1Password"],
  [/github-verification|_github-challenge/i, "GitHub"],
  [/gitlab/i, "GitLab"],
  [/cisco-ci-domain-verification|webexdomainverification/i, "Cisco Webex"],
  [/workplace-domain-verification/i, "Workplace"],
  [/twilio/i, "Twilio"],
  [/postmark|mtasv\.net/i, "Postmark"],
  [/zoho/i, "Zoho"],
  [/shopify/i, "Shopify"],
  [/webflow/i, "Webflow"],
  [/wix/i, "Wix"],
  [/squarespace/i, "Squarespace"],
  [/outreach\.io|outreach-|outreach_/i, "Outreach"],
  [/apollo(?!graphql)/i, "Apollo"],
  [/gong/i, "Gong"],
  [/greenhouse/i, "Greenhouse"],
  [/lever\.co/i, "Lever"],
  [/workday/i, "Workday"],
  [/rippling/i, "Rippling"],
  [/gusto/i, "Gusto"],
  [/brevo|sendinblue/i, "Brevo"],
  [/proofpoint|pphosted/i, "Proofpoint"],
  [/mimecast/i, "Mimecast"],
];

const MX_SIGNATURES: [RegExp, string][] = [
  [/google\.com|googlemail/i, "Google Workspace"],
  [/outlook\.com|protection\.outlook/i, "Microsoft 365"],
  [/pphosted|proofpoint/i, "Proofpoint"],
  [/mimecast/i, "Mimecast"],
  [/zoho/i, "Zoho"],
  [/barracuda/i, "Barracuda"],
  [/secureserver/i, "GoDaddy"],
];

type DohAnswer = { Answer?: { data: string }[] };

export function detectTech(txt: string[], mx: string[]): string[] {
  const out = new Set<string>();
  // A tool names itself before the "=". What follows is a random code that can spell anything. SPF lines are lists of senders, so all of it counts.
  for (const t of txt.map((x) => (/^"?v=spf1/i.test(x) ? x : x.replace(/=.*$/s, "=")))) for (const [re, name] of TXT_SIGNATURES) if (re.test(t)) out.add(name);
  for (const m of mx) for (const [re, name] of MX_SIGNATURES) if (re.test(m)) out.add(name);
  return [...out].sort();
}

export const dnsSource: Source = {
  id: "dns",
  label: "Tools they use",
  emoji: "🧬",
  blurb: "Reads public DNS records to detect email provider and SaaS tools (HubSpot, Atlassian, Salesforce…).",
  sends: "The company domain, to Cloudflare's public DNS-over-HTTPS resolver.",
  hosts: ["cloudflare-dns.com"],
  browser: true,
  async run(a, ctx) {
    if (!a.domain) return {};
    const q = async (type: string) => {
      const j = (await cachedJson(ctx, `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(a.domain!)}&type=${type}`, { headers: { accept: "application/dns-json" } })) as DohAnswer | null;
      return (j?.Answer ?? []).map((x) => x.data.replace(/^"|"$/g, "").replace(/" "/g, ""));
    };
    const [txt, mx] = await Promise.all([q("TXT"), q("MX")]);
    const tech = detectTech(txt, mx);
    const email = detectTech([], mx)[0] ?? (mx.length ? "Other" : "None");
    return { fields: { email_provider: email }, lists: { tech } };
  },
};
