// Vercel Serverless Function for /api/chat (OpenRouter AI Chatbot for Customers & Farmers)
module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ ok: false, error: "OPENROUTER_API_KEY is not configured in Vercel Environment Variables." });
  }

  let body = req.body || {};
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  const { message, history, veggies, role, userName } = body;
  if (!message || !String(message).trim()) {
    return res.status(400).json({ ok: false, error: "Message is required." });
  }

  const vegSummary =
    Array.isArray(veggies) && veggies.length
      ? veggies
          .map(
            (v) =>
              `- ${v.name}: Rs.${v.price}/${v.unit} (Warehouse Stock: ${
                v.stockQty !== undefined ? v.stockQty : 50
              } ${v.unit})`
          )
          .join("\n")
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
  const referer = req.headers.origin || (req.headers.host ? `https://${req.headers.host}` : "https://instant-gross.vercel.app");

  let reply = "";
  let usedModel = primaryModel;

  for (const model of modelsToTry) {
    try {
      const orRes = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": referer,
          "X-Title": "Instant-Gross"
        },
        body: JSON.stringify({ model, messages, max_tokens: 500 })
      });
      const orData = await orRes.json();
      const text =
        orData.choices &&
        orData.choices[0] &&
        orData.choices[0].message &&
        orData.choices[0].message.content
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
      reply = `${matchedVeg.name} is currently Rs. ${matchedVeg.price} per ${matchedVeg.unit} (Warehouse Stock: ${
        matchedVeg.stockQty !== undefined ? matchedVeg.stockQty : 50
      } ${matchedVeg.unit}). You can order it on the Contact/Order page!`;
    } else if (q.includes("price") || q.includes("stock") || q.includes("available") || q.includes("rate") || q.includes("veg")) {
      reply = vegList.length
        ? "Available Warehouse Vegetables:\n" +
          vegList
            .map(
              (v) =>
                `• ${v.name}: Rs.${v.price}/${v.unit} (Stock: ${v.stockQty !== undefined ? v.stockQty : 50} ${v.unit})`
            )
            .join("\n")
        : "Please check the Home page for today's live vegetable prices and stock.";
    } else if (q.includes("farmer") || q.includes("sell")) {
      reply =
        "Farmers can sign up or log in on the Login page -> Farmer Sign Up / Farmer Login, open the Farmer Portal, upload vegetable photos with quantity & asking price, and submit them to Instance-Gross!";
    } else if (q.includes("order") || q.includes("pay") || q.includes("qr")) {
      reply =
        "To order: pick a vegetable on the Home page or Contact/Order page, enter your quantity, and pay via Cash on Delivery or Online UPI QR Code. Service hours: 6:00 AM - 9:00 PM.";
    } else {
      reply =
        "Namaste! You can check today's vegetable prices on the Home page, place orders on the Contact page (6:00 AM - 9:00 PM), or sign up as a Farmer on the Login page.";
    }
    usedModel = "instantgross-fallback";
  }

  return res.status(200).json({ ok: true, reply, model: usedModel });
};
