export function positionProfitPercent(position) {
  const cost = Number(position.quantity) * Number(position.average_price);
  return cost ? (Number(position.position_profit) / cost) * 100 : 0;
}
