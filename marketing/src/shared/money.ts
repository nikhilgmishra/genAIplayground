/** Money is integer minor units (US cents) everywhere; this is the only formatter. */
export const usd = (cents: number): string => {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return `${sign}$${Math.floor(abs / 100).toLocaleString("en-US")}.${String(abs % 100).padStart(2, "0")}`;
};

export const dollars = (amount: number): number => Math.round(amount * 100);
