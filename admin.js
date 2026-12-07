// ==========================================================================
// وعد — لوحة التحكم
// ==========================================================================
import { firebaseConfig, ADMIN_EMAILS, GOVERNORATES, STATUS_LABELS, money } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithPopup, GoogleAuthProvider,
  signInWithEmailAndPassword, signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore, collection, getDocs, doc, getDoc, setDoc, addDoc, deleteDoc, updateDoc,
  query, orderBy, serverTimestamp, limit
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

const state = { user: null, isAdmin: false, settings: null, products: [], orders: [], sec: "overview", orderFilter: "all", q: "" };

function toast(msg, kind = "") {
  const t = $("#toast");
  t.textContent = msg; t.className = "toast on " + kind;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.className = "toast " + kind), 2400);
}

function openSheet(html) {
  $("#sheetBody").innerHTML = `<div style="padding:8px 18px 22px">${html}</div>`;
  $("#sheet").classList.add("on");
  $("#overlay").classList.add("on");
}
function closeSheet() {
  $("#sheet").classList.remove("on");
  $("#overlay").classList.remove("on");
  $(".side")?.classList.remove("on");
}

// ---------- auth ----------
async function loadSettings() {
  const snap = await getDoc(doc(db, "settings", "site"));
  state.settings = snap.exists() ? snap.data() : {
    wa: "201034884830", ship: 0, freeOver: 0,
    announce: "توصيل لكل محافظات مصر · الدفع عند الاستلام",
    vodafone: "", instapay: "", admins: ADMIN_EMAILS
  };
  if (!snap.exists()) {
    try { await setDoc(doc(db, "settings", "site"), state.settings); } catch {}
  }
}

async function checkAdmin(user) {
  if (!user) return false;
  const email = (user.email || "").toLowerCase();
  const admins = (state.settings?.admins || ADMIN_EMAILS).map(e => String(e).toLowerCase());
  return admins.includes(email);
}

onAuthStateChanged(auth, async user => {
  state.user = user;
  if (!user) { $("#gate").hidden = false; $("#shell").hidden = true; return; }
  await loadSettings();
  state.isAdmin = await checkAdmin(user);
  if (!state.isAdmin) {
    $("#gateErr").textContent = `الحساب ${user.email} مش مشرف على المتجر.`;
    $("#gateErr").classList.add("on");
    await signOut(auth);
    return;
  }
  $("#gate").hidden = true;
  $("#shell").hidden = false;
  $("#who").textContent = user.email || "";
  await loadAll();
  render();
});

$("#gateGoogle").addEventListener("click", async () => {
  try { await signInWithPopup(auth, new GoogleAuthProvider()); }
  catch (e) { $("#gateErr").textContent = "مشكلة في الدخول: " + (e.code || e.message); $("#gateErr").classList.add("on"); }
});
$("#gateForm").addEventListener("submit", async e => {
  e.preventDefault();
  try { await signInWithEmailAndPassword(auth, $("#gEmail").value.trim(), $("#gPass").value); }
  catch (err) { $("#gateErr").textContent = "بيانات الدخول غلط"; $("#gateErr").classList.add("on"); }
});
$("#signOut").addEventListener("click", () => signOut(auth));

// ---------- data ----------
async function loadAll() {
  await Promise.all([loadProducts(), loadOrders()]);
  const fresh = state.orders.filter(o => o.status === "new").length;
  const pill = $("#ordersPill");
  pill.textContent = fresh; pill.hidden = fresh === 0;
}

