import { JsonRpcProvider } from 'ethers';

export class ChainAnalyzer {
    private provider: JsonRpcProvider;

    constructor() {
        const rpcUrl = process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com/';
        // Specify network ID 137 for Polygon to skip auto-detection
        this.provider = new JsonRpcProvider(rpcUrl, 137);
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

    /**
     * Retrieves the sender (from) address of a given transaction hash.
     */
    async getSenderFromHash(txHash: string): Promise<string | null> {
        try {
            const tx = await this.provider.getTransaction(txHash);
            return tx ? tx.from : null;
        } catch (error: any) {
            console.error(`[ChainAnalyzer] Error getting tx ${txHash}:`, error.message);
            return null;
        }
    }
}
