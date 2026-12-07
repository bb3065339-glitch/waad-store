// ==========================================================================
// وعد للإكسسوارات — متجر + حساب + سلة + طلبات
// ==========================================================================
import { firebaseConfig, GOVERNORATES, STATUS_LABELS, money } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithPopup, GoogleAuthProvider,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, collection, getDocs, doc, getDoc, setDoc, addDoc,
  query, where, orderBy, limit, serverTimestamp, updateDoc
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// ---------- seed: المنتجات الأصلية من الموقع القديم ----------
const SEED = [
  { name:"طقم أساور مسمار", cat:"أساور", price:150, img:"p1.webp", desc:"ثلاثة أساور ذهبية اللون: سوار مسمار وسوار لوف وسوار سلسلة مسطحة." },
  { name:"سوار وخاتم مسمار بفصوص", cat:"أطقم", price:125, img:"p2.webp", desc:"سوار وخاتم بتصميم المسمار مع فصوص لامعة." },
  { name:"عقد نجمة بفصوص لامعة", cat:"عقود", price:100, img:"p3.webp", desc:"عقد بدلاية نجمة مرصّعة بفصوص لامعة على سلسلة رفيعة." },
  { name:"عقد سبيكة الألماس", cat:"عقود", price:100, img:"p4.webp", desc:"عقد بدلاية على شكل سبيكة منقوش عليها رمز الألماس." },
  { name:"عقد نجمة ذهبية بسلسلة", cat:"عقود", price:100, img:"p5.webp", desc:"عقد بدلاية نجمة ذهبية على سلسلة كوبية." },
  { name:"خاتم عملة بفصوص", cat:"خواتم", price:50, img:"p6.webp", desc:"خاتم بعملة ذهبية محاطة بفصوص لامعة." },
  { name:"طقم خواتم مع علبة وردي", cat:"خواتم", price:150, img:"p7.webp", desc:"طقم خواتم بتصاميم مختلفة في علبة مبطّنة وردية." },
  { name:"طقم عقد وخاتم بفصوص ملونة", cat:"أطقم", price:180, img:"p8.webp", desc:"طقم عقد وخاتم بتصميم زهرة بفصوص حمراء وخضراء." },
  { name:"سوار زهور أسود", cat:"أساور", price:100, img:"p9.webp", desc:"سوار سلسلة بخمس زهور سوداء بإطار ذهبي، مع سلسلة تعديل." },
  { name:"عقد I will always choose you", cat:"عقود", price:150, img:"p10.webp", desc:"عقد بدلاية منقوش عليها عبارة I will always choose you، مع قطعة زهرة صغيرة." },
  { name:"طقم سوار وخاتم وعقد باجيت", cat:"أطقم", price:195, img:"p11.webp", desc:"طقم سوار وخاتم وعقد بفصوص باجيت لامعة في علبة هدية." },
  { name:"طقم عقد وخاتم باجيت", cat:"أطقم", price:100, img:"p12.webp", desc:"طقم عقد وخاتم بفصوص باجيت لامعة في علبة هدية." },
  { name:"عقد زهور أسود وصدفي", cat:"عقود", price:100, img:"p13.webp", desc:"عقد زهور بإطار ذهبي، ظاهر في الصورة بلونين: أسود وصدفي." }
];

// ---------- state ----------
const DEFAULT_SETTINGS = {
  wa: "201034884830", ship: 0, freeOver: 0,
  announce: "توصيل لكل محافظات مصر · الدفع عند الاستلام",
  instapay: "", vodafone: "", ig: "", fb: "", tt: ""
};

const state = {
  products: [], settings: { ...DEFAULT_SETTINGS }, cat: "الكل", q: "",
  cart: load("waad_cart", {}), favs: load("waad_favs", []),
  user: null, profile: null, orders: [], view: "all"
};

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const waLink = (text = "") => "https://wa.me/" + String(state.settings.wa || "").replace(/\D/g, "") + (text ? "?text=" + encodeURIComponent(text) : "");

function load(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }

function toast(msg, kind = "") {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast on " + kind;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.className = "toast " + kind), 2600);
}