async function loadProducts() {
  const snap = await getDocs(collection(db, "products"));
  state.products = snap.docs.map(d => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}

async function loadOrders() {
  const snap = await getDocs(query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(200)));
  state.orders = snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ---------- nav ----------
$("#sideNav").addEventListener("click", e => {
  const b = e.target.closest("[data-sec]");
  if (!b) return;
  state.sec = b.dataset.sec;
  $$("#sideNav button").forEach(x => x.setAttribute("aria-current", x === b));
  $("#secTitle").textContent = { overview: "نظرة عامة", orders: "الطلبات", products: "المنتجات", settings: "الإعدادات" }[state.sec];
  closeSheet();
  render();
});
$("#burger").addEventListener("click", () => $(".side").classList.toggle("on"));
$("#overlay").addEventListener("click", closeSheet);

// ---------- render ----------
function render() {
  if (state.sec === "overview") renderOverview();
  if (state.sec === "orders") renderOrders();
  if (state.sec === "products") renderProducts();
  if (state.sec === "settings") renderSettings();
}

function renderOverview() {
  const orders = state.orders;
  const active = orders.filter(o => o.status !== "canceled");
  const revenue = active.reduce((a, o) => a + Number(o.total || 0), 0);
  const newCount = orders.filter(o => o.status === "new").length;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayOrders = orders.filter(o => o.createdAt?.toDate && o.createdAt.toDate() >= today);

  $("#view").innerHTML = `
    <div class="stats">
      <div class="stat"><div class="k">طلبات جديدة</div><div class="v">${newCount}</div><div class="s">محتاجة تأكيد</div></div>
      <div class="stat"><div class="k">إجمالي الطلبات</div><div class="v">${orders.length}</div><div class="s">آخر 200 طلب</div></div>
      <div class="stat"><div class="k">إجمالي المبيعات</div><div class="v">${money(revenue)}</div><div class="s">بدون الطلبات الملغية</div></div>
      <div class="stat"><div class="k">طلبات النهاردة</div><div class="v">${todayOrders.length}</div><div class="s">${money(todayOrders.reduce((a, o) => a + Number(o.total || 0), 0))}</div></div>
    </div>
    <div class="panel">
      <div class="panel-head"><h2>آخر الطلبات</h2><button class="mini-btn" data-go="orders">كل الطلبات</button></div>
      ${orders.length ? `<table class="tbl"><thead><tr><th>الطلب</th><th>العميل</th><th>الإجمالي</th><th>الحالة</th></tr></thead><tbody>
        ${orders.slice(0, 6).map(o => `<tr data-order="${o.id}">
          <td class="num">${esc(o.number || "")}</td>
          <td>${esc(o.customer?.name || "")}<div class="muted">${esc(o.customer?.gov || "")}</div></td>
          <td class="num">${money(o.total)}</td>
          <td><span class="status-pill ${esc(o.status || "new")}">${STATUS_LABELS[o.status] || "جديد"}</span></td>
        </tr>`).join("")}
      </tbody></table>` : `<div class="empty-row">مفيش طلبات لسه</div>`}
    </div>
    <div class="panel">
      <div class="panel-head"><h2>المنتجات</h2><button class="mini-btn" data-go="products">إدارة المنتجات</button></div>
      <div class="panel-body" style="display:flex;gap:10px;flex-wrap:wrap">
        <div class="stat" style="flex:1;min-width:140px"><div class="k">عدد المنتجات</div><div class="v">${state.products.length}</div></div>
        <div class="stat" style="flex:1;min-width:140px"><div class="k">ظاهرة في المتجر</div><div class="v">${state.products.filter(p => p.visible !== false).length}</div></div>
      </div>
    </div>`;
}

function renderOrders() {
  const list = state.orders.filter(o => {
    const okF = state.orderFilter === "all" || o.status === state.orderFilter;
    const q = state.q.trim();
    const okQ = !q || [o.number, o.customer?.name, o.customer?.phone].some(v => String(v || "").includes(q));
    return okF && okQ;
  });

  $("#view").innerHTML = `
    <div class="toolbar">
      <input id="oq" placeholder="ابحث برقم الطلب أو اسم العميل أو الموبايل" value="${esc(state.q)}">
      <select id="of">
        <option value="all">كل الحالات</option>
        ${Object.entries(STATUS_LABELS).map(([k, v]) => `<option value="${k}" ${state.orderFilter === k ? "selected" : ""}>${v}</option>`).join("")}
      </select>
      <button class="mini-btn" id="refreshOrders">تحديث</button>
    </div>
    <div class="panel">
      ${list.length ? `<table class="tbl"><thead><tr>
        <th>الطلب</th><th>التاريخ</th><th>العميل</th><th>المحافظة</th><th>الإجمالي</th><th>الدفع</th><th>الحالة</th><th></th>
      </tr></thead><tbody>
      ${list.map(o => `<tr>
        <td class="num">${esc(o.number || "")}</td>
        <td class="muted">${o.createdAt?.toDate ? o.createdAt.toDate().toLocaleDateString("ar-EG") : ""}</td>
        <td>${esc(o.customer?.name || "")}<div class="muted" dir="ltr">${esc(o.customer?.phone || "")}</div></td>
        <td class="muted">${esc(o.customer?.gov || "")}</td>
        <td class="num">${money(o.total)}</td>
        <td class="muted">${o.customer?.pay === "cod" ? "عند الاستلام" : o.customer?.pay === "vf" ? "فودافون" : o.customer?.pay === "ip" ? "إنستا" : "—"}</td>
        <td>
          <select class="status-select" data-status="${o.id}">
            ${Object.entries(STATUS_LABELS).map(([k, v]) => `<option value="${k}" ${(o.status || "new") === k ? "selected" : ""}>${v}</option>`).join("")}
          </select>
        </td>
        <td><div class="row-actions"><button class="mini-btn" data-order="${o.id}">تفاصيل</button></div></td>
      </tr>`).join("")}
      </tbody></table>` : `<div class="empty-row">مفيش طلبات مطابقة</div>`}
    </div>`;

  $("#oq").addEventListener("input", e => { state.q = e.target.value; renderOrders(); });
  $("#of").addEventListener("change", e => { state.orderFilter = e.target.value; renderOrders(); });
  $("#refreshOrders").addEventListener("click", async () => { await loadAll(); renderOrders(); toast("اتحدث", "ok"); });
}

function renderProducts() {
  $("#view").innerHTML = `
    <div class="toolbar">
      <button class="mini-btn primary" id="addProduct">+ منتج جديد</button>
      <button class="mini-btn" id="refreshProducts">تحديث</button>
    </div>
    <div class="panel">
      ${state.products.length ? `<table class="tbl"><thead><tr>
        <th></th><th>الاسم</th><th>القسم</th><th>السعر</th><th>ظاهر</th><th>الترتيب</th><th></th>
      </tr></thead><tbody>
      ${state.products.map(p => `<tr>
        <td><img class="thumb" src="${esc(p.img)}" alt=""></td>
        <td>${esc(p.name)}<div class="muted">${esc((p.desc || "").slice(0, 40))}</div></td>
        <td class="muted">${esc(p.cat || "")}</td>
        <td class="num">${p.price ? money(p.price) : "—"}</td>
        <td>${p.visible === false ? "لا" : "أيوه"}</td>
        <td class="muted">${p.order ?? ""}</td>
        <td><div class="row-actions">
          <button class="mini-btn" data-edit="${p.id}">تعديل</button>
          <button class="mini-btn danger" data-del="${p.id}">حذف</button>
        </div></td>
      </tr>`).join("")}
      </tbody></table>` : `<div class="empty-row">مفيش منتجات — اضغطي "منتج جديد"</div>`}
    </div>`;

  $("#addProduct").addEventListener("click", () => productForm(null));
  $("#refreshProducts").addEventListener("click", async () => { await loadProducts(); renderProducts(); toast("اتحدث", "ok"); });
}

function renderSettings() {
  const s = state.settings || {};
  $("#view").innerHTML = `
    <div class="panel">
      <div class="panel-head"><h2>إعدادات المتجر</h2></div>
      <div class="panel-body">
        <form id="setForm">
          <div class="field-row">
            <div class="field"><label>رقم واتساب (بكود الدولة)</label><input name="wa" dir="ltr" value="${esc(s.wa || "")}"></div>
            <div class="field"><label>رسوم الشحن (جنيه)</label><input name="ship" type="number" value="${Number(s.ship || 0)}"></div>
          </div>
          <div class="field-row">
            <div class="field"><label>شحن مجاني فوق (0 = مقفول)</label><input name="freeOver" type="number" value="${Number(s.freeOver || 0)}"></div>
            <div class="field"><label>رقم فودافون كاش</label><input name="vodafone" dir="ltr" value="${esc(s.vodafone || "")}"></div>
          </div>
          <div class="field"><label>إنستا باي</label><input name="instapay" dir="ltr" value="${esc(s.instapay || "")}"></div>
          <div class="field"><label>شريط الإعلان أعلى الموقع</label><input name="announce" value="${esc(s.announce || "")}"></div>
          <div class="field"><label>إيميلات المشرفين (كل إيميل في سطر)</label>
            <textarea name="admins" rows="3" dir="ltr">${esc((s.admins || ADMIN_EMAILS).join("\n"))}</textarea>
          </div>
          <button class="btn btn-primary" type="submit">حفظ الإعدادات</button>
        </form>
      </div>
    </div>`;

  $("#setForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target;
    const next = {
      wa: f.wa.value.trim(), ship: Number(f.ship.value || 0), freeOver: Number(f.freeOver.value || 0),
      vodafone: f.vodafone.value.trim(), instapay: f.instapay.value.trim(),
      announce: f.announce.value.trim(),
      admins: f.admins.value.split("\n").map(x => x.trim()).filter(Boolean)
    };
    try {
      await setDoc(doc(db, "settings", "site"), next, { merge: true });
      state.settings = { ...state.settings, ...next };
      toast("اتحفظت الإعدادات", "ok");
    } catch (err) { toast("مش قادرين نحفظ: " + (err.code || ""), "bad"); }
  });
}

