// ==========================================
// API CONFIGURATION & GLOBAL VARIABLES
// ==========================================
const API_URL = "https://script.google.com/macros/s/AKfycbxQfS72jMrEh_J93h92csb4lYPyOJ7RZyzcXPUlRFUoxMfd0uu44mDr72fi-TaDrXQWjA/exec";

if (typeof selectedServiceType === 'undefined') {
    var selectedServiceType = "Dine In"; 
}

let currentActiveInvoiceId = null; 
let nextInvoiceNumberFromServer = 1001; 

let cart = [];
let allProducts = [];
let activeCategory = 'All';
let allAddIns = [];       
let globalOrdersList = []; 

// ==========================================
// SIDEBAR & INTERFACE COUNTERS
// ==========================================
function updateSidebarInvoiceCounter() {
    const sidebarInvoiceNum = document.getElementById('sidebar-invoice-num');
    if (sidebarInvoiceNum) {
        let currentNum = currentActiveInvoiceId ? currentActiveInvoiceId : nextInvoiceNumberFromServer;
        sidebarInvoiceNum.innerText = "#" + currentNum;
    }
}

function setServiceType(type) {
    selectedServiceType = type;
    const dineInBtn = document.getElementById('service-dinein');
    const takeawayBtn = document.getElementById('service-takeaway');
    if (!dineInBtn || !takeawayBtn) return; 

    if (type === 'Dine In' || type === 'DineIn') {
        dineInBtn.className = "py-3 text-sm font-bold rounded-xl bg-success text-white shadow-sm hover:bg-success-dark transition-all flex items-center justify-center gap-2";
        takeawayBtn.className = "py-3 text-sm font-bold rounded-xl bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 transition-all flex items-center justify-center gap-2";
    } else {
        takeawayBtn.className = "py-3 text-sm font-bold rounded-xl bg-success text-white shadow-sm hover:bg-success-dark transition-all flex items-center justify-center gap-2";
        dineInBtn.className = "py-3 text-sm font-bold rounded-xl bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200 transition-all flex items-center justify-center gap-2";
    }
}

function safeAlert(msg) {
    alert(msg);
}

// ==========================================
// CART MAIN LOGIC
// ==========================================
function addToCart(product) {
    const existing = cart.find(item => item.name === product.name && !item.isAddin);
    if (existing) {
        existing.qty += 1;
    } else {
        cart.push({ ...product, qty: 1, isAddin: false, addins: [] });
    }
    updateCart();
}

function addAddinToCart(addin, targetProductName = null) {
    const mainItems = cart.filter(i => !i.isAddin);
    if (mainItems.length === 0) return;
    
    const parentItem = targetProductName ? mainItems.find(i => i.name === targetProductName) : mainItems[mainItems.length - 1];
    if (!parentItem) return;

    const cleanName = addin.name;
    const existingAddin = cart.find(
        i => i.isAddin && i.parentName === parentItem.name && i.name === "↳ " + cleanName
    );

    if (existingAddin) {
        existingAddin.qty += (addin.qty || 1);
        updateCart();
        return;
    }

    const addinLine = {
        name: "↳ " + addin.name,
        price: parseFloat(addin.price),
        qty: addin.qty || 1,
        isAddin: true,
        image: "",
        category: "Add-in",
        parentName: parentItem.name
    };
    
    const parentIdx = cart.indexOf(parentItem);
    cart.splice(parentIdx + 1, 0, addinLine);
    updateCart();
}

function getAddinsForProduct(product) {
    if (!allAddIns || allAddIns.length === 0) return [];
    const productName = (product.name || '').trim().toLowerCase();
    const productCategory = (product.category || '').trim().toLowerCase();
    return allAddIns.filter(addin => {
        if (!addin.appliesTo || addin.appliesTo.length === 0) return false;
        const tags = Array.isArray(addin.appliesTo) ? addin.appliesTo : addin.appliesTo.toString().split(',').map(s => s.trim());
        return tags.some(tag => {
            const t = tag.trim().toLowerCase();
            return t === productName || t === productCategory;
        });
    });
}

// ==========================================
// ADD-INS POPUP WINDOW
// ==========================================
let pendingProduct = null;