// ---------- data ----------
async function loadSettings() {
  try {
    const snap = await getDoc(doc(db, "settings", "site"));
    if (snap.exists()) state.settings = { ...DEFAULT_SETTINGS, ...snap.data() };
  } catch (e) { console.warn("settings", e); }
  $("#announce").innerHTML = `<span>${esc(state.settings.announce || DEFAULT_SETTINGS.announce)}</span>`;
}

async function loadProducts() {
  const snap = await getDocs(collection(db, "products"));
  if (snap.empty) {
    await seedProducts();
    return loadProducts();
  }
  state.products = snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(p => p.visible !== false)
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || String(a.name).localeCompare(String(b.name), "ar"));
}

async function seedProducts() {
  try {
    const seeded = await getDoc(doc(db, "meta", "seeded"));
    if (seeded.exists()) return;
    await Promise.all(SEED.map((p, i) => setDoc(doc(collection(db, "products")), {
      ...p, visible: true, order: i + 1, createdAt: serverTimestamp()
    })));
    await setDoc(doc(db, "meta", "seeded"), { at: serverTimestamp(), count: SEED.length });
  } catch (e) { console.warn("seed", e); }
}

// ---------- render: products ----------
function categories() {
  const set = new Map();
  state.products.forEach(p => set.set(p.cat, (set.get(p.cat) || 0) + 1));
  return [...set.entries()];
}

function renderChips() {
  const cats = categories();
  $("#chips").innerHTML = [`<button class="chip" data-cat="الكل" aria-pressed="${state.cat === "الكل"}">الكل</button>`]
    .concat(cats.map(([c, n]) => `<button class="chip" data-cat="${esc(c)}" aria-pressed="${state.cat === c}">${esc(c)}</button>`))
    .join("");
}

function visibleProducts() {
  const q = state.q.trim().toLowerCase();
  return state.products.filter(p => {
    const okCat = state.cat === "الكل" || p.cat === state.cat;
    const okQ = !q || String(p.name).toLowerCase().includes(q) || String(p.cat).toLowerCase().includes(q) || String(p.desc || "").toLowerCase().includes(q);
    return okCat && okQ;
  });
}

function renderGrid() {
  const items = state.view === "fav"
    ? visibleProducts().filter(p => state.favs.includes(p.id))
    : visibleProducts();

  if (!items.length) {
    $("#grid").innerHTML = `<div class="empty">${state.view === "fav" ? "مفيش قطع في المفضلة لسه — دوسي على القلب في أي قطعة." : "مفيش نتائج مطابقة. جرّبي كلمة تانية."}</div>`;
    return;
  }

  $("#grid").innerHTML = items.map((p, i) => {
    const hasPrice = Number(p.price) > 0;
    const isFav = state.favs.includes(p.id);
    return `
    <article class="card" style="animation-delay:${Math.min(i * 35, 300)}ms">
      <div class="card-media" data-open="${p.id}">
        <img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy">
        ${p.badge ? `<span class="card-tag ${p.badge === "خصم" ? "sale" : ""}">${esc(p.badge)}</span>` : ""}
        <button class="fav" data-fav="${p.id}" aria-pressed="${isFav}" aria-label="أضيفي للمفضلة">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 20s-7-4.4-7-9.3A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.7C19 15.6 12 20 12 20Z"/></svg>
        </button>
        ${hasPrice ? `<button class="quick-add" data-add="${p.id}" aria-label="أضيفي للسلة">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M12 5v14M5 12h14"/></svg>
        </button>` : ""}
      </div>
      <div class="card-body" data-open="${p.id}">
        <span class="card-cat">${esc(p.cat)}</span>
        <h3 class="card-name">${esc(p.name)}</h3>
        <div class="card-price">
          ${hasPrice ? `<b>${money(p.price)}</b>${p.oldPrice ? `<s>${money(p.oldPrice)}</s>` : ""}` : `<span class="soon">السعر قريبًا</span>`}
        </div>
      </div>
    </article>`;
  }).join("");
}

