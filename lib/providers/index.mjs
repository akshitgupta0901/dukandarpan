/**
 * Search provider layer.
 *
 * Everything that needs live search results asks for a provider here instead of importing a
 * vendor module. A provider is an object:
 *
 *   {
 *     name,                                   // short id, e.g. "serpapi"
 *     label,                                  // display name, e.g. "SerpApi"
 *     searchMaps({ query, lat, lng, zoom }),  // -> Promise<MapsResponse>   (1 search)
 *     searchWeb({ query, locationText, country, language }), // -> Promise<WebResponse> (1 search)
 *     getKeys(env),                           // the configured API keys (used to redact secrets)
 *   }
 *
 * Which one is used: SEARCH_PROVIDER (default "serpapi"). Add a provider by writing an adapter in
 * this folder and registering it below. An adapter must return the canonical shapes below,
 * because the stored responses (raw_results.payload_json) and everything built on them read
 * exactly these fields. (Today they are the shapes SerpApi returns, so the stored data of
 * existing checks already matches.)
 *
 * Canonical MapsResponse (read by lib/rank-matcher, competitors, review-growth, review-gap,
 * overtake, benchmark, teardown, history-top):
 *   local_results: Array<{
 *     position: number,            // 1-based rank on the map
 *     title: string,
 *     place_id?: string,           // stable id, used to follow a competitor over time
 *     rating?: number, reviews?: number,
 *     price?: string, type?: string,
 *     phone?: string, website?: string,
 *     open_state?: string, hours?: string, operating_hours?: object,
 *     unclaimed_listing?: boolean,
 *     order_online?: Array | boolean,
 *     service_options?: { delivery?: boolean },
 *   }>
 *   search_parameters?: { engine?: string }   // read by the "View source data" modal
 *
 * Canonical WebResponse (read by lib/rank-matcher and share-of-voice):
 *   organic_results: Array<{ position?: number, title: string, link?: string, displayed_link?: string }>
 *   local_results?: Array<{ position: number, title: string }> | { places?: Array<{ position: number, title: string }> }   // the map pack
 *   search_parameters?: { engine?: string }
 *
 * Errors: throw an Error whose message does not contain any API key. For "this account is out of
 * searches" the adapter handles its own spare-key fallback before throwing.
 */
import { provider as serpapi } from "./serpapi.mjs";

export const DEFAULT_PROVIDER = "serpapi";

const PROVIDERS = { [serpapi.name]: serpapi };

export function providerNames() {
  return Object.keys(PROVIDERS);
}

/** The provider named by SEARCH_PROVIDER (or `name`). Throws on an unknown name. */
export function getProvider(name = process.env.SEARCH_PROVIDER, { providers = PROVIDERS } = {}) {
  const wanted = String(name ?? "").trim().toLowerCase() || DEFAULT_PROVIDER;
  const found = providers[wanted];
  if (!found) {
    throw new Error(`Unknown search provider "${wanted}" (available: ${Object.keys(providers).join(", ")})`);
  }
  return found;
}

/** The current provider's API keys, for redacting secrets from stored and displayed payloads. */
export function getApiKeys(env = process.env) {
  return getProvider(env.SEARCH_PROVIDER).getKeys(env);
}
