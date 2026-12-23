const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");
const helmet = require("helmet");
const botFilter = require("./utils/botFilter");
const formRateLimiter = require("./utils/formRateLimiter");
const manualDownloadRateLimiter = require("./utils/manualDownloadRateLimiter");
const formHoneypot = require("./utils/formHoneypot");
const dotenv = require("dotenv").config();
const validator = require("validator");
const expressSanitizer = require("express-sanitizer");
const mailTransporter = require("./utils/mailTransporter");
const cookieParser = require("cookie-parser");
const session = require("express-session");
const FileStore = require("session-file-store")(session);
const flash = require("./utils/flashMessages");
const redirectWithSession = require("./utils/redirectWithSession");
const verifyRecaptcha = require("./utils/verifyRecaptcha");
const sanitizeFormField = require("./utils/sanitizeFormField");
const validateCountry = require("./utils/validateCountry");
const validateFieldLengths = require("./utils/validateFieldLengths");
const validateProductSelections = require("./utils/validateProductSelections");
const escapeHtml = require("./utils/escapeHtml");
const manualNames = require("./utils/manualNames");
const port = process.env.PORT || 3000;
const app = express();
app.set("trust proxy", "loopback");

// ==========================================
// GOOGLE MAPS API CONFIGURATION
// ==========================================

// Public browser API key, selected by deployment environment.
// Access is controlled through Google Cloud API and website restrictions.
app.locals.googleMapsApiKey = process.env.GOOGLE_MAPS_API_KEY || "";

// ==========================================
// STATIC ASSET VERSIONING
// ==========================================

// Generate stable versions based on file contents.
// Versions only change when the corresponding file changes.
const assetVersions = new Map();

app.locals.assetUrl = function (assetPath) {
  // Only process local CSS and JavaScript assets.
  if (
    typeof assetPath !== "string" ||
    !/^\/(css|js)\/[\w./-]+\.(css|js)$/.test(assetPath)
  ) {
    return assetPath;
  }

  if (!assetVersions.has(assetPath)) {
    const filePath = path.join(
      __dirname,
      "public",
      assetPath.replace(/^\/+/, ""),
    );

    try {
      const contents = fs.readFileSync(filePath);
      const version = crypto
        .createHash("sha256")
        .update(contents)
        .digest("hex")
        .slice(0, 8);

      assetVersions.set(assetPath, version);
    } catch (error) {
      console.error("Unable to version asset:", assetPath, error.message);
      return assetPath;
    }
  }

  return `${assetPath}?v=${assetVersions.get(assetPath)}`;
};

// ==========================================
// SEO: CANONICAL DOMAIN REDIRECT
// ==========================================

app.use((req, res, next) => {
  const hostname = req.hostname.toLowerCase();

  if (hostname === "www.transtechsys.com") {
    return res.redirect(301, "https://transtechsys.com" + req.originalUrl);
  }

  next();
});

//Use Helmet
app.use(helmet());

//Use Express Badbots
app.use(botFilter);

//Use EJS
app.set("view engine", "ejs");

//Use connect-flash
app.use(cookieParser());

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET environment variable is required.");
}

const isLocalWindowsDevelopment =
  process.platform === "win32" && process.env.NODE_ENV === "development";

const sessionStore = isLocalWindowsDevelopment
  ? new session.MemoryStore()
  : new FileStore({
      path: process.env.SESSION_STORE_PATH || "/var/lib/transtech-sessions",
      ttl: 86400,
      retries: 0,
      reapInterval: 3600,
    });

app.use(
  session({
    store: sessionStore,
    secret: process.env.SESSION_SECRET,
    saveUninitialized: false,
    resave: false,
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000,
    },
  }),
);
app.use(flash());

// Holiday closure configuration (Eastern Time).
const holidayClosure = {
  enabled: true,
  expiresAt: new Date("2027-01-04T00:00:00-05:00"),
};

// Product announcement configuration (Eastern Time).
const productAnnouncement = {
  enabled: true,
  expiresAt: new Date("2027-02-16T00:00:00-05:00"),
};

// Temporary announcement visibility for EJS templates.
app.use((req, res, next) => {
  const now = new Date();

  res.locals.showHolidayClosure =
    holidayClosure.enabled && now < holidayClosure.expiresAt;

  res.locals.showProductAnnouncement =
    productAnnouncement.enabled && now < productAnnouncement.expiresAt;

  next();
});

// SEO: canonical URL for EJS templates (fixed public hostname, no query parameters).
app.use((req, res, next) => {
  res.locals.canonicalUrl =
    "https://transtechsys.com" +
    (req.path === "/" ? "/" : req.path.replace(/\/$/, ""));
  next();
});

// SEO: generate the sitemap from approved indexable routes and case-study data.
// Register before express.static so the old public/sitemap.xml cannot override it.
app.get("/sitemap.xml", (req, res) => {
  const caseStudiesForSitemap = require("./data/case-studies");
  const pages = [
    "/",
    "/products",
    "/products/pqi380Plus",
    "/products/pqi380go",
    "/products/pqi380",
    "/products/sdg200",
    "/products/sdg200plus",
    "/products/nwjm",
    "/products/swm",
    "/products/pts3000",
    "/products/pqi301",
    "/products/legacyProducts",
    "/products/usedGauges",
    "/products/productManuals",
    "/products/training",
    "/products/contactCorporate",
    "/products/distributorsUnitedStates",
    "/products/distributorsInternational",
    "/products/salesRequest",
    "/products/corporateNews",
    "/products/tradeshows",
    "/products/community",
    "/products/newsletter",
    "/products/privacy",
    "/products/tradeUp",
    "/products/library",
    "/products/case-studies",
    ...caseStudiesForSitemap.map(
      (study) => "/products/case-studies/" + encodeURIComponent(study.slug),
    ),
  ];
  const xmlEscape = (value) =>
    value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const urls = [...new Set(pages)]
    .map(
      (page) =>
        "  <url><loc>" +
        xmlEscape("https://transtechsys.com" + page) +
        "</loc></url>",
    )
    .join("\n");
  res
    .type("application/xml")
    .send(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        urls +
        "\n</urlset>\n",
    );
});

// ==========================================
// STATIC ASSET CACHING
// ==========================================

// Cache images, CSS, and JavaScript for 7 days.
// CSS and JavaScript use content-based versioned URLs,
// ensuring browsers request updated files when they change.

app.use(
  express.static(path.join(__dirname, "public"), {
    setHeaders: (res, filePath) => {
      if (/\.(jpg|jpeg|png|gif|webp|svg|ico|avif|css|js)$/i.test(filePath)) {
        res.setHeader("Cache-Control", "public, max-age=604800");
      }
    },
  }),
);

// Parse incoming form and JSON data with explicit request-size limits.
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(express.json({ limit: "100kb" }));
app.use(expressSanitizer());

//Case Study Data
const caseStudies = require("./data/case-studies");
//Product Library Data
const productLibrary = require("./data/productLibrary.json");

//------301 Redirects--------//