function openAddinsPopup(product) {
    const addinPopupOverlay  = document.getElementById("addinPopupOverlay");
    const addinPopupTitle    = document.getElementById("addinPopupTitle");
    const addinPopupList     = document.getElementById("addinPopupList");
    const relevantAddins = getAddinsForProduct(product);

    if (!relevantAddins || relevantAddins.length === 0) {
        addToCart(product);
        return;
    }

    pendingProduct = product;
    if (addinPopupTitle) addinPopupTitle.textContent = `Add-ins — ${product.name}`;

    if (addinPopupList) {
        addinPopupList.innerHTML = "";
        relevantAddins.forEach(addin => {
            const row = document.createElement("label");
            row.className = "flex items-center justify-between p-2 border-b cursor-pointer";
            row.innerHTML = `
                <div class="flex items-center gap-2">
                    <input type="checkbox" data-addin-name="${addin.name}" class="w-4 h-4 rounded border-gray-300">
                    <span class="text-sm font-semibold text-gray-700">${addin.name}</span>
                </div>
                <span class="text-sm text-gray-500">+$${parseFloat(addin.price).toFixed(2)}</span>
            `;
            addinPopupList.appendChild(row);
        });
    }

    if (addinPopupOverlay) addinPopupOverlay.style.setProperty('display', 'flex', 'important');
}

function closeAddinsPopup() {
    const addinPopupOverlay = document.getElementById("addinPopupOverlay");
    if (addinPopupOverlay) addinPopupOverlay.style.display = "none";
    pendingProduct = null;
}

// ==========================================
// QUANTITY MANAGERS
// ==========================================
function changeQuantity(name, delta) {
    const item = cart.find(item => item.name === name);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) { removeFromCart(name); return; }
    updateCart();
}

function changeAddinQuantity(name, parentName, delta) {
    const item = cart.find(i => i.isAddin && i.name === name && i.parentName === parentName);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) { removeAddinFromCart(name, parentName); return; }
    updateCart();
}

function removeAddinFromCart(name, parentName) {
    cart = cart.filter(i => !(i.isAddin && i.name === name && i.parentName === parentName));
    updateCart();
}

function removeFromCart(name) {
    cart = cart.filter(i => i.name !== name && i.parentName !== name);
    updateCart();
}

function clearCartFull() {
    cart = [];
    currentActiveInvoiceId = null;
    setServiceType("Dine In"); 
    updateCart();
    updateSidebarInvoiceCounter();
}

