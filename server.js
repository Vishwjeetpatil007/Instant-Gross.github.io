const http = require("http");
const fs = require("fs");
const path = require("path");

// Load .env if present
const ENV_FILE = path.join(__dirname, ".env");
if (fs.existsSync(ENV_FILE)) {
  fs.readFileSync(ENV_FILE, "utf8")
    .split(/\r?\n/)
    .forEach((line) => {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
      }
    });
}

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, "data");
const UPLOADS_DIR = path.join(ROOT_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const DEFAULT_DB = {
  users: [
    {
      id: "admin-1",
      name: "Instance-Gross Admin",
      email: "admin@instantgross.com",
      phone: "8080502598",
      address: "A.P Hatnoor, Tal-Tasgaon, Dis-Sangli",
      village: "Hatnoor Warehouse HQ",
      password: "admin123",
      role: "admin"
    },
    {
      id: "farmer-1",
      name: "Ramesh Patil",
      email: "farmer@instantgross.com",
      phone: "7385717414",
      address: "Hatnoor, Tal-Tasgaon, Sangli",
      village: "Hatnoor Farm",
      bio: "Growing chemical-free tomatoes, onions, and leafy greens for 10+ years.",
      password: "farmer123",
      role: "farmer"
    },
    {
      id: "cust-1",
      name: "Demo Customer",
      email: "customer@instantgross.com",
      phone: "9876543210",
      address: "Hatnoor, Tasgaon, Sangli",
      password: "customer123",
      role: "customer"
    }
  ],
  farmerOffers: [
    {
      id: "offer-1",
      farmerId: "farmer-1",
      farmerName: "Ramesh Patil",
      farmerPhone: "7385717414",
      farmerVillage: "Hatnoor Farm",
      farmerAddress: "Hatnoor, Tal-Tasgaon, Sangli",
      farmerBio: "Growing chemical-free tomatoes, onions, and leafy greens for 10+ years.",
      vegName: "Fresh Farm Tomatoes",
      quantity: 120,
      unit: "kg",
      askingPrice: 22,
      photo: "tomatoes.jpg",
      notes: "Harvested this morning, Grade A quality.",
      status: "Submitted",
      createdAt: new Date().toLocaleString()
    }
  ],
  veggies: [
    { id: "v1", name: "Tomatoes", price: 30, unit: "kg", stockQty: 80, image: "tomatoes.jpg", sourceFarmer: "Ramesh Patil (Hatnoor Farm)" },
    { id: "v2", name: "Potatoes", price: 40, unit: "kg", stockQty: 100, image: "potatoes.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { id: "v3", name: "Carrots", price: 40, unit: "kg", stockQty: 60, image: "Carrot.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { id: "v4", name: "Onions", price: 30, unit: "kg", stockQty: 150, image: "Onion.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { id: "v5", name: "Raddish", price: 40, unit: "kg", stockQty: 45, image: "Radish.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { id: "v6", name: "Bit-root", price: 40, unit: "kg", stockQty: 40, image: "bitroot.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { id: "v7", name: "Bringels", price: 30, unit: "kg", stockQty: 55, image: "Bringel.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { id: "v8", name: "Coriander", price: 10, unit: "Bunch", stockQty: 90, image: "Coriander.jpg", sourceFarmer: "Instance-Gross Warehouse" }
  ],
  orders: [],
  qrConfig: {
    upiId: "instantgross@upi",
    merchantName: "Instance-Gross Warehouse",
    qrImage: ""
  }
};

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2));
    return JSON.parse(JSON.stringify(DEFAULT_DB));
  }
  const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  if (!db.farmerOffers) {
    db.farmerOffers = DEFAULT_DB.farmerOffers;
    writeDB(db);
  }
  return db;
}

function writeDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function saveDataUrlImage(dataUrl, prefix) {
  if (!dataUrl || typeof dataUrl !== "string") return "";
  if (!dataUrl.startsWith("data:image/")) return dataUrl;
  const match = dataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
  if (!match) return "";
  const ext = match[1] === "jpeg" ? "jpg" : match[1].replace(/[^a-zA-Z0-9]/g, "");
  const fileName = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}.${ext}`;
  const filePath = path.join(UPLOADS_DIR, fileName);
  fs.writeFileSync(filePath, Buffer.from(match[2], "base64"));
  return `uploads/${fileName}`;
}

function sendJSON(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 25 * 1024 * 1024) reject(new Error("Payload too large"));
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".svg": "image/svg+xml"
};

function sanitizeUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    address: u.address,
    village: u.village || "",
    bio: u.bio || "",
    role: u.role === "super_admin" ? "admin" : u.role
  };
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host}`);
  const pathname = decodeURIComponent(urlObj.pathname);

  try {
    // --- AUTH ---
    if (pathname === "/api/auth/login" && req.method === "POST") {
      const { email, password, expectedRole } = await parseBody(req);
      const db = readDB();
      const user = db.users.find(
        (u) => u.email.toLowerCase() === String(email || "").trim().toLowerCase() && u.password === password
      );
      if (!user) return sendJSON(res, 401, { ok: false, error: "Invalid email or password." });
      const normalizedRole = user.role === "super_admin" ? "admin" : user.role;
      if (expectedRole && normalizedRole !== expectedRole) {
        return sendJSON(res, 403, {
          ok: false,
          error: `This account is registered as ${normalizedRole}, not ${expectedRole}.`
        });
      }
      return sendJSON(res, 200, { ok: true, user: sanitizeUser(user) });
    }

    if (pathname === "/api/auth/register-customer" && req.method === "POST") {
      const { name, email, phone, address, password } = await parseBody(req);
      const db = readDB();
      const normalized = String(email || "").trim().toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === normalized)) {
        return sendJSON(res, 400, { ok: false, error: "An account with this email already exists." });
      }
      const newUser = {
        id: "cust-" + Date.now(),
        name: String(name || "").trim(),
        email: normalized,
        phone: String(phone || "").trim(),
        address: String(address || "").trim(),
        password,
        role: "customer"
      };
      db.users.push(newUser);
      writeDB(db);
      return sendJSON(res, 201, { ok: true, user: sanitizeUser(newUser) });
    }

    if (pathname === "/api/auth/register-farmer" && req.method === "POST") {
      const { name, email, phone, village, address, bio, password } = await parseBody(req);
      const db = readDB();
      const normalized = String(email || "").trim().toLowerCase();
      if (db.users.some((u) => u.email.toLowerCase() === normalized)) {
        return sendJSON(res, 400, { ok: false, error: "An account with this email already exists." });
      }
      const newFarmer = {
        id: "farmer-" + Date.now(),
        name: String(name || "").trim(),
        email: normalized,
        phone: String(phone || "").trim(),
        village: String(village || "").trim(),
        address: String(address || "").trim(),
        bio: String(bio || "").trim(),
        password,
        role: "farmer"
      };
      db.users.push(newFarmer);
      writeDB(db);
      return sendJSON(res, 201, { ok: true, user: sanitizeUser(newFarmer) });
    }

    if (pathname === "/api/profile" && req.method === "POST") {
      const { userId, name, phone, address, village, bio } = await parseBody(req);
      const db = readDB();
      const idx = db.users.findIndex((u) => u.id === userId);
      if (idx === -1) return sendJSON(res, 404, { ok: false, error: "User not found." });
      db.users[idx] = {
        ...db.users[idx],
        ...(name !== undefined ? { name } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(address !== undefined ? { address } : {}),
        ...(village !== undefined ? { village } : {}),
        ...(bio !== undefined ? { bio } : {})
      };
      writeDB(db);
      return sendJSON(res, 200, { ok: true, user: sanitizeUser(db.users[idx]) });
    }

    // --- FARMER VEGETABLE OFFERS (Farmer -> Instance-Gross Procurement) ---
    if (pathname === "/api/farmer-offers" && req.method === "GET") {
      const db = readDB();
      const farmerId = urlObj.searchParams.get("farmerId");
      let offers = db.farmerOffers || [];
      if (farmerId) {
        offers = offers.filter((o) => o.farmerId === farmerId);
      }
      return sendJSON(res, 200, { ok: true, offers });
    }

    if (pathname === "/api/farmer-offers" && req.method === "POST") {
      const body = await parseBody(req);
      const db = readDB();
      const farmer = db.users.find((u) => u.id === body.farmerId);
      if (!farmer) return sendJSON(res, 404, { ok: false, error: "Farmer account not found." });
      if (!body.photo) return sendJSON(res, 400, { ok: false, error: "Please upload a photo of your vegetable." });
      const savedPhoto = saveDataUrlImage(body.photo, "offer") || "IG-group2.jpg";
      const newOffer = {
        id: "offer-" + Date.now(),
        farmerId: farmer.id,
        farmerName: farmer.name,
        farmerPhone: farmer.phone,
        farmerVillage: farmer.village || "",
        farmerAddress: farmer.address || "",
        farmerBio: farmer.bio || "",
        vegName: String(body.vegName || "").trim(),
        quantity: Number(body.quantity || 0),
        unit: String(body.unit || "kg").trim(),
        askingPrice: Number(body.askingPrice || 0),
        photo: savedPhoto,
        notes: String(body.notes || "").trim(),
        status: "Submitted",
        createdAt: new Date().toLocaleString()
      };
      db.farmerOffers.unshift(newOffer);
      writeDB(db);
      return sendJSON(res, 201, { ok: true, offer: newOffer });
    }

    if (pathname.match(/^\/api\/farmer-offers\/[^/]+\/buy$/) && req.method === "POST") {
      const offerId = pathname.split("/")[3];
      const { retailPrice } = await parseBody(req);
      const db = readDB();
      const idx = db.farmerOffers.findIndex((o) => o.id === offerId);
      if (idx === -1) return sendJSON(res, 404, { ok: false, error: "Offer not found." });
      const offer = db.farmerOffers[idx];
      offer.status = "Purchased for Warehouse";
      offer.purchasedAt = new Date().toLocaleString();

      const sellingPrice = Number(retailPrice) > 0 ? Number(retailPrice) : Math.max(10, Math.round((offer.askingPrice || 20) * 1.25));
      const newVeg = {
        id: "v-" + Date.now(),
        name: offer.vegName,
        price: sellingPrice,
        unit: offer.unit,
        stockQty: offer.quantity,
        image: offer.photo || "IG-group2.jpg",
        sourceFarmer: `${offer.farmerName} (${offer.farmerVillage || "Farmer"})`
      };
      db.veggies.push(newVeg);
      writeDB(db);
      return sendJSON(res, 200, { ok: true, offer, veggie: newVeg });
    }

    if (pathname.match(/^\/api\/farmer-offers\/[^/]+\/decline$/) && req.method === "POST") {
      const offerId = pathname.split("/")[3];
      const db = readDB();
      const idx = db.farmerOffers.findIndex((o) => o.id === offerId);
      if (idx === -1) return sendJSON(res, 404, { ok: false, error: "Offer not found." });
      db.farmerOffers[idx].status = "Declined";
      writeDB(db);
      return sendJSON(res, 200, { ok: true, offer: db.farmerOffers[idx] });
    }

    // --- WAREHOUSE INVENTORY (veggies) ---
    if (pathname === "/api/veggies" && req.method === "GET") {
      const db = readDB();
      return sendJSON(res, 200, { ok: true, veggies: db.veggies });
    }

    if (pathname === "/api/veggies" && req.method === "POST") {
      const { name, price, unit, stockQty, image, sourceFarmer } = await parseBody(req);
      const db = readDB();
      const savedImage = saveDataUrlImage(image, "veg") || "IG-group2.jpg";
      const newVeg = {
        id: "v-" + Date.now(),
        name: String(name || "").trim(),
        price: Number(price),
        unit: String(unit || "kg").trim(),
        stockQty: Number(stockQty || 50),
        image: savedImage,
        sourceFarmer: sourceFarmer || "Instance-Gross Warehouse"
      };
      db.veggies.push(newVeg);
      writeDB(db);
      return sendJSON(res, 201, { ok: true, veggie: newVeg });
    }

    if (pathname.startsWith("/api/veggies/") && req.method === "PATCH") {
      const id = pathname.split("/").pop();
      const body = await parseBody(req);
      const db = readDB();
      const idx = db.veggies.findIndex((v) => v.id === id);
      if (idx === -1) return sendJSON(res, 404, { ok: false, error: "Vegetable not found." });
      const current = db.veggies[idx];
      const nextImage = body.image ? saveDataUrlImage(body.image, "veg") : current.image;
      db.veggies[idx] = {
        ...current,
        ...(body.name !== undefined && String(body.name).trim() ? { name: String(body.name).trim() } : {}),
        ...(body.price !== undefined && body.price !== "" ? { price: Number(body.price) } : {}),
        ...(body.stockQty !== undefined && body.stockQty !== "" ? { stockQty: Number(body.stockQty) } : {}),
        ...(body.unit !== undefined && String(body.unit).trim() ? { unit: String(body.unit).trim() } : {}),
        image: nextImage || current.image
      };
      writeDB(db);
      return sendJSON(res, 200, { ok: true, veggie: db.veggies[idx] });
    }

    if (pathname.startsWith("/api/veggies/") && req.method === "DELETE") {
      const id = pathname.split("/").pop();
      const db = readDB();
      db.veggies = db.veggies.filter((v) => v.id !== id);
      writeDB(db);
      return sendJSON(res, 200, { ok: true });
    }

    // --- CUSTOMER ORDERS (Distributed from Warehouse) ---
    if (pathname === "/api/orders" && req.method === "GET") {
      const db = readDB();
      const customerId = urlObj.searchParams.get("customerId");
      const customerEmail = urlObj.searchParams.get("customerEmail");
      let orders = db.orders;
      if (customerId || customerEmail) {
        orders = orders.filter(
          (o) =>
            (customerId && o.customerId === customerId) ||
            (customerEmail && o.customerEmail && o.customerEmail.toLowerCase() === customerEmail.toLowerCase())
        );
      }
      return sendJSON(res, 200, { ok: true, orders });
    }

    if (pathname === "/api/orders" && req.method === "POST") {
      const body = await parseBody(req);
      const db = readDB();
      const newOrder = {
        id: "ORD-" + Math.floor(100000 + Math.random() * 900000),
        customerId: body.customerId || null,
        customerEmail: body.customerEmail || "",
        customerName: body.customerName,
        mobile: body.mobile,
        address: body.address,
        vegetable: body.vegetable,
        qtyKg: body.qtyKg || "",
        qtyBunch: body.qtyBunch || "",
        totalAmount: body.totalAmount || 0,
        paymentType: body.paymentType,
        paymentStatus: body.paymentType === "online" ? "Paid (QR)" : "Cash on Delivery",
        transactionId: body.transactionId || "",
        status: "Pending",
        adminNote: "",
        createdAt: new Date().toLocaleString()
      };
      db.orders.unshift(newOrder);
      writeDB(db);
      return sendJSON(res, 201, { ok: true, order: newOrder });
    }

    if (pathname.startsWith("/api/orders/") && req.method === "PATCH") {
      const orderId = pathname.split("/").pop();
      const updates = await parseBody(req);
      const db = readDB();
      const idx = db.orders.findIndex((o) => o.id === orderId);
      if (idx === -1) return sendJSON(res, 404, { ok: false, error: "Order not found." });
      db.orders[idx] = { ...db.orders[idx], ...updates, updatedAt: new Date().toLocaleString() };
      writeDB(db);
      return sendJSON(res, 200, { ok: true, order: db.orders[idx] });
    }

    // --- CENTRAL WAREHOUSE PAYMENT QR ---
    if (pathname === "/api/qr" && req.method === "GET") {
      const db = readDB();
      return sendJSON(res, 200, { ok: true, qrConfig: db.qrConfig });
    }

    if (pathname === "/api/qr" && req.method === "POST") {
      const { upiId, merchantName, qrImage } = await parseBody(req);
      const db = readDB();
      const savedQr = qrImage ? saveDataUrlImage(qrImage, "qr") : qrImage;
      if (upiId !== undefined) db.qrConfig.upiId = upiId;
      if (merchantName !== undefined) db.qrConfig.merchantName = merchantName;
      if (qrImage !== undefined) db.qrConfig.qrImage = savedQr;
      writeDB(db);
      return sendJSON(res, 200, { ok: true, qrConfig: db.qrConfig });
    }

    // --- AI CHATBOT (OpenRouter for Customers & Farmers) ---
    if (pathname === "/api/chat" && req.method === "POST") {
      const apiKey = process.env.OPENROUTER_API_KEY;
      if (!apiKey) {
        return sendJSON(res, 500, { ok: false, error: "OPENROUTER_API_KEY is not configured in .env." });
      }
      const { message, history, veggies, role, userName } = await parseBody(req);
      if (!message || !String(message).trim()) {
        return sendJSON(res, 400, { ok: false, error: "Message is required." });
      }

      const vegSummary = Array.isArray(veggies) && veggies.length
        ? veggies.map((v) => `- ${v.name}: Rs.${v.price}/${v.unit} (Warehouse Stock: ${v.stockQty !== undefined ? v.stockQty : 50} ${v.unit})`).join("\n")
        : "Tomatoes, Potatoes, Carrots, Onions, Raddish, Bit-root, Bringels, Coriander (see Home page for live prices).";

      const systemPrompt = `You are the helpful AI Assistant for "Instant-Gross" (also called Instance-Gross), a rural-to-village fresh vegetable platform in Hatnoor, Tal-Tasgaon, Dist-Sangli.
Current user: ${userName || "Guest"} (Role: ${role || "visitor"}).

Business Model:
- Instant-Gross buys fresh vegetables in bulk from local farmers, stores them in its company warehouse, and delivers them to villages based on customer orders.
- Service Hours: 6:00 AM to 9:00 PM.
- Contact numbers: 8080502598, 7385717414, 9730657435, 9284424789 | Email: instantgross@gmail.com.

For Customers:
- Browse available warehouse vegetables on the Home page (index.html).
- Place an order on the Contact/Order page (InstantContact.html) and pay via Cash on Delivery or Online UPI QR Code.
- Sign up / Log in on login.html to track order status (Pending -> Accepted -> Completed) in their Profile (profile.html).

For Farmers:
- Sign up / Log in as a Farmer on login.html to open the Farmer Portal (farmer.html).
- Farmers introduce their farm/village and submit available bulk vegetables with photos, quantity, and asking wholesale price.
- Admin reviews submissions and buys them for the company warehouse ("Purchased for Warehouse").

Live Warehouse Inventory:
${vegSummary}

Rules:
- Keep answers concise, friendly, and accurate to the facts above.
- Reply in the same language the user writes in (English, Marathi, or Hindi).`;

      const messages = [
        { role: "system", content: systemPrompt },
        ...(Array.isArray(history) ? history.slice(-6) : []),
        { role: "user", content: String(message).trim() }
      ];

      const primaryModel = process.env.OPENROUTER_MODEL || "openrouter/free";
      const modelsToTry = [primaryModel, primaryModel, "recursive/flint-v1.1:free"];
      let reply = "";
      let usedModel = primaryModel;

      for (const model of modelsToTry) {
        try {
          const orRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${apiKey}`,
              "Content-Type": "application/json",
              "HTTP-Referer": "http://localhost:3000",
              "X-Title": "Instant-Gross"
            },
            body: JSON.stringify({ model, messages, max_tokens: 500 })
          });
          const orData = await orRes.json();
          const text = orData.choices && orData.choices[0] && orData.choices[0].message && orData.choices[0].message.content
            ? orData.choices[0].message.content.trim()
            : "";
          if (orRes.ok && text) {
            reply = text;
            usedModel = orData.model || model;
            break;
          }
        } catch {
          // try next model
        }
      }

      // Graceful local fallback if OpenRouter free pool is temporarily busy
      if (!reply) {
        const q = String(message).toLowerCase();
        const vegList = Array.isArray(veggies) ? veggies : [];
        const matchedVeg = vegList.find((v) => q.includes(v.name.toLowerCase().replace(/s$/, "")));
        if (matchedVeg) {
          reply = `${matchedVeg.name} is currently Rs. ${matchedVeg.price} per ${matchedVeg.unit} (Warehouse Stock: ${matchedVeg.stockQty !== undefined ? matchedVeg.stockQty : 50} ${matchedVeg.unit}). You can order it on the Contact/Order page!`;
        } else if (q.includes("price") || q.includes("stock") || q.includes("available") || q.includes("rate") || q.includes("veg")) {
          reply = vegList.length
            ? "Available Warehouse Vegetables:\n" + vegList.map((v) => `• ${v.name}: Rs.${v.price}/${v.unit} (Stock: ${v.stockQty !== undefined ? v.stockQty : 50} ${v.unit})`).join("\n")
            : "Please check the Home page for today's live vegetable prices and stock.";
        } else if (q.includes("farmer") || q.includes("sell")) {
          reply = "Farmers can sign up or log in on the Login page -> Farmer Sign Up / Farmer Login, open the Farmer Portal, upload vegetable photos with quantity & asking price, and submit them to Instance-Gross!";
        } else if (q.includes("order") || q.includes("pay") || q.includes("qr")) {
          reply = "To order: pick a vegetable on the Home page or Contact/Order page, enter your quantity, and pay via Cash on Delivery or Online UPI QR Code. Service hours: 6:00 AM - 9:00 PM.";
        } else {
          reply = "Namaste! You can check today's vegetable prices on the Home page, place orders on the Contact page (6:00 AM - 9:00 PM), or sign up as a Farmer on the Login page.";
        }
        usedModel = "instantgross-fallback";
      }
      return sendJSON(res, 200, { ok: true, reply, model: usedModel });
    }

    // --- STATIC FILE SERVING ---
    const relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    const safePath = path.normalize(path.join(ROOT_DIR, relPath));
    if (!safePath.startsWith(ROOT_DIR)) {
      res.writeHead(403);
      return res.end("Forbidden");
    }

    if (fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
      const ext = path.extname(safePath).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
        "Cache-Control": "no-store, no-cache, must-revalidate"
      });
      return fs.createReadStream(safePath).pipe(res);
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not Found");
  } catch (err) {
    sendJSON(res, 500, { ok: false, error: err.message || "Server error" });
  }
});

server.listen(PORT, () => {
  console.log(`Instant-Gross Node.js server running at http://localhost:${PORT}`);
});
