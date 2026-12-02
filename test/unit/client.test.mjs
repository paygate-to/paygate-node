import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, CallbackVerifier, InvalidArgumentError, PayGate, TransportError } from '../../dist/esm/index.js';
import { FakeFetch } from '../helpers.mjs';

test('apiDomain is required and shared PayGate hosts are refused', () => {
  assert.throws(() => new PayGate({ fetch: new FakeFetch().fetch }), /apiDomain is required/);
  for (const host of ['api.paygate.to', 'https://api.paygate.sbs/', 'checkout.paygate.to', 'api-foo.paygate.to']) {
    assert.throws(() => new PayGate({ apiDomain: host, fetch: new FakeFetch().fetch }), InvalidArgumentError, host);
  }
  assert.throws(() => new PayGate({ apiDomain: 'api.example8585859.com', checkoutDomain: 'checkout.paygate.sbs', fetch: new FakeFetch().fetch }), /checkoutDomain/);
});

test('own API domain; hosted URLs need a checkout domain', () => {
  const client = new PayGate({ apiDomain: 'api.example8585859.com', fetch: new FakeFetch().fetch });
  assert.equal(client.apiDomain, 'api.example8585859.com');
  assert.equal(client.checkoutDomain, '');
  assert.ok(client.callbacks instanceof CallbackVerifier);
  assert.throws(() => client.card.paymentUrl('addr', 10, 'buyer@example8585859.com', 'USD'), /checkoutDomain is required/);
});

test('dedicated domains are normalised', () => {
  const client = new PayGate({ apiDomain: 'https://API-MyShop-0123456789ABCDEF01234567.paygate.to/', checkoutDomain: 'pay.example8585859.com', fetch: new FakeFetch().fetch });
  assert.equal(client.apiDomain, 'api-myshop-0123456789abcdef01234567.paygate.to');
  assert.equal(client.checkoutDomain, 'pay.example8585859.com');
});

test('unknown option, bad host and bad numbers are rejected', () => {
  assert.throws(() => new PayGate({ api_domain: 'x' }), /api_domain/);
  assert.throws(() => new PayGate({ apiDomain: 'not a host' }), InvalidArgumentError);
  assert.throws(() => new PayGate({ apiDomain: 'evil.example@paygate.to' }), InvalidArgumentError);
  assert.throws(() => new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', retries: -1 }), InvalidArgumentError);
  assert.throws(() => new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', timeoutMs: 0 }), InvalidArgumentError);
});

test('requests use https, accept JSON, send the user agent and never follow redirects', async () => {
  const http = new FakeFetch().respond({ coin: 'Bitcoin', minimum: '0.0001', prices: { USD: '60000' } });
  await new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', fetch: http.fetch }).crypto.info('btc');
  assert.equal(http.last.url, 'https://api-test8585859-0123456789abcdef01234567.paygate.to/crypto/btc/info.php');
  assert.equal(http.last.method, 'GET');
  assert.equal(http.last.redirect, 'manual');
  assert.equal(http.last.headers.Accept, 'application/json');
  assert.match(http.last.headers['User-Agent'], /^paygate-node\//);
});

test('GET is retried once on network failure', async () => {
  const http = new FakeFetch().fail().respond({ coin: 'Bitcoin', minimum: '1', prices: {} });
  const info = await new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', fetch: http.fetch }).crypto.info('btc');
  assert.equal(info.coin, 'Bitcoin');
  assert.equal(http.requests.length, 2);
});

test('retries can be disabled', async () => {
  const http = new FakeFetch().fail('getaddrinfo ENOTFOUND');
  await assert.rejects(new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', fetch: http.fetch, retries: 0 }).crypto.info('btc'), (e) => e instanceof TransportError && /ENOTFOUND/.test(e.message));
});

test('POST is never retried', async () => {
  const http = new FakeFetch().fail();
  await assert.rejects(
    new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', fetch: http.fetch }).crypto.createHostedWallet({ btc: 'bc1qexample' }, 10, 'USD', 'https://shop.example/cb?order=1'),
    TransportError,
  );
  assert.equal(http.requests.length, 1);
});

test('timeouts abort the request', async () => {
  const http = new FakeFetch().hang();
  await assert.rejects(new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', fetch: http.fetch, timeoutMs: 50, retries: 0 }).crypto.info('btc'), /timed out after 50 ms/);
});

for (const [name, body, status] of [
  ['http 500', '{"status":"error","message":"down"}', 500],
  ['status error', '{"status":"error","message":"invalid wallet"}', 200],
  ['not json', '<html>Bad gateway</html>', 200],
  ['redirect', '', 302],
]) {
  test(`error response: ${name}`, async () => {
    const http = new FakeFetch().respond(body, status);
    await assert.rejects(new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', fetch: http.fetch }).crypto.info('btc'), (e) => {
      assert.ok(e instanceof ApiError);
      assert.equal(e.statusCode, status);
      assert.equal(e.responseBody, body);
      return true;
    });
  });
}

test('API error messages are surfaced, query strings are not', async () => {
  const http = new FakeFetch().respond({ status: 'error', message: 'Invalid payout wallet' });
  await assert.rejects(new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', fetch: http.fetch }).card.createWallet('0xabc', 'https://shop.example/cb?order=1&token=secret'), (e) => {
    assert.match(e.message, /Invalid payout wallet/);
    assert.doesNotMatch(e.message, /secret|0xabc/);
    assert.equal(e.url, 'https://api-test8585859-0123456789abcdef01234567.paygate.to/control/wallet.php');
    return true;
  });
});

test('network error messages never carry the query string', async () => {
  const leaky = async (url) => { throw new Error(`request to ${url} failed, reason: connect ECONNREFUSED`); };
  await assert.rejects(new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', fetch: leaky, retries: 0 }).card.createWallet('0xabc', 'https://shop.example/cb?order=1&token=SECRETTOKEN'), (e) => {
    assert.ok(e instanceof TransportError);
    assert.doesNotMatch(e.message, /SECRETTOKEN|0xabc|\?/);
    return true;
  });
});

test('timeoutMs must be a usable timer value', () => {
  assert.throws(() => new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', timeoutMs: Infinity }), InvalidArgumentError);
  assert.throws(() => new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', timeoutMs: 2 ** 31 }), InvalidArgumentError);
});

test('callback keys can be set on the client', async () => {
  const client = new PayGate({ apiDomain: 'api-test8585859-0123456789abcdef01234567.paygate.to', callbacks: { keys: {} } });
  assert.equal((await client.callbacks.verify('https://x.example/cb', 'a=1', 'c2ln', 'v1')).reason, 'unknown_key_id');
});

test('errors share a base class', async () => {
  const { PayGateError } = await import('../../dist/esm/index.js');
  assert.ok(new ApiError('x') instanceof PayGateError);
  assert.ok(new InvalidArgumentError('x') instanceof PayGateError);
  assert.equal(new ApiError('x').name, 'ApiError');
});
