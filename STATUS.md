# Project Status
Last Updated: 2026-03-05 23:25

## Current State
### 1. Hybrid On-Chain Whale Listener (Deployed)
The bot has transitioned from a probabilistic API-based tracker to a **100% deterministic Hybrid On-Chain Listener**.
- **On-Chain Accuracy**: Directly listens to `OrderFilled` events from the Polymarket CTF Exchange smart contracts on Polygon.
- **Deterministic Wallets**: Resolves the exact `maker` and `taker` addresses natively from the blockchain, eliminating the previously observed 10-15% "Missing Wallet" rate.
- **Outcome Mapping**: Bridges raw `assetId` values to Human-Readable Market Names and outcomes ("Yes", "No") using a boot-time Gamma API synchronization.
- **Trade Frequency Analysis**:
  - Trades > $1,000 occur ~0.4 times per minute (highly bursty).
  - Trades > $10,000 occur less frequently (~1-2 per hour depending on market volatility).
- **Hardened RPC**: Using `1rpc.io/matic` and `polygon.drpc.org` for production polling to minimize rate-limiting issues.

## What Is In Progress
- Finalizing production deployment on the VPS with the on-chain architecture.
- Monitoring for the first $30,000+ whale alerts.

## Architecture
- [On-Chain Discovery]: Listening to CTF Exchange events for 100% wallet coverage.
- [Gamma Bridge]: Synchronizing 34,000+ token mappings for human-readable alerts.
- [Poll Interval]: Block-by-block polling to bypass public RPC websocket restrictions.

## What Has Been Tried and Abandoned
| Approach | Reason Abandoned | Date |
|----------|-----------------|------|
| WebSocket CLOB API | Probabilistic; missed trades during high indexing lag. | 2026-03-05 |
| Ankr/1RPC (Anonymized) | 401/403 errors during massive historical queries. | 2026-03-05 |

## Active Constraints
- RPC Polling limit: Blocks per query capped at 100 to avoid provider timeouts.
- Node.js version: v24+ for modern ES features.

## Known Issues
- **Gamma Outages**: If Polymarket's Gamma API is down on boot, mapping fails.
- **Legacy Markets**: Some very old markets use `assetIds` that are no longer indexed in the current Gamma API.

## Environment Notes
- **RPC**: `https://1rpc.io/matic` (Polling)
- **Deployment**: /Users/tylerf/antigravity-projects-layer/polymarket-bot