// ==========================================
// RENDER ORDERS TABLE
// ==========================================
function renderOrdersTable() {
    const tbody = document.getElementById("ordersTableBody");
    if (!tbody) return;

    if (!globalOrdersList || globalOrdersList.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" class="p-10 text-center text-slate-400 text-xs font-semibold">Hadda wax dalab kumeel-gaar ah (Orders) kama jiraan Sheet-ka.</td></tr>`;
        return;
    }

    tbody.innerHTML = "";

    globalOrdersList.forEach(order => {
        const keys = Object.keys(order);
        const findVal = (possibleNames) => {
            const foundKey = keys.find(k => possibleNames.includes(k.toLowerCase().trim()));
            return foundKey ? order[foundKey] : '';
        };

        const orderId     = findVal(['orderid', 'id', 'invoice', 'invoiceno']);
        const productName = findVal(['product', 'productname', 'item', 'alaabta']);
        const qty         = findVal(['qty', 'quantity', 'xaddi', 'tirada']) || 1;
        const price       = findVal(['price', 'qiimaha', 'rate']) || 0;
        const addins      = findVal(['addins', 'addin', 'dheeri']) || '-';
        const addinsPrice = findVal(['addinsprice', 'addinprice']) || 0;
        const total       = findVal(['total', 'subtotal', 'lacagta']) || (qty * price);
        const orderType   = findVal(['ordertype', 'servicetype', 'type']) || 'Dine In';

        if (!orderId || !productName) return;

        const tr = document.createElement("tr");
        tr.className = "border-b border-slate-100 hover:bg-slate-50 text-xs font-medium";
        tr.innerHTML = `
            <td class="p-4 font-bold text-brand">#${orderId}</td>
            <td class="p-4 font-semibold text-slate-800">${productName}</td>
            <td class="p-4 text-slate-700 font-bold">${qty}</td>
            <td class="p-4 text-slate-600">$${parseFloat(price).toFixed(2)}</td>
            <td class="p-4 text-slate-500 italic">${addins}</td>
            <td class="p-4 text-slate-500">+$${parseFloat(addinsPrice).toFixed(2)}</td>
            <td class="p-4 font-bold text-slate-900">$${parseFloat(total).toFixed(2)}</td>
            <td class="p-4">
                <span class="px-2.5 py-1 rounded-full text-[10px] font-bold ${orderType.toString().toLowerCase().includes('takeaway') ? 'bg-orange-50 text-orange-600 border border-orange-100' : 'bg-green-50 text-green-600 border border-green-100'}">
                    ${orderType}
                </span>
            </td>
            <td class="p-4 text-center">
                <button data-load-id="${orderId}" class="px-3 py-1.5 bg-brand hover:bg-brand-dark text-white font-bold rounded-xl transition-all text-[11px] shadow-sm">
                    📥 Load to Cart
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// ==========================================
// CART INTERFACE RENDER (VAT 0.05% INTEGRATED)
// ==========================================
const cartItemsContainer = document.getElementById("cart-items");
const subtotalElement    = document.getElementById("cart-subtotal");
const vatElement         = document.getElementById("cart-vat");
const totalElement       = document.getElementById("total");
const searchInput        = document.getElementById('search');

function updateCart() {
    if (cartItemsContainer) cartItemsContainer.innerHTML = "";

    if (cart.length === 0) {
        if (cartItemsContainer) cartItemsContainer.innerHTML = "<div class='text-gray-400 py-12 text-sm text-center'>Cart-ku waa madhan yahay.</div>";
        if (subtotalElement) subtotalElement.textContent = "0.00";
        if (vatElement) vatElement.textContent = "0.00";
        if (totalElement) totalElement.textContent = "0.00";
        return;
    }

    let subtotal = 0;
    cart.forEach(item => {
        subtotal += item.qty * item.price;

        if (item.isAddin) {
            const row = document.createElement("div");
            row.className = "cart-addin-row flex items-center justify-between px-3 py-1 pl-4 mb-1 bg-blue-50 border-l-4 border-brand";
            row.innerHTML = `
                <span class="text-[11px] font-semibold text-brand flex-1">${item.name} x${item.qty}</span>
                <span class="text-[11px] text-gray-600">+$${(item.qty * item.price).toFixed(2)}</span>
                <div class="flex gap-1 ml-2">
                    <button data-action="addin-increase" data-name="${item.name}" data-parent="${item.parentName}" class="px-1 bg-white border rounded">+</button>
                    <button data-action="addin-decrease" data-name="${item.name}" data-parent="${item.parentName}" class="px-1 bg-white border rounded">-</button>
                </div>
            `;
            cartItemsContainer.appendChild(row);
            return;
        }

        const matchedProd = allProducts.find(p => p.name === item.name);
        const imgSrc = item.image || (matchedProd ? matchedProd.image : "sawirada/default.png");

        const row = document.createElement("div");
        row.className = "flex items-center justify-between py-1.5 border-b gap-2";
        row.innerHTML = `
            <div class="flex items-center gap-2 flex-1">
                <img src="${imgSrc}" class="w-10 h-10 object-cover rounded-md border" alt="${item.name}">
                <div class="flex flex-col">
                    <span class="font-semibold text-[13px] text-gray-800">${item.name}</span>
                    <span class="text-[11px] text-gray-500">x${item.qty} = $${(item.qty * item.price).toFixed(2)}</span>
                </div>
            </div>
            <div class="flex gap-1">
                <button data-action="increase" data-name="${item.name}" class="px-2 py-0.5 border rounded bg-white">+</button>
                <button data-action="decrease" data-name="${item.name}" class="px-2 py-0.5 border rounded bg-white">-</button>
                <button data-action="remove" data-name="${item.name}" class="px-1.5 py-0.5 bg-danger text-white rounded">🗑</button>
            </div>
        `;
        cartItemsContainer.appendChild(row);
    });

    const vat = subtotal * 0.05; // VAT 5%
    const total = subtotal + vat;

    if (subtotalElement) subtotalElement.textContent = subtotal.toFixed(2);
    if (vatElement) vatElement.textContent = vat.toFixed(2);
    if (totalElement) totalElement.textContent = total.toFixed(2);
}

// ... (Inta kale ee koodhka waa inuu sii ahaadaa sidii hore, laakiin hubi in `handlePay` iyo `printReceipt` ay isticmaalayaan `vat` la xisaabiyay sida aan kor ku tusay)

if (cartItemsContainer) {
    cartItemsContainer.addEventListener("click", (e) => {
        const btn = e.target.closest("button");
        if (!btn) return;
        const name = btn.dataset.name;
        const parent = btn.dataset.parent;
        if (btn.dataset.action === "increase") changeQuantity(name, 1);
        if (btn.dataset.action === "decrease") changeQuantity(name, -1);
        if (btn.dataset.action === "remove")   removeFromCart(name);
        if (btn.dataset.action === "addin-increase") changeAddinQuantity(name, parent, 1);
        if (btn.dataset.action === "addin-decrease") changeAddinQuantity(name, parent, -1);
    });
}

// ==========================================
// LOAD DATA FROM GOOGLE SHEET
// ==========================================
async function loadProducts() {
    try {
        const response = await fetch(API_URL);
        const data = await response.json();
        
        if (data && Array.isArray(data.products)) allProducts = data.products;
        if (data && Array.isArray(data.addins)) allAddIns = data.addins;
        
        if (data) {
            if (Array.isArray(data.allOrders)) globalOrdersList = data.allOrders;
            else if (Array.isArray(data.orders)) globalOrdersList = data.orders;
            else if (Array.isArray(data)) globalOrdersList = data;
        }

        if (data && data.lastInvoiceId) {
            nextInvoiceNumberFromServer = parseInt(data.lastInvoiceId) + 1;
        }
    } catch (error) {
        console.error("Cilad soo akhrinta sheet-ka: ", error);
    }
    filterAndRender(); 
    renderOrdersTable(); 
    updateSidebarInvoiceCounter();
}

// ==========================================
// RENDER PRODUCTS
// ==========================================
function renderProducts(list) {
    const grid = document.getElementById("productsGrid");
    if (!grid) return; grid.innerHTML = "";
    list.forEach(product => {
        const card = document.createElement("div");
        card.className = "p-2.5 cursor-pointer border rounded-xl bg-white animate-in fade-in duration-200";
        card.innerHTML = `
            <img src="${product.image || 'sawirada/default.png'}" class="w-full h-[110px] object-cover rounded-[10px]">
            <h4 class="mt-2 text-sm text-gray-800 font-semibold">${product.name}</h4>
            <p class="mt-1 text-brand font-semibold text-sm">$${parseFloat(product.price).toFixed(2)}</p>
        `;
        card.addEventListener("click", () => openAddinsPopup(product));
        grid.appendChild(card);
    });
}

function filterAndRender() {
    const query = (searchInput ? searchInput.value : '').trim().toLowerCase();
    const filtered = allProducts.filter(p => {
        return ((p.name || '').toLowerCase().includes(query)) && (activeCategory === 'All' || p.category === activeCategory);
    });
    renderProducts(filtered);
}

// ==========================================
// INVOICE LOOKUP & LOAD TO CART
// ==========================================
async function handleSearchAndLoadToCart() {
    const input = document.getElementById("cartSearchInvInput");
    const status = document.getElementById("cartSearchStatus");
    if (!input || !input.value) { safeAlert("Fadlan geli nambarka aad raadinayso!"); return; }

    const targetId = input.value.trim();
    if (status) {
        status.className = "text-sm font-bold text-amber-500";
        status.innerText = "Raadinaya Sheet-ka... 🔍";
    }

    try {
        const response = await fetch(`${API_URL}?invoiceId=${targetId}`);
        const data = await response.json();

        if (!data || !data.found || !data.items || data.items.length === 0) {
            if (status) {
                status.className = "text-sm font-bold text-red-500";
                status.innerText = "Lama helin! ❌";
            }
            safeAlert(`Nambarkaas #${targetId} lagama helo diiwaanka Google Sheet.`);
            return;
        }

        cart = [];
        currentActiveInvoiceId = parseInt(targetId);

        if (data.serviceType) {
            setServiceType(data.serviceType);
        }

        data.items.forEach(item => {
            const productInfo = {
                name: item.productName || item.product,
                price: parseFloat(item.price),
                category: "Loaded",
                image: ""
            };
            
            cart.push({ ...productInfo, qty: parseInt(item.qty), isAddin: false, addins: [] });

            if (item.addins && item.addins.trim().length > 0) {
                const addinNames = item.addins.split(",");
                const totalAddinsCount = addinNames.length;
                
                addinNames.forEach(aName => {
                    const cleanAddinName = aName.trim();
                    if (cleanAddinName) {
                        const addinObj = {
                            name: cleanAddinName,
                            price: item.addinsPrice ? (parseFloat(item.addinsPrice) / totalAddinsCount) : 0,
                            qty: parseInt(item.qty) 
                        };
                        addAddinToCart(addinObj, item.productName || item.product);
                    }
                });
            }
        });

        updateCart();
        updateSidebarInvoiceCounter();
        
        if (status) {
            status.className = "text-sm font-bold text-green-600";
            status.innerText = `Rasiidhka #${targetId} waa la keenay! ✅`;
        }

    } catch (err) {
        console.error(err);
        if (status) {
            status.className = "text-sm font-bold text-red-500";
            status.innerText = "Cilad xiriirka Sheet-ka ah! ⚠️";
        }
    }
}

