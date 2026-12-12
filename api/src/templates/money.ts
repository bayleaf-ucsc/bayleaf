/**
 * Dollar amounts on allowance meters (issue #194). Cents for ordinary
 * amounts, but a sub-cent amount is never shown as $0.00: a few cheap requests
 * cost hundredths of a cent, and "$0.00 of $5.00" after using the API reads as
 * a meter that is not working. Exactly zero stays "$0.00".
 *
 * Self-contained on purpose (no outside names, and no inner named functions,
 * which Wrangler's `keepNames` would wrap in `__name`): the dashboard's client
 * scripts embed it with `usd.toString()`, so the page updates a meter after a
 * reset redemption with the same formatting the server rendered. Amounts that
 * round to a cent anyway (from $0.00995) keep two decimals.
 */
export const usd = (n: number) =>
  n > 0 && n < 0.00995 ? (n < 0.0001 ? '<$0.0001' : '$' + n.toFixed(4)) : '$' + n.toFixed(2);
