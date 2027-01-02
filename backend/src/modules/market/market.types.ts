export interface MarketPrice {
    symbol: string;
    name: string;
    price: number;
    priceChange24h: number | null;
}

export interface MarketPriceSnapshot {
    fetchedAt: number;
    quotes: Array<Omit<MarketPrice, "price"> & {
        price: string | null;
        updatedAt: number | null;
    }>;
}
