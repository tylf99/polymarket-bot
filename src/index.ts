import { config } from 'dotenv';
config();

import { MarketScanner } from './services/market-scanner';
import { ChainAnalyzer } from './services/chain-analyzer';
import { Notifier } from './services/notifier';
import { Evaluator } from './engine/evaluator';
import { WebsocketClient } from './services/websocket';

async function main() {
    console.log('🚀 Starting Polymarket Whale Tracker...');

    const scanner = new MarketScanner();
    const chainAnalyzer = new ChainAnalyzer();
    const notifier = new Notifier();

    const evaluator = new Evaluator(scanner, chainAnalyzer, notifier);
    const wsClient = new WebsocketClient(evaluator, scanner);

    // Initial market sync
    await scanner.syncMarkets();

    // Connect to websocket
    wsClient.connect();

    // Once connected, wait a bit and subscribe to the tracked assets
    setTimeout(() => {
        // We can extract monitored items by looking at the private set,
        // but better yet, we can add a getter on MarketScanner.
    }, 2000);

    // Re-sync markets every 1 hour to pick up new political events
    setInterval(async () => {
        await scanner.syncMarkets();
        // After resyncing, we'll need to subscribe to any new assets. Let's do a simple get.
        subscribeAll();
    }, 60 * 60 * 1000);

    function subscribeAll() {
        const assets = scanner.getMonitoredAssetIds();
        if (assets.length > 0) {
            wsClient.subscribeToAssets(assets);
        }
    }

    // Subscribe initially after a delay to ensure websocket is open
    setTimeout(subscribeAll, 3000);
}

main().catch(console.error);
