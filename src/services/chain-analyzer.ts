import { JsonRpcProvider, Interface } from 'ethers';
import axios from 'axios';

export class ChainAnalyzer {
    private provider: JsonRpcProvider;
    private resolutionCache: Map<string, string> = new Map();
    private readonly MAX_CACHE_SIZE = 5000;

    constructor() {
        // Use a more stable public RPC as default
        const rpcUrl = process.env.POLYGON_RPC_URL || 'https://polygon-bor-rpc.publicnode.com';
        this.provider = new JsonRpcProvider(rpcUrl, 137);
    }

    private setCache(proxy: string, eoa: string) {
        if (this.resolutionCache.size >= this.MAX_CACHE_SIZE) {
            // Simple LRU: remove the first (oldest) key when limit is reached
            const firstKey = this.resolutionCache.keys().next().value;
            if (firstKey) this.resolutionCache.delete(firstKey);
        }
        this.resolutionCache.set(proxy.toLowerCase(), eoa.toLowerCase());
    }

    /**
     * Checks if a wallet is "fresh" by counting its historical transactions on-chain.
     * For Polymarket, we check the EOA's transaction count (nonce).
     */
    async isWalletFresh(address: string, maxTxsThreshold: number = 5): Promise<boolean> {
        try {
            // 1. Check total on-chain transaction count for the EOA
            const txCount = await this.provider.getTransactionCount(address);

            if (txCount >= maxTxsThreshold) {
                return false; // Established on-chain wallet
            }

            // 2. Double check Polymarket-specific trade history via Data API 
            // Ensures gasless/relayer trades don't bypass the on-chain nonce check
            const url = `https://data-api.polymarket.com/trades?user=${address.toLowerCase()}&limit=${maxTxsThreshold}`;
            const resp = await axios.get(url, { timeout: 3000 });
            if (Array.isArray(resp.data)) {
                if (resp.data.length >= maxTxsThreshold) {
                    return false; // Established Polymarket trader
                }
            }

            return true; // Wallet is truly fresh
        } catch (error: any) {
            console.error(`[ChainAnalyzer] Error checking freshness for ${address}:`, error.message);
            return false; // Fail safe
        }
    }

    /**
     * Retrieves the owner (EOA) of a Polymarket proxy wallet.
     * Uses a multi-stage approach: Storage lookup -> Call lookup -> Cache.
     */
    async getOwnerOfProxy(proxyAddress: string): Promise<string> {
        const normalizedProxy = proxyAddress.toLowerCase();

        // Check cache first
        if (this.resolutionCache.has(normalizedProxy)) {
            return this.resolutionCache.get(normalizedProxy)!;
        }

        try {
            // 1. Try getOwners() - Gnosis Safe standard
            const safeIface = new Interface(['function getOwners() view returns (address[])']);
            const ownersData = await this.provider.call({
                to: normalizedProxy,
                data: safeIface.encodeFunctionData('getOwners')
            });
            const owners = safeIface.decodeFunctionResult('getOwners', ownersData)[0];
            if (owners && owners.length > 0) {
                const eoa = owners[0].toLowerCase();
                this.setCache(normalizedProxy, eoa);
                return eoa;
            }
        } catch (e) {
            // console.log(`[ChainAnalyzer] getOwners failed for ${proxyAddress}`);
        }

        try {
            // 2. Try owner() - Polymarket Custom Proxy standard
            const ownerIface = new Interface(['function owner() view returns (address)']);
            const ownerData = await this.provider.call({
                to: normalizedProxy,
                data: ownerIface.encodeFunctionData('owner')
            });
            const owner = ownerIface.decodeFunctionResult('owner', ownerData)[0];
            if (owner && owner !== '0x0000000000000000000000000000000000000000') {
                const eoa = owner.toLowerCase();
                this.setCache(normalizedProxy, eoa);
                return eoa;
            }
        } catch (e) {
            // console.log(`[ChainAnalyzer] owner() failed for ${proxyAddress}`);
        }

        // 3. Deep Fallback: Binary search for the creation transaction and inspect logs
        try {
            const deepResolved = await this.extractOwnerDeep(normalizedProxy);
            if (deepResolved && deepResolved !== normalizedProxy) {
                this.setCache(normalizedProxy, deepResolved);
                return deepResolved;
            }
        } catch (e: any) {
            console.error(`[ChainAnalyzer] Deep extraction failed for ${proxyAddress}:`, e.message);
        }

        // 4. Ultimate Fallback: Return the proxy address itself if all resolutions fail
        return normalizedProxy;
    }

    /**
     * Binary searches the creation block of a proxy and inspects its deployment transaction
     * to find the initial EOA owner.
     */
    private async extractOwnerDeep(proxyAddress: string): Promise<string> {
        let high = await this.provider.getBlockNumber();
        let low = 40000000; // Earliest reasonable Polymarket block on Polygon
        let creationBlock: number | null = null;

        // 1. Binary search the exact block where the contract bytecode appeared
        while (low <= high) {
            const mid = Math.floor((low + high) / 2);
            try {
                const code = await this.provider.getCode(proxyAddress, mid);
                if (code !== '0x') {
                    creationBlock = mid;
                    high = mid - 1; // Look for even earlier blocks
                } else {
                    low = mid + 1; // Contract didn't exist yet
                }
            } catch (e) {
                // If the node prunes old state, assume code was empty 
                low = mid + 1;
            }
        }

        if (!creationBlock) return proxyAddress;

        // 2. Fetch all logs in the creation block
        const logs = await this.provider.getLogs({
            fromBlock: creationBlock,
            toBlock: creationBlock
        });

        const PROXY_CREATION_TOPIC = '0x4f49710386cb6c99c83fad1ce403067ef5488c0a8501168f18c2182d33e08f23';
        const RELAYED_TOPIC = '0x7e44a796646541f92e10e14f1ce15ec2fcfd4a51e62635468c83f75963a448d62ec';

        // 3. Find the creation transaction
        const creationLog = logs.find(l =>
            l.topics[0] === PROXY_CREATION_TOPIC &&
            l.data.toLowerCase().includes(proxyAddress.substring(2))
        );

        if (creationLog) {
            const txHash = creationLog.transactionHash;
            // Find a TransactionRelayed event in the SAME transaction
            const relayedLog = logs.find(l =>
                l.transactionHash === txHash &&
                l.topics[0].toLowerCase() === RELAYED_TOPIC
            );

            if (relayedLog && relayedLog.topics[1]) {
                return '0x' + relayedLog.topics[1].slice(26).toLowerCase();
            }

            // If no relayed event, the sender of the creation tx is the funder
            const tx = await this.provider.getTransaction(txHash);
            if (tx && tx.from) {
                return tx.from.toLowerCase();
            }
        }

        return proxyAddress;
    }

    /**
     * Retrieves the sender (from) address of a given transaction hash.
     */
    async getSenderFromHash(txHash: string): Promise<string | null> {
        try {
            const tx = await this.provider.getTransaction(txHash);
            return tx ? tx.from : null;
        } catch (error: any) {
            return null;
        }
    }
}