// ---------- cart ----------
const cartItems = () => Object.entries(state.cart).map(([id, qty]) => {
  const p = state.products.find(x => x.id === id);
  return p ? { ...p, qty } : null;
}).filter(Boolean);

const cartCount = () => Object.values(state.cart).reduce((a, b) => a + b, 0);
const subtotal = () => cartItems().reduce((a, p) => a + Number(p.price) * p.qty, 0);

function shippingFor(sub) {
  const s = Number(state.settings.ship || 0);
  const free = Number(state.settings.freeOver || 0);
  if (!s) return 0;
  if (free && sub >= free) return 0;
  return s;
}

function updateCartBadge() {
  const n = cartCount();
  const el = $("#cartCount");
  el.textContent = n;
  el.hidden = n === 0;
}

function addToCart(id, qty = 1) {
  const p = state.products.find(x => x.id === id);
  if (!p || !Number(p.price)) return;
  state.cart[id] = (state.cart[id] || 0) + qty;
  save("waad_cart", state.cart);
  updateCartBadge();
  renderCart();
  toast("اتضافت للسلة", "ok");
}

function setQty(id, qty) {
  if (qty <= 0) delete state.cart[id]; else state.cart[id] = qty;
  save("waad_cart", state.cart);
  updateCartBadge();
  renderCart();
}

function renderCart() {
  const items = cartItems();
  if (!items.length) {
    $("#cartBody").innerHTML = `<div class="empty-state">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/></svg>
      <b>السلة فاضية</b><span>اختاري القطع اللي عجبتك وابدئي التسوق</span></div>`;
    $("#cartFoot").innerHTML = `<button class="btn btn-primary btn-block" data-close="cart">تسوقي الآن</button>`;
    return;
  }
  $("#cartBody").innerHTML = items.map(p => `
    <div class="cart-line">
      <img src="${esc(p.img)}" alt="${esc(p.name)}">
      <div>
        <h4>${esc(p.name)}</h4>
        <div class="meta">${esc(p.cat)}</div>
        <div class="qty">
          <button data-qty="${p.id}" data-d="-1" aria-label="أقل">−</button>
          <span>${p.qty}</span>
          <button data-qty="${p.id}" data-d="1" aria-label="أكثر">+</button>
        </div>
        <div class="remove" data-remove="${p.id}">حذف</div>
      </div>
      <div class="price">${money(Number(p.price) * p.qty)}</div>
    </div>`).join("");

  const sub = subtotal();
  const ship = shippingFor(sub);
  $("#cartFoot").innerHTML = `
    <div class="totals">
      <div><span>المجموع</span><span>${money(sub)}</span></div>
      <div><span>الشحن</span><span>${ship ? money(ship) : "مجاني"}</span></div>
      <div class="grand"><span>الإجمالي</span><span>${money(sub + ship)}</span></div>
    </div>
    <button class="btn btn-primary btn-block" id="goCheckout">إتمام الطلب</button>`;
}

// ---------- checkout ----------
function openSheet(html) {
  $("#sheetBody").innerHTML = `<div style="padding:8px 18px 6px">${html}</div>`;
  $("#sheet").classList.add("on");
  $("#overlay").classList.add("on");
  document.body.classList.add("no-scroll");
}

function closeAll() {
  $("#sheet").classList.remove("on");
  $("#cartDrawer").classList.remove("on");
  $("#overlay").classList.remove("on");
  document.body.classList.remove("no-scroll");
  $$("#sheet, #cartDrawer").forEach(e => e.setAttribute("aria-hidden", "true"));
}

