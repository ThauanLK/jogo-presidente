const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' });
const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function gameDate(value: string): string {
  return dateFormatter.format(new Date(`${value}T00:00:00Z`));
}

export function money(cents: string): string {
  const amount = BigInt(cents);
  const absolute = amount < 0n ? -amount : amount;
  const fraction = (absolute % 100n).toString().padStart(2, '0');
  const whole = amount / 100n;
  const signedWhole = amount < 0n && whole === 0n ? -0 : whole;

  return currencyFormatter.formatToParts(signedWhole)
    .map((part) => part.type === 'fraction' ? fraction : part.value).join('');
}