const redirects = [
  { from: "/products/index.php", to: "/products" },
  { from: "/products/pqi380.php", to: "/products/pqi380" },
  { from: "/products/sdg200.php", to: "/products/sdg200" },
  { from: "/products/nwjm.php", to: "/products/nwjm" },
  { from: "/products/swm.php", to: "/products/swm" },
  { from: "/products/pts.php", to: "/products/pts3000" },
  { from: "/products/pqi301.php", to: "/products/pqi301" },
  { from: "/products/corporate%20news.php", to: "/products/corporateNews" },
  { from: "/products/newsletter.php", to: "/products/newsletter" },
  { from: "/products/tradeshows.php", to: "/products/tradeshows" },
  { from: "/products/training.php", to: "/products/training" },
  { from: "/products/state%20dot%20specs.php", to: "/products" },
  { from: "/products/key%20links.php", to: "/products" },
  {
    from: "/products/contact%20united%20states.php",
    to: "/products/distributorsUnitedStates",
  },
  {
    from: "/products/contact%20international.php",
    to: "/products/distributorsInternational",
  },
  { from: "/products/product%20info.php", to: "/products/salesRequest" },
  {
    from: "/products/product%20warranty.php",
    to: "/products/productRegistration",
  },
  { from: "/products/product%20repair.php", to: "/products/repairRequest" },
  { from: "/products/employment%20transtech.php", to: "/products" },
  { from: "/europe/index.php", to: "/europe" },
  { from: "/europe/pqi380.php", to: "/europe/pqi380" },
  { from: "/europe/sdg200.php", to: "/europe/sdg200" },
  { from: "/payment.php", to: "http://payment.transtechsys.com" },
  { from: "/about.php", to: "/products#about" },
  { from: "/privacy.php", to: "/products/privacy" },
  {
    from: "/sdg/mtl%20Generator%20Ver%20949.xls",
    to: "/pdf/mtlGeneratorVer949.xls",
  },
  { from: "/sdg/SDG%20mtl%20File%20Tool.xls", to: "/pdf/SDGmtlFileTool.xls" },
];

redirects.forEach(({ from, to, type = 301, method = "get" }) => {
  app[method](from, (req, res) => {
    res.redirect(type, to);
  });
});

//Use date for footer copyright - added comment to update to 2022
app.locals.date = new Date().getFullYear();

//MGR Domain Redirect
app.get("/products/customerPortal", function (req, res) {
  const path =
    req.query.path ||
    "customer?portal=297fff75bdc1ab0d"; /* set this to 'customer?portal=297fff75bdc1ab0d' if req.query.path does not exists */

  res.render("products/customerPortal", {
    title: "TransTech Systems Customer Portal",
    metaTitle: "TransTech Systems Customer Portal",
    path: path,
  });
});

// just to explain they are 2 different URL
// Portal: https://www.mygadgetrepairs.com/customer?portal=297fff75bdc1ab0d - This one needs portal identifier and below doesn't
// Customer Setup: https://www.mygadgetrepairs.com/customer-setup/9607a918-5056-0fff-ff996fa9ad344b29/

//Redirect /payment to payment site - old
// app.get('/payment', function (req, res) {
//   res.redirect('https://securepayment.link/transtechsys');
// });

//Redirect /payment to payment site
app.get("/payment", function (req, res) {
  res.render("products/payment", {
    title: "TransTech Systems Payment Page",
    metaTitle:
      "Leaders in Non-Nuclear asphalt and soil density gauge technology. Manufacturer of the Non-Nuclear PQI Asphalt Density Gauge, Revolutionizing the transportation industry providing advanced technological solutions.",
  });
});

app.get("/products/payment", function (req, res) {
  res.render("products/payment", {
    title: "TransTech Systems Payment Page",
    metaTitle:
      "Leaders in Non-Nuclear asphalt and soil density gauge technology. Manufacturer of the Non-Nuclear PQI Asphalt Density Gauge, Revolutionizing the transportation industry providing advanced technological solutions.",
  });
});

// Product Library listing page
app.get("/products/library", (req, res) => {
  res.render("products/library", {
    title: "Product Library | TransTech Systems",
    metaTitle:
      "Explore the TransTech Systems product library featuring technical publications, research studies, DOT specifications, and reference materials for non-nuclear asphalt and soil density testing and road construction equipment.",
    productLibrary: productLibrary,
  });
});

// Case studies listing page
app.get("/products/case-studies", (req, res) => {
  res.render("products/case-studies/index", {
    title: "Case Studies | TransTech Systems",
    metaTitle:
      "Discover how TransTech Systems technology helps paving teams improve asphalt density testing, quality control, and efficiency.",
    caseStudies: caseStudies,
  });
});

// Individual Case Study pages
app.get("/products/case-studies/:slug", function (req, res) {
  const caseStudy = caseStudies.find(function (study) {
    return study.slug === req.params.slug;
  });

  if (!caseStudy) {
    return res.status(404).send("Case study not found");
  }

  res.render("products/case-studies/detail", {
    title: caseStudy.title + " | TransTech Systems",
    metaTitle: caseStudy.summary,
    caseStudy: caseStudy,
  });
});

//TTS - Ames Digital Landing Page - Asphalt Contractor
app.get("/products/digitalAC", function (req, res) {
  res.render("products/digitalAC", {
    title: "TransTech Systems / Ames Engineering Digital Landing Page",
    metaTitle:
      "Leaders in Non-Nuclear asphalt and soil density gauge technology. Manufacturer of the Non-Nuclear PQI Asphalt Density Gauge, Revolutionizing the transportation industry providing advanced technological solutions.",
  });
});

//TTS - Ames Digital Landing Page - Asphalt Pro
app.get("/products/digitalAP", function (req, res) {
  res.render("products/digitalAP", {
    title: "TransTech Systems / Ames Engineering Digital Landing Page",
    metaTitle:
      "Leaders in Non-Nuclear asphalt and soil density gauge technology. Manufacturer of the Non-Nuclear PQI Asphalt Density Gauge, Revolutionizing the transportation industry providing advanced technological solutions.",
  });
});

//TTS - Ames Digital Landing Page - NAPA
app.get("/products/digitalNAPA", function (req, res) {
  res.render("products/digitalNAPA", {
    title: "TransTech Systems / Ames Engineering Digital Landing Page",
    metaTitle:
      "Leaders in Non-Nuclear asphalt and soil density gauge technology. Manufacturer of the Non-Nuclear PQI Asphalt Density Gauge, Revolutionizing the transportation industry providing advanced technological solutions.",
  });
});

//TTS - Ames Digital Landing Page - TXAPA
app.get("/products/digitalTXAPA", function (req, res) {
  res.render("products/digitalTXAPA", {
    title: "TransTech Systems / Ames Engineering Digital Landing Page",
    metaTitle:
      "Leaders in Non-Nuclear asphalt and soil density gauge technology. Manufacturer of the Non-Nuclear PQI Asphalt Density Gauge, Revolutionizing the transportation industry providing advanced technological solutions.",
  });
});

//TTS - Ames Digital Landing Page - ConEXPO 2026
app.get("/products/digitalConExpo2026", function (req, res) {
  res.render("products/digitalConExpo2026", {
    title: "TransTech Systems / Ames Engineering Digital Landing Page",
    metaTitle:
      "Leaders in Non-Nuclear asphalt and soil density gauge technology. Manufacturer of the Non-Nuclear PQI Asphalt Density Gauge, Revolutionizing the transportation industry providing advanced technological solutions.",
  });
});