// ==========================================
// PROCESS SAVE ORDER & PAY ORDERS
// ==========================================
async function handleOrder() {
    if (cart.length === 0) { safeAlert("Cart-ku waa madhan yahay!"); return; }
    const orderBtn = document.getElementById("orderBtn");
    if (orderBtn) { orderBtn.innerText = "Processing..."; orderBtn.disabled = true; }

    let currentNum = currentActiveInvoiceId ? currentActiveInvoiceId : nextInvoiceNumberFromServer;
    const subtotal = cart.reduce((sum, i) => sum + (i.qty * i.price), 0);

    const itemsArray = cart.filter(item => !item.isAddin).map(item => {
        const myAddins = cart.filter(a => a.isAddin && a.parentName === item.name);
        return {
            productName: item.name,
            qty:         item.qty,
            price:       Number(item.price).toFixed(2),
            addins:      myAddins.map(a => a.name.replace("↳ ", "")).join(", "),
            addinsPrice: Number(myAddins.reduce((sum, a) => sum + parseFloat(a.price), 0)).toFixed(2),
            totalPrice:  Number((item.qty * parseFloat(item.price)) + myAddins.reduce((sum, a) => sum + parseFloat(a.price * a.qty), 0)).toFixed(2)
        };
    });

    try {
        await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
                action: "order", orderId: currentNum.toString(), date: new Date().toLocaleString(),
                items: itemsArray, subtotal: subtotal.toFixed(2), vat: "0.00", total: subtotal.toFixed(2),
                orderType: selectedServiceType 
            })
        });
    } catch (err) {}

    await loadProducts();
    clearCartFull();
    if (orderBtn) { orderBtn.innerText = "📝 Save Order"; orderBtn.disabled = false; }
    safeAlert(`Order ${currentNum} waa la kaydiyey!`);
}

