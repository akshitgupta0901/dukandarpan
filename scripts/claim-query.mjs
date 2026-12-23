// npm run query:claim -- <queryId> [--base https://your-site]
// Prints a one-time manage link for a search (see lib/claim-query.mjs and README "Managing searches").
import { claimQuery, parseClaimArgs, ClaimError } from "../lib/claim-query.mjs";
import { siteUrl } from "../lib/site-meta.mjs";

const args = parseClaimArgs(process.argv.slice(2));
if (!args.ok) {
  console.error(args.error);
  process.exit(1);
}

try {
  const result = await claimQuery(args.queryId, { baseUrl: args.baseUrl ?? siteUrl() });
  console.log(`Search ${result.queryId}: "${result.queryText}"`);
  if (result.hadKey) console.log("It already had an owner key. That key no longer works; the link below replaces it.");
  console.log("\nOpen this link once, in the browser that should manage the search:\n");
  console.log(result.link);
  console.log("\nIt is shown only now. Anyone with the link can edit, stop or resume this search, so don't share it.");
  process.exit(0);
} catch (err) {
  console.error(err instanceof ClaimError ? err.message : `Couldn't claim the search: ${err.message}`);
  process.exit(1);
}