// ---------- order detail ----------
async function orderDetail(id) {
  const o = state.orders.find(x => x.id === id);
  if (!o) return;
  const c = o.customer || {};
  const waMsg = encodeURIComponent(`مرحبًا ${c.name || ""}، بخصوص طلبك ${o.number || ""} من وعد…`);
  openSheet(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
      <h2 class="serif" style="font-size:22px">طلب ${esc(o.number || "")}</h2>
      <button class="x-btn" data-close="1">×</button>
    </div>
    <div class="order-detail">
      <div class="row"><span>الحالة</span><b><span class="status-pill ${esc(o.status || "new")}">${STATUS_LABELS[o.status] || "جديد"}</span></b></div>
      <div class="row"><span>العميل</span><b>${esc(c.name || "")}</b></div>
      <div class="row"><span>الموبايل</span><b dir="ltr">${esc(c.phone || "")}</b></div>
      <div class="row"><span>المحافظة</span><b>${esc(c.gov || "")}</b></div>
      <div class="row"><span>العنوان</span><b style="text-align:end">${esc(c.address || "")}</b></div>
      ${c.notes ? `<div class="row"><span>ملاحظات</span><b style="text-align:end">${esc(c.notes)}</b></div>` : ""}
      <div class="row"><span>الدفع</span><b>${c.pay === "cod" ? "عند الاستلام" : c.pay === "vf" ? "فودافون كاش" : c.pay === "ip" ? "إنستا باي" : "—"}</b></div>
      <div class="items">
        ${(o.items || []).map(i => `<div class="item">
          <img src="${esc(i.img || "")}" alt="">
          <div class="grow">${esc(i.name)}<div class="muted">${money(i.price)} × ${i.qty}</div></div>
          <b>${money(Number(i.price) * i.qty)}</b>
        </div>`).join("")}
      </div>
      <div class="row"><span>المجموع</span><b>${money(o.subtotal)}</b></div>
      <div class="row"><span>الشحن</span><b>${o.shipping ? money(o.shipping) : "مجاني"}</b></div>
      <div class="row"><span>الإجمالي</span><b>${money(o.total)}</b></div>
      <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
        <a class="btn btn-gold btn-sm" href="https://wa.me/2${String(c.phone || "").replace(/\D/g, "").replace(/^20/, "")}?text=${waMsg}" target="_blank" rel="noopener">واتساب العميل</a>
        ${(o.status !== "confirmed") ? `<button class="mini-btn primary" data-set="${o.id}" data-to="confirmed">تأكيد الطلب</button>` : ""}
        ${(o.status !== "shipped") ? `<button class="mini-btn" data-set="${o.id}" data-to="shipped">تم الشحن</button>` : ""}
        ${(o.status !== "done") ? `<button class="mini-btn" data-set="${o.id}" data-to="done">تم التسليم</button>` : ""}
        ${(o.status !== "canceled") ? `<button class="mini-btn danger" data-set="${o.id}" data-to="canceled">إلغاء</button>` : ""}
      </div>
    </div>`);
}

// ---------- product form ----------
function productForm(id) {
  const p = id ? state.products.find(x => x.id === id) : null;
  openSheet(`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px">
      <h2 class="serif" style="font-size:22px">${p ? "تعديل منتج" : "منتج جديد"}</h2>
      <button class="x-btn" data-close="1">×</button>
    </div>
    <form id="pForm">
      <div class="field"><label>اسم المنتج</label><input name="name" required value="${esc(p?.name || "")}"></div>
      <div class="field-row">
        <div class="field"><label>القسم</label><input name="cat" list="cats" value="${esc(p?.cat || "")}" placeholder="عقود / أساور / خواتم / أطقم">
          <datalist id="cats">${[...new Set(state.products.map(x => x.cat).filter(Boolean))].map(c => `<option>${esc(c)}</option>`).join("")}</datalist>
        </div>
        <div class="field"><label>السعر (جنيه)</label><input name="price" type="number" min="0" value="${Number(p?.price || 0)}"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>السعر قبل الخصم (اختياري)</label><input name="oldPrice" type="number" min="0" value="${Number(p?.oldPrice || 0)}"></div>
        <div class="field"><label>شارة (اختياري)</label><input name="badge" value="${esc(p?.badge || "")}" placeholder="جديد / الأكثر مبيعًا"></div>
      </div>
      <div class="field"><label>الوصف</label><textarea name="desc" rows="3">${esc(p?.desc || "")}</textarea></div>
      <div class="field">
        <label>الصورة</label>
        <div class="img-drop" id="imgDrop">
          <img id="imgPrev" src="${esc(p?.img || "")}" alt="" style="${p?.img ? "" : "display:none"}">
          <span>${p?.img ? "اضغطي لتغيير الصورة" : "اضغطي لاختيار صورة من الموبايل"}</span>
          <input type="file" id="imgInput" accept="image/*" hidden>
        </div>
      </div>
      <div class="field-row">
        <div class="field"><label>الترتيب</label><input name="order" type="number" value="${Number(p?.order ?? state.products.length + 1)}"></div>
        <div class="field"><label>ظاهر في المتجر</label>
          <select name="visible"><option value="1" ${p?.visible !== false ? "selected" : ""}>أيوه</option><option value="0" ${p?.visible === false ? "selected" : ""}>لا</option></select>
        </div>
      </div>
      <button class="btn btn-primary btn-block" type="submit">${p ? "حفظ التعديل" : "إضافة المنتج"}</button>
    </form>`);

  let imgData = p?.img || "";
  $("#imgDrop").addEventListener("click", () => $("#imgInput").click());
  $("#imgInput").addEventListener("change", async e => {
    const file = e.target.files?.[0];
    if (!file) return;
    imgData = await compress(file);
    const prev = $("#imgPrev");
    prev.src = imgData; prev.style.display = "block";
  });

  $("#pForm").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target;
    const data = {
      name: f.name.value.trim(), cat: f.cat.value.trim(), price: Number(f.price.value || 0),
      oldPrice: Number(f.oldPrice.value || 0) || null, badge: f.badge.value.trim() || null,
      desc: f.desc.value.trim(), img: imgData, order: Number(f.order.value || 0),
      visible: f.visible.value === "1"
    };
    if (!data.name || !data.cat) { toast("الاسم والقسم مطلوبين", "bad"); return; }
    if (!data.img) { toast("اختاري صورة للمنتج", "bad"); return; }
    try {
      if (p) await updateDoc(doc(db, "products", p.id), data);
      else await addDoc(collection(db, "products"), { ...data, createdAt: serverTimestamp() });
      await loadProducts();
      closeSheet();
      renderProducts();
      toast("اتحفظ المنتج", "ok");
    } catch (err) { toast("مش قادرين نحفظ: " + (err.code || ""), "bad"); }
  });
}

function compress(file, max = 900, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/webp", quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ---------- delegated clicks ----------
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-order],[data-edit],[data-del],[data-set],[data-close],[data-go]");
  if (!t) return;
  if (t.dataset.close) { closeSheet(); return; }
  if (t.dataset.go) { state.sec = t.dataset.go; $$("#sideNav button").forEach(x => x.setAttribute("aria-current", x.dataset.sec === state.sec)); $("#secTitle").textContent = state.sec === "orders" ? "الطلبات" : "المنتجات"; render(); return; }
  if (t.dataset.order) { orderDetail(t.dataset.order); return; }
  if (t.dataset.edit) { productForm(t.dataset.edit); return; }
  if (t.dataset.del) {
    if (!confirm("متأكدة من حذف المنتج؟")) return;
    try { await deleteDoc(doc(db, "products", t.dataset.del)); await loadProducts(); renderProducts(); toast("اتحذف", "ok"); }
    catch (err) { toast("مش قادرين نحذف", "bad"); }
    return;
  }
  if (t.dataset.set) {
    try {
      await updateDoc(doc(db, "orders", t.dataset.set), { status: t.dataset.to, updatedAt: serverTimestamp() });
      await loadOrders();
      closeSheet();
      render();
      toast("اتحدثت الحالة", "ok");
    } catch (err) { toast("مش قادرين نحدّث", "bad"); }
  }
});

document.addEventListener("change", async e => {
  const sel = e.target.closest("[data-status]");
  if (!sel) return;
  try {
    await updateDoc(doc(db, "orders", sel.dataset.status), { status: sel.value, updatedAt: serverTimestamp() });
    const o = state.orders.find(x => x.id === sel.dataset.status);
    if (o) o.status = sel.value;
    toast("اتحدثت الحالة", "ok");
  } catch (err) { toast("مش قادرين نحدّث", "bad"); }
});
