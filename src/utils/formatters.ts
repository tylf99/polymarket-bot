export function formatMarketUrl(conditionId: string, slug?: string): string {
  if (slug) {
    return `https://polymarket.com/event/${slug}`;
  }
  // Fallback to market ID if slug is unknown
  return `https://polymarket.com/market/${conditionId}`;
}

export function formatProfileUrl(address: string): string {
  return `https://polymarket.com/profile/${address}`;
}

export function formatPolygonscanUrl(address: string): string {
  return `https://polygonscan.com/address/${address}`;
}

export function formatPolygonscanTxUrl(txHash: string): string {
  return `https://polygonscan.com/tx/${txHash}`;
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  }).format(amount);
}