//TTS - Ames Digital Landing Page - PAPA
app.get("/products/digitalPAPA", function (req, res) {
  res.render("products/digitalPAPA", {
    title: "TransTech Systems / Ames Engineering Digital Landing Page",
    metaTitle:
      "Leaders in Non-Nuclear asphalt and soil density gauge technology. Manufacturer of the Non-Nuclear PQI Asphalt Density Gauge, Revolutionizing the transportation industry providing advanced technological solutions.",
  });
});

//NewHomepage
// app.get('/homepage', function (req, res) {
//   res.render('homePage/index', {
//     title: 'TransTech Systems',
//     metaTitle:
//       'Leaders in Non-Nuclear asphalt and soil density gauge technology. Manufacturer of the Non-Nuclear PQI Asphalt Density Gauge, Revolutionizing the transportation industry providing advanced technological solutions.',
//   });
// });

//Homepage
app.get("/", function (req, res) {
  res.render("homePage/index", {
    title: "TransTech Systems",
    metaTitle:
      "Leaders in Non-Nuclear asphalt and soil density gauge technology. Manufacturer of the Non-Nuclear PQI Asphalt Density Gauge, Revolutionizing the transportation industry providing advanced technological solutions.",
  });
});

//Products Homepage
app.get("/products", function (req, res) {
  res.render("products/index", {
    flash: { success: req.flash("success"), error: req.flash("error") },
    title: "TransTech Systems",
    metaTitle:
      "Leaders in Non-Nuclear asphalt and soil density gauge technology. Manufacturer of the Non-Nuclear PQI Asphalt Density Gauge, Revolutionizing the transportation industry providing advanced technological solutions.",
  });
});

// Redirect lowercase PQI 380+ URL to canonical URL
app.get("/products/pqi380plus", function (req, res, next) {
  if (req.path === "/products/pqi380plus") {
    return res.redirect(301, "/products/pqi380Plus");
  }
  next();
});

//Products
app.get("/products/pqi380Plus", function (req, res) {
  res.render("products/pqi380Plus", {
    title: "PQI 380+ Non-Nuclear Asphalt Density Gauge | TransTech Systems",
    metaDescription:
      "Discover the PQI 380+ non-nuclear asphalt density gauge from TransTech Systems. Get fast density measurements and real-time cloud reporting with TransTech Connect.",
    ogTitle: "PQI 380+ | Non-Nuclear Asphalt Density Gauge",
    ogUrl: "https://transtechsys.com/products/pqi380Plus",
    ogImage: "https://transtechsys.com/img/og/ogPQI380Plus.jpg",
  });
});

app.get("/products/pqi380go", function (req, res) {
  res.render("products/pqi380go", {
    title: "PQI 380go Non-Nuclear Asphalt Density Gauge | TransTech Systems",
    metaDescription:
      "Discover the PQI 380go, a cost-effective non-nuclear asphalt density gauge from TransTech Systems. Simplify asphalt density testing with an easy-to-use touchscreen.",
    ogTitle: "PQI 380go | Non-Nuclear Asphalt Density Gauge",
    ogUrl: "https://transtechsys.com/products/pqi380go",
    ogImage: "https://transtechsys.com/img/og/ogDefaultImage.jpg",
  });
});

app.get("/products/pqi380", function (req, res) {
  res.render("products/pqi380", {
    title:
      "PQI 380 Non-Nuclear Asphalt Density Gauge (Discontinued) | TransTech Systems",
    metaDescription:
      "The PQI 380 non-nuclear asphalt density gauge has been discontinued. Explore the next-generation PQI 380+ and PQI 380go gauges from TransTech Systems.",
    ogTitle: "PQI 380 | Discontinued Non-Nuclear Asphalt Density Gauge",
    ogUrl: "https://transtechsys.com/products/pqi380",
    ogImage: "https://transtechsys.com/img/og/ogDefaultImage.jpg",
  });
});

app.get("/products/sdg200", function (req, res) {
  res.render("products/sdg200", {
    title: "SDG 200 Non-Nuclear Soil Density Gauge",
    metaTitle:
      "TransTech Systems next generation Non-Nuclear soil density gauge, the SDG 200.",
  });
});

app.get("/products/sdg200plus", function (req, res) {
  res.render("products/sdg200plus", {
    title:
      "SDG 200+ Non-Nuclear Soil Density Gauge | Coming Soon | TransTech Systems",
    metaDescription:
      "Introducing the SDG 200+ from TransTech Systems. The next generation of non-nuclear soil density testing, featuring faster measurements, an enhanced touchscreen interface and TransTech Connect compatibility. Coming soon.",
    ogTitle: "SDG 200+ | Coming Soon",
    ogUrl: "https://transtechsys.com/products/sdg200plus",
    ogImage: "https://transtechsys.com/img/og/ogDefaultImage.jpg",
  });
});

app.get("/products/nwjm", function (req, res) {
  res.render("products/nwjm", {
    title: "NWJM - Notched Wedge Joint Maker",
    metaTitle:
      "TransTech Systems longitudinal joint screed attachment, the NWJM shapes the longitudinal joint as the hot mix asphalt is spread.",
  });
});

app.get("/products/swm", function (req, res) {
  res.render("products/swm", {
    title: "SWM - Shoulder Wedge Maker",
    metaTitle:
      "TransTech Systems shoulder wedge screed attachment, the SWM provides a 30 degree beveled shoulder edge that gradually transitions wayward vehicles off shoulderless road surfaces and back on with relative ease.",
  });
});

app.get("/products/pts3000", function (req, res) {
  res.render("products/pts3000", {
    title: "PTS3000 - Pavement Temperature Sentry",
    metaTitle:
      "TransTech Systems roller mounted asphalt temperature sentry. The PTS 3000 was designed and built to provide accurate HMA mat temperatures on the run.",
  });
});

app.get("/products/pqi301", function (req, res) {
  res.render("products/pqi301", {
    title: "PQI 301 - Non-Nuclear Asphalt Density Gauge (Discontinued)",
    metaTitle:
      "TransTech Systems legacy Non-Nuclear asphalt density gauge, the PQI 301. The gauge that started it all!",
  });
});

app.get("/products/legacyProducts", function (req, res) {
  res.render("products/legacyProducts", {
    title: "TransTech Systems Legacy Products",
    metaTitle:
      "Retired or discontinued products manufactured by TransTech Systems",
  });
});

app.get("/products/usedGauges", function (req, res) {
  res.render("products/usedGauges", {
    title: "TransTech Systems Used Gauges",
    metaTitle: "Lightly used gauges for sale",
  });
});

//Product Manuals
app.get("/products/productManuals", function (req, res) {
  res.render("products/productManuals", {
    title: "TransTech Systems Product Manuals",
    metaTitle:
      "TransTech Systems downloadable pdf products user manuals and quick start guides.",
  });
});

//Resources
app.get("/products/resources", function (req, res) {
  res.render("products/resources", {
    title: "TransTech Systems Product Resources",
    metaTitle:
      "TransTech Systems downloadable pdf products user manuals and quick start guides.",
    robots: "noindex",
  });
});

//Training
app.get("/products/training", function (req, res) {
  res.render("products/training", {
    title: "TransTech Systems Training",
    metaTitle:
      "Join us at our facility in New York for training on our PQI 380, SDG 200 or any of our other products free of charge.",
  });
});

