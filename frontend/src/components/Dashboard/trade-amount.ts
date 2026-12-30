export type BuyMode = "amount" | "quantity";

const zero = BigInt(0);
const two = BigInt(2);
const powerOfTen = (places: number) => BigInt("1" + "0".repeat(places));
const coinScale = powerOfTen(12);
const cashScale = powerOfTen(8);
const quantityLimit = powerOfTen(30);

function ratio(value: string) {
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(value);
  if (!match) return;
  const fraction = match[2] ?? "";
  const places = fraction.length - Number(match[3] ?? 0);
  if (Math.abs(places) > 350) return;
  const digits = BigInt(match[1] + fraction);
  return places < 0
    ? { numerator: digits * powerOfTen(-places), denominator: BigInt(1) }
    : { numerator: digits, denominator: powerOfTen(places) };
}

function decimalString(value: bigint, places: number) {
  const digits = value.toString().padStart(places + 1, "0");
  const fraction = digits.slice(-places).replace(/0+$/, "");
  return digits.slice(0, -places) + (fraction ? "." + fraction : "");
}

export function quoteTrade(input: string, mode: BuyMode, price: number | undefined, cash?: string) {
  const value = input.trim().replace(/^\./, "0.");
  const format = mode === "amount" ? /^\d{1,18}(?:\.\d{1,2})?$/ : /^\d{1,18}(?:\.\d{1,12})?$/;
  const inputError = mode === "amount"
    ? "Enter a positive USD amount with up to 2 decimal places."
    : "Enter a positive quantity with up to 12 decimal places.";
  const entered = format.test(value) ? ratio(value) : undefined;
  if (!entered || entered.numerator === zero) return { error: inputError };

  const quote = price !== undefined && Number.isFinite(price) && price > 0 ? ratio(String(price)) : undefined;
  if (mode === "amount" && !quote) return { error: "A current price is required to convert your USD amount." };

  // Round down to the precision accepted by the trade API.
  const units = mode === "amount" && quote
    ? entered.numerator * quote.denominator * coinScale / (entered.denominator * quote.numerator)
    : entered.numerator * coinScale / entered.denominator;
  if (units === zero) return { error: "This USD amount is too small to buy the minimum coin quantity." };
  if (units >= quantityLimit) return { error: "The resulting quantity exceeds the order limit." };

  const quantity = decimalString(units, 12);
  if (!quote) return { quantity };
  const costNumerator = units * quote.numerator * cashScale;
  const costDenominator = coinScale * quote.denominator;
  // Match the server's half-up rounding to eight USD decimal places.
  const cost = (two * costNumerator + costDenominator) / (two * costDenominator);
  if (cost === zero) return { error: "This order is too small at the current price." };

  const balance = cash === undefined ? undefined : ratio(cash);
  const required = mode === "amount" ? entered.numerator * cashScale / entered.denominator : cost;
  const error = balance && required * balance.denominator > balance.numerator * cashScale
    ? (mode === "amount" ? "Your USD amount exceeds your available cash." : "The estimated cost exceeds your available cash.")
    : undefined;
  return { quantity, cost: decimalString(cost, 8), error };
}