function checkoutView() {
  const items = cartItems();
  if (!items.length) return;
  const sub = subtotal();
  const ship = shippingFor(sub);
  const u = state.user;
  const name = state.profile?.name || u?.displayName || "";

  openSheet(`
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
      <h2 class="serif" style="font-size:24px">إتمام الطلب</h2>
      <button class="x-btn" data-close="all" aria-label="إغلاق">×</button>
    </div>
    <form id="checkoutForm" novalidate>
      <div class="field">
        <label for="cName">الاسم</label>
        <input id="cName" name="name" required value="${esc(name)}" placeholder="اسمك الكامل">
      </div>
      <div class="field-row">
        <div class="field">
          <label for="cPhone">رقم الموبايل</label>
          <input id="cPhone" name="phone" required inputmode="tel" value="${esc(state.profile?.phone || "")}" placeholder="01xxxxxxxxx">
        </div>
        <div class="field">
          <label for="cGov">المحافظة</label>
          <select id="cGov" name="gov" required>
            <option value="">اختاري</option>
            ${GOVERNORATES.map(g => `<option>${g}</option>`).join("")}
          </select>
        </div>
      </div>
      <div class="field">
        <label for="cAddr">العنوان بالتفصيل</label>
        <textarea id="cAddr" name="address" required placeholder="الشارع، رقم العمارة، الدور، علامة مميزة"></textarea>
      </div>
      <div class="field">
        <label for="cNote">ملاحظات (اختياري)</label>
        <input id="cNote" name="notes" placeholder="مثال: الطلب هدية، يتغلف">
      </div>
      <div class="field">
        <label>طريقة الدفع</label>
        <div class="pay-opts">
          <label class="pay-opt"><input type="radio" name="pay" value="cod" checked> الدفع عند الاستلام</label>
          ${state.settings.vodafone ? `<label class="pay-opt"><input type="radio" name="pay" value="vf"> فودافون كاش — ${esc(state.settings.vodafone)}</label>` : ""}
          ${state.settings.instapay ? `<label class="pay-opt"><input type="radio" name="pay" value="ip"> إنستا باي — ${esc(state.settings.instapay)}</label>` : ""}
        </div>
      </div>
      <div class="totals" style="margin-top:18px">
        <div><span>المجموع</span><span>${money(sub)}</span></div>
        <div><span>الشحن</span><span>${ship ? money(ship) : "مجاني"}</span></div>
        <div class="grand"><span>الإجمالي</span><span>${money(sub + ship)}</span></div>
      </div>
      <button class="btn btn-primary btn-block" type="submit" id="placeOrder">تأكيد الطلب</button>
      <p class="hint" style="text-align:center;margin-top:10px">هنكلمك على واتساب لتأكيد الطلب قبل الشحن.</p>
    </form>
  `);

  $("#checkoutForm").addEventListener("submit", placeOrder);
}

async function placeOrder(e) {
  e.preventDefault();
  const f = e.target;
  const data = {
    name: f.name.value.trim(),
    phone: f.phone.value.trim(),
    gov: f.gov.value,
    address: f.address.value.trim(),
    notes: f.notes.value.trim(),
    pay: f.pay.value
  };
  if (!data.name || !data.phone || !data.gov || !data.address) {
    toast("كمّلي البيانات المطلوبة", "bad");
    return;
  }
  const items = cartItems().map(p => ({ id: p.id, name: p.name, price: Number(p.price), qty: p.qty, img: p.img }));
  const sub = subtotal();
  const ship = shippingFor(sub);
  const orderNo = "W" + Date.now().toString(36).toUpperCase().slice(-6);
  const btn = $("#placeOrder");
  btn.disabled = true;
  btn.textContent = "جاري التسجيل…";

  const payload = {
    number: orderNo, uid: state.user?.uid || null,
    customer: data, items, subtotal: sub, shipping: ship, total: sub + ship,
    status: "new", createdAt: serverTimestamp()
  };

  try {
    await addDoc(collection(db, "orders"), payload);
  } catch (err) {
    console.warn(err);
    toast("مش قادرين نسجل الطلب — جرّبي تاني", "bad");
    btn.disabled = false;
    btn.textContent = "تأكيد الطلب";
    return;
  }

  // رسالة واتساب جاهزة
  const lines = [
    `طلب جديد من وعد — رقم ${orderNo}`,
    ...items.map(i => `• ${i.name} × ${i.qty} = ${money(i.price * i.qty)}`),
    `المجموع: ${money(sub)}`,
    `الشحن: ${ship ? money(ship) : "مجاني"}`,
    `الإجمالي: ${money(sub + ship)}`,
    `الاسم: ${data.name}`,
    `الموبايل: ${data.phone}`,
    `المحافظة: ${data.gov}`,
    `العنوان: ${data.address}`,
    data.notes ? `ملاحظات: ${data.notes}` : "",
    `الدفع: ${data.pay === "cod" ? "عند الاستلام" : data.pay === "vf" ? "فودافون كاش" : "إنستا باي"}`
  ].filter(Boolean).join("\n");
  const wa = waLink(lines);

  state.cart = {};
  save("waad_cart", state.cart);
  updateCartBadge();
  renderCart();
  closeAll();

  openSheet(`
    <div class="done-view">
      <div class="done-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m5 13 4 4L19 7"/></svg></div>
      <h3>تم تسجيل طلبك</h3>
      <p>شكرًا يا ${esc(data.name.split(" ")[0])}! طلبك وصلنا وهنكلمك على واتساب لتأكيده.</p>
      <div class="order-no">${orderNo}</div>
      <div class="pd-actions">
        <a class="btn btn-gold btn-block" href="${wa}" target="_blank" rel="noopener">ابعتي الطلب على واتساب</a>
        <button class="btn btn-ghost btn-block" data-close="all">تمام</button>
      </div>
      <p class="hint" style="margin-top:14px">احتفظي برقم الطلب ده للمتابعة.</p>
    </div>
  `);
  if (state.user) loadOrders();
}