//Contact Corporate
app.get("/products/contactCorporate", function (req, res) {
  res.render("products/contactCorporate", {
    flash: { success: req.flash("success"), error: req.flash("error") },
    title: "TransTech Systems Corporate Contact",
    metaTitle:
      "Our headquarters are located in Latham, NY. Contact us at 1-800-724-6306 or email us at sales@transtechsys.com.",
  });
});

//Distributors United States
app.get("/products/distributorsUnitedStates", function (req, res) {
  res.render("products/distributorsUnitedStates", {
    title: "TransTech Systems United States Distributors",
    metaTitle:
      "Would you like to purchase one of our products in the United States or just have questions? Contact one of our many distributors stateside.",
  });
});

//Distributors International
app.get("/products/distributorsInternational", function (req, res) {
  res.render("products/distributorsInternational", {
    title: "TransTech Systems International Distributors",
    metaTitle:
      "Would you like to purchase one of our products Internationally or just have questions? Contact one of our many distributors worldwide.",
  });
});

//Product Sales Request
app.get("/products/salesRequest", function (req, res) {
  res.render("products/salesRequest", {
    flash: { success: req.flash("success"), error: req.flash("error") },
    title: "TransTech Systems Product Sales Request",
    metaTitle:
      "Are you interested in purchasing one of our products or just have questions? Contact us today!",
    preselectSdg200Plus: req.query.product === "sdg200plus",
  });
});
//Product Warranty Registration
app.get("/products/productRegistration", function (req, res) {
  res.render("products/productRegistration", {
    flash: { success: req.flash("success"), error: req.flash("error") },
    title: "TransTech Systems Product Registration",
    metaTitle: "Submit a TransTech Systems product warranty registration.",
  });
});

//Product Repair/ Calibration
app.get("/products/repairRequest", function (req, res) {
  res.render("products/repairRequest", {
    flash: { success: req.flash("success"), error: req.flash("error") },
    title: "TransTech Systems Product Repair/Calibration RMA Request",
    metaTitle:
      "Submit a TransTech Systems product repair/calibration RMA request.",
  });
});

//Request Integration
app.get("/products/requestIntegration", function (req, res) {
  res.render("products/requestIntegration", {
    flash: { success: req.flash("success"), error: req.flash("error") },
    title: "TransTech Systems Request integration",
    metaTitle:
      "Are you interested in integration with our TransTech Connect density cloud? Contact us today!",
  });
});

//PQI 380 Trade Up
app.get("/products/tradeUp", function (req, res) {
  res.render("products/tradeUp", {
    flash: { success: req.flash("success"), error: req.flash("error") },
    title: "TransTech Systems PQI 380 Trade-Up Program",
    metaTitle:
      "Your legacy PQI 380 could earn you dollars towards a new PQI 380+ Non-Nuclear Asphalt Density Gauge",
  });
});

//Corporate News
app.get("/products/corporateNews", function (req, res) {
  res.render("products/corporateNews", {
    title: "TransTech Systems Corporate News",
    metaTitle: "TransTech Systems news, stories and highlights.",
  });
});

//Tradeshows
app.get("/products/tradeshows", function (req, res) {
  res.render("products/tradeshows", {
    title: "TransTech Systems Tradeshows",
    metaTitle:
      "We are very active promoting our Non-Nuclear technology during tradeshow season. Check the dates, see our products at a location near you!",
  });
});

//Community
app.get("/products/community", function (req, res) {
  res.render("products/community", {
    title: "TransTech Systems In the Community",
    metaTitle:
      "We believe having strong ties and supporting our community is extremely important. Look at what we have been up to :)",
  });
});

//Newsletter
app.get("/products/newsletter", function (req, res) {
  res.render("products/newsletter", {
    title: "TransTech Systems Newsletter",
    metaTitle:
      "Do you want to find out the latest news on our products and industry? Check out the TransTech Systems newsletter.",
  });
});

//Privacy
app.get("/products/privacy", function (req, res) {
  res.render("products/privacy", {
    title: "TransTech Systems Privacy Policy",
    metaTitle: "TransTech Systems privacy policy and international compliance.",
  });
});

//------POST Routes--------//

//Homepage Newsletter Signup Form
/*app.post('/products', formRateLimiter, formHoneypot, async function (req, res) {
  let { name, company, state, country, email, currentCustomer, reach } =
    req.body;

  try {

    let body = `<h2><u>TransTech Systems Newsletter Signup</u></h2>`;
    body += `<p><strong>From:</strong> ${name}<br>`;
    body += `<strong>Company:</strong> ${company}<br>`;
    body += `<strong>State:</strong> ${state}<br>`;
    body += `<strong>Country:</strong> ${country}<br>`;
    body += `<strong>Email:</strong> ${email}<br>`;
    body += `<strong>Current Customer:</strong> ${currentCustomer}<br>`;
    body += `<strong>How did you hear about us:</strong> ${reach}<br>`;

    // setup email data with unicode symbols
    let mailOptions = {
      from: 'webforms@transtechsys.com', // sender address
      to: 'sales@transtechsys.com', // list of receivers
      replyTo: email,
      subject: 'TransTech Systems Newsletter Signup Form', // Subject line
      text: body, // plain text body
      html: body, // html body
    };

    await mailTransporter.sendMail(mailOptions);
    req.flash('success', 'Request to join newsletter has been sent. Thank You!');
  } catch (error) {
    console.error('Newsletter signup notification failed:', error);
    req.flash('error', 'Unable to process your request. Please try again.');
  }

  return res.redirect('/products');
});
*/

//Contact Corporate Contact Us Form
/* app.post("/products/contactCorporate", formRateLimiter, formHoneypot, async function (req, res) {
  let { name, email, message, businessAddress } = req.body;

  if (businessAddress) {
    return res.status(400).send('Invalid form submission.');
  }

  try {

      let body = `<h2><u>Corporate Contact Inquiry</u></h2>`;
      body += `<p><strong>From:</strong> ${validator.escape(name)}<br>`;
      body += `<strong>Email:</strong> ${email}</p>`;
      body += `<p><strong>Message:</strong> ${validator.escape(message)}</p>`;

      let mailOptions = {
        from: 'webforms@transtechsys.com', 
        to: 'sales@transtechsys.com', 
        replyTo: email,
        subject: "TransTech Systems Contact Form", 
        text: message, 
        html: body 
      };

    await mailTransporter.sendMail(mailOptions);
    req.flash('success', 'Message has been sent. Thank You!');
  } catch (error) {
    console.error('Corporate Contact notification failed:', error);
    req.flash('error', 'Unable to send your message. Please try again.');
  }

  return res.redirect("/products/contactCorporate");
}); */

