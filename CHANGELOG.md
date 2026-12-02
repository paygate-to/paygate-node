# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [2.0.0] - 2026-12-02

### Changed (breaking)
- `apiDomain` is required: your free dedicated API endpoint (`api-….paygate.to`) or your own API
  domain. The shared `api.paygate.to` no longer accepts requests, so the client no longer falls back
  to it and refuses it (and any other PayGate address that is not a dedicated endpoint).
- `checkoutDomain` must be your own domain; PayGate addresses such as `checkout.paygate.to` are refused.
  Building a hosted payment URL (`card.paymentUrl()`, `crypto.hostedPaymentUrl()`) without one throws
  `InvalidArgumentError`.

### Changed
- Hosted payment URLs now include `domain=<your checkout domain>` unless you pass your own `domain`
  in the branding options. The hosted pages build their links and API calls on it, so they also work
  when your checkout domain is a reverse proxy on your own server instead of the white-label worker.

### Removed
- The `DEFAULT_API_DOMAIN` and `DEFAULT_CHECKOUT_DOMAIN` exports.

## [1.2.0] - 2026-11-14

### Added
- Native XRP on the XRP Ledger: `xrp` in `HOSTED_NETWORKS` for the hosted multi-coin page. The
  payout wallet can be `r…`, `r…?dt=TAG` with a destination tag, or an X-address.
- `xrpPayoutForm()` turns an X-address into the `r…?dt=TAG` form PayGate.to reports in
  `address_out`; `decodeXrpXAddress()` returns its classic address and tag.

### Changed
- `CallbackData.payoutFor()` also matches an XRP payout when you pass your wallet as an X-address.

## [1.1.0] - 2026-11-06

### Fixed
- `card.providers()` failed with "HTTP 301": the provider list is now requested at
  `control/provider-status/` (with the trailing slash), so no redirect is involved.

### Added
- `fees` on each `CardProvider`: the fee as PayGate.to returns it, e.g. `2% + Provider`.

## [1.0.0] - 2026-10-14

### Added
- Card payments: wallets (standard, affiliate, sub-affiliate, mass payout), hosted and
  provider-specific payment links with white-label branding, provider list, USD conversion,
  payment status.
- Crypto payments: coin list, coin info and prices, network fees, conversion, wallets with
  pending notices and confirmation count, affiliate and mass-payout wallets, QR codes, hosted
  multi-coin page, payment status, swaps.
- Callback verification against PayGate.to's RSA signature, with the published `v1` key bundled
  and a resolver for future keys. Works with Express and Node's `http` module.
- `CallbackData` for the payment parameters, including exact per-address payouts.
- `CallbackToken` to tie each callback to an order with an HMAC (compatible with the PHP SDK).
- ESM and CommonJS builds with TypeScript types. No dependencies.
- Examples: an Express shop with card, on-site crypto and hosted checkouts, and a callback handler.
