export function priceDifference(instrument) {
  if (instrument.prev_price == null) return 0;
  return Number(instrument.current_price) - Number(instrument.prev_price);
}