//Product Sales Request Form
// Legacy Sales Request handler (disabled; retained for reference).
// app.post('/products/salesRequest', formRateLimiter, formHoneypot, async function (req, res) {
//   const {
//     name, company, state, country, phone, email,
//     reach, reachInfo, moreInfo, message, businessAddress
//   } = req.body;
//
//   if (businessAddress) {
//     return res.status(400).send('Invalid form submission.');
//   }
//
//   const spamFields = [
//     name, company, state, country, phone, email,
//     reach, reachInfo, moreInfo, message
//   ];
//
//   if (spamFields.some(value =>
//     String(value || '').includes('DGSVNL') ||
//     String(value || '').includes('GOXOEG')
//   )) {
//     return res.status(400).send('Invalid form submission.');
//   }
//
//   let body = `<h2><u>Sales Request</u></h2>`;
//   body += `<p><strong>From:</strong> ${name}<br>`;
//   body += `<strong>Company:</strong> ${company}<br>`;
//   body += `<strong>State:</strong> ${state}<br>`;
//   body += `<strong>Country:</strong> ${country}<br>`;
//   body += `<strong>Phone:</strong> ${phone}<br>`;
//   body += `<strong>Email:</strong> ${email}<br>`;
//   body += `<strong>How did you hear about us:</strong> ${reach}<br>`;
//   body += `<strong>Reach Info:</strong> ${reachInfo || 'User Did Not Specify'}<br>`;
//   body += `<strong>Please send more info:</strong> ${moreInfo}</p>`;
//   body += `<p><strong>Message:</strong><br> ${message}</p>`;
//
//   const mailOptions = {
//     from: 'webforms@transtechsys.com',
//     to: 'sales@transtechsys.com,tapkarian@transtechsys.com',
//     replyTo: email,
//     subject: 'TransTech Systems Sales Request Form',
//     text: message,
//     html: body,
//   };
//
//   try {
//     await mailTransporter.sendMail(mailOptions);
//     req.flash('success', 'Sales request has been sent. Thank You!');
//   } catch (error) {
//     console.error('Legacy Sales Request notification failed:', error);
//     req.flash('error', 'Unable to send your request. Please try again.');
//   }
//
//   return res.redirect('/products/salesRequest');
// });
//
app.post(
  "/products/salesRequest",
  formRateLimiter,
  formHoneypot,
  async function (req, res) {
    let {
      name,
      company,
      state,
      country,
      phone,
      email,
      reach,
      reachInfo,
      moreInfo,
      message,
    } = req.body;

    // Reject oversized or unexpected text-field values before sanitization.
    if (
      !validateFieldLengths(req.body, {
        name: 100,
        company: 150,
        state: 100,
        country: 100,
        phone: 30,
        email: 254,
        reach: 100,
        reachInfo: 250,
        message: 5000,
      })
    ) {
      req.flash(
        "error",
        "One or more fields exceed the allowed length or contain invalid data.",
      );
      return redirectWithSession(req, res, "/products/salesRequest");
    }

    // Validate product selections before converting checkbox arrays to text.
    if (!validateProductSelections(req.body.moreInfo)) {
      req.flash("error", "Please select a valid product or service.");
      return redirectWithSession(req, res, "/products/salesRequest");
    }

    //Sanitize incoming data
    name = sanitizeFormField(req, name);
    company = sanitizeFormField(req, company);
    state = sanitizeFormField(req, state);
    country = sanitizeFormField(req, country);
    phone = sanitizeFormField(req, phone);
    email = sanitizeFormField(req, email);
    reach = sanitizeFormField(req, reach);
    reachInfo = sanitizeFormField(req, reachInfo);
    moreInfo = sanitizeFormField(req, moreInfo);
    message = sanitizeFormField(req, message);

    // Validate required fields and email address on the server.
    if (
      !name.trim() ||
      !company.trim() ||
      !phone.trim() ||
      !validator.isEmail(email) ||
      !reach.trim() ||
      !message.trim()
    ) {
      req.flash(
        "error",
        "Please complete all required fields and provide a valid email address.",
      );
      return redirectWithSession(req, res, "/products/salesRequest");
    }

    // Validate country selection.
    if (!validateCountry(country)) {
      req.flash("error", "Please select a valid country.");
      return redirectWithSession(req, res, "/products/salesRequest");
    }

    // Require distributor-sharing consent for international customers.
    if (
      validateCountry.isInternational(country) &&
      req.body.confirmPrivacy !== "yes"
    ) {
      req.flash("error", "Please acknowledge our privacy policy to continue.");
      return redirectWithSession(req, res, "/products/salesRequest");
    }

    //Google captcha code
    if (
      req.body["g-recaptcha-response"] === undefined ||
      req.body["g-recaptcha-response"] === "" ||
      req.body["g-recaptcha-response"] === null
    ) {
      req.flash("error", "Please select google captcha");
      return redirectWithSession(req, res, "/products/salesRequest");
    }

    // Verify reCAPTCHA before processing the request
    const captchaValid = await verifyRecaptcha(
      req.body["g-recaptcha-response"],
      req.ip,
    );

    if (!captchaValid) {
      req.flash("error", "Failed captcha verification");
      return redirectWithSession(req, res, "/products/salesRequest");
    }

    // Send the request using the shared SMTP transporter.
    try {
      let body = `<h2><u>Sales Request</u></h2>`;
      body += `<p><strong>From:</strong> ${escapeHtml(name)}<br>`;
      body += `<strong>Company:</strong> ${escapeHtml(company)}<br>`;
      body += `<strong>State:</strong> ${escapeHtml(state)}<br>`;
      body += `<strong>Country:</strong> ${escapeHtml(country)}<br>`;
      body += `<strong>Phone:</strong> ${escapeHtml(phone)}<br>`;
      body += `<strong>Email:</strong> ${escapeHtml(email)}<br>`;
      body += `<strong>How did you hear about us:</strong> ${escapeHtml(reach)}<br>`;
      body += `<strong>Reach Info:</strong> ${escapeHtml(
        reachInfo || "User Did Not Specify",
      )}<br>`;
      body += `<strong>Please send more info:</strong> ${escapeHtml(moreInfo)}</p>`;
      body += `<p><strong>Message:</strong><br> ${escapeHtml(message)}</p>`;

      // setup email data with unicode symbols
      let mailOptions = {
        from: "webforms@transtechsys.com", // sender address
        to: "sales@transtechsys.com,tapkarian@transtechsys.com", // list of receivers
        replyTo: email,
        subject: "TransTech Systems Sales Request Form", // Subject line
        text: message, // plain text body
        html: body, // html body
      };

      await mailTransporter.sendMail(mailOptions);

      req.flash("success", "Sales request has been sent. Thank You!");
    } catch (error) {
      console.error("Sales Request email failed:", error);
      req.flash(
        "error",
        "Unable to send your request. Please try again later.",
      );
    }

    return redirectWithSession(req, res, "/products/salesRequest");
  },
);

