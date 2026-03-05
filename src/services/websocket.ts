import WebSocket from 'ws';
import { Evaluator, ClobTrade } from '../engine/evaluator';
import { MarketScanner } from './market-scanner';

export class WebsocketClient {
    private ws: WebSocket | null = null;
    private readonly url = 'wss://ws-subscriptions-clob.polymarket.com/ws/market';
    private pingInterval: NodeJS.Timeout | null = null;
    private reconnectTimeout: NodeJS.Timeout | null = null;

    constructor(
        private evaluator: Evaluator,
        private scanner: MarketScanner
    ) { }

    connect() {
        console.log('[WebsocketClient] Connecting to Polymarket CLOB...');
        this.ws = new WebSocket(this.url);

        this.ws.on('open', this.onOpen.bind(this));
        this.ws.on('message', this.onMessage.bind(this));
        this.ws.on('close', this.onClose.bind(this));
        this.ws.on('error', this.onError.bind(this));
    }

    private onOpen() {
        console.log('[WebsocketClient] Connected successfully.');

        // Subscribe to all market trades (asset wildcard/id isn't strictly needed for all, but let's send ping)
        // The CLOB websocket usually sends updates without specific subscription if we don't send one,
        // actually we should probably just subscribe to the specific conditionIds we track
        // However, since we track hundreds, we might need to batch subscribe or rely on a global feed if available.

        // Actually, Polymarket WS documentation states you can subscribe to specific assets. 
        // We will just subscribe to our monitored assets in chunks if necessary, but 
        // sending a single `subscribe` for everything we track is best.

        // Let's implement keeping the connection alive.
        this.pingInterval = setInterval(() => {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                this.ws.send('ping');
            }
        }, 30000);
    }

    // Called when MarketScanner updates its list
    subscribeToAssets(assetIds: string[]) {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

        console.log(`[WebsocketClient] Subscribing to ${assetIds.length} markets...`);
        // Polymarket allows subscribing by sending a JSON payload.
        // We'll chunk them just to be safe.
        const chunkSize = 100;
        for (let i = 0; i < assetIds.length; i += chunkSize) {
            const chunk = assetIds.slice(i, i + chunkSize);
            this.ws.send(JSON.stringify({
                assets: chunk,
                type: 'market'
            }));
        }
    }

    private onMessage(data: WebSocket.RawData) {
        try {
            const payload = data.toString();
            if (payload === 'pong') return;

            const messages = JSON.parse(payload);

            // The ws feed often sends an array of events
            if (Array.isArray(messages)) {
                for (const msg of messages) {
                    if (msg.event_type === 'trade' && msg.price && msg.size) {
                        this.evaluator.processTrade([msg as ClobTrade]);
                    }
                }
            } else if (messages && messages.event_type === 'trade') {
                this.evaluator.processTrade([messages as ClobTrade]);
            }
        } catch (e) {
            // Ignore parse errors on binary/ping frames
        }
    }

    private onClose() {
        console.log('[WebsocketClient] Disconnected. Reconnecting in 5s...');
        this.cleanup();
        this.reconnectTimeout = setTimeout(() => this.connect(), 5000);
    }

    private onError(error: Error) {
        console.error('[WebsocketClient] Error:', error.message);
    }

    private cleanup() {
        if (this.pingInterval) clearInterval(this.pingInterval);
        if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    }
}