// ---------- product sheet ----------
function openProduct(id) {
  const p = state.products.find(x => x.id === id);
  if (!p) return;
  const hasPrice = Number(p.price) > 0;
  openSheet(`
    <div style="display:flex;justify-content:flex-end;padding:4px 14px 0">
      <button class="x-btn" data-close="all" aria-label="إغلاق">×</button>
    </div>
    <div class="pd" style="padding:6px 18px 22px">
      <div class="pd-media"><img src="${esc(p.img)}" alt="${esc(p.name)}"></div>
      <div>
        <div class="pd-cat">${esc(p.cat)}</div>
        <h2>${esc(p.name)}</h2>
        <div class="pd-price">${hasPrice ? money(p.price) : "السعر قريبًا"}${p.oldPrice ? `<s>${money(p.oldPrice)}</s>` : ""}</div>
        <p class="pd-desc">${esc(p.desc || "")}</p>
        <div class="pd-actions">
          ${hasPrice ? `<button class="btn btn-primary btn-block" data-add="${p.id}" data-close-after="1">أضيفي للسلة</button>` : ""}
          <a class="btn btn-ghost btn-block" href="${waLink("عندي سؤال عن: " + p.name)}" target="_blank" rel="noopener">اسألي عنها على واتساب</a>
        </div>
        <p class="hint" style="margin-top:12px">الدفع عند الاستلام · توصيل لكل محافظات مصر</p>
      </div>
    </div>
  `);
}

