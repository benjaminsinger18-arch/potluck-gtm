import type { Workspace } from "./workspace";

// Until v0.1.6 setup could add made-up companies. These are their addresses (each on .example, which no real company can own).
const NAMES = new Set(`
  academics action alpha alphagenome amberwood apex apiroute apppoint aura bayside beacon benchmark biohorizon bluebird blueprint brandly breeze
  bright buildsync canyon care cascade castmetal cellvanguard cloudflow colonial community copperleaf corefiber cortex crescent crest crestline
  crestwood current cytokinetix dataforge datastream delta devstack direct downtown dynamo eagle echo electron elevate elevation empower etherlink
  falcon fibergrid forge foundation founders foundry frontier gateway gearworks genepulse gitscale global granite green greenway grove guardian
  halcyon harbor harborview haven helix helixbio homebox hope horizon ingot inland innocorp innovation interlink ion ironbridge ironclad joule jubilee
  jumper junction juris keystone kindness kinetic kite lakeside liberty loma lumens lumina meadowbrook megacorp megaspeed meridian nexus northwind
  nova novagenics oakridge omnihealth orbitline ozzie pinecrest pioneer quanta riverfront rusty saltmarsh shopflow summit sunset synthetix tasker
  testrig tidewater unity vanguard vector vellum veloce veridian webcraft zenith
`.trim().split(/\s+/).map((n) => `${n}.example`));

/** Takes the old made-up companies, and everything about them, out of a saved workspace. Real companies are never matched. */
export function dropOldDemo(ws: Workspace): Workspace {
  const gone = new Set(ws.accounts.filter((a) => a.id === a.domain && NAMES.has(a.id)).map((a) => a.id));
  if (ws.cleaned || !gone.size) return ws;
  return {
    ...ws,
    accounts: ws.accounts.filter((a) => !gone.has(a.id)),
    drafts: ws.drafts.filter((d) => !gone.has(d.accountId)),
    snapshots: ws.snapshots.map((s) => ({ ...s, accounts: s.accounts.filter((a) => !gone.has(a.id)) })),
    events: ws.events.filter((e) => !gone.has(e.accountId)),
    customers: ws.customers.filter((c) => !gone.has(c.domain ?? "")),
  };
}
