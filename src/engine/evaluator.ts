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
    wallet: string; // The Proxy account
    signer: string; // The transaction sender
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

    public async evaluate(event: OnChainTradeEvent) {
        try {
            if (event.amount >= this.minBetSize) {
                console.log(`[Evaluator] High value trade detected: ${formatCurrency(event.amount)}`);

                // Resolve the real owner EOA of the proxy wallet
                const realOwner = await this.chainAnalyzer.getOwnerOfProxy(event.wallet);
                console.log(`[Evaluator] Proxy ${event.wallet} resolved to Owner EOA: ${realOwner}`);

                const isFresh = await this.chainAnalyzer.isWalletFresh(realOwner);

                // Update the event with the resolved signer for the notification
                const enrichedEvent = {
                    ...event,
                    signer: realOwner
                };

                await this.dispatchOnChainAlert(enrichedEvent, isFresh);
            }
        } catch (err: any) {
            console.error('[Evaluator] Error processing on-chain trade:', err.message);
        }
    }

    async getSignerFromHash(txHash: string): Promise<string | null> {
        return this.chainAnalyzer.getSenderFromHash(txHash);
    }

    private async dispatchOnChainAlert(event: OnChainTradeEvent, isFresh: boolean) {
        const title = isFresh ? '🚨 **WHALE ALERT: FRESH WALLET** 🚨' : '🚨 **WHALE ALERT** 🚨';

        // Ensure assetId has a corresponding conditionId for the market URL
        const conditionId = this.scanner.getConditionId(event.assetId) || event.assetId;

        const walletSection = `👤 **Trader (Signer):** [${event.signer}](${formatPolygonscanUrl(event.signer)})\n` +
            `🤖 **Proxy (Polymarket):** [${event.wallet}](${formatPolygonscanUrl(event.wallet)})\n` +
            `🌐 **Profiles:** [Polymarket Profile](${formatProfileUrl(event.wallet)}) | [Poly.me](https://poly.me/${event.wallet})\n` +
            `🛡️ **Freshness:** ${isFresh ? '✅ New to Polymarket (<5 trades)' : '⚠️ Established Trader (>5 trades)'}\n` +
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
