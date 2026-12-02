// Prints every supported coin with its minimum, and the BTC price.
//
//   PAYGATE_API_DOMAIN=api-….paygate.to node examples/list-coins.mjs [EUR]

import { PayGate } from 'paygate-to';

const fiat = (process.argv[2] ?? 'USD').toUpperCase();
const paygate = new PayGate({ apiDomain: process.env.PAYGATE_API_DOMAIN });

for (const coin of Object.values(await paygate.crypto.coins())) {
  console.log(`${coin.id.padEnd(24)} ${coin.label.padEnd(28)} min ${coin.minimum}`);
}
console.log(`\n1 BTC = ${await paygate.crypto.price('btc', fiat)} ${fiat}`);