//Repair Request Form
app.post(
  "/products/repairRequest",
  formRateLimiter,
  formHoneypot,
  async function (req, res) {
    let {
      name,
      company,
      address,
      city,
      state,
      zip,
      country,
      residential,
      phone,
      email,
      repairProduct,
      repairSerial,
      repairQty,
      estimate,
      serviceMessage,
    } = req.body;

    // Reject oversized or unexpected text-field values before sanitization.
    if (
      !validateFieldLengths(req.body, {
        name: 100,
        company: 150,
        address: 250,
        city: 100,
        state: 100,
        zip: 20,
        country: 100,
        phone: 30,
        email: 254,
        repairSerial: 500,
        repairQty: 5,
        serviceMessage: 5000,
      })
    ) {
      req.flash(
        "error",
        "One or more fields exceed the allowed length or contain invalid data.",
      );
      return redirectWithSession(req, res, "/products/repairRequest");
    }

    //Sanitize incoming data
    name = sanitizeFormField(req, name);
    company = sanitizeFormField(req, company);
    address = sanitizeFormField(req, address);
    city = sanitizeFormField(req, city);
    zip = sanitizeFormField(req, zip);
    phone = sanitizeFormField(req, phone);
    email = sanitizeFormField(req, email);
    repairSerial = sanitizeFormField(req, repairSerial);
    repairQty = sanitizeFormField(req, repairQty);
    serviceMessage = sanitizeFormField(req, serviceMessage);

    // Validate required Repair Request fields.
    if (
      !name.trim() ||
      !company.trim() ||
      !address.trim() ||
      !city.trim() ||
      !phone.trim() ||
      !validator.isEmail(email) ||
      !repairSerial.trim() ||
      !serviceMessage.trim()
    ) {
      req.flash(
        "error",
        "Please complete all required fields and provide a valid email address.",
      );
      return redirectWithSession(req, res, "/products/repairRequest");
    }

    // Validate the quantity of units submitted for service.
    if (!/^[1-9]\d*$/.test(repairQty)) {
      req.flash("error", "Please enter a valid quantity of units for service.");
      return redirectWithSession(req, res, "/products/repairRequest");
    }

    // Accept only products listed on the Repair Request form.
    const validRepairProducts = [
      "PQI 380",
      "SDG 200",
      "PQI 380 Plus",
      "PQI 380go",
      "PQI 301",
      "PTS3000",
      "Multiple Products",
      "Other",
    ];

    if (!validRepairProducts.includes(repairProduct)) {
      req.flash("error", "Please select a valid product for repair.");
      return redirectWithSession(req, res, "/products/repairRequest");
    }

    // Accept only estimate options listed on the form.
    const validEstimateOptions = [
      "Over $1000",
      "Over $750",
      "Over Calibration Cost",
      "No",
    ];

    if (!validEstimateOptions.includes(estimate)) {
      req.flash("error", "Please select a valid repair estimate option.");
      return redirectWithSession(req, res, "/products/repairRequest");
    }

    // Validate country selection.
    if (!validateCountry(country)) {
      req.flash("error", "Please select a valid country.");
      return redirectWithSession(req, res, "/products/repairRequest");
    }

    // Require distributor-sharing consent for international customers.
    if (
      validateCountry.isInternational(country) &&
      req.body.confirmPrivacy !== "yes"
    ) {
      req.flash("error", "Please acknowledge our privacy policy to continue.");
      return redirectWithSession(req, res, "/products/repairRequest");
    }

    //Google captcha code
    if (
      req.body["g-recaptcha-response"] === undefined ||
      req.body["g-recaptcha-response"] === "" ||
      req.body["g-recaptcha-response"] === null
    ) {
      req.flash("error", "Please select google captcha");
      return redirectWithSession(req, res, "/products/repairRequest");
    }

    // Verify reCAPTCHA before processing the request
    const captchaValid = await verifyRecaptcha(
      req.body["g-recaptcha-response"],
      req.ip,
    );

    if (!captchaValid) {
      req.flash("error", "Failed captcha verification");
      return redirectWithSession(req, res, "/products/repairRequest");
    }

    // Send the service request using the shared SMTP transporter.
    try {
      let body = `<h2><u>Repair Request</u></h2>`;
      body += `<p><strong>From:</strong> ${escapeHtml(name)}<br>`;
      body += `<strong>Company:</strong> ${escapeHtml(company)}<br>`;
      body += `<strong>Address:</strong> ${escapeHtml(address)}<br>`;
      body += `<strong>City:</strong> ${escapeHtml(city)}<br>`;
      body += `<strong>State:</strong> ${escapeHtml(state)}<br>`;
      body += `<strong>Zipcode:</strong> ${escapeHtml(zip)}<br>`;
      body += `<strong>Country:</strong> ${escapeHtml(country)}<br>`;
      body += `<strong>Residential Address:</strong> ${
        residential ? "Yes" : "No"
      }<br>`;
      body += `<strong>Phone:</strong> ${escapeHtml(phone)}<br>`;
      body += `<strong>Email:</strong> ${escapeHtml(email)}<br>`;
      body += `<strong>Product for Repair:</strong> ${escapeHtml(repairProduct)}<br>`;
      body += `<strong>Serial Number(s):</strong> ${escapeHtml(repairSerial)}<br>`;
      body += `<strong>Total Qty of Units for Service:</strong> ${escapeHtml(repairQty)}<br>`;
      body += `<strong>Estimate Required:</strong> ${escapeHtml(estimate)}</p>`;
      body += `<p><strong>Description of Repair:</strong><br> ${escapeHtml(serviceMessage)}</p>`;

      // setup email data with unicode symbols
      let mailOptions = {
        from: "webforms@transtechsys.com", // sender address
        to: "cdavis@transtechsys.com,calibration@transtechsys.com,service@transtechsys.com", // list of receivers
        replyTo: email,
        subject: "TransTech Systems Repair Request Form", // Subject line
        text: body, // plain text body
        html: body, // html body
      };

      let userBody = `<h2><u>TransTech Systems Calibration/Repair Request Received</u></h2>`;
      userBody += `<p>Thank you, ${escapeHtml(name)} for your calibration/repair submission for gauge serial number(s) ${escapeHtml(repairSerial)}<br>`;
      userBody += `Our service team will reply with your ticket(s) shortly.</p>`;
      userBody += `<p><b>This is not a monitored mailbox. Please do not reply.</b></p>`;

      // Send mail to user letting them know we received their request
      let mailOptions2 = {
        from: "webforms@transtechsys.com", // sender address
        to: email, // list of receivers
        subject: "TransTech Systems Calibration/Repair Request Received", // Subject line
        text: userBody, // plain text body
        html: userBody, // html body
      };

      // The internal request must succeed before we report success.
      await mailTransporter.sendMail(mailOptions);

      // Customer confirmation is secondary; log failures separately.
      try {
        await mailTransporter.sendMail(mailOptions2);
      } catch (confirmationError) {
        console.error(
          "Repair Request confirmation email failed:",
          confirmationError,
        );
      }

      req.flash("success", "Repair request has been sent. Thank You!");
    } catch (error) {
      console.error("Repair Request email failed:", error);
      req.flash(
        "error",
        "Unable to send your repair request. Please try again later.",
      );
    }

    return redirectWithSession(req, res, "/products/repairRequest");
  },
);