// ---------- auth ----------
function authView() {
  openSheet(`
    <div style="display:flex;justify-content:flex-end;padding:4px 14px 0">
      <button class="x-btn" data-close="all" aria-label="إغلاق">×</button>
    </div>
    <div style="padding:6px 20px 26px">
      <h2 class="serif" style="font-size:26px;margin-bottom:6px">حسابك في وعد</h2>
      <p style="color:var(--muted);font-size:13px;margin-bottom:18px">سجّلي دخولك عشان تتابعي طلباتك وتحفظي المفضلة.</p>

      <button class="google-btn" id="googleBtn">
        <svg viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.4 5.4 2.5 13.3l7.8 6.1C12.2 13.4 17.6 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-2.8-.4-4.1H24v8.1h12.6c-.3 2.1-1.7 5.2-4.9 7.3l7.6 5.9c4.5-4.2 6.8-10.3 6.8-17.2Z"/><path fill="#FBBC05" d="M10.3 28.6a14.6 14.6 0 0 1 0-9.2l-7.8-6.1a24 24 0 0 0 0 21.4l7.8-6.1Z"/><path fill="#34A853" d="M24 48c6.5 0 12-2.1 16-5.8l-7.6-5.9c-2 1.4-4.8 2.4-8.4 2.4-6.4 0-11.8-3.9-13.7-9.9l-7.8 6.1C6.4 42.6 14.6 48 24 48Z"/></svg>
        الدخول بحساب جوجل
      </button>

      <div class="or-line">أو بالبريد الإلكتروني</div>

      <div class="auth-tabs" role="tablist">
        <button role="tab" aria-selected="true" data-tab="in">تسجيل الدخول</button>
        <button role="tab" aria-selected="false" data-tab="up">حساب جديد</button>
      </div>

      <div class="auth-err" id="authErr"></div>

      <form id="authForm" novalidate>
        <div class="field" id="nameField" hidden>
          <label for="aName">الاسم</label>
          <input id="aName" name="name" autocomplete="name" placeholder="اسمك">
        </div>
        <div class="field">
          <label for="aEmail">البريد الإلكتروني</label>
          <input id="aEmail" name="email" type="email" required autocomplete="email" placeholder="name@example.com" dir="ltr">
        </div>
        <div class="field">
          <label for="aPass">كلمة السر</label>
          <input id="aPass" name="password" type="password" required minlength="6" autocomplete="current-password" placeholder="٦ حروف على الأقل" dir="ltr">
        </div>
        <button class="btn btn-primary btn-block" type="submit" id="authSubmit">تسجيل الدخول</button>
      </form>
      <p class="auth-note">بالدخول أنت موافقة على استخدام بياناتك لتسجيل الطلبات والتواصل معك.</p>
    </div>
  `);

  let mode = "in";
  $$(".auth-tabs button").forEach(b => b.addEventListener("click", () => {
    mode = b.dataset.tab;
    $$(".auth-tabs button").forEach(x => x.setAttribute("aria-selected", x === b));
    $("#nameField").hidden = mode === "in";
    $("#authSubmit").textContent = mode === "in" ? "تسجيل الدخول" : "إنشاء الحساب";
  }));

  $("#googleBtn").addEventListener("click", async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      closeAll();
      toast("أهلاً بيكي 👋", "ok");
    } catch (e) {
      showAuthErr(e);
    }
  });

  $("#authForm").addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("#aEmail").value.trim();
    const pass = $("#aPass").value;
    const name = $("#aName").value.trim();
    try {
      if (mode === "in") {
        await signInWithEmailAndPassword(auth, email, pass);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email, pass);
        if (name) await updateProfile(cred.user, { displayName: name });
      }
      closeAll();
      toast("أهلاً بيكي 👋", "ok");
    } catch (e) { showAuthErr(e); }
  });
}

function showAuthErr(e) {
  const map = {
    "auth/invalid-credential": "البريد أو كلمة السر غلط",
    "auth/wrong-password": "كلمة السر غلط",
    "auth/user-not-found": "مفيش حساب بالبريد ده",
    "auth/email-already-in-use": "البريد ده مستخدم بالفعل — سجّلي دخول",
    "auth/weak-password": "كلمة السر قصيرة (٦ حروف على الأقل)",
    "auth/invalid-email": "البريد الإلكتروني مش صحيح",
    "auth/popup-closed-by-user": "اتقفلت نافذة جوجل قبل ما تخلص",
    "auth/unauthorized-domain": "الدومين ده مش مسموح في إعدادات Firebase",
    "auth/operation-not-allowed": "طريقة الدخول دي مش مفعّلة"
  };
  const el = $("#authErr");
  el.textContent = map[e.code] || "حصلت مشكلة: " + (e.code || e.message);
  el.classList.add("on");
}

async function loadProfile() {
  if (!state.user) { state.profile = null; state.orders = []; return; }
  try {
    const snap = await getDoc(doc(db, "users", state.user.uid));
    if (snap.exists()) state.profile = snap.data();
    else {
      state.profile = { name: state.user.displayName || "", email: state.user.email || "", favorites: state.favs, createdAt: serverTimestamp() };
      await setDoc(doc(db, "users", state.user.uid), state.profile, { merge: true });
    }
    if (Array.isArray(state.profile.favorites) && state.profile.favorites.length) {
      state.favs = [...new Set([...state.favs, ...state.profile.favorites])];
      save("waad_favs", state.favs);
    }
  } catch (e) { console.warn("profile", e); }
}

async function loadOrders() {
  if (!state.user) return;
  try {
    const q = query(collection(db, "orders"), where("uid", "==", state.user.uid), orderBy("createdAt", "desc"), limit(30));
    const snap = await getDocs(q);
    state.orders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.warn("orders", e);
    state.orders = [];
  }
}

function accountView() {
  if (!state.user) return authView();
  const p = state.profile || {};
  const initial = (p.name || state.user.email || "و").trim().charAt(0);
  openSheet(`
    <div style="display:flex;justify-content:flex-end;padding:4px 14px 0">
      <button class="x-btn" data-close="all" aria-label="إغلاق">×</button>
    </div>
    <div style="padding:6px 18px 26px">
      <div class="acc-head">
        <div class="avatar">${state.user.photoURL ? `<img src="${esc(state.user.photoURL)}" alt="">` : esc(initial)}</div>
        <div>
          <b>${esc(p.name || state.user.displayName || "أهلاً")}</b>
          <span>${esc(state.user.email || "")}</span>
        </div>
      </div>
      <div class="acc-tabs" role="tablist">
        <button role="tab" aria-selected="true" data-acc="orders">طلباتي</button>
        <button role="tab" aria-selected="false" data-acc="favs">المفضلة</button>
      </div>
      <div id="accBody">
        ${state.orders.length ? state.orders.map(o => `
          <div class="order-card">
            <div class="top">
              <b>${esc(o.number || "")}</b>
              <span class="status-pill ${esc(o.status || "new")}">${STATUS_LABELS[o.status] || "جديد"}</span>
            </div>
            <div class="items">${(o.items || []).map(i => `${esc(i.name)} × ${i.qty}`).join(" · ")}</div>
            <div class="top" style="margin-top:8px;margin-bottom:0">
              <span style="color:var(--muted)">${o.createdAt?.toDate ? o.createdAt.toDate().toLocaleDateString("ar-EG") : ""}</span>
              <b>${money(o.total)}</b>
            </div>
          </div>`).join("") : `<div class="empty-state" style="padding:30px 10px"><b>مفيش طلبات لسه</b><span>أول ما تطلبي هتلاقي طلباتك هنا</span></div>`}
      </div>
      <button class="btn btn-ghost btn-block" id="signOutBtn" style="margin-top:16px">تسجيل الخروج</button>
    </div>
  `);

  $("#signOutBtn").addEventListener("click", async () => { await signOut(auth); closeAll(); toast("تم تسجيل الخروج"); });

  $$(".acc-tabs button").forEach(b => b.addEventListener("click", () => {
    $$(".acc-tabs button").forEach(x => x.setAttribute("aria-selected", x === b));
    if (b.dataset.acc === "favs") {
      $("#accBody").innerHTML = state.favs.length
        ? state.favs.map(id => {
            const pr = state.products.find(x => x.id === id);
            return pr ? `<div class="order-card" style="display:flex;gap:12px;align-items:center">
              <img src="${esc(pr.img)}" style="width:54px;height:64px;object-fit:cover;border-radius:10px">
              <div style="flex:1"><b style="font-size:13px">${esc(pr.name)}</b><div style="font-size:12px;color:var(--muted)">${money(pr.price)}</div></div>
              <button class="btn btn-sm btn-ghost" data-add="${pr.id}">أضيفي</button>
            </div>` : "";
          }).join("")
        : `<div class="empty-state" style="padding:30px 10px"><b>المفضلة فاضية</b><span>دوسي على القلب في أي قطعة</span></div>`;
    } else {
      accountView();
    }
  }));
}

// ---------- favorites ----------
async function toggleFav(id) {
  const i = state.favs.indexOf(id);
  if (i >= 0) state.favs.splice(i, 1); else state.favs.push(id);
  save("waad_favs", state.favs);
  renderGrid();
  if (state.user) {
    try { await setDoc(doc(db, "users", state.user.uid), { favorites: state.favs }, { merge: true }); } catch {}
  }
  toast(i >= 0 ? "اتشالت من المفضلة" : "اتضافت للمفضلة");
}

