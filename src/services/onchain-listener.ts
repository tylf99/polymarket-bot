import { ethers } from 'ethers';
import { Evaluator } from '../engine/evaluator';
import { MarketScanner } from './market-scanner';

export class OnChainListener {
    private provider: ethers.JsonRpcProvider;
    private contractCurrent: ethers.Contract;
    private contractLegacy: ethers.Contract;

    private readonly CTF_CURRENT = '0xC5d563A36AE78145C45a50134d48A1215220f80a';
    private readonly CTF_LEGACY = '0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E';

    // event OrderFilled(bytes32 indexed orderHash, address indexed maker, address indexed taker, uint256 makerAssetId, uint256 takerAssetId, uint256 makerAmountFilled, uint256 takerAmountFilled, uint256 fee)
    private readonly abi = [
        "event OrderFilled(bytes32 indexed orderHash, address indexed maker, address indexed taker, uint256 makerAssetId, uint256 takerAssetId, uint256 makerAmountFilled, uint256 takerAmountFilled, uint256 fee)"
    ];

    private pollInterval: NodeJS.Timeout | null = null;
    private readonly MIN_BET_SIZE: number;
    private lastPolledBlock: number = 0;

    constructor(
        private evaluator: Evaluator,
        private scanner: MarketScanner
    ) {
        // Fallback to 1rpc which allows generous queryFilter calls
        const rpcUrl = process.env.POLYGON_RPC_URL || 'https://1rpc.io/matic';
        this.provider = new ethers.JsonRpcProvider(rpcUrl);

        this.contractCurrent = new ethers.Contract(this.CTF_CURRENT, this.abi, this.provider);
        this.contractLegacy = new ethers.Contract(this.CTF_LEGACY, this.abi, this.provider);

        this.MIN_BET_SIZE = Number(process.env.MIN_BET_SIZE || 30000);
    }

    async connect() {
        console.log('[OnChainListener] Connecting to Polygon RPC:', this.provider._getConnection().url);

        try {
            this.lastPolledBlock = await this.provider.getBlockNumber();
            console.log(`[OnChainListener] Synced to blockchain height: ${this.lastPolledBlock}`);
            console.log(`[OnChainListener] Polling CTF Exchanges for whales > $${this.MIN_BET_SIZE}...`);

            // Poll every 3 seconds
            this.pollInterval = setInterval(() => this.pollEvents(), 3000);
        } catch (err) {
            console.error('[OnChainListener] Failed to connect to Polygon RPC', err);
            this.reconnect();
        }
    }

    private reconnect() {
        if (this.pollInterval) {
            clearInterval(this.pollInterval);
        }

        setTimeout(() => {
            console.log('[OnChainListener] Reconnecting...');
            const rpcUrl = process.env.POLYGON_RPC_URL || 'https://1rpc.io/matic';
            this.provider = new ethers.JsonRpcProvider(rpcUrl);
            this.contractCurrent = new ethers.Contract(this.CTF_CURRENT, this.abi, this.provider);
            this.contractLegacy = new ethers.Contract(this.CTF_LEGACY, this.abi, this.provider);
            this.connect();
        }, 5000);
    }

    private async pollEvents() {
        try {
            const currentBlock = await this.provider.getBlockNumber();
            if (currentBlock <= this.lastPolledBlock) return;

            // Fetch events from both contracts for the new blocks
            const eventsCurrent = await this.contractCurrent.queryFilter("OrderFilled", this.lastPolledBlock + 1, currentBlock);
            const eventsLegacy = await this.contractLegacy.queryFilter("OrderFilled", this.lastPolledBlock + 1, currentBlock);
            const events = [...eventsCurrent, ...eventsLegacy];

            this.lastPolledBlock = currentBlock;

            for (const event of events) {
                await this.processEvent(event);
            }

        } catch (error: any) {
            console.error('[OnChainListener] Polling Error:', error.message);
        }
    }

    private async processEvent(event: any) {
        try {
            const { maker, taker, makerAssetId, takerAssetId, makerAmountFilled, takerAmountFilled } = event.args;

            const mAssetId = makerAssetId.toString();
            const tAssetId = takerAssetId.toString();

            // Format amounts using 6 decimals (USDC standard on Polygon)
            const mAmt = parseFloat(ethers.formatUnits(makerAmountFilled, 6));
            const tAmt = parseFloat(ethers.formatUnits(takerAmountFilled, 6));

            let wallet = '';
            let assetId = '';
            let amount = 0;
            let side = '';

            // Polymarket matching logic:
            if (mAssetId === "0" && mAmt >= this.MIN_BET_SIZE) {
                wallet = maker;
                assetId = tAssetId;
                amount = mAmt;
                side = 'BUY'; // Maker sent USDC to get Asset
            }
            else if (tAssetId === "0" && tAmt >= this.MIN_BET_SIZE) {
                wallet = taker;
                assetId = mAssetId;
                amount = tAmt;
                side = 'BUY'; // Taker sent USDC to get Asset
            }

            // Only process valid large BUYs
            if (wallet && assetId && side === 'BUY') {
                if (this.scanner.isTokenMonitored(assetId)) {

                    const outcomeLabel = this.scanner.getOutcome(assetId) || 'Unknown Outcome';
                    const marketQuestion = this.scanner.getQuestion(assetId) || 'Unknown Market';
                    const slug = this.scanner.getSlug(this.scanner.getConditionId(assetId) || '') || '';

                    // Capture the human signer (gas payer/relayer)
                    const signer = await this.evaluator.getSignerFromHash(event.transactionHash);

                    console.log(`\n🚨 LIVE ON-CHAIN WHALE TRADE`);
                    console.log(`Wallet (Proxy): ${wallet}`);
                    console.log(`Signer (Human): ${signer || 'Unknown'}`);
                    console.log(`Market: ${marketQuestion}`);
                    console.log(`Action: Bought $${amount.toFixed(2)} of ${outcomeLabel}`);
                    console.log(`TxHash: ${event.transactionHash}\n`);

                    await this.evaluator.evaluate({
                        wallet,
                        signer: signer || wallet,
                        assetId,
                        amount,
                        side,
                        outcomeLabel,
                        marketQuestion,
                        slug,
                        transactionHash: event.transactionHash
                    });
                }
            }
        } catch (e: any) {
            // Ignore malformed events silently
        }
    }
}