async function handlePay() {
    if (cart.length === 0) { safeAlert("Cart-ku waa madhan yahay!"); return; }
    const payBtn = document.getElementById("payBtn");
    if (payBtn) { payBtn.innerText = "Processing..."; payBtn.disabled = true; }

    let currentNum = currentActiveInvoiceId ? currentActiveInvoiceId : nextInvoiceNumberFromServer;
    const subtotal = cart.reduce((sum, i) => sum + (i.qty * i.price), 0);

    const itemsArray = cart.filter(item => !item.isAddin).map(item => {
        const myAddins = cart.filter(a => a.isAddin && a.parentName === item.name);
        return {
            productName: item.name,
            qty:         item.qty,
            price:       Number(item.price).toFixed(2),
            addins:      myAddins.map(a => a.name.replace("↳ ", "")).join(", "),
            addinsPrice: Number(myAddins.reduce((sum, a) => sum + parseFloat(a.price), 0)).toFixed(2),
            totalPrice:  Number((item.qty * parseFloat(item.price)) + myAddins.reduce((sum, a) => sum + parseFloat(a.price * a.qty), 0)).toFixed(2)
        };
    });

    try {
        await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
                action: "sale", invoiceNo: currentNum.toString(), date: new Date().toLocaleString(),
                items: itemsArray, subtotal: subtotal.toFixed(2), vat: "0.00", total: subtotal.toFixed(2),
                serviceType: selectedServiceType 
            })
        });
        
        if (currentActiveInvoiceId) {
            await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify({ action: "delete_order", orderId: currentActiveInvoiceId.toString() })
            });
        }
    } catch (err) {}
    
    await loadProducts();
    clearCartFull();
    if (payBtn) { payBtn.innerText = "💵 Pay Now"; payBtn.disabled = false; }
    safeAlert(`Invoice ${currentNum} waa la iibiyey!`);
}

