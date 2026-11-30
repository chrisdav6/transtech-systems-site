
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('Repair Request rejects invalid submissions without sending emails', async () => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'transtech-repair-validation-')
  );

  process.env.NODE_ENV = 'test';
  process.env.SESSION_SECRET = 'temporary-repair-validation-secret';
  process.env.SESSION_STORE_PATH = directory;

  const transporterPath = require.resolve('../utils/mailTransporter');
  const captchaPath = require.resolve('../utils/verifyRecaptcha');
  const limiterPath = require.resolve('../utils/formRateLimiter');

  const originals = new Map();
  const sentEmails = [];
  let captchaCalls = 0;

  function mockModule(modulePath, replacement) {
    originals.set(modulePath, require.cache[modulePath]);
    require.cache[modulePath] = {
      id: modulePath,
      filename: modulePath,
      loaded: true,
      exports: replacement,
    };
  }

  mockModule(transporterPath, {
    sendMail: async (options) => {
      sentEmails.push(options);
      return { messageId: 'mock-repair-validation-message' };
    },
  });

  mockModule(captchaPath, async () => {
    captchaCalls++;
    return true;
  });

  // Disable throttling only for this test process.
  // The real rate limiter is tested separately.
  mockModule(limiterPath, (req, res, next) => next());

  let server;

  try {
    const app = require('../app');
    server = app.listen(0, '127.0.0.1');

    await new Promise((resolve, reject) => {
      if (server.listening) return resolve();
      server.once('listening', resolve);
      server.once('error', reject);
    });

    const port = server.address().port;
    const url = `http://127.0.0.1:${port}/products/repairRequest`;

    const validData = new URLSearchParams({
      name: 'Automated Test User',
      company: 'Test Company',
      address: '123 Test Street',
      city: 'Albany',
      state: 'New York',
      zip: '12207',
      country: 'United States',
      phone: '5551234567',
      email: 'test@example.com',
      repairProduct: 'PQI 380 Plus',
      repairSerial: 'TEST-12345',
      repairQty: '1',
      estimate: 'Over $1000',
      serviceMessage: 'Automated repair validation test',
      'g-recaptcha-response': 'mock-valid-token',
    });

    // Verify the field-length error displayed after redirect.
    async function assertFieldLengthError(response, field) {
      // Wait for the POST response to finish before following the redirect.
      await response.text();
      const cookie = response.headers.get('set-cookie');
      assert.ok(cookie, 'Expected session cookie for ' + field);

      const sessionCookie = cookie.split(';')[0];

      const page = await fetch(url, {
        redirect: 'manual',
        headers: {
          Cookie: sessionCookie,
          'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
        },
      });

      assert.equal(page.status, 200);
      const html = await page.text();
      assert.ok(
        html.includes(
          'One or more fields exceed the allowed length or contain invalid data.'
        ),
        'Expected field-length validation error for ' + field
      );
    }

    const invalidCases = [
      { field: 'name', value: '' },
      { field: 'company', value: '   ' },
      { field: 'address', value: '' },
      { field: 'city', value: '   ' },
      { field: 'phone', value: '' },
      { field: 'email', value: 'not-an-email' },
      { field: 'repairSerial', value: '' },
      { field: 'serviceMessage', value: '   ' },
      { field: 'repairQty', value: '0' },
      { field: 'repairQty', value: '-1' },
      { field: 'repairQty', value: '1.5' },
      { field: 'repairQty', value: 'abc' },
      { field: 'repairProduct', value: 'Unknown Product' },
      { field: 'repairProduct', value: '' },
      { field: 'estimate', value: 'Yes' },
      { field: 'estimate', value: '' },

      // Reject fields exceeding their maximum permitted lengths.
      { field: 'name', value: 'A'.repeat(101) },
      { field: 'company', value: 'A'.repeat(151) },
      { field: 'address', value: 'A'.repeat(251) },
      { field: 'city', value: 'A'.repeat(101) },
      { field: 'state', value: 'A'.repeat(101) },
      { field: 'zip', value: '1'.repeat(21) },
      { field: 'country', value: 'A'.repeat(101) },
      { field: 'phone', value: '1'.repeat(31) },
      { field: 'email', value: 'a'.repeat(243) + '@example.com' },
      { field: 'repairSerial', value: 'A'.repeat(501) },
      { field: 'repairQty', value: '1'.repeat(6) },
      { field: 'serviceMessage', value: 'A'.repeat(5001) },
    ];

    // Reject duplicate text fields submitted as arrays.
    const duplicateFields = [
      'name',
      'company',
      'address',
      'city',
      'state',
      'zip',
      'country',
      'phone',
      'email',
      'repairSerial',
      'repairQty',
      'serviceMessage',
    ];

    for (const field of duplicateFields) {
      const data = new URLSearchParams(validData);
      data.append(field, data.get(field));

      const response = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
        },
        body: data,
      });

      assert.equal(response.status, 302, 'Duplicate ' + field);
      assert.equal(
        response.headers.get('location'),
        '/products/repairRequest'
      );
      assert.equal(sentEmails.length, 0);
      assert.equal(captchaCalls, 0);
      await assertFieldLengthError(response, field);
    }

    // Reject nested objects submitted in text fields.
    for (const field of duplicateFields) {
      const data = new URLSearchParams(validData);
      const value = data.get(field);

      data.delete(field);
      data.set(field + '[value]', value);

      const response = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
        },
        body: data,
      });

      assert.equal(response.status, 302, 'Nested object ' + field);
      assert.equal(
        response.headers.get('location'),
        '/products/repairRequest'
      );
      assert.equal(sentEmails.length, 0, 'Nested object ' + field);
      assert.equal(captchaCalls, 0, 'Nested object ' + field);
      await assertFieldLengthError(response, field);
    }

    for (const [index, { field, value }] of invalidCases.entries()) {
      const data = new URLSearchParams(validData);
      data.set(field, value);

      const response = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
        },
        body: data,
      });

      assert.equal(response.status, 302, `Invalid ${field}`);
      assert.equal(
        response.headers.get('location'),
        '/products/repairRequest'
      );
      assert.equal(
        sentEmails.length,
        0,
        `Invalid ${field} (${value}) must not generate emails`
      );

      assert.equal(
        captchaCalls,
        0,
        `Invalid ${field} must not trigger reCAPTCHA verification`
      );

      // The oversized field cases follow the 16 original cases.
      if (index >= 16) {
        await assertFieldLengthError(response, field);
      }
    }

    // Reject unexpected data types submitted directly as JSON.
    const invalidJsonValues = [
      123,
      0,
      true,
      false,
      ['test'],
      { value: 'test' },
    ];

    for (const field of duplicateFields) {
      for (const value of invalidJsonValues) {
        const data = Object.fromEntries(validData);
        data[field] = value;

        const description = 'JSON ' + field + ': ' + JSON.stringify(value);

        const response = await fetch(url, {
          method: 'POST',
          redirect: 'manual',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
          },
          body: JSON.stringify(data),
        });

        assert.equal(response.status, 302, description);
        assert.equal(
          response.headers.get('location'),
          '/products/repairRequest',
          description
        );
        assert.equal(sentEmails.length, 0, description);
        assert.equal(captchaCalls, 0, description);
        await assertFieldLengthError(response, description);
      }
    }

    // Reject explicit JSON null values in required fields.
    const requiredNullFields = [
      'name',
      'company',
      'address',
      'city',
      'phone',
      'email',
      'repairSerial',
      'serviceMessage',
      'repairQty',
    ];

    for (const field of requiredNullFields) {
      const data = Object.fromEntries(validData);
      data[field] = null;

      const description = 'JSON null: ' + field;

      const response = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
        },
        body: JSON.stringify(data),
      });

      assert.equal(response.status, 302, description);
      assert.equal(
        response.headers.get('location'),
        '/products/repairRequest',
        description
      );
      assert.equal(sentEmails.length, 0, description);
      assert.equal(captchaCalls, 0, description);

      // Wait for session persistence before following the redirect.
      await response.text();
      const cookie = response.headers.get('set-cookie');
      assert.ok(cookie, description);

      const page = await fetch(url, {
        redirect: 'manual',
        headers: {
          Cookie: cookie.split(';')[0],
          'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
        },
      });

      assert.equal(page.status, 200, description);

      const expectedError = field === 'repairQty'
        ? 'Please enter a valid quantity of units for service.'
        : 'Please complete all required fields and provide a valid email address.';

      assert.ok(
        (await page.text()).includes(expectedError),
        'Expected validation error for ' + description
      );
    }

    // Accept valid text fields at their maximum permitted lengths.
    const boundaryData = new URLSearchParams(validData);

    boundaryData.set('name', 'A'.repeat(100));
    boundaryData.set('company', 'A'.repeat(150));
    boundaryData.set('address', 'A'.repeat(250));
    boundaryData.set('city', 'A'.repeat(100));
    boundaryData.set('state', 'A'.repeat(100));
    boundaryData.set('zip', '1'.repeat(20));
    boundaryData.set('phone', '1'.repeat(30));
    boundaryData.set('repairSerial', 'A'.repeat(500));
    boundaryData.set('repairQty', '99999');
    boundaryData.set('serviceMessage', 'A'.repeat(5000));

    const boundaryResponse = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
      },
      body: boundaryData,
    });

    assert.equal(boundaryResponse.status, 302);
    assert.equal(
      boundaryResponse.headers.get('location'),
      '/products/repairRequest'
    );
    assert.equal(captchaCalls, 1);
    assert.equal(sentEmails.length, 2);
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }

    for (const [modulePath, original] of originals) {
      if (original) {
        require.cache[modulePath] = original;
      } else {
        delete require.cache[modulePath];
      }
    }

    fs.rmSync(directory, { recursive: true, force: true });
  }
});
