import axios from 'axios';

export interface PolymarketEvent {
    id: string;
    title: string;
    slug: string;
    category: string;
    tags: { id: string; label: string }[];
    markets: PolymarketMarket[];
}

export interface PolymarketMarket {
    id: string;
    conditionId: string;
    question: string;
    slug: string;
    clobTokenIds?: string; // This is a JSON string array coming from Gamma
    outcomes?: string; // This is a JSON string array coming from Gamma
}

export class MarketScanner {
    private readonly apiUrl = 'https://gamma-api.polymarket.com/events';
    private monitoredTokenIds: Set<string> = new Set();
    private tokenIdToConditionId: Map<string, string> = new Map();
    private tokenIdToOutcome: Map<string, string> = new Map();
    private tokenIdToQuestion: Map<string, string> = new Map();
    private conditionIdToSlug: Map<string, string> = new Map();

    // Primary Category & Tag IDs for filtering
    private readonly targetTagIds = new Set([
        '2',      // Politics
        '100265', // Geopolitics
        '154',    // Middle East
        '95',     // Russia
        '96',     // Ukraine
        '180',    // Israel
        '100328', // Economy
        '120'     // Finance (often related to trade/sanctions)
    ]);

    // Fallback labels/slugs for robustness
    private readonly targetLabels = new Set([
        'politics',
        'elections',
        'war',
        'geopolitics',
        'ukraine',
        'russia',
        'israel',
        'palestine',
        'lebanon',
        'iran',
        'us elections',
        'trump'
    ]);

    constructor() { }

    async syncMarkets(): Promise<void> {
        console.log('[MarketScanner] Synchronizing active markets...');
        try {
            let offset = 0;
            const limit = 500;
            let hasMore = true;
            const newMonitoredTokens = new Set<string>();
            const newTokenIdToConditionId = new Map<string, string>();
            const newTokenIdToOutcome = new Map<string, string>();
            const newTokenIdToQuestion = new Map<string, string>();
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
                    // Check if event has relevant tags via ID or Label
                    const eventTags: { id: string, label: string }[] = event.tags || [];

                    const isRelevant = eventTags.some(tag => {
                        const id = tag.id ? tag.id.toString() : '';
                        const label = tag.label ? tag.label.toLowerCase().trim() : '';
                        return this.targetTagIds.has(id) || this.targetLabels.has(label);
                    });

                    if (isRelevant && event.markets) {
                        for (const market of event.markets) {
                            if (market.conditionId) {
                                const lowerConditionId = market.conditionId.toLowerCase();
                                newSlugMap.set(lowerConditionId, event.slug);

                                // Parse CLOB Token IDs and Outcomes
                                try {
                                    if (market.clobTokenIds && market.outcomes) {
                                        const tokens: string[] = JSON.parse(market.clobTokenIds).filter((t: any) => typeof t === 'string' && t.length > 10);
                                        const outcomeLabels: string[] = JSON.parse(market.outcomes);

                                        for (let i = 0; i < tokens.length; i++) {
                                            const token = tokens[i];
                                            const outcome = outcomeLabels[i] || 'Unknown';

                                            newMonitoredTokens.add(token);
                                            newTokenIdToConditionId.set(token, lowerConditionId);
                                            newTokenIdToOutcome.set(token, outcome);
                                            // Capture the market question for human-readable alerts
                                            newTokenIdToQuestion.set(token, market.question || event.title);
                                        }
                                    }
                                } catch (e) {
                                    // Ignore parse errors
                                }
                            }
                        }
                    }
                }

                offset += limit;
            }

            this.monitoredTokenIds = newMonitoredTokens;
            this.tokenIdToConditionId = newTokenIdToConditionId;
            this.tokenIdToOutcome = newTokenIdToOutcome;
            this.tokenIdToQuestion = newTokenIdToQuestion;
            this.conditionIdToSlug = newSlugMap;
            console.log(`[MarketScanner] Synced ${this.monitoredTokenIds.size} relevant market tokens.`);
        } catch (error) {
            console.error('[MarketScanner] Error syncing markets:', error);
        }
    }

    isTokenMonitored(tokenId: string): boolean {
        return this.monitoredTokenIds.has(tokenId);
    }

    getConditionId(tokenId: string): string | undefined {
        return this.tokenIdToConditionId.get(tokenId);
    }

    getSlug(conditionId: string): string | undefined {
        return this.conditionIdToSlug.get(conditionId.toLowerCase());
    }

    getOutcome(tokenId: string): string | undefined {
        return this.tokenIdToOutcome.get(tokenId);
    }

    getQuestion(tokenId: string): string | undefined {
        return this.tokenIdToQuestion.get(tokenId);
    }

    getMonitoredTokenIds(): string[] {
        return Array.from(this.monitoredTokenIds);
    }
}