// =====================================
// PRINT RECEIPT (INTEGRATED NEW STYLED VERSION)
// Marka la taabto: 1) daabac rasiidhka  2) keydi Sale-ga Sheet-ka  3) nadiifi cart-ka
// =====================================
async function printReceipt() {
    if (cart.length === 0) { safeAlert('Cart is empty'); return; }

    const printBtn = document.getElementById("printBtn");
    if (printBtn) { printBtn.innerText = "Processing..."; printBtn.disabled = true; }

    let currentNum = currentActiveInvoiceId ? currentActiveInvoiceId : nextInvoiceNumberFromServer;
    const now      = new Date();
    const dateStr  = now.toLocaleDateString();
    const timeStr  = now.toLocaleTimeString();

    // Snapshot-ka cart-ka — waxaan isticmaalaynaa kani rasiidhka iyo Sheet-ka labadaba
    const cartSnapshot = cart.map(i => ({ ...i }));

    // Subtotal = dhammaan cart lines (main + addins)
    const subtotal   = cartSnapshot.reduce((sum, i) => sum + (i.qty * i.price), 0);
    const vat        = subtotal * 0.05; // 5% VAT sidii koodhkaaga ku qorneyd
    const grandTotal = subtotal + vat;

    // Build item rows — main item + add-ins sub-rows, layout QTY | DESC | AMT
    let itemsHTML = '';
    cartSnapshot.forEach(item => {
        if (item.isAddin) return;

        const myAddins  = cartSnapshot.filter(a => a.isAddin && a.parentName === item.name);
        const baseTotal = item.qty * parseFloat(item.price);

        itemsHTML += `
          <div class="item-row">
            <span class="col-qty">${item.qty}</span>
            <span class="col-desc">${item.name}</span>
            <span class="col-amt">$${Number(baseTotal).toFixed(2)}</span>
          </div>`;

        myAddins.forEach(a => {
            const cleanName = a.name.replace('↳ ', '').replace('\u21b3 ', '');
            const addinQtyLabel = a.qty > 1 ? ` x${a.qty}` : '';
            itemsHTML += `
          <div class="item-row addin-row">
            <span class="col-qty"></span>
            <span class="col-desc">+ ${cleanName}${addinQtyLabel}</span>
            <span class="col-amt">$${Number(a.qty * a.price).toFixed(2)}</span>
          </div>`;
        });
    });

    // Fur daaqadda popup-ka ee daabacaadda
    const win = window.open('', '_blank', 'width=380,height=600');
    if (!win) {
        safeAlert('Fadlan u oggolow Pop-ups mareegta si rasiidhku u furmo!');
        if (printBtn) { printBtn.innerText = "🖨️ Print Receipt"; printBtn.disabled = false; }
        return;
    }

    // Ku shub dhammaan HTML, CSS iyo Xogtii rasiidhka
    win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Receipt - ${currentNum}</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  html, body {
    background:#ffffff;
    font-family: Arial, Helvetica, sans-serif;
    color:#1a1a1a;
  }
  body {
    display:flex;
    justify-content:center;
    padding:30px 16px;
  }

  .paper { width:300px; }

  .center    { text-align:center; }
  .shopname  { font-weight:800; font-size:26px; letter-spacing:0.5px; text-transform:uppercase; margin-bottom:8px; }
  .addr-line { font-size:12.5px; color:#222; line-height:1.5; }

  .dash { border:none; border-top:1px dashed #555; margin:12px 0; }

  .info-row  { display:flex; justify-content:space-between; font-size:12px; margin-bottom:3px; }

  .col-header { display:flex; font-weight:700; font-size:11.5px; letter-spacing:0.5px; text-transform:uppercase; margin-bottom:2px; }
  .item-row   { display:flex; font-size:13px; margin-bottom:5px; align-items:baseline; }
  .col-qty    { width:26px; flex-shrink:0; }
  .col-desc   { flex:1; padding-right:6px; }
  .col-amt    { width:64px; flex-shrink:0; text-align:right; }
  .addin-row  { font-size:11.5px; color:#444; margin-top:-2px; }

  .summary-row   { display:flex; justify-content:flex-end; gap:18px; font-size:13px; margin-bottom:4px; }
  .summary-row .s-label { color:#333; }
  .summary-row .s-val   { min-width:62px; text-align:right; }
  .amount-row    { font-weight:800; font-size:16px; margin-top:6px; }

  .footer { font-size:13px; letter-spacing:0.5px; margin:16px 0 14px; color:#333; }

  @media print {
    body { padding:0; }
    .paper { width:80mm; padding:14px 16px; }
  }
</style>
</head>
<body>
  <div class="paper">
    <div class="center">
      <h2 class="shopname">HarsiWanaag</h2>
      <p class="addr-line">${selectedServiceType}</p>
    </div>
    
    <div class="dash"></div>
    
    <div class="info-row"><span>Invoice No:</span><span>#${currentNum}</span></div>
    <div class="info-row"><span>Date:</span><span>${dateStr}</span></div>
    <div class="info-row"><span>Time:</span><span>${timeStr}</span></div>
    
    <div class="dash"></div>
    
    <div class="col-header">
      <span class="col-qty">QTY</span>
      <span class="col-desc">ITEMS</span>
      <span class="col-amt">AMOUNT</span>
    </div>
    
    <div class="dash" style="margin-top:4px;"></div>
    
    ${itemsHTML}
    
    <div class="dash"></div>
    
    <div class="summary-row">
      <span class="s-label">Subtotal:</span>
      <span class="s-val">$${subtotal.toFixed(2)}</span>
    </div>
    <div class="summary-row">
      <span class="s-label">Tax (5%):</span>
      <span class="s-val">$${vat.toFixed(2)}</span>
    </div>
    <div class="summary-row amount-row">
      <span class="s-label">Total Due:</span>
      <span class="s-val">$${grandTotal.toFixed(2)}</span>
    </div>
    
    <div class="dash"></div>
    
    <div class="center footer">
      <p>Mahadsanid, Kusoo Dhawaada Markale!</p>
    </div>
  </div>

  <script>
    window.onload = function() { 
      window.print(); 
      setTimeout(function(){ window.close(); }, 300); 
    }
  </script>
</body>
</html>`);
    win.document.close();

    // =====================================
    // POST TO GOOGLE SHEET (SAVE SALE & REMOVE ORDER)
    // =====================================
    const itemsArray = cartSnapshot.filter(item => !item.isAddin).map(item => {
        const myAddins = cartSnapshot.filter(a => a.isAddin && a.parentName === item.name);
        return {
            productName: item.name,
            qty:         item.qty,
            price:       Number(item.price).toFixed(2),
            addins:      myAddins.map(a => a.name.replace("↳ ", "")).join(", "),
            addinsPrice: Number(myAddins.reduce((sum, a) => sum + parseFloat(a.price), 0)).toFixed(2),
            totalPrice:  Number((item.qty * parseFloat(item.price)) + myAddins.reduce((sum, a) => sum + parseFloat(a.price * a.qty), 0)).toFixed(2)
        };
    });

    try {
        // 1. U dir xogta Sale-ka nidaamka Google Sheet
        await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({
                action: "sale", invoiceNo: currentNum.toString(), date: `${dateStr} ${timeStr}`,
                items: itemsArray, subtotal: subtotal.toFixed(2), vat: vat.toFixed(2), total: grandTotal.toFixed(2),
                serviceType: selectedServiceType 
            })
        });
        
        // 2. Haddii uu ahaa dalab la load-gareeyey (Order), ka tirtir sheet-ka dhexdiisa bogga Orders
        if (currentActiveInvoiceId) {
            await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' },
                body: JSON.stringify({ action: "delete_order", orderId: currentActiveInvoiceId.toString() })
            });
        }
    } catch (err) {
        console.error("Cilad dhinaca kaydinta Sheet-ka ah: ", err);
    }
    
    // Cusboonaysii nidaamka POS-ka oo faaruji dambiisha
    await loadProducts();
    clearCartFull();
    
    if (printBtn) { printBtn.innerText = "🖨️ Print Receipt"; printBtn.disabled = false; }
}

// ==========================================
// REAL-TIME AUTO REFRESH (4 ILBIRIQSIda MARBA)
// ==========================================
setInterval(async () => {
    try {
        const ordersPage = document.getElementById("orders-page");
        if (ordersPage && ordersPage.style.display !== "none") {
            
            const response = await fetch(API_URL);
            const data = await response.json();
            
            let incomingOrders = [];
            if (data) {
                if (Array.isArray(data.allOrders)) incomingOrders = data.allOrders;
                else if (Array.isArray(data.orders)) incomingOrders = data.orders;
                else if (Array.isArray(data)) incomingOrders = data;
            }

            if (JSON.stringify(globalOrdersList) !== JSON.stringify(incomingOrders)) {
                globalOrdersList = incomingOrders;
                renderOrdersTable();
                console.log("Diiwaanka Orders-ka si toos ah ayaa loo cusboonaysiiyey! ⚡");
            }
        }
    } catch (error) {
        console.error("Cilad ka dhalatay dib u soo akhrinta Live-ka ah:", error);
    }
}, 4000);

// ==========================================
// NIDAAMKA BILOWGA FAJLKA (DOM LOADED EVENTS)
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    loadProducts();

    if (searchInput) searchInput.addEventListener('input', filterAndRender);

    const categoryButtons = document.querySelectorAll('.cat-btn');
    if (categoryButtons) {
        categoryButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                categoryButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                activeCategory = btn.textContent.trim();
                filterAndRender();
            });
        });
    }

    document.getElementById("addinPopupConfirm")?.addEventListener("click", () => {
        if (!pendingProduct) return;
        addToCart(pendingProduct);
        const checked = document.getElementById("addinPopupList")?.querySelectorAll('input[type="checkbox"]:checked') || [];
        checked.forEach(chk => {
            const addin = allAddIns.find(a => a.name === chk.dataset.addinName);
            if (addin) addAddinToCart(addin);
        });
        closeAddinsPopup();
    });

    document.getElementById("addinPopupSkip")?.addEventListener("click", () => {
        if (pendingProduct) addToCart(pendingProduct);
        closeAddinsPopup();
    });

    document.getElementById("nav-sales")?.addEventListener("click", () => {
        document.getElementById("sales-page").style.display = "flex";
        document.getElementById("orders-page").style.display = "none";
        document.getElementById("additems-page").style.display = "none";
    });
    document.getElementById("nav-orders")?.addEventListener("click", () => {
        document.getElementById("sales-page").style.display = "none";
        document.getElementById("orders-page").style.display = "block";
        document.getElementById("additems-page").style.display = "none";
        renderOrdersTable(); 
    });
    document.getElementById("nav-additems")?.addEventListener("click", () => {
        document.getElementById("sales-page").style.display = "none";
        document.getElementById("orders-page").style.display = "none";
        document.getElementById("additems-page").style.display = "block";
    });

    document.getElementById("orders-page")?.addEventListener("click", (e) => {
        const btn = e.target.closest("button[data-load-id]");
        if (!btn) return;
        const loadId = btn.dataset.loadId;
        const inputField = document.getElementById("cartSearchInvInput");
        if (inputField) {
            inputField.value = loadId;
            handleSearchAndLoadToCart();
            document.getElementById("nav-sales")?.click(); 
        }
    });

    document.getElementById('service-dinein')?.addEventListener('click', () => setServiceType('Dine In'));
    document.getElementById('service-takeaway')?.addEventListener('click', () => setServiceType('Takeaway'));

    document.getElementById('orderBtn')?.addEventListener('click', handleOrder);
    document.getElementById('payBtn')?.addEventListener('click', handlePay);
    
    document.getElementById('searchCartBtn')?.addEventListener('click', handleSearchAndLoadToCart);
    document.getElementById('printBtn')?.addEventListener('click', printReceipt);
    
    document.getElementById('clearCartBtn')?.addEventListener('click', () => {
        if (cart.length > 0 && confirm("Ma hubtaa inaad tirtirto Cart-ka?")) clearCartFull();
    });
    
    setServiceType("Dine In");
});