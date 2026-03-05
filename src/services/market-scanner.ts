import axios from 'axios';

export interface PolymarketEvent {
    id: string;
    title: string;
    slug: string;
    tags: { id: string; label: string }[];
    markets: PolymarketMarket[];
}

export interface PolymarketMarket {
    id: string;
    conditionId: string;
    question: string;
    slug: string;
}

export class MarketScanner {
    private readonly apiUrl = 'https://gamma-api.polymarket.com/events';
    private monitoredConditionIds: Set<string> = new Set();
    private conditionIdToSlug: Map<string, string> = new Map();

    private readonly targetTags = new Set([
        'politics',
        'elections',
        'middle east',
        'war',
        'geopolitics',
        'ukraine',
        'russia',
        'israel'
    ]);

    constructor() { }

    async syncMarkets(): Promise<void> {
        console.log('[MarketScanner] Synchronizing active markets...');
        try {
            let offset = 0;
            const limit = 500;
            let hasMore = true;
            const newMonitoredList = new Set<string>();
            const newSlugMap = new Map<string, string>();

            while (hasMore) {
                const response = await axios.get<PolymarketEvent[]>(this.apiUrl, {
                    params: {
                        closed: false,
                        limit,
                        offset,
                    },
                });

                const events = response.data;
                if (events.length === 0) {
                    hasMore = false;
                    break;
                }

                for (const event of events) {
                    // Check if event has relevant tags
                    const eventTags: { id: string, label: string }[] = event.tags || [];
                    const isRelevant = eventTags.some(tag => {
                        const label = tag.label ? tag.label.toLowerCase() : '';
                        return this.targetTags.has(label);
                    });

                    if (isRelevant && event.markets) {
                        for (const market of event.markets) {
                            if (market.conditionId) {
                                newMonitoredList.add(market.conditionId.toLowerCase());
                                newSlugMap.set(market.conditionId.toLowerCase(), event.slug);
                            }
                        }
                    }
                }

                offset += limit;
            }

            this.monitoredConditionIds = newMonitoredList;
            this.conditionIdToSlug = newSlugMap;
            console.log(`[MarketScanner] Synced ${this.monitoredConditionIds.size} relevant markets.`);
        } catch (error) {
            console.error('[MarketScanner] Error syncing markets:', error);
        }
    }

    isMonitored(conditionId: string): boolean {
        return this.monitoredConditionIds.has(conditionId.toLowerCase());
    }

    getSlug(conditionId: string): string | undefined {
        return this.conditionIdToSlug.get(conditionId.toLowerCase());
    }

    getMonitoredAssetIds(): string[] {
        return Array.from(this.monitoredConditionIds);
    }
}
