/**
 * Kept so older imports keep working. The implementation moved to lib/providers/serpapi.mjs;
 * new code should go through lib/providers/index.mjs.
 */
export {
  callSerpApi,
  getApiKeys,
  isOutOfSearches,
  resetExhaustedKeys,
  EXHAUSTED_KEY_SKIP_MS,
} from "./providers/serpapi.mjs";
