---
# Project Status
Last Updated: 2026-03-05 17:28

## Current State
A fully functional Node.js application `polymarket-bot` exists. It connects to the Polymarket Gamma API to trace political markets and reads the live Polymarket websocket feed for trades above $50k. It uses the `ethers` library and a free Polygon RPC to ensure only fresh wallets (< 5 total transactions) are tracked and outputs notifications directly to a pre-configured Telegram bot.

## What Is In Progress
Initial core engine implementation is complete.
The next immediate action required is deployment / background daemon initialization on the Oracle VPS.

## Architecture
- [Architecture]: `ts-node` script running continuously.
- [MarketScanner]: Gamma API poller to maintain a cache of target conditionIds.
- [Evaluator Engine]: Intercepts websocket trades, filters, analyzes $ value, triggers on-chain RPC evaluation.
- [ChainAnalyzer]: Minimalist ethers provider `eth_getTransactionCount` to determine "freshness".
- [Telegram Notifier]: Generates formatted markdown alerts for easy reading and click-through tracking.

## What Has Been Tried and Abandoned
| Approach | Reason Abandoned | Date |
|----------|-----------------|------|

## Active Constraints
- Must identify wallets with strictly < 5 Polygon transactions.
- Must execute on the Telegram token associated with grvt-farmer account.

## Known Issues
- Relying on a free public node (`https://polygon-rpc.com/`) may occasionally timeout under heavy network conditions. If `eth_getTransactionCount` times out, the bot ignores the trade to avoid spamming the user. 
- The Polymarket Websocket might occasionally drop connections; a 5s auto-reconnect timer is established to heal this.

## Environment Notes
Run `npm install` and then `npm run dev` to start tracking locally. Ensure `.env` is populated with `POLYGON_RPC_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, and `MIN_BET_SIZE=50000`.
---
