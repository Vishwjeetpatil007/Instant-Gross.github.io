// Shared client-side Firebase Auth + Cloud Firestore store for Instant-Gross
(function () {
  const SESSION_KEY = "ig_session";

  const firebaseConfig = {
    apiKey: "AIzaSyBeZyp7wxKbizzY5fTCrg2vkoABylEuHZE",
    authDomain: "instance-gross.firebaseapp.com",
    projectId: "instance-gross",
    storageBucket: "instance-gross.firebasestorage.app",
    messagingSenderId: "976090478495",
    appId: "1:976090478495:web:672c143fc5ba07da456faa",
    measurementId: "G-6PJ21YD66J"
  };

  const DEMO_ACCOUNTS = {
    "admin@instantgross.com": {
      password: "admin123",
      profile: {
        name: "Instance-Gross Admin",
        email: "admin@instantgross.com",
        phone: "8080502598",
        address: "A.P Hatnoor, Tal-Tasgaon, Dis-Sangli",
        village: "Hatnoor Warehouse HQ",
        role: "admin"
      }
    },
    "farmer@instantgross.com": {
      password: "farmer123",
      profile: {
        name: "Ramesh Patil",
        email: "farmer@instantgross.com",
        phone: "7385717414",
        address: "Hatnoor, Tal-Tasgaon, Sangli",
        village: "Hatnoor Farm",
        bio: "Growing chemical-free tomatoes, onions, and leafy greens for 10+ years.",
        role: "farmer"
      }
    },
    "customer@instantgross.com": {
      password: "customer123",
      profile: {
        name: "Demo Customer",
        email: "customer@instantgross.com",
        phone: "9876543210",
        address: "Hatnoor, Tasgaon, Sangli",
        role: "customer"
      }
    }
  };

  const DEFAULT_VEGGIES = [
    { name: "Tomatoes", price: 30, unit: "kg", stockQty: 80, image: "tomatoes.jpg", sourceFarmer: "Ramesh Patil (Hatnoor Farm)" },
    { name: "Potatoes", price: 40, unit: "kg", stockQty: 100, image: "potatoes.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { name: "Carrots", price: 40, unit: "kg", stockQty: 60, image: "Carrot.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { name: "Onions", price: 30, unit: "kg", stockQty: 150, image: "Onion.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { name: "Raddish", price: 40, unit: "kg", stockQty: 45, image: "Radish.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { name: "Bit-root", price: 40, unit: "kg", stockQty: 40, image: "bitroot.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { name: "Bringels", price: 30, unit: "kg", stockQty: 55, image: "Bringel.jpg", sourceFarmer: "Instance-Gross Warehouse" },
    { name: "Coriander", price: 10, unit: "Bunch", stockQty: 90, image: "Coriander.jpg", sourceFarmer: "Instance-Gross Warehouse" }
  ];

  let fb = null;
  const fbReady = (async () => {
    const [appMod, authMod, fsMod] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js")
    ]);
    const app = appMod.initializeApp(firebaseConfig);
    const auth = authMod.getAuth(app);
    const db = fsMod.getFirestore(app);
    fb = { app, auth, db, ...authMod, ...fsMod };
    return fb;
  })();

  // Compress uploaded data-URL images so they fit comfortably in Firestore documents
  function compressImageDataUrl(dataUrl, maxDim = 520, quality = 0.72) {
    return new Promise((resolve) => {
      if (!dataUrl || typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
        return resolve(dataUrl || "");
      }
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  let seedPromise = null;
  async function ensureSeeded() {
    if (seedPromise) return seedPromise;
    seedPromise = (async () => {
      const { db, doc, getDoc, setDoc, collection, getDocs, addDoc } = await fbReady;
      const metaRef = doc(db, "settings", "meta");
      const metaSnap = await getDoc(metaRef);
      if (metaSnap.exists()) return;

      const vegSnap = await getDocs(collection(db, "veggies"));
      if (vegSnap.empty) {
        for (const v of DEFAULT_VEGGIES) {
          await addDoc(collection(db, "veggies"), v);
        }
      }

      const offerSnap = await getDocs(collection(db, "farmerOffers"));
      if (offerSnap.empty) {
        await addDoc(collection(db, "farmerOffers"), {
          farmerId: "demo-farmer",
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
        });
      }

      const qrRef = doc(db, "settings", "qrConfig");
      const qrSnap = await getDoc(qrRef);
      if (!qrSnap.exists()) {
        await setDoc(qrRef, {
          upiId: "instantgross@upi",
          merchantName: "Instance-Gross Warehouse",
          qrImage: ""
        });
      }

      await setDoc(metaRef, { seeded: true, seededAt: new Date().toISOString() });
    })().catch((err) => {
      console.warn("Firestore seed check:", err.message);
    });
    return seedPromise;
  }

  function friendlyAuthError(err) {
    const code = err && err.code ? err.code : "";
    if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
      return "Invalid email or password.";
    }
    if (code === "auth/email-already-in-use") {
      return "An account with this email already exists.";
    }
    if (code === "auth/weak-password") {
      return "Password should be at least 6 characters.";
    }
    if (code === "auth/operation-not-allowed") {
      return "Enable Email/Password sign-in in Firebase Console -> Authentication -> Sign-in method.";
    }
    return err.message || "Authentication failed.";
  }

  window.IGStore = {
    getSession() {
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    },
    setSession(user) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(user));
    },
    logout() {
      localStorage.removeItem(SESSION_KEY);
      fbReady.then(({ auth, signOut }) => signOut(auth)).catch(() => {});
    },

    async resetPassword(email) {
      try {
        const { auth, sendPasswordResetEmail } = await fbReady;
        const normalized = String(email || "").trim().toLowerCase();
        if (!normalized) return { ok: false, error: "Please enter your email address first." };
        await sendPasswordResetEmail(auth, normalized);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: friendlyAuthError(err) };
      }
    },

    async login(email, password, expectedRole) {
      try {
        const { auth, db, signInWithEmailAndPassword, createUserWithEmailAndPassword, doc, getDoc, setDoc } = await fbReady;
        const normalized = String(email || "").trim().toLowerCase();
        let cred;
        try {
          cred = await signInWithEmailAndPassword(auth, normalized, password);
        } catch (err) {
          const demo = DEMO_ACCOUNTS[normalized];
          if (demo && demo.password === password) {
            cred = await createUserWithEmailAndPassword(auth, normalized, password);
            await setDoc(doc(db, "users", cred.user.uid), demo.profile);
          } else {
            return { ok: false, error: friendlyAuthError(err) };
          }
        }

        const userSnap = await getDoc(doc(db, "users", cred.user.uid));
        let profile = userSnap.exists() ? userSnap.data() : null;
        if (!profile && DEMO_ACCOUNTS[normalized]) {
          profile = DEMO_ACCOUNTS[normalized].profile;
          await setDoc(doc(db, "users", cred.user.uid), profile);
        }
        if (!profile) {
          profile = {
            name: cred.user.email.split("@")[0],
            email: cred.user.email,
            phone: "",
            address: "",
            role: expectedRole || "customer"
          };
        }
        if (expectedRole && profile.role !== expectedRole) {
          return {
            ok: false,
            error: `This account is registered as ${profile.role}, not ${expectedRole}.`
          };
        }
        const sessionUser = { id: cred.user.uid, ...profile };
        this.setSession(sessionUser);
        return { ok: true, user: sessionUser };
      } catch (err) {
        return { ok: false, error: friendlyAuthError(err) };
      }
    },

    async registerCustomer({ name, email, phone, address, password }) {
      try {
        const { auth, db, createUserWithEmailAndPassword, doc, setDoc } = await fbReady;
        const normalized = String(email || "").trim().toLowerCase();
        const cred = await createUserWithEmailAndPassword(auth, normalized, password);
        const profile = {
          name: String(name || "").trim(),
          email: normalized,
          phone: String(phone || "").trim(),
          address: String(address || "").trim(),
          role: "customer",
          createdAt: new Date().toLocaleString()
        };
        await setDoc(doc(db, "users", cred.user.uid), profile);
        const sessionUser = { id: cred.user.uid, ...profile };
        this.setSession(sessionUser);
        return { ok: true, user: sessionUser };
      } catch (err) {
        return { ok: false, error: friendlyAuthError(err) };
      }
    },

    async registerFarmer({ name, email, phone, village, address, bio, password }) {
      try {
        const { auth, db, createUserWithEmailAndPassword, doc, setDoc } = await fbReady;
        const normalized = String(email || "").trim().toLowerCase();
        const cred = await createUserWithEmailAndPassword(auth, normalized, password);
        const profile = {
          name: String(name || "").trim(),
          email: normalized,
          phone: String(phone || "").trim(),
          village: String(village || "").trim(),
          address: String(address || "").trim(),
          bio: String(bio || "").trim(),
          role: "farmer",
          createdAt: new Date().toLocaleString()
        };
        await setDoc(doc(db, "users", cred.user.uid), profile);
        const sessionUser = { id: cred.user.uid, ...profile };
        this.setSession(sessionUser);
        return { ok: true, user: sessionUser };
      } catch (err) {
        return { ok: false, error: friendlyAuthError(err) };
      }
    },

    async updateProfile(userId, updates) {
      const { db, doc, updateDoc, getDoc } = await fbReady;
      const ref = doc(db, "users", userId);
      await updateDoc(ref, updates);
      const snap = await getDoc(ref);
      const user = { id: userId, ...(snap.exists() ? snap.data() : updates) };
      this.setSession(user);
      return user;
    },

    // --- Farmer Offers -> Instance-Gross Warehouse ---
    async getFarmerOffers(farmerId) {
      await ensureSeeded();
      const { db, collection, getDocs, query, where } = await fbReady;
      const col = collection(db, "farmerOffers");
      const q = farmerId ? query(col, where("farmerId", "==", farmerId)) : col;
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      return list.sort((a, b) => (b.createdAtTs || 0) - (a.createdAtTs || 0));
    },

    async submitFarmerOffer(payload) {
      try {
        const { db, collection, addDoc } = await fbReady;
        const session = this.getSession();
        if (!session) return { ok: false, error: "Please log in first." };
        if (!payload.photo) return { ok: false, error: "Please upload a photo of your vegetable." };
        const compressedPhoto = await compressImageDataUrl(payload.photo);
        const offer = {
          farmerId: payload.farmerId || session.id,
          farmerName: session.name || "",
          farmerPhone: session.phone || "",
          farmerVillage: session.village || "",
          farmerAddress: session.address || "",
          farmerBio: session.bio || "",
          vegName: String(payload.vegName || "").trim(),
          quantity: Number(payload.quantity || 0),
          unit: String(payload.unit || "kg").trim(),
          askingPrice: Number(payload.askingPrice || 0),
          photo: compressedPhoto || "IG-group2.jpg",
          notes: String(payload.notes || "").trim(),
          status: "Submitted",
          createdAt: new Date().toLocaleString(),
          createdAtTs: Date.now()
        };
        const ref = await addDoc(collection(db, "farmerOffers"), offer);
        return { ok: true, offer: { id: ref.id, ...offer } };
      } catch (err) {
        return { ok: false, error: err.message || "Failed to submit offer." };
      }
    },

    async buyFarmerOffer(offerId, retailPrice) {
      try {
        const { db, doc, getDoc, updateDoc, collection, addDoc } = await fbReady;
        const offerRef = doc(db, "farmerOffers", offerId);
        const snap = await getDoc(offerRef);
        if (!snap.exists()) return { ok: false, error: "Offer not found." };
        const offer = snap.data();
        const purchasedAt = new Date().toLocaleString();
        await updateDoc(offerRef, { status: "Purchased for Warehouse", purchasedAt });

        const sellingPrice =
          Number(retailPrice) > 0
            ? Number(retailPrice)
            : Math.max(10, Math.round((offer.askingPrice || 20) * 1.25));
        const newVeg = {
          name: offer.vegName,
          price: sellingPrice,
          unit: offer.unit,
          stockQty: offer.quantity,
          image: offer.photo || "IG-group2.jpg",
          sourceFarmer: `${offer.farmerName} (${offer.farmerVillage || "Farmer"})`
        };
        const vegRef = await addDoc(collection(db, "veggies"), newVeg);
        return { ok: true, offer: { id: offerId, ...offer, status: "Purchased for Warehouse" }, veggie: { id: vegRef.id, ...newVeg } };
      } catch (err) {
        return { ok: false, error: err.message || "Failed to purchase offer." };
      }
    },

    async declineFarmerOffer(offerId) {
      const { db, doc, updateDoc } = await fbReady;
      await updateDoc(doc(db, "farmerOffers", offerId), { status: "Declined" });
      return { ok: true };
    },

    // --- Warehouse Inventory ---
    async getVeggies() {
      await ensureSeeded();
      const { db, collection, getDocs } = await fbReady;
      const snap = await getDocs(collection(db, "veggies"));
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    async addVeggie(payload) {
      const { db, collection, addDoc } = await fbReady;
      const compressed = await compressImageDataUrl(payload.image);
      const newVeg = {
        name: String(payload.name || "").trim(),
        price: Number(payload.price),
        unit: String(payload.unit || "kg").trim(),
        stockQty: Number(payload.stockQty || 50),
        image: compressed || "IG-group2.jpg",
        sourceFarmer: payload.sourceFarmer || "Instance-Gross Warehouse"
      };
      const ref = await addDoc(collection(db, "veggies"), newVeg);
      return { id: ref.id, ...newVeg };
    },

    async updateVeggie(id, updates) {
      try {
        const { db, doc, updateDoc, getDoc } = await fbReady;
        const next = {
          ...(updates.name !== undefined && String(updates.name).trim() ? { name: String(updates.name).trim() } : {}),
          ...(updates.price !== undefined && updates.price !== "" ? { price: Number(updates.price) } : {}),
          ...(updates.stockQty !== undefined && updates.stockQty !== "" ? { stockQty: Number(updates.stockQty) } : {}),
          ...(updates.unit !== undefined && String(updates.unit).trim() ? { unit: String(updates.unit).trim() } : {})
        };
        if (updates.image) {
          next.image = await compressImageDataUrl(updates.image);
        }
        const ref = doc(db, "veggies", id);
        await updateDoc(ref, next);
        const snap = await getDoc(ref);
        return { ok: true, veggie: { id, ...snap.data() } };
      } catch (err) {
        return { ok: false, error: err.message || "Failed to update vegetable." };
      }
    },

    async deleteVeggie(id) {
      const { db, doc, deleteDoc } = await fbReady;
      await deleteDoc(doc(db, "veggies", id));
      return { ok: true };
    },

    // --- Customer Orders ---
    async getOrders() {
      const { db, collection, getDocs } = await fbReady;
      const snap = await getDocs(collection(db, "orders"));
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      return list.sort((a, b) => (b.createdAtTs || 0) - (a.createdAtTs || 0));
    },

    async getOrdersByCustomer(customerId, customerEmail) {
      const all = await this.getOrders();
      return all.filter(
        (o) =>
          (customerId && o.customerId === customerId) ||
          (customerEmail && o.customerEmail && o.customerEmail.toLowerCase() === customerEmail.toLowerCase())
      );
    },

    async placeOrder(orderData) {
      const { db, doc, setDoc } = await fbReady;
      const session = this.getSession();
      const orderId = "ORD-" + Math.floor(100000 + Math.random() * 900000);
      const newOrder = {
        customerId: session ? session.id : null,
        customerEmail: session ? session.email : "",
        customerName: orderData.customerName,
        mobile: orderData.mobile,
        address: orderData.address,
        vegetable: orderData.vegetable,
        qtyKg: orderData.qtyKg || "",
        qtyBunch: orderData.qtyBunch || "",
        totalAmount: orderData.totalAmount || 0,
        paymentType: orderData.paymentType,
        paymentStatus: orderData.paymentType === "online" ? "Paid (QR)" : "Cash on Delivery",
        transactionId: orderData.transactionId || "",
        status: "Pending",
        adminNote: "",
        createdAt: new Date().toLocaleString(),
        createdAtTs: Date.now()
      };
      await setDoc(doc(db, "orders", orderId), newOrder);
      return { id: orderId, ...newOrder };
    },

    async updateOrder(orderId, updates) {
      const { db, doc, updateDoc, getDoc } = await fbReady;
      const ref = doc(db, "orders", orderId);
      await updateDoc(ref, { ...updates, updatedAt: new Date().toLocaleString() });
      const snap = await getDoc(ref);
      return { id: orderId, ...snap.data() };
    },

    // --- Central Warehouse Payment QR ---
    async getQRConfig() {
      await ensureSeeded();
      const { db, doc, getDoc } = await fbReady;
      const snap = await getDoc(doc(db, "settings", "qrConfig"));
      return snap.exists()
        ? snap.data()
        : { upiId: "instantgross@upi", merchantName: "Instance-Gross Warehouse", qrImage: "" };
    },

    async saveQRConfig(config) {
      const { db, doc, setDoc } = await fbReady;
      const current = await this.getQRConfig();
      const next = { ...current, ...config };
      if (config.qrImage) {
        next.qrImage = await compressImageDataUrl(config.qrImage, 420, 0.8);
      }
      await setDoc(doc(db, "settings", "qrConfig"), next);
      return { ok: true, qrConfig: next };
    },

    renderNavAuth(navId = "navMenu") {
      const nav = document.getElementById(navId);
      if (!nav) return;
      const existing = nav.querySelector(".nav-auth-link");
      if (existing) existing.remove();

      const session = this.getSession();
      const link = document.createElement("a");
      link.className = "nav-auth-link";
      if (!session) {
        link.href = "login.html";
        link.textContent = "Login";
      } else if (session.role === "admin") {
        link.href = "admin.html";
        link.textContent = "Admin Panel";
      } else if (session.role === "farmer") {
        link.href = "farmer.html";
        link.textContent = "Farmer Portal";
      } else {
        link.href = "profile.html";
        link.textContent = "Profile (" + session.name.split(" ")[0] + ")";
      }
      nav.appendChild(link);
    },

    async askChatbot(message, history) {
      const veggies = await this.getVeggies().catch(() => []);
      const session = this.getSession();
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          history,
          veggies,
          role: session ? session.role : "visitor",
          userName: session ? session.name : "Guest"
        })
      });
      return res.json();
    },

    initMobileNav() {
      const header = document.querySelector(".head");
      const nav = document.getElementById("navMenu");
      if (!header || !nav) return;

      let toggle = document.getElementById("nav-toggle");
      if (!toggle) {
        toggle = document.createElement("div");
        toggle.id = "nav-toggle";
        toggle.className = "nav-toggle";
        toggle.innerHTML = "<div></div><div></div><div></div>";
        header.insertBefore(toggle, nav);
      }

      if (!toggle.dataset.bound) {
        toggle.dataset.bound = "1";
        toggle.addEventListener("click", () => {
          nav.classList.toggle("open");
        });
        nav.addEventListener("click", (e) => {
          if (e.target.tagName === "A") nav.classList.remove("open");
        });
      }
    },

    initChatbotWidget() {
      const pathName = window.location.pathname.toLowerCase();
      if (pathName.endsWith("admin.html") || document.getElementById("ig-chat-launcher")) return;

      const style = document.createElement("style");
      style.textContent = `
        #ig-chat-launcher {
          position: fixed; right: 20px; bottom: 20px; z-index: 9999;
          background: #28a745; color: #fff; border: none; border-radius: 999px;
          padding: 12px 18px; font-size: 15px; font-weight: 700; cursor: pointer;
          box-shadow: 0 4px 16px rgba(0,0,0,0.25); transition: transform 0.2s;
        }
        #ig-chat-launcher:hover { transform: scale(1.05); background: #218838; }
        #ig-chat-box {
          position: fixed; right: 20px; bottom: 76px; z-index: 9999;
          width: 340px; max-width: calc(100vw - 32px); height: 460px; max-height: 75vh;
          background: #fff; border: 1px solid #4CAF50; border-radius: 16px;
          box-shadow: 0 8px 28px rgba(0,0,0,0.22); display: none; flex-direction: column; overflow: hidden;
          font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
        }
        #ig-chat-header {
          background: #4CAF50; color: #fff; padding: 12px 14px;
          display: flex; justify-content: space-between; align-items: center; font-weight: 700;
        }
        #ig-chat-header button {
          background: transparent; border: none; color: #fff; font-size: 18px; cursor: pointer;
        }
        #ig-chat-chips {
          display: flex; gap: 6px; flex-wrap: wrap; padding: 8px 10px;
          background: #f5fff5; border-bottom: 1px solid #e0eee0;
        }
        .ig-chip {
          background: #fff; color: #2e4e1c; border: 1px solid #4CAF50; border-radius: 999px;
          padding: 4px 10px; font-size: 12px; cursor: pointer; font-weight: 600;
        }
        .ig-chip:hover { background: #4CAF50; color: #fff; }
        #ig-chat-messages {
          flex: 1; padding: 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px;
          background: #fffdf5; font-size: 14px;
        }
        .ig-msg {
          max-width: 85%; padding: 8px 12px; border-radius: 12px; line-height: 1.4; white-space: pre-wrap;
        }
        .ig-msg-bot { background: #e8f5e9; color: #1b5e20; align-self: flex-start; }
        .ig-msg-user { background: #28a745; color: #fff; align-self: flex-end; }
        #ig-chat-form {
          display: flex; gap: 6px; padding: 10px; border-top: 1px solid #e0eee0; background: #fff;
        }
        #ig-chat-input {
          flex: 1; padding: 8px 10px; border: 1px solid #4CAF50; border-radius: 8px; font-size: 14px;
        }
        #ig-chat-send {
          background: #28a745; color: #fff; border: none; border-radius: 8px;
          padding: 8px 14px; font-weight: 600; cursor: pointer;
        }
      `;
      document.head.appendChild(style);

      const launcher = document.createElement("button");
      launcher.id = "ig-chat-launcher";
      launcher.type = "button";
      launcher.textContent = "💬 Ask Instant-Gross";

      const box = document.createElement("div");
      box.id = "ig-chat-box";
      box.innerHTML = `
        <div id="ig-chat-header">
          <span>🌿 Instant-Gross Assistant</span>
          <button type="button" id="ig-chat-close" aria-label="Close chat">&times;</button>
        </div>
        <div id="ig-chat-chips">
          <button type="button" class="ig-chip" data-q="What vegetables and prices are available today?">🥦 Prices & Stock</button>
          <button type="button" class="ig-chip" data-q="How do I place an order and pay?">📦 How to Order</button>
          <button type="button" class="ig-chip" data-q="How can a farmer sell vegetables to Instant-Gross?">🌾 Sell as Farmer</button>
        </div>
        <div id="ig-chat-messages">
          <div class="ig-msg ig-msg-bot">Namaste! 👋 I am the Instant-Gross AI Assistant. Ask me about today's vegetable prices, placing an order, or selling produce as a farmer (English, Marathi, or Hindi)!</div>
        </div>
        <form id="ig-chat-form">
          <input type="text" id="ig-chat-input" placeholder="Ask a question..." autocomplete="off" required />
          <button type="submit" id="ig-chat-send">Send</button>
        </form>
      `;

      document.body.appendChild(launcher);
      document.body.appendChild(box);

      const messagesEl = document.getElementById("ig-chat-messages");
      const inputEl = document.getElementById("ig-chat-input");
      const history = [];

      function addBubble(text, who) {
        const div = document.createElement("div");
        div.className = "ig-msg " + (who === "user" ? "ig-msg-user" : "ig-msg-bot");
        div.textContent = text;
        messagesEl.appendChild(div);
        messagesEl.scrollTop = messagesEl.scrollHeight;
        return div;
      }

      async function sendQuestion(text) {
        const q = text.trim();
        if (!q) return;
        addBubble(q, "user");
        inputEl.value = "";
        const typing = addBubble("Thinking...", "bot");
        try {
          const res = await window.IGStore.askChatbot(q, history);
          if (res.ok && res.reply) {
            typing.textContent = res.reply;
            history.push({ role: "user", content: q }, { role: "assistant", content: res.reply });
          } else {
            typing.textContent = "Sorry, I couldn't reply right now: " + (res.error || "Please try again.");
          }
        } catch (err) {
          typing.textContent = "Network error while contacting assistant.";
        }
      }

      launcher.addEventListener("click", () => {
        box.style.display = box.style.display === "flex" ? "none" : "flex";
        if (box.style.display === "flex") inputEl.focus();
      });

      document.getElementById("ig-chat-close").addEventListener("click", () => {
        box.style.display = "none";
      });

      box.querySelectorAll(".ig-chip").forEach((chip) => {
        chip.addEventListener("click", () => sendQuestion(chip.dataset.q));
      });

      document.getElementById("ig-chat-form").addEventListener("submit", (e) => {
        e.preventDefault();
        sendQuestion(inputEl.value);
      });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      window.IGStore.initMobileNav();
      window.IGStore.initChatbotWidget();
    });
  } else {
    window.IGStore.initMobileNav();
    window.IGStore.initChatbotWidget();
  }
})();