//Product Registration Form
app.post(
  "/products/productRegistration",
  formRateLimiter,
  formHoneypot,
  async function (req, res) {
    let {
      name,
      company,
      state,
      country,
      phone,
      email,
      registerProduct,
      date,
      serial,
      businessAddress,
    } = req.body;

    // Reject oversized or unexpected text-field values before sanitization.
    if (
      !validateFieldLengths(req.body, {
        name: 100,
        company: 150,
        state: 100,
        country: 100,
        phone: 30,
        email: 254,
        date: 10,
        serial: 100,
      })
    ) {
      req.flash(
        "error",
        "One or more fields exceed the allowed length or contain invalid data.",
      );
      return res.redirect("/products/productRegistration");
    }

    if (businessAddress) {
      req.flash("error", "Invalid form submission.");
      return res.redirect("/products/productRegistration");
    }

    // Validate country selection.
    if (!validateCountry(country)) {
      req.flash("error", "Please select a valid country.");
      return res.redirect("/products/productRegistration");
    }

    // Require distributor-sharing consent for international customers.
    if (
      validateCountry.isInternational(country) &&
      req.body.confirmPrivacy !== "yes"
    ) {
      req.flash("error", "Please acknowledge our privacy policy to continue.");
      return res.redirect("/products/productRegistration");
    }

    // Sanitize incoming form data.
    name = sanitizeFormField(req, name);
    company = sanitizeFormField(req, company);
    state = sanitizeFormField(req, state);
    country = sanitizeFormField(req, country);
    phone = sanitizeFormField(req, phone);
    email = sanitizeFormField(req, email);
    const submittedRegisterProduct = registerProduct;
    registerProduct = sanitizeFormField(req, registerProduct);
    date = sanitizeFormField(req, date);
    serial = sanitizeFormField(req, serial);

    // Validate required Product Registration fields.
    if (
      !name.trim() ||
      !company.trim() ||
      !phone.trim() ||
      !validator.isEmail(email) ||
      !serial.trim() ||
      !date.trim()
    ) {
      req.flash(
        "error",
        "Please complete all required fields and provide a valid email address.",
      );
      return res.redirect("/products/productRegistration");
    }

    // Accept only products listed on the registration form.
    const validRegistrationProducts = [
      "PQI 380 Plus",
      "PQI 380go",
      "PQI 380",
      "SDG 200",
      "PTS3000",
    ];

    if (
      typeof submittedRegisterProduct !== "string" ||
      !validRegistrationProducts.includes(submittedRegisterProduct)
    ) {
      req.flash("error", "Please select a valid product.");
      return res.redirect("/products/productRegistration");
    }

    // Validate the purchase date using the form's YYYY-MM-DD format.
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    const parsedDate = new Date(`${date}T00:00:00Z`);

    if (
      !datePattern.test(date) ||
      Number.isNaN(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== date
    ) {
      req.flash("error", "Please enter a valid purchase date.");
      return res.redirect("/products/productRegistration");
    }

    // Require a valid reCAPTCHA token.
    const captchaToken = req.body["g-recaptcha-response"];

    if (typeof captchaToken !== "string" || !captchaToken.trim()) {
      req.flash("error", "Please complete the Google reCAPTCHA.");
      return res.redirect("/products/productRegistration");
    }

    // Verify reCAPTCHA before processing the request.
    const captchaValid = await verifyRecaptcha(captchaToken, req.ip);

    if (!captchaValid) {
      req.flash("error", "Failed captcha verification.");
      return res.redirect("/products/productRegistration");
    }

    try {
      let body = `<h2><u>Product Registration</u></h2>`;
      body += `<p><strong>From:</strong> ${escapeHtml(name)}<br>`;
      body += `<strong>Company:</strong> ${escapeHtml(company)}<br>`;
      body += `<strong>State:</strong> ${escapeHtml(state)}<br>`;
      body += `<strong>Country:</strong> ${escapeHtml(country)}<br>`;
      body += `<strong>Phone:</strong> ${escapeHtml(phone)}<br>`;
      body += `<strong>Email:</strong> ${escapeHtml(email)}<br>`;
      body += `<strong>TransTech Product:</strong> ${escapeHtml(registerProduct)}<br>`;
      body += `<strong>Date:</strong> ${escapeHtml(date)}<br>`;
      body += `<strong>Serial Number:</strong> ${escapeHtml(serial)}</p>`;

      // setup email data with unicode symbols
      let mailOptions = {
        from: "webforms@transtechsys.com", // sender address
        to: "cborski@transtechsys.com", // list of receivers
        replyTo: email,
        subject: "TransTech Systems Product Registration Form", // Subject line
        text: body, // plain text body
        html: body, // html body
      };

      await mailTransporter.sendMail(mailOptions);
      req.flash("success", "Product registration has been sent. Thank You!");
    } catch (error) {
      console.error("Product Registration email failed:", error);
      req.flash(
        "error",
        "Unable to send your registration. Please try again later.",
      );
    }

    return res.redirect("/products/productRegistration");
  },
);

//Request Integration Form
app.post(
  "/products/requestIntegration",
  formRateLimiter,
  formHoneypot,
  async function (req, res) {
    let {
      name,
      company,
      state,
      country,
      phone,
      email,
      reach,
      message,
      businessAddress,
    } = req.body;

    // Reject oversized or unexpected text-field values before sanitization.
    if (
      !validateFieldLengths(req.body, {
        name: 100,
        company: 150,
        state: 100,
        country: 100,
        phone: 30,
        email: 254,
        reach: 100,
        message: 5000,
      })
    ) {
      req.flash(
        "error",
        "One or more fields exceed the allowed length or contain invalid data.",
      );
      return res.redirect("/products/requestIntegration");
    }

    if (businessAddress) {
      req.flash("error", "Invalid form submission.");
      return res.redirect("/products/requestIntegration");
    }

    // Validate country selection.
    if (!validateCountry(country)) {
      req.flash("error", "Please select a valid country.");
      return res.redirect("/products/requestIntegration");
    }

    // Require distributor-sharing consent for international customers.
    if (
      validateCountry.isInternational(country) &&
      req.body.confirmPrivacy !== "yes"
    ) {
      req.flash("error", "Please acknowledge our privacy policy to continue.");
      return res.redirect("/products/requestIntegration");
    }

    // Sanitize incoming form data.
    name = sanitizeFormField(req, name);
    company = sanitizeFormField(req, company);
    state = sanitizeFormField(req, state);
    country = sanitizeFormField(req, country);
    phone = sanitizeFormField(req, phone);
    email = sanitizeFormField(req, email);
    reach = sanitizeFormField(req, reach);
    message = sanitizeFormField(req, message);

    // Validate required fields and email address on the server.
    if (
      !name.trim() ||
      !company.trim() ||
      !phone.trim() ||
      !validator.isEmail(email) ||
      !reach.trim() ||
      !message.trim()
    ) {
      req.flash(
        "error",
        "Please complete all required fields and provide a valid email address.",
      );
      return res.redirect("/products/requestIntegration");
    }

    // Require a valid reCAPTCHA token.
    const captchaToken = req.body["g-recaptcha-response"];

    if (typeof captchaToken !== "string" || !captchaToken.trim()) {
      req.flash("error", "Please complete the Google reCAPTCHA.");
      return res.redirect("/products/requestIntegration");
    }

    // Verify reCAPTCHA before processing the request.
    const captchaValid = await verifyRecaptcha(captchaToken, req.ip);

    if (!captchaValid) {
      req.flash("error", "Failed captcha verification.");
      return res.redirect("/products/requestIntegration");
    }

    try {
      let body = `<h2><u>Request TransTech Connect Integration</u></h2>`;
      body += `<p><strong>From:</strong> ${escapeHtml(name)}<br>`;
      body += `<strong>Company:</strong> ${escapeHtml(company)}<br>`;
      body += `<strong>State:</strong> ${escapeHtml(state)}<br>`;
      body += `<strong>Country:</strong> ${escapeHtml(country)}<br>`;
      body += `<strong>Phone:</strong> ${escapeHtml(phone)}<br>`;
      body += `<strong>Email:</strong> ${escapeHtml(email)}<br>`;
      body += `<strong>How did you hear about us:</strong> ${escapeHtml(reach)}<br>`;
      body += `<p><strong>Message:</strong><br> ${escapeHtml(message)}</p>`;

      // setup email data with unicode symbols
      let mailOptions = {
        from: "webforms@transtechsys.com", // sender address
        to: "sales@transtechsys.com", // list of receivers
        replyTo: email,
        subject: "Request TransTech Connect Integration Form", // Subject line
        text: message, // plain text body
        html: body, // html body
      };

      await mailTransporter.sendMail(mailOptions);
      req.flash("success", "Integration request has been sent. Thank You!");
    } catch (error) {
      console.error("Request Integration email failed:", error);
      req.flash(
        "error",
        "Unable to send your integration request. Please try again later.",
      );
    }

    return res.redirect("/products/requestIntegration");
  },
);

//Trade Up Form
app.post(
  "/products/tradeUp",
  formRateLimiter,
  formHoneypot,
  async function (req, res) {
    let {
      name,
      company,
      state,
      country,
      phone,
      email,
      tradeProduct,
      tradeSerial,
      tradeMessage,
      businessAddress,
    } = req.body;

    if (businessAddress) {
      req.flash("error", "Invalid form submission.");
      return res.redirect("/products/tradeUp");
    }

    // Validate country selection.
    if (!validateCountry(country)) {
      req.flash("error", "Please select a valid country.");
      return res.redirect("/products/tradeUp");
    }

    // Require distributor-sharing consent for international customers.
    if (
      validateCountry.isInternational(country) &&
      req.body.confirmPrivacy !== "yes"
    ) {
      req.flash("error", "Please acknowledge our privacy policy to continue.");
      return res.redirect("/products/tradeUp");
    }

    // Sanitize incoming form data.
    name = sanitizeFormField(req, name);
    company = sanitizeFormField(req, company);
    state = sanitizeFormField(req, state);
    country = sanitizeFormField(req, country);
    phone = sanitizeFormField(req, phone);
    email = sanitizeFormField(req, email);
    tradeProduct = sanitizeFormField(req, tradeProduct);
    tradeSerial = sanitizeFormField(req, tradeSerial);
    tradeMessage = sanitizeFormField(req, tradeMessage);

    // Validate required fields and email address on the server.
    if (
      !name.trim() ||
      !company.trim() ||
      !phone.trim() ||
      !validator.isEmail(email) ||
      tradeProduct !== "PQI 380" ||
      !tradeSerial.trim()
    ) {
      req.flash(
        "error",
        "Please complete all required fields and provide a valid email address.",
      );
      return res.redirect("/products/tradeUp");
    }

    // Require a valid reCAPTCHA token.
    const captchaToken = req.body["g-recaptcha-response"];

    if (typeof captchaToken !== "string" || !captchaToken.trim()) {
      req.flash("error", "Please complete the Google reCAPTCHA.");
      return res.redirect("/products/tradeUp");
    }

    // Verify reCAPTCHA before processing the request.
    const captchaValid = await verifyRecaptcha(captchaToken, req.ip);

    if (!captchaValid) {
      req.flash("error", "Failed captcha verification.");
      return res.redirect("/products/tradeUp");
    }

    try {
      let body = `<h2><u>PQI 380 Trade Up Request</u></h2>`;
      body += `<p><strong>From:</strong> ${escapeHtml(name)}<br>`;
      body += `<strong>Company:</strong> ${escapeHtml(company)}<br>`;
      body += `<strong>State:</strong> ${escapeHtml(state)}<br>`;
      body += `<strong>Country:</strong> ${escapeHtml(country)}<br>`;
      body += `<strong>Phone:</strong> ${escapeHtml(phone)}<br>`;
      body += `<strong>Email:</strong> ${escapeHtml(email)}<br>`;
      body += `<strong>Product for Trade:</strong> ${escapeHtml(tradeProduct)}<br>`;
      body += `<strong>Serial Number:</strong> ${escapeHtml(tradeSerial)}`;
      body += `<p><strong>Additional Comments:</strong><br> ${escapeHtml(tradeMessage)}</p>`;

      // setup email data with unicode symbols
      let mailOptions = {
        from: "webforms@transtechsys.com", // sender address
        to: "tapkarian@transtechsys.com, cdavis@transtechsys.com", // list of receivers
        replyTo: email,
        subject: "TransTech Systems Trade Up Request Form", // Subject line
        text: body, // plain text body
        html: body, // html body
      };

      await mailTransporter.sendMail(mailOptions);
      req.flash("success", "Trade Up request has been sent. Thank You!");
    } catch (error) {
      console.error("Trade Up email failed:", error);
      req.flash(
        "error",
        "Unable to send your Trade Up request. Please try again later.",
      );
    }

    return res.redirect("/products/tradeUp");
  },
);

// Consolidated Product Manual Download Form
app.post(
  "/products/productManuals",
  manualDownloadRateLimiter,
  formHoneypot,
  async function (req, res) {
    let {
      manualName,
      name,
      company,
      country,
      email,
      currentCustomer,
      reach,
      businessAddress,
    } = req.body || {};

    if (businessAddress) {
      return res.status(400).send("Invalid form submission.");
    }

    // Sanitize incoming form data.
    manualName = sanitizeFormField(req, manualName);
    name = sanitizeFormField(req, name);
    company = sanitizeFormField(req, company);
    country = sanitizeFormField(req, country);
    email = sanitizeFormField(req, email);
    currentCustomer = sanitizeFormField(req, currentCustomer);
    reach = sanitizeFormField(req, reach);

    // Validate the requested manual.
    if (!manualNames.has(manualName)) {
      return res.status(400).send("Invalid manual selection.");
    }

    // Validate required customer information.
    if (!name || !company || !country || !validator.isEmail(email)) {
      return res.status(400).send("Please provide valid required information.");
    }

    try {
      // Escape customer-provided values before inserting them into HTML.
      let body = `<h2><u>${escapeHtml(manualName)} Download</u></h2>`;
      body += `<p><strong>From:</strong> ${escapeHtml(name)}<br>`;
      body += `<strong>Company:</strong> ${escapeHtml(company)}<br>`;
      body += `<strong>Country:</strong> ${escapeHtml(country)}<br>`;
      body += `<strong>Email:</strong> ${escapeHtml(email)}<br>`;
      body += `<strong>Current Customer:</strong> ${escapeHtml(currentCustomer)}<br>`;
      body += `<strong>How did you hear about us:</strong> ${escapeHtml(reach)}<br>`;

      const mailOptions = {
        from: "webforms@transtechsys.com",
        to: "cdavis@transtechsys.com",
        replyTo: email,
        subject: "TransTech Systems Product Manual Download",
        text: body,
        html: body,
      };

      await mailTransporter.sendMail(mailOptions);

      return res.sendStatus(204);
    } catch (error) {
      console.error("Product Manual notification failed:", error);
      return res.status(500).send("Unable to process your request.");
    }
  },
);

//Europe Homepage
app.get("/europe", (req, res) => {
  res.redirect("https://www.mit-dresden.de");
});

//Europe PQI380
app.get("/europe/pqi380", (req, res) => {
  res.redirect("https://www.mit-dresden.de");
});

//Europe SDG200
app.get("/europe/sdg200", (req, res) => {
  res.redirect("https://www.mit-dresden.de");
});

//404 Page Not Found
app.get("*", function (req, res) {
  res.status(404).render("products/NotFound404", {
    title: "TransTech Systems",
    metaTitle: "Oops! Looks like that page is gone!",
  });
});

// Export the Express application for automated testing.
module.exports = app;

// Start the server only when this file is executed directly.
if (require.main === module) {
  app.listen(port, process.env.IP, function () {
    console.log("Server has started!");
  });
}
