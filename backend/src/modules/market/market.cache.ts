import type { MarketPriceSnapshot } from "./market.types";

const CACHE_DURATION = 30 * 1000;

let cachedSnapshot: MarketPriceSnapshot | null = null;
let cacheExpiry = 0;

export function getCachedPriceSnapshot(): MarketPriceSnapshot | null {
    if (!cachedSnapshot || Date.now() > cacheExpiry) {
        return null;
    }

    return cachedSnapshot;
}

export function setCachedPriceSnapshot(snapshot: MarketPriceSnapshot): void {
    cachedSnapshot = snapshot;
    cacheExpiry = Date.now() + CACHE_DURATION;
}
