
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('Request Integration validates fields, consent, and reCAPTCHA before sending emails', async () => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'transtech-integration-validation-')
  );

  process.env.NODE_ENV = 'test';
  process.env.SESSION_SECRET = 'temporary-integration-validation-secret';
  process.env.SESSION_STORE_PATH = directory;

  const transporterPath = require.resolve('../utils/mailTransporter');
  const captchaPath = require.resolve('../utils/verifyRecaptcha');
  const limiterPath = require.resolve('../utils/formRateLimiter');

  const originals = new Map();
  const sentEmails = [];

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
      return { messageId: 'mock-integration-message' };
    },
  });

  const captchaCalls = [];

  mockModule(captchaPath, async (token) => {
    captchaCalls.push(token);
    return token === 'valid-test-captcha';
  });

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
    const url = `http://127.0.0.1:${port}/products/requestIntegration`;

    const validData = new URLSearchParams({
      name: 'Automated Test User',
      company: 'Test Company',
      state: 'NY',
      country: 'United States',
      phone: '5551234567',
      email: 'test@example.com',
      reach: 'Internet Search',
      message: 'Integration validation test message',
      'g-recaptcha-response': 'valid-test-captcha',
    });

    const invalidCases = [
      { field: 'name', value: '' },
      { field: 'company', value: '   ' },
      { field: 'phone', value: '' },
      { field: 'email', value: 'not-an-email' },
      { field: 'reach', value: '' },
      { field: 'message', value: '   ' },
      { field: 'country', value: 'Invalid Country' },
    ];

    for (const { field, value } of invalidCases) {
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
        '/products/requestIntegration'
      );
      assert.equal(
        sentEmails.length,
        0,
        `Invalid ${field} must not generate an email`
      );
    }

    // International submissions require distributor-sharing consent.
    const internationalData = new URLSearchParams(validData);
    internationalData.set('country', 'Canada');

    const response = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
      },
      body: internationalData,
    });

    assert.equal(response.status, 302);
    assert.equal(
      response.headers.get('location'),
      '/products/requestIntegration'
    );
    assert.equal(
      sentEmails.length,
      0,
      'Missing international consent must not generate an email'
    );

    // Invalid fields and missing consent must be rejected before CAPTCHA verification.
    assert.equal(captchaCalls.length, 0);

    // Verify the validation error displayed after redirect.
    async function assertValidationError(response, description, expectedError) {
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
      assert.ok(
        (await page.text()).includes(expectedError),
        'Expected validation error for ' + description
      );
    }

    const fieldLengthError =
      'One or more fields exceed the allowed length or contain invalid data.';

    // Reject fields exceeding their maximum permitted lengths.
    const oversizedCases = [
      { field: 'name', value: 'A'.repeat(101) },
      { field: 'company', value: 'A'.repeat(151) },
      { field: 'state', value: 'A'.repeat(101) },
      { field: 'country', value: 'A'.repeat(101) },
      { field: 'phone', value: '1'.repeat(31) },
      { field: 'email', value: 'a'.repeat(243) + '@example.com' },
      { field: 'reach', value: 'A'.repeat(101) },
      { field: 'message', value: 'A'.repeat(5001) },
    ];

    for (const { field, value } of oversizedCases) {
      const data = new URLSearchParams(validData);
      data.set(field, value);

      const description = 'Oversized ' + field;

      const response = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
        },
        body: data,
      });

      assert.equal(response.status, 302, description);
      assert.equal(
        response.headers.get('location'),
        '/products/requestIntegration',
        description
      );
      assert.equal(sentEmails.length, 0, description);
      assert.equal(captchaCalls.length, 0, description);
      await assertValidationError(response, description, fieldLengthError);
    }

    // Reject duplicate protected fields.
    const protectedFields = oversizedCases.map(({ field }) => field);

    for (const field of protectedFields) {
      const data = new URLSearchParams(validData);
      data.append(field, data.get(field));

      const description = 'Duplicate ' + field;

      const response = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
        },
        body: data,
      });

      assert.equal(response.status, 302, description);
      assert.equal(
        response.headers.get('location'),
        '/products/requestIntegration',
        description
      );
      assert.equal(sentEmails.length, 0, description);
      assert.equal(captchaCalls.length, 0, description);
      await assertValidationError(response, description, fieldLengthError);
    }

    // Reject nested objects in protected fields.
    for (const field of protectedFields) {
      const data = new URLSearchParams(validData);
      const value = data.get(field);
      data.delete(field);
      data.set(field + '[value]', value);

      const description = 'Nested object ' + field;

      const response = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
        },
        body: data,
      });

      assert.equal(response.status, 302, description);
      assert.equal(
        response.headers.get('location'),
        '/products/requestIntegration',
        description
      );
      assert.equal(sentEmails.length, 0, description);
      assert.equal(captchaCalls.length, 0, description);
      await assertValidationError(response, description, fieldLengthError);
    }

    // Reject unexpected JSON data types in protected text fields.
    const invalidJsonValues = [
      123,
      0,
      true,
      false,
      ['test'],
      { value: 'test' },
    ];

    for (const field of protectedFields) {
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
          '/products/requestIntegration',
          description
        );
        assert.equal(sentEmails.length, 0, description);
        assert.equal(captchaCalls.length, 0, description);
        await assertValidationError(response, description, fieldLengthError);
      }
    }

    // Reject explicit JSON null values in required fields.
    const requiredNullFields = [
      'name',
      'company',
      'phone',
      'email',
      'reach',
      'message',
      'country',
    ];

    for (const field of requiredNullFields) {
      const data = Object.fromEntries(validData);
      data[field] = null;

      const description = 'JSON null ' + field;
      const expectedError =
        field === 'country'
          ? 'Please select a valid country.'
          : 'Please complete all required fields and provide a valid email address.';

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
        '/products/requestIntegration',
        description
      );
      assert.equal(sentEmails.length, 0, description);
      assert.equal(captchaCalls.length, 0, description);
      await assertValidationError(response, description, expectedError);
    }

    // Reject missing, empty, whitespace-only, and invalid CAPTCHA tokens.
    const invalidCaptchaTokens = [
      null,
      '',
      '   ',
      'invalid-test-captcha',
    ];

    for (const token of invalidCaptchaTokens) {
      const data = new URLSearchParams(validData);

      if (token === null) {
        data.delete('g-recaptcha-response');
      } else {
        data.set('g-recaptcha-response', token);
      }

      const captchaResponse = await fetch(url, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
        },
        body: data,
      });

      assert.equal(captchaResponse.status, 302);
      assert.equal(
        captchaResponse.headers.get('location'),
        '/products/requestIntegration'
      );
      assert.equal(sentEmails.length, 0);
    }

    assert.deepEqual(captchaCalls, ['invalid-test-captcha']);

    // A valid submission with a verified CAPTCHA must generate an email.
    const successResponse = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 Chrome/120.0.0.0',
      },
      body: new URLSearchParams(validData),
    });

    assert.equal(successResponse.status, 302);
    assert.equal(
      successResponse.headers.get('location'),
      '/products/requestIntegration'
    );
    assert.deepEqual(captchaCalls, [
      'invalid-test-captcha',
      'valid-test-captcha',
    ]);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].replyTo, 'test@example.com');
    assert.equal(
      sentEmails[0].subject,
      'Request TransTech Connect Integration Form'
    );
    assert.match(
      sentEmails[0].html,
      /Integration validation test message/
    );

    // Accept valid submissions at the permitted field-length boundaries.
    const boundaryData = new URLSearchParams(validData);
    boundaryData.set('name', 'A'.repeat(100));
    boundaryData.set('company', 'B'.repeat(150));
    boundaryData.set('state', 'C'.repeat(100));
    boundaryData.set('phone', '1'.repeat(30));
    boundaryData.set('message', 'M'.repeat(5000));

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
      '/products/requestIntegration'
    );

    assert.deepEqual(captchaCalls, [
      'invalid-test-captcha',
      'valid-test-captcha',
      'valid-test-captcha',
    ]);

    assert.equal(sentEmails.length, 2);
    assert.equal(sentEmails[1].replyTo, 'test@example.com');
    assert.equal(
      sentEmails[1].subject,
      'Request TransTech Connect Integration Form'
    );

    // Verify that maximum-length values are preserved in the email.
    for (const field of ['name', 'company', 'state', 'phone', 'message']) {
      assert.ok(
        sentEmails[1].html.includes(boundaryData.get(field)),
        'Boundary value must be preserved for ' + field
      );
    }

    assert.equal(sentEmails[1].text, boundaryData.get('message'));

    await boundaryResponse.text();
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