// ---------- wiring ----------
function wire() {
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-open],[data-add],[data-fav],[data-qty],[data-remove],[data-close],[data-cat],[data-go]");
    if (!t) return;

    if (t.dataset.cat) { state.cat = t.dataset.cat; state.view = "all"; renderChips(); renderGrid(); return; }
    if (t.dataset.open) { openProduct(t.dataset.open); return; }
    if (t.dataset.add) { addToCart(t.dataset.add); if (t.dataset.closeAfter) closeAll(); return; }
    if (t.dataset.fav) { toggleFav(t.dataset.fav); return; }
    if (t.dataset.qty) { const cur = state.cart[t.dataset.qty] || 0; setQty(t.dataset.qty, cur + Number(t.dataset.d)); return; }
    if (t.dataset.remove) { setQty(t.dataset.remove, 0); return; }
    if (t.dataset.close === "cart") { closeAll(); return; }
    if (t.dataset.close === "all") { closeAll(); return; }
    if (t.dataset.go) {
      $$("#bnav button").forEach(b => b.setAttribute("aria-current", b === t));
      if (t.dataset.go === "home") { closeAll(); window.scrollTo({ top: 0, behavior: "smooth" }); }
      if (t.dataset.go === "products") { closeAll(); $("#products").scrollIntoView({ behavior: "smooth" }); }
      if (t.dataset.go === "fav") { state.view = "fav"; renderGrid(); $("#products").scrollIntoView({ behavior: "smooth" }); }
      if (t.dataset.go === "account") { state.view = "all"; accountView(); }
      return;
    }
  });

  $("#overlay").addEventListener("click", closeAll);
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeAll(); });

  $("#btnCart").addEventListener("click", () => {
    renderCart();
    $("#cartDrawer").classList.add("on");
    $("#overlay").classList.add("on");
    document.body.classList.add("no-scroll");
  });
  $("#btnAccount").addEventListener("click", accountView);
  $("#footAccount").addEventListener("click", e => { e.preventDefault(); accountView(); });
  $("#btnFav").addEventListener("click", () => { state.view = "fav"; renderGrid(); $("#products").scrollIntoView({ behavior: "smooth" }); });
  $("#brandHome").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));

  const toggleSearch = () => {
    const bar = $("#searchBar");
    bar.hidden = !bar.hidden;
    if (!bar.hidden) $("#searchInput").focus();
  };
  $("#btnSearch").addEventListener("click", toggleSearch);
  $("#searchInput").addEventListener("input", e => { state.q = e.target.value; renderGrid(); });

  $("#heroWa").addEventListener("click", e => { e.preventDefault(); window.open(waLink("أهلاً، عندي سؤال عن الإكسسوارات"), "_blank"); });
  $("#waAskTop").addEventListener("click", e => { e.preventDefault(); window.open(waLink("أهلاً، عندي سؤال عن الإكسسوارات"), "_blank"); });
  $("#footWa").addEventListener("click", e => { e.preventDefault(); window.open(waLink(), "_blank"); });
  $("#footTrack").addEventListener("click", e => { e.preventDefault(); accountView(); });

  document.addEventListener("click", e => {
    if (e.target.id === "goCheckout") { checkoutView(); }
  });
}

// ---------- boot ----------
async function boot() {
  $("#year").textContent = new Date().getFullYear();
  wire();
  updateCartBadge();
  await loadSettings();
  try {
    await loadProducts();
  } catch (e) {
    console.warn("products", e);
    $("#grid").innerHTML = `<div class="empty">مش قادرين نحمّل المنتجات دلوقتي — حدّثي الصفحة.</div>`;
  }
  renderChips();
  renderGrid();
  renderCart();

  onAuthStateChanged(auth, async user => {
    state.user = user;
    await loadProfile();
    if (user) { await loadOrders(); }
    renderGrid();
  });
}

boot();
