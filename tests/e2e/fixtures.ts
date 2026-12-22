import { expect, type Page } from "@playwright/test";

/** Test-only passphrase for the local dev vault (never a real credential). */
export const TEST_PASSPHRASE = "melon-test-vault-2026!";

/** Twelve made-up companies, for screenshots and tests that need a full list. */
export const SAMPLE_CSV = `name,domain,employees,industry,country,jobs,tech
Orbitline Logistics,orbitline-co.example,420,logistics,us,"Senior Data Engineer; RevOps Manager; AE, Mid-Market","Google Workspace; HubSpot; Atlassian"
Pinecrest Analytics,pinecrest-co.example,140,software,us,"Platform Engineer; SRE","Google Workspace; Slack; Atlassian; Okta"
Halcyon Freight,halcyon-co.example,2600,logistics,us,"","Microsoft 365; Salesforce"
Tidewater Health Tech,tidewater-co.example,85,software,us,"Product Designer","Google Workspace; Intercom"
Copperleaf Manufacturing,copperleaf-co.example,760,manufacturing,us,"Controls Engineer; Plant IT Lead; ERP Analyst; Buyer","Microsoft 365; Proofpoint; DocuSign"
Quanta Ledger,quanta-co.example,55,fintech,uk,"Backend Engineer","Google Workspace; Stripe; Slack"
Bluebird Studio,bluebird-co.example,12,media,us,"","Google Workspace"
Northwind Robotics,northwind-co.example,310,manufacturing,us,"Robotics Engineer; Field Service Tech","Microsoft 365; HubSpot; Zoom"
Vellum Docs,vellum-co.example,38,software,de,"Frontend Engineer","Google Workspace; Notion; Slack"
Megacorp Global,megacorp-co.example,48000,manufacturing,us,"Many roles","Microsoft 365; Salesforce; Workday"
Saltmarsh Retail,saltmarsh-co.example,900,retail,us,"Store Manager","Microsoft 365"
Ironbridge Capital,ironbridge-co.example,220,fintech,us,"Compliance Analyst; Data Engineer","Microsoft 365; Salesforce; Okta; DocuSign"`;

/** Adds SAMPLE_CSV the way a person would: Companies, Add companies, paste, Add. */
export async function addSample(page: Page) {
  await page.goto("/#/accounts");
  const add = page.getByRole("button", { name: "Add companies" });
  await expect(add).toHaveCount(1); // the dashboard has its own, until it has faded out
  await add.click();
  await page.getByLabel("CSV text").fill(SAMPLE_CSV);
  await page.getByRole("button", { name: /^Add \d+/ }).click();
  await page.getByText("Copperleaf Manufacturing").first().waitFor();
}
