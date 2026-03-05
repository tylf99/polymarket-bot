import axios from 'axios';
import { MarketScanner } from '../services/market-scanner';
import { ChainAnalyzer } from '../services/chain-analyzer';
import { Notifier } from '../services/notifier';
import { formatCurrency, formatMarketUrl, formatPolygonscanUrl, formatPolygonscanTxUrl, formatProfileUrl } from '../utils/formatters';

export interface ClobTrade {
    price: string;
    size: string;
    side: string;
    maker?: string;
    taker?: string;
    transaction_hash?: string;
    event_type?: string;
    asset_id: string; // The conditionId on Polymarket
    timestamp?: number;
}

export interface OnChainTradeEvent {
    wallet: string;
    assetId: string;
    amount: number;
    side: string;
    outcomeLabel: string;
    marketQuestion: string;
    slug: string;
    transactionHash: string;
}

export class Evaluator {
    private minBetSize: number;

    constructor(
        private scanner: MarketScanner,
        private chainAnalyzer: ChainAnalyzer,
        private notifier: Notifier
    ) {
        this.minBetSize = parseInt(process.env.MIN_BET_SIZE || '30000', 10);
    }

    async processOnChainTrade(event: OnChainTradeEvent): Promise<void> {
        try {
            console.log(`[Evaluator] 🎯 DISPATCHING: ON-CHAIN WHALE BUY on ${event.marketQuestion}`);

            // 1. CHECK FRESHNESS synchronously before alerting
            const isFresh = await this.chainAnalyzer.isWalletFresh(event.wallet);

            // 2. DISPATCH ALERT
            await this.dispatchOnChainAlert(event, isFresh);

        } catch (err: any) {
            console.error('[Evaluator] Error processing on-chain trade:', err.message);
        }
    }

    private async dispatchOnChainAlert(event: OnChainTradeEvent, isFresh: boolean) {
        const title = isFresh ? '🚨 **WHALE ALERT: FRESH WALLET** 🚨' : '🚨 **WHALE ALERT** 🚨';

        // Ensure assetId has a corresponding conditionId for the market URL
        const conditionId = this.scanner.getConditionId(event.assetId) || event.assetId;

        const walletSection = `👤 **Trader:** \`${event.wallet}\`\n` +
            `🌐 **Wallet:** [Polygonscan](${formatPolygonscanUrl(event.wallet)})\n` +
            `🛡️ **Freshness:** ${isFresh ? '✅ New Wallet (<5 txs)' : '⚠️ Active Wallet (>5 txs)'}\n` +
            `🔗 **Transaction:** [View on Polygonscan](${formatPolygonscanTxUrl(event.transactionHash)})`;

        const message = `${title}\n\n` +
            `💰 **Size:** ${formatCurrency(event.amount)}\n` +
            `🎯 **Bet:** Bought **${event.outcomeLabel.toUpperCase()}**\n` +
            `📈 **Market:** ${event.marketQuestion}\n` +
            `🔗 **Link:** [View on Polymarket](${formatMarketUrl(conditionId, event.slug)})\n\n` +
            walletSection +
            `\n\n_Reason: >$${this.minBetSize} On-Chain Trade Detected._`;

        await this.notifier.sendAlert(message);
    }
}
