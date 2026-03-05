import { JsonRpcProvider } from 'ethers';

export class ChainAnalyzer {
    private provider: JsonRpcProvider;

    constructor() {
        const rpcUrl = process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com/';
        this.provider = new JsonRpcProvider(rpcUrl);
    }

    /**
     * Checks if a wallet is "fresh" by counting its total transactions on Polygon.
     * If txCount < threshold, returns true.
     */
    async isWalletFresh(address: string, maxTxsThreshold: number = 5): Promise<boolean> {
        try {
            const txCount = await this.provider.getTransactionCount(address);
            return txCount < maxTxsThreshold;
        } catch (error: any) {
            console.error(`[ChainAnalyzer] Error getting tx count for ${address}:`, error.message);
            // In case of error (e.g. rate limit), assume not fresh to avoid spam
            return false;
        }
    }
}
