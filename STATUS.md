# Project Status
Last Updated: 2026-03-06 12:15

## Current State
### 1. Hybrid On-Chain Whale Listener (Deployed)
The bot is a **100% deterministic Hybrid On-Chain Listener** with Deep EOA Resolution.
- **On-Chain Accuracy**: Directly listens to `OrderFilled` events from the Polymarket CTF Exchange smart contracts on Polygon.
- **Deep Proxy Resolution**: Resolves the exact EOA (Externally Owned Account) controlling the Polymarket proxy via binary-searching historic creation blocks and direct contract queries. Identifies the human, not just the Gelato relayer.
- **Raw Wallet Freshness**: Evaluates the human signer's literal on-chain Nonce (transaction count) as the ultimate source-of-truth for freshness, catching ancient EOAs trying to pass as new relay users.
- **Outcome Mapping**: Bridges raw `assetId` values to Human-Readable Market Names and outcomes ("Yes", "No") using a boot-time Gamma API synchronization.
- **Hardened RPC**: Using `polygon.drpc.org` for production polling to minimize rate-limiting issues during deep historic blockchain sweeps.

## What Is In Progress
- Currently deployed and running via PM2 on the remote VPS.
- Actively monitoring 34k+ markets for >$5,000 whale trades by fresh wallets (`< 5` trades).

## Architecture
- [On-Chain Discovery]: Listening to CTF Exchange events for 100% volume coverage.
- [Deep Resolution]: Iterative EOA discovery (Storage call -> Cache -> Binary Search block logic).
- [Gamma Bridge]: Synchronizing 34,000+ token mappings for human-readable alerts.
- [Poll Interval]: Block-by-block polling to bypass public RPC websocket restrictions.

## What Has Been Tried and Abandoned
| Approach | Reason Abandoned | Date |
|----------|-----------------|------|
| WebSocket CLOB API | Probabilistic; missed trades during high indexing lag. | 2026-03-05 |
| `tx.from` matching | Returned the Gelato Relayer instead of the user. | 2026-03-06 |
| Solo Data API Freshness | EOA trades are hidden behind proxies in Polymarket's API. | 2026-03-06 |

## Active Constraints
- RPC Polling limit: Blocks per query capped to avoid provider timeouts.
- Node.js version: v24+ for modern ES features.

## Known Issues
- **Gamma Outages**: If Polymarket's Gamma API is down on boot, mapping fails.
- **Network Congestion**: Sudden spikes in extreme network volume could delay deep EOA resolution by 2-5 seconds.

## Environment Notes
- **RPC**: `https://polygon.drpc.org` (Polling & Historic)
- **Deployment**: `ubuntu` user deployed on Oracle VPS via PM2.
