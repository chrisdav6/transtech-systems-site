const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

test("Sales and Repair Requests generate expected emails after successful reCAPTCHA", async () => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), "transtech-sales-success-"),
  );

  process.env.NODE_ENV = "test";
  process.env.SESSION_SECRET = "temporary-sales-test-secret";
  process.env.SESSION_STORE_PATH = directory;

  const transporterPath = require.resolve("../utils/mailTransporter");
  const captchaPath = require.resolve("../utils/verifyRecaptcha");
  const limiterPath = require.resolve("../utils/formRateLimiter");

  const sentEmails = [];

  const originalTransporter = require.cache[transporterPath];
  const originalCaptcha = require.cache[captchaPath];
  const originalLimiter = require.cache[limiterPath];

  require.cache[transporterPath] = {
    id: transporterPath,
    filename: transporterPath,
    loaded: true,
    exports: {
      sendMail: async (options) => {
        sentEmails.push(options);
        return { messageId: "mock-sales-message" };
      },
    },
  };

  require.cache[captchaPath] = {
    id: captchaPath,
    filename: captchaPath,
    loaded: true,
    exports: async () => true,
  };

  // Rate limiting is verified separately in dedicated tests.
  require.cache[limiterPath] = {
    id: limiterPath,
    filename: limiterPath,
    loaded: true,
    exports: (req, res, next) => next(),
  };

  let server;

  try {
    const app = require("../app");
    server = app.listen(0, "127.0.0.1");

    await new Promise((resolve) => {
      if (server.listening) resolve();
      else server.once("listening", resolve);
    });

    const port = server.address().port;

    const formData = new URLSearchParams({
      name: "Automated Test User",
      company: "Test & Company",
      state: "New York",
      country: "United States",
      phone: "5551234567",
      email: "test@example.com",
      reach: "Internet",
      reachInfo: "Search & <b>Referral</b>",

      message: "Automated Sales Request & HTML escaping test",
      "g-recaptcha-response": "mock-valid-token",
    });

    const response = await fetch(
      `http://127.0.0.1:${port}/products/salesRequest`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
        },
        body: formData,
      },
    );

    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/products/salesRequest");

    // Verify GA4 lead tracking after a successful Sales Request.
    const salesSessionCookie = response.headers.get("set-cookie").split(";")[0];

    const salesPageUrl = `http://127.0.0.1:${port}/products/salesRequest`;

    const salesPageHeaders = {
      Cookie: salesSessionCookie,
      "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
    };

    const leadEventPattern =
      /gtag\s*\(\s*['"]event['"]\s*,\s*['"]generate_lead['"]/;

    const successPage = await fetch(salesPageUrl, {
      headers: salesPageHeaders,
    });

    assert.equal(successPage.status, 200);

    const successHtml = await successPage.text();

    assert.match(successHtml, /Sales request has been sent\. Thank You!/);

    assert.match(
      successHtml,
      leadEventPattern,
      "Successful Sales Request should render GA4 lead tracking",
    );

    // Refreshing the page must not generate another lead.
    const refreshedPage = await fetch(salesPageUrl, {
      headers: salesPageHeaders,
    });

    assert.equal(refreshedPage.status, 200);

    const refreshedHtml = await refreshedPage.text();

    assert.doesNotMatch(
      refreshedHtml,
      leadEventPattern,
      "Refreshing the page should not generate another lead",
    );

    // An ordinary page visit must not generate a lead.
    const ordinaryPage = await fetch(salesPageUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
      },
    });

    assert.equal(ordinaryPage.status, 200);

    assert.doesNotMatch(
      await ordinaryPage.text(),
      leadEventPattern,
      "Ordinary page visits should not generate leads",
    );

    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].subject, "TransTech Systems Sales Request Form");
    // Verify customer-submitted values are safely escaped in HTML emails.
    assert.match(sentEmails[0].html, /Test &amp; Company/);
    assert.match(sentEmails[0].html, /Search &amp; Referral/);
    assert.doesNotMatch(sentEmails[0].html, /<b>Referral<\/b>/);
    assert.match(
      sentEmails[0].html,
      /Automated Sales Request &amp; HTML escaping test/,
    );

    // Verify multiple product selections are preserved in the email.
    const multiProductData = new URLSearchParams(formData);
    multiProductData.delete("moreInfo");
    multiProductData.append("moreInfo", "PQI 380 Plus");
    multiProductData.append("moreInfo", "PQI 380go");
    multiProductData.append("moreInfo", "SDG 200+");

    const multiProductResponse = await fetch(
      `http://127.0.0.1:${port}/products/salesRequest`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
        },
        body: multiProductData,
      },
    );

    assert.equal(multiProductResponse.status, 302);
    assert.equal(sentEmails.length, 2);
    assert.match(sentEmails[1].html, /PQI 380 Plus/);
    assert.match(sentEmails[1].html, /PQI 380go/);
    assert.match(sentEmails[1].html, /SDG 200\+/);

    // Reject Sales Requests with missing required fields or invalid email.
    const invalidSalesCases = [
      { field: "name", value: "" },
      { field: "email", value: "not-an-email" },
      { field: "g-recaptcha-response", value: "" },
    ];

    for (const { field, value } of invalidSalesCases) {
      const invalidData = new URLSearchParams(formData);
      invalidData.set(field, value);

      const invalidResponse = await fetch(
        `http://127.0.0.1:${port}/products/salesRequest`,
        {
          method: "POST",
          redirect: "manual",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
          },
          body: invalidData,
        },
      );

      assert.equal(invalidResponse.status, 302);
      assert.equal(
        invalidResponse.headers.get("location"),
        "/products/salesRequest",
      );

      // Invalid submissions must never generate a GA4 lead.
      const invalidCookie = invalidResponse.headers
        .get("set-cookie")
        .split(";")[0];

      await invalidResponse.arrayBuffer();

      const invalidPage = await fetch(salesPageUrl, {
        headers: {
          ...salesPageHeaders,
          Cookie: invalidCookie,
        },
      });

      assert.equal(invalidPage.status, 200);

      const invalidHtml = await invalidPage.text();

      assert.match(
        invalidHtml,
        /class="alert alert-danger/,
        "Rejected Sales Request should display an error"
      );

      assert.doesNotMatch(
        invalidHtml,
        leadEventPattern,
        "Rejected Sales Request must not generate a lead"
      );

      // Verify missing reCAPTCHA errors appear immediately and clear.
      if (field === "g-recaptcha-response") {
        assert.match(
          invalidHtml,
          /Please select google captcha/,
          "Missing reCAPTCHA should display its specific error immediately",
        );

        const refreshedInvalidPage = await fetch(salesPageUrl, {
          headers: {
            ...salesPageHeaders,
            Cookie: invalidCookie,
          },
        });

        assert.equal(refreshedInvalidPage.status, 200);

        const refreshedInvalidHtml = await refreshedInvalidPage.text();

        assert.doesNotMatch(
          refreshedInvalidHtml,
          /Please select google captcha/,
          "reCAPTCHA error must clear after being displayed",
        );

        assert.doesNotMatch(
          refreshedInvalidHtml,
          leadEventPattern,
          "Refreshing a rejected submission must not generate a lead",
        );
      }

      // Invalid submissions must never generate an email.
      assert.equal(
        sentEmails.length,
        2,
        `Invalid ${field} submission should not send an email`,
      );
    }

    // International Sales Request without privacy consent must be rejected.
    const internationalSalesData = new URLSearchParams(formData);
    internationalSalesData.set("country", "Canada");
    internationalSalesData.set("state", "Not Available");
    internationalSalesData.delete("confirmPrivacy");

    const internationalSalesResponse = await fetch(
      `http://127.0.0.1:${port}/products/salesRequest`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
        },
        body: internationalSalesData,
      },
    );

    assert.equal(internationalSalesResponse.status, 302);
    assert.equal(
      internationalSalesResponse.headers.get("location"),
      "/products/salesRequest",
    );

    // Rejected submission must not generate another email.
    assert.equal(sentEmails.length, 2);

    // International Sales Request with privacy consent must succeed.
    const consentedSalesData = new URLSearchParams(formData);
    consentedSalesData.set("country", "Canada");
    consentedSalesData.set("state", "Not Available");
    consentedSalesData.set("confirmPrivacy", "yes");

    const consentedSalesResponse = await fetch(
      `http://127.0.0.1:${port}/products/salesRequest`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
        },
        body: consentedSalesData,
      },
    );

    assert.equal(consentedSalesResponse.status, 302);
    assert.equal(
      consentedSalesResponse.headers.get("location"),
      "/products/salesRequest",
    );

    // Accepted international Sales Request generates one additional email.
    assert.equal(sentEmails.length, 3);
    assert.equal(sentEmails[2].subject, "TransTech Systems Sales Request Form");

    // Simulate a separate customer IP for Repair Request submissions.
    const repairCustomerIp = "198.51.100.20";

    // Verify the Repair Request form using the same mocked services.
    const repairData = new URLSearchParams({
      name: "Repair & <b>Test</b> User",
      company: "Test Company",
      address: "123 Test Street",
      city: "Albany",
      state: "New York",
      zip: "12207",
      country: "United States",
      residential: "No",
      phone: "5551234567",
      email: "test@example.com",
      repairProduct: "PQI 380 Plus",
      repairSerial: "TEST-12345",
      repairQty: "1",
      estimate: "Over $1000",
      serviceMessage: "Automated Repair Request test",
      "g-recaptcha-response": "mock-valid-token",
    });

    const repairResponse = await fetch(
      `http://127.0.0.1:${port}/products/repairRequest`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
          "X-Forwarded-For": repairCustomerIp,
        },
        body: repairData,
      },
    );

    assert.equal(repairResponse.status, 302);
    assert.equal(
      repairResponse.headers.get("location"),
      "/products/repairRequest",
    );

    // Verify GA4 conversion tracking after a successful Repair Request.
    const serviceEventPattern =
      /gtag\s*\(\s*['"]event['"]\s*,\s*['"]service_request_submit['"]/;

    const repairPageUrl =
      "http://127.0.0.1:" + port + "/products/repairRequest";

    const repairPageHeaders = {
      Cookie: repairResponse.headers.get("set-cookie").split(";")[0],
      "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
      "X-Forwarded-For": repairCustomerIp,
    };

    const repairSuccessPage = await fetch(repairPageUrl, {
      headers: repairPageHeaders,
    });

    assert.equal(repairSuccessPage.status, 200);

    const repairSuccessHtml = await repairSuccessPage.text();

    assert.match(
      repairSuccessHtml,
      /Repair request has been sent\. Thank You!/,
    );

    assert.match(
      repairSuccessHtml,
      serviceEventPattern,
      "Successful Repair Request should render service conversion tracking",
    );

    assert.doesNotMatch(
      repairSuccessHtml,
      leadEventPattern,
      "Repair Requests must not generate sales leads",
    );

    // Refreshing must not generate another service conversion.
    const repairRefreshedPage = await fetch(repairPageUrl, {
      headers: repairPageHeaders,
    });

    assert.equal(repairRefreshedPage.status, 200);

    assert.doesNotMatch(
      await repairRefreshedPage.text(),
      serviceEventPattern,
      "Refreshing must not generate another service conversion",
    );

    // Ordinary page visits must not generate service conversions.
    const repairOrdinaryPage = await fetch(repairPageUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
      },
    });

    assert.equal(repairOrdinaryPage.status, 200);

    assert.doesNotMatch(
      await repairOrdinaryPage.text(),
      serviceEventPattern,
      "Ordinary page visits must not generate service conversions",
    );

    // Three Sales emails + two Repair emails.
    assert.equal(sentEmails.length, 5);

    // Internal Repair Request notification.
    assert.equal(
      sentEmails[3].subject,
      "TransTech Systems Repair Request Form",
    );
    assert.match(sentEmails[3].html, /Automated Repair Request test/);
    assert.match(sentEmails[3].html, /TEST-12345/);

    // Customer confirmation.
    assert.equal(
      sentEmails[4].subject,
      "TransTech Systems Calibration/Repair Request Received",
    );
    assert.equal(sentEmails[4].to, "test@example.com");
    assert.match(sentEmails[4].html, /TEST-12345/);

    // Verify HTML-sensitive customer information is safely escaped.
    assert.match(sentEmails[3].html, /Repair &amp; Test User/);
    assert.doesNotMatch(sentEmails[3].html, /<b>Test<\/b>/);

    assert.match(sentEmails[4].html, /Repair &amp; Test User/);
    assert.doesNotMatch(sentEmails[4].html, /<b>Test<\/b>/);

    // International Repair Request without privacy consent must be rejected.
    const internationalRepairData = new URLSearchParams(repairData);
    internationalRepairData.set("country", "Canada");
    internationalRepairData.set("state", "Not Available");
    internationalRepairData.delete("confirmPrivacy");

    const internationalResponse = await fetch(
      `http://127.0.0.1:${port}/products/repairRequest`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
          "X-Forwarded-For": repairCustomerIp,
        },
        body: internationalRepairData,
      },
    );

    assert.equal(internationalResponse.status, 302);
    assert.equal(
      internationalResponse.headers.get("location"),
      "/products/repairRequest",
    );

    // Rejected Repair Requests must not generate conversions.
    const rejectedRepairPage = await fetch(repairPageUrl, {
      headers: {
        ...repairPageHeaders,
        Cookie: internationalResponse.headers.get("set-cookie").split(";")[0],
      },
    });

    assert.equal(rejectedRepairPage.status, 200);

    const rejectedRepairHtml = await rejectedRepairPage.text();

    assert.match(
      rejectedRepairHtml,
      /Please acknowledge our privacy policy to continue/,
    );

    assert.doesNotMatch(
      rejectedRepairHtml,
      serviceEventPattern,
      "Rejected Repair Requests must not generate conversions",
    );

    // No additional emails should have been generated.
    assert.equal(sentEmails.length, 5);

    // International Repair Request with privacy consent must succeed.
    const consentedRepairData = new URLSearchParams(repairData);
    consentedRepairData.set("country", "Canada");
    consentedRepairData.set("state", "Not Available");
    consentedRepairData.set("confirmPrivacy", "yes");

    const consentedResponse = await fetch(
      `http://127.0.0.1:${port}/products/repairRequest`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
          "X-Forwarded-For": repairCustomerIp,
        },
        body: consentedRepairData,
      },
    );

    assert.equal(consentedResponse.status, 302);
    assert.equal(
      consentedResponse.headers.get("location"),
      "/products/repairRequest",
    );

    // Successful international Repair Requests must generate conversions.
    const consentedRepairPage = await fetch(repairPageUrl, {
      headers: {
        ...repairPageHeaders,
        Cookie: consentedResponse.headers.get("set-cookie").split(";")[0],
      },
    });

    assert.equal(consentedRepairPage.status, 200);

    const consentedRepairHtml = await consentedRepairPage.text();

    assert.match(
      consentedRepairHtml,
      /Repair request has been sent\. Thank You!/,
    );

    assert.match(consentedRepairHtml, serviceEventPattern);
    assert.doesNotMatch(consentedRepairHtml, leadEventPattern);

    // An accepted Repair Request generates two additional emails.
    assert.equal(sentEmails.length, 7);
    assert.equal(
      sentEmails[5].subject,
      "TransTech Systems Repair Request Form",
    );
    assert.equal(
      sentEmails[6].subject,
      "TransTech Systems Calibration/Repair Request Received",
    );

    // Product Registration HTML escaping regression test.
    const registrationData = new URLSearchParams({
      name: "Automated Test User",
      company: "Test & Company",
      state: "New York",
      country: "United States",
      phone: "5551234567",
      email: "test@example.com",
      registerProduct: "PQI 380 Plus",
      date: "2026-11-23",
      serial: "TEST-REG-123",
      "g-recaptcha-response": "test-captcha-token",
    });

    const registrationResponse = await fetch(
      `http://127.0.0.1:${port}/products/productRegistration`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
          "X-Forwarded-For": "198.51.100.30",
        },
        body: registrationData,
      },
    );

    assert.equal(registrationResponse.status, 302);
    assert.equal(
      registrationResponse.headers.get("location"),
      "/products/productRegistration",
    );

    // Product Registration should generate one notification email.
    assert.equal(sentEmails.length, 8);
    assert.equal(
      sentEmails[7].subject,
      "TransTech Systems Product Registration Form",
    );
    assert.equal(sentEmails[7].to, "cborski@transtechsys.com");

    // Verify customer values are safely represented in the HTML email.
    assert.match(sentEmails[7].html, /Test &amp; Company/);
    assert.match(sentEmails[7].html, /PQI 380 Plus/);
    assert.doesNotMatch(sentEmails[7].html, /<b>PQI 380 Plus<\/b>/);
    assert.match(sentEmails[7].html, /TEST-REG-123/);

    // International Product Registration without consent must be rejected.
    const internationalRegistrationData = new URLSearchParams(registrationData);
    internationalRegistrationData.set("country", "Canada");
    internationalRegistrationData.set("state", "Not Available");

    const internationalRegistrationResponse = await fetch(
      `http://127.0.0.1:${port}/products/productRegistration`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
          "X-Forwarded-For": "198.51.100.30",
        },
        body: internationalRegistrationData,
      },
    );

    assert.equal(internationalRegistrationResponse.status, 302);
    assert.equal(
      internationalRegistrationResponse.headers.get("location"),
      "/products/productRegistration",
    );

    // Rejected international registration must not generate an email.
    assert.equal(sentEmails.length, 8);

    // International Product Registration with consent must succeed.
    const consentedRegistrationData = new URLSearchParams(registrationData);
    consentedRegistrationData.set("country", "Canada");
    consentedRegistrationData.set("state", "Not Available");
    consentedRegistrationData.set("confirmPrivacy", "yes");

    const consentedRegistrationResponse = await fetch(
      `http://127.0.0.1:${port}/products/productRegistration`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
          "X-Forwarded-For": "198.51.100.30",
        },
        body: consentedRegistrationData,
      },
    );

    assert.equal(consentedRegistrationResponse.status, 302);
    assert.equal(
      consentedRegistrationResponse.headers.get("location"),
      "/products/productRegistration",
    );

    // Accepted international registration generates one additional email.
    assert.equal(sentEmails.length, 9);
    assert.equal(
      sentEmails[8].subject,
      "TransTech Systems Product Registration Form",
    );

    // Integration Request HTML escaping regression test.
    const integrationData = new URLSearchParams({
      name: "Automated Test User",
      company: "Test & Company",
      state: "New York",
      country: "United States",
      phone: "5551234567",
      email: "test@example.com",
      reach: "Internet",
      message: "Integration & <b>details</b>",
      "g-recaptcha-response": "test-captcha-token",
    });

    const integrationHeaders = {
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": "Mozilla/5.0 Chrome/120.0.0.0",
      "X-Forwarded-For": "198.51.100.40",
    };

    const integrationResponse = await fetch(
      `http://127.0.0.1:${port}/products/requestIntegration`,
      {
        method: "POST",
        redirect: "manual",
        headers: integrationHeaders,
        body: integrationData,
      },
    );

    assert.equal(integrationResponse.status, 302);
    assert.equal(
      integrationResponse.headers.get("location"),
      "/products/requestIntegration",
    );

    assert.equal(sentEmails.length, 10);
    assert.equal(
      sentEmails[9].subject,
      "Request TransTech Connect Integration Form",
    );
    assert.equal(sentEmails[9].to, "sales@transtechsys.com");

    assert.match(sentEmails[9].html, /Test &amp; Company/);
    assert.match(sentEmails[9].html, /Integration &amp; details/);
    assert.doesNotMatch(sentEmails[9].html, /<b>details<\/b>/);

    // International Integration Request without consent must be rejected.
    const internationalIntegrationData = new URLSearchParams(integrationData);
    internationalIntegrationData.set("country", "Canada");
    internationalIntegrationData.set("state", "Not Available");

    const internationalIntegrationResponse = await fetch(
      `http://127.0.0.1:${port}/products/requestIntegration`,
      {
        method: "POST",
        redirect: "manual",
        headers: integrationHeaders,
        body: internationalIntegrationData,
      },
    );

    assert.equal(internationalIntegrationResponse.status, 302);
    assert.equal(
      internationalIntegrationResponse.headers.get("location"),
      "/products/requestIntegration",
    );
    assert.equal(sentEmails.length, 10);

    // International Integration Request with consent must succeed.
    const consentedIntegrationData = new URLSearchParams(integrationData);
    consentedIntegrationData.set("country", "Canada");
    consentedIntegrationData.set("state", "Not Available");
    consentedIntegrationData.set("confirmPrivacy", "yes");

    const consentedIntegrationResponse = await fetch(
      `http://127.0.0.1:${port}/products/requestIntegration`,
      {
        method: "POST",
        redirect: "manual",
        headers: integrationHeaders,
        body: consentedIntegrationData,
      },
    );

    assert.equal(consentedIntegrationResponse.status, 302);
    assert.equal(
      consentedIntegrationResponse.headers.get("location"),
      "/products/requestIntegration",
    );
    assert.equal(sentEmails.length, 11);
    assert.equal(
      sentEmails[10].subject,
      "Request TransTech Connect Integration Form",
    );

    // Trade-Up HTML escaping regression test.
    const tradeUpData = new URLSearchParams({
      name: "Automated Test User",
      company: "Test & Company",
      state: "New York",
      country: "United States",
      phone: "5551234567",
      email: "test@example.com",
      tradeProduct: "<b>PQI 380</b>",
      tradeSerial: "TRADE-12345",
      tradeMessage: "Trade comments & <b>additional details</b>",
      "g-recaptcha-response": "test-captcha-token",
    });

    const tradeUpResponse = await fetch(
      `http://127.0.0.1:${port}/products/tradeUp`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          ...integrationHeaders,
          "X-Forwarded-For": "198.51.100.50",
        },
        body: tradeUpData,
      },
    );

    assert.equal(tradeUpResponse.status, 302);
    assert.equal(tradeUpResponse.headers.get("location"), "/products/tradeUp");

    // U.S. Trade-Up submission generates one notification email.
    assert.equal(sentEmails.length, 12);
    assert.equal(
      sentEmails[11].subject,
      "TransTech Systems Trade Up Request Form",
    );
    assert.equal(
      sentEmails[11].to,
      "tapkarian@transtechsys.com, cdavis@transtechsys.com",
    );

    // Verify customer values are safely escaped.
    assert.match(sentEmails[11].html, /Test &amp; Company/);
    assert.match(sentEmails[11].html, /PQI 380/);
    assert.doesNotMatch(sentEmails[11].html, /<b>PQI 380<\/b>/);
    assert.match(sentEmails[11].html, /TRADE-12345/);
    assert.match(
      sentEmails[11].html,
      /Trade comments &amp; additional details/,
    );
    assert.doesNotMatch(sentEmails[11].html, /<b>additional details<\/b>/);

    // International Trade-Up without consent must be rejected.
    const internationalTradeUpData = new URLSearchParams(tradeUpData);
    internationalTradeUpData.set("country", "Canada");
    internationalTradeUpData.set("state", "Not Available");

    const internationalTradeUpResponse = await fetch(
      `http://127.0.0.1:${port}/products/tradeUp`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          ...integrationHeaders,
          "X-Forwarded-For": "198.51.100.50",
        },
        body: internationalTradeUpData,
      },
    );

    assert.equal(internationalTradeUpResponse.status, 302);
    assert.equal(
      internationalTradeUpResponse.headers.get("location"),
      "/products/tradeUp",
    );
    assert.equal(sentEmails.length, 12);

    // International Trade-Up with consent must succeed.
    const consentedTradeUpData = new URLSearchParams(tradeUpData);
    consentedTradeUpData.set("country", "Canada");
    consentedTradeUpData.set("state", "Not Available");
    consentedTradeUpData.set("confirmPrivacy", "yes");

    const consentedTradeUpResponse = await fetch(
      `http://127.0.0.1:${port}/products/tradeUp`,
      {
        method: "POST",
        redirect: "manual",
        headers: {
          ...integrationHeaders,
          "X-Forwarded-For": "198.51.100.50",
        },
        body: consentedTradeUpData,
      },
    );

    assert.equal(consentedTradeUpResponse.status, 302);
    assert.equal(
      consentedTradeUpResponse.headers.get("location"),
      "/products/tradeUp",
    );
    assert.equal(sentEmails.length, 13);
    assert.equal(
      sentEmails[12].subject,
      "TransTech Systems Trade Up Request Form",
    );
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }

    if (originalTransporter) {
      require.cache[transporterPath] = originalTransporter;
    } else {
      delete require.cache[transporterPath];
    }

    if (originalCaptcha) {
      require.cache[captchaPath] = originalCaptcha;
    } else {
      delete require.cache[captchaPath];
    }

    if (originalLimiter) {
      require.cache[limiterPath] = originalLimiter;
    } else {
      delete require.cache[limiterPath];
    }

    fs.rmSync(directory, { recursive: true, force: true });
  }
});
