import { config } from 'dotenv';
config();

import { MarketScanner } from './services/market-scanner';
import { ChainAnalyzer } from './services/chain-analyzer';
import { Notifier } from './services/notifier';
import { Evaluator } from './engine/evaluator';
import { OnChainListener } from './services/onchain-listener';

process.on('uncaughtException', (err) => {
    console.error('[CRASH] Uncaught Exception:', err);
    process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('[CRASH] Unhandled Rejection at:', promise, 'reason:', reason);
});

async function main() {
    console.log('🚀 Starting Polymarket On-Chain Whale Tracker...');

    const scanner = new MarketScanner();
    const chainAnalyzer = new ChainAnalyzer();
    const notifier = new Notifier();

    const evaluator = new Evaluator(scanner, chainAnalyzer, notifier);
    const onChainListener = new OnChainListener(evaluator, scanner);

    // Initial market sync to build the AssetIdMap
    await scanner.syncMarkets();

    // Connect directly to the Polygon blockchain
    onChainListener.connect();

    // Set up periodic re-sync (every hour) to keep the AssetIdMap fresh
    setInterval(async () => {
        await scanner.syncMarkets();
    }, 1000 * 60 * 60);
}

main().catch(console.error);
