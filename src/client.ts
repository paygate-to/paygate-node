import { CallbackVerifier, type KeyResolver } from './callback.js';
import { CardApi } from './card.js';
import { CryptoApi } from './crypto.js';
import { InvalidArgumentError } from './errors.js';
import { Requester, type FetchLike } from './http.js';
import { apiDomain, checkoutDomain } from './support.js';

export const VERSION = '2.0.0';

export interface PayGateOptions {
  /**
   * Required. Host for API calls: your free dedicated endpoint (api-….paygate.to) or your own API domain.
   * The shared api.paygate.to no longer accepts requests.
   */
  apiDomain: string;
  /** Your own domain for the hosted payment pages (required to build hosted payment URLs). PayGate addresses are not accepted. */
  checkoutDomain?: string;
  /** Milliseconds before a request is abandoned (default 30000). */
  timeoutMs?: number;
  /** Extra attempts for GET requests that fail at the network level (default 1). POST is never retried. */
  retries?: number;
  /** Your own fetch implementation (default: the global fetch of Node 18+). */
  fetch?: FetchLike;
  /** Overrides the User-Agent header. */
  userAgent?: string;
  /** Keys and key resolver for `paygate.callbacks` (default: the bundled "v1" key). */
  callbacks?: { keys?: Record<string, string>; keyResolver?: KeyResolver };
}

const KNOWN = ['apiDomain', 'checkoutDomain', 'timeoutMs', 'retries', 'fetch', 'userAgent', 'callbacks'];

/**
 * Entry point of the PayGate.to Node.js SDK.
 *
 *   import { PayGate } from 'paygate-to';
 *   const paygate = new PayGate({
 *     apiDomain: 'api-myshop-1a2b3c4d5e6f7a8b9c0d1e2f.paygate.to', // required: your dedicated endpoint or own API domain
 *     checkoutDomain: 'checkout.myshop.com',                        // your own domain, for hosted payment pages
 *   });
 *
 *   paygate.card        // card payments, payouts in USDC
 *   paygate.crypto      // crypto payments with a QR code on your site, or the hosted multi-coin page
 *   paygate.callbacks   // verify PayGate.to's signature on payment confirmations
 */
export class PayGate {
  readonly card: CardApi;
  readonly crypto: CryptoApi;
  readonly callbacks: CallbackVerifier;
  readonly apiDomain: string;
  readonly checkoutDomain: string;

  constructor(options: PayGateOptions = {} as PayGateOptions) {
    const unknown = Object.keys(options).filter((key) => !KNOWN.includes(key));
    if (unknown.length > 0) {
      throw new InvalidArgumentError(`Unknown option(s): ${unknown.join(', ')}. Known options: ${KNOWN.join(', ')}.`);
    }
    this.apiDomain = apiDomain(options.apiDomain);
    this.checkoutDomain = options.checkoutDomain ? checkoutDomain(options.checkoutDomain) : '';

    const fetchImpl = options.fetch ?? (globalThis.fetch as unknown as FetchLike | undefined);
    if (typeof fetchImpl !== 'function') {
      throw new InvalidArgumentError('No fetch implementation: use Node.js 18 or newer, or pass options.fetch.');
    }
    const timeoutMs = options.timeoutMs ?? 30000;
    const retries = options.retries ?? 1;
    if (!(timeoutMs > 0) || timeoutMs > 2147483647) {
      throw new InvalidArgumentError('timeoutMs must be between 1 and 2147483647.');
    }
    if (!Number.isInteger(retries) || retries < 0) {
      throw new InvalidArgumentError('retries must be a whole number, 0 or more.');
    }

    const requester = new Requester({
      apiHost: this.apiDomain,
      userAgent: options.userAgent || `paygate-node/${VERSION}`,
      retries,
      timeoutMs,
      fetch: fetchImpl,
    });
    this.card = new CardApi(requester, this.checkoutDomain);
    this.crypto = new CryptoApi(requester, this.checkoutDomain);
    this.callbacks = new CallbackVerifier(options.callbacks ?? {});
  }
}
