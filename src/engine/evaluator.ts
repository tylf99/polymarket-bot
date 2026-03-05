import { MarketScanner } from '../services/market-scanner';
import { ChainAnalyzer } from '../services/chain-analyzer';
import { Notifier } from '../services/notifier';
import { formatCurrency, formatMarketUrl, formatPolygonscanUrl, formatProfileUrl } from '../utils/formatters';

export interface ClobTrade {
    price: string;
    size: string;
    side: string;
    maker: string;
    taker: string;
    asset_id: string; // The conditionId on Polymarket
    timestamp?: number;
}

export class Evaluator {
    private minBetSize: number;

    constructor(
        private scanner: MarketScanner,
        private chainAnalyzer: ChainAnalyzer,
        private notifier: Notifier
    ) {
        this.minBetSize = parseInt(process.env.MIN_BET_SIZE || '50000', 10);
    }

    async processTrade(tradeList: ClobTrade[]): Promise<void> {
        for (const trade of tradeList) {
            if (!trade.asset_id || !trade.price || !trade.size) continue;

            // 1. Check if the market is monitored (Political/War)
            if (!this.scanner.isMonitored(trade.asset_id)) {
                continue;
            }

            const price = parseFloat(trade.price);
            const size = parseFloat(trade.size);

            if (isNaN(price) || isNaN(size)) continue;

            // 2. Calculate absolute USD value of the bet
            const betSizeUsd = price * size;

            // 3. Check threshold
            if (betSizeUsd >= this.minBetSize) {
                console.log(`[Evaluator] Detected large bet! Size: $${betSizeUsd.toFixed(2)} on asset: ${trade.asset_id}`);

                // Let's figure out who the active trader is. 
                // In CLOB, the taker is usually the one crossing the spread (making the active bet).
                const executingWallet = trade.taker || trade.maker;

                if (!executingWallet) continue;

                // 4. Check on-chain if wallet is "fresh"
                const isFresh = await this.chainAnalyzer.isWalletFresh(executingWallet);

                if (isFresh) {
                    console.log(`[Evaluator] 🎯 FRESH WALLET WHALE DETECTED: ${executingWallet}`);
                    await this.dispatchAlert(trade, betSizeUsd, executingWallet);
                } else {
                    console.log(`[Evaluator] Wallet ${executingWallet} is active but NOT fresh. Ignoring.`);
                }
            }
        }
    }

    private async dispatchAlert(trade: ClobTrade, betSizeUsd: number, wallet: string) {
        const slug = this.scanner.getSlug(trade.asset_id);

        // We try to determine direction, but purely based on ClobTrade side:
        // "BUY" usually means buying "Yes" shares if price is typical. 
        // To be perfectly accurate we'd need outcome details, but side + price gives a hint.
        const direction = trade.side === 'BUY' ? 'Bought' : 'Sold';
        const priceFormatted = parseFloat(trade.price).toFixed(3);

        const message = `🚨 **WHALE ALERT: FRESH WALLET** 🚨\n\n` +
            `💰 **Size:** ${formatCurrency(betSizeUsd)}\n` +
            `📈 **Trade:** ${direction} shares at ¢${(parseFloat(trade.price) * 100).toFixed(1)}\n` +
            `🔗 **Market:** [Polymarket Link](${formatMarketUrl(trade.asset_id, slug)})\n\n` +
            `👤 **Profile:** [View User](${formatProfileUrl(wallet)})\n` +
            `🌐 **Wallet:** [Polygonscan](${formatPolygonscanUrl(wallet)})\n` +
            `\n_Reason: >$50k bet on monitored Political/War market by a wallet with < 5 txs._`;

        await this.notifier.sendAlert(message);
    }
}
