/* HundeHype Kasse — Square Web Payments SDK Kartenformular (Zahlung bleibt auf unserer Domain). */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const CART_KEY = 'hh_cart';
  const FORM_KEY = 'hh_checkout';
  let CAT, CFG, payments, card, totalCents = 0, busy = false;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (c) => (c / 100).toFixed(2).replace('.', ',') + ' €';
  const readCart = () => { try { return JSON.parse(localStorage.getItem(CART_KEY)) || {}; } catch { return {}; } };

  const US_STATES = 'AL,AK,AZ,AR,CA,CO,CT,DE,DC,FL,GA,HI,ID,IL,IN,IA,KS,KY,LA,ME,MD,MA,MI,MN,MS,MO,MT,NE,NV,NH,NJ,NM,NY,NC,ND,OH,OK,OR,PA,RI,SC,SD,TN,TX,UT,VT,VA,WA,WV,WI,WY'.split(',');
  function renderState() {
    const c = $('#country').value, w = $('#state-wrap'), prev = $('#state')?.value || '';
    const row = w.closest('.row3');
    const needsState = (c === 'US' || c === 'CA' || c === 'AU' || c === 'GB');
    if (c === 'US') w.innerHTML = `<select id="state" name="state" autocomplete="address-level1" required><option value="">State</option>${US_STATES.map((s) => `<option ${s === prev ? 'selected' : ''}>${s}</option>`).join('')}</select><label for="state">State</label>`;
    else if (needsState) w.innerHTML = `<input id="state" name="state" autocomplete="address-level1" placeholder=" " value="${esc(prev)}" ${c === 'CA' || c === 'AU' ? 'required' : ''}><label for="state">Region</label>`;
    else w.innerHTML = '';
    w.hidden = !needsState;
    if (row) row.classList.toggle('no-state', !needsState);
  }

  function renderSummary() {
    const cart = readCart();
    const b = CAT.bundles?.[cart.bundle];
    if (!b) { $('.co-wrap').hidden = true; $('.co-sum-toggle').hidden = true; $('.co-empty').hidden = false; return false; }
    $('.co-wrap').hidden = false; $('.co-empty').hidden = true;
    const addonIds = Array.isArray(cart.addons) ? cart.addons.filter((id) => CAT.addons?.[id]) : [];
    const img = CAT.product?.image || 'images/logo.png';
    let sub = b.price_cents;
    let html = `<div class="co-line"><div class="co-thumb"><img src="${esc(img)}" alt=""><span>${b.qty}</span></div><div class="co-li"><b>${esc(CAT.product?.title || 'HundeHype')}</b><small>${esc(b.label)}</small></div><b>${money(b.price_cents)}</b></div>`;
    for (const id of addonIds) { const a = CAT.addons[id]; sub += a.price_cents; html += `<div class="co-line"><div class="co-li"><b>${esc(a.label)}</b><small>Extra</small></div><b>${money(a.price_cents)}</b></div>`; }
    $('.co-lines').innerHTML = html;
    $('.co-ships').innerHTML = `<label class="co-ship on"><input type="radio" name="ship" checked><span class="rdo"></span><span class="co-ship-name"><b>${esc(CAT.store?.shipping_label || 'Gratis Versand')}</b><small>${esc(CAT.store?.shipping_eta || '')}</small></span><b class="co-ship-price">GRATIS</b></label>`;
    totalCents = sub;
    $('.co-sub-v').textContent = money(sub);
    $('.co-ship-v').textContent = 'GRATIS';
    $('.co-total').textContent = money(totalCents);
    const sm = $('.co-total-sm'); if (sm) sm.textContent = money(totalCents);
    $('#pay-btn').textContent = 'Jetzt bezahlen · ' + money(totalCents);
    return true;
  }

  const showError = (msg) => { const e = $('.co-error'); e.textContent = msg; e.hidden = !msg; if (msg) e.scrollIntoView({ behavior: 'smooth', block: 'center' }); };

  function customer() {
    const v = (id) => $('#' + id)?.value.trim() || '';
    return { email: v('email'), phone: v('phone'), firstName: v('firstName'), lastName: v('lastName'),
      address: { line1: v('line1'), line2: v('line2'), city: v('city'), state: v('state'), zip: v('zip'), country: v('country') } };
  }
  function validate() {
    for (const el of $$('input[required],select[required]', $('#co-form'))) {
      if (el.type === 'email') el.value = el.value.replace(/\s+/g, '');
      if (!el.value.trim() || (el.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(el.value.trim()))) {
        el.closest('.f')?.classList.add('bad'); el.focus();
        showError(el.type === 'email' ? 'Bitte gib eine gültige E-Mail-Adresse ein.' : 'Bitte fülle alle Pflichtfelder aus.');
        return false;
      }
    }
    return true;
  }
  const saveForm = () => { try { localStorage.setItem(FORM_KEY, JSON.stringify(customer())); } catch {} };
  function restoreForm() {
    try {
      const c = JSON.parse(localStorage.getItem(FORM_KEY)); if (!c) return;
      for (const k of ['email', 'phone', 'firstName', 'lastName']) if (c[k] && $('#' + k)) $('#' + k).value = c[k];
      if (c.address) { $('#country').value = c.address.country || 'DE'; renderState(); for (const k of ['line1', 'line2', 'city', 'state', 'zip']) if (c.address[k] && $('#' + k)) $('#' + k).value = c.address[k]; }
    } catch {}
  }

  async function charge(sourceId) {
    const cart = readCart();
    const res = await fetch('/.netlify/functions/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cart: { bundle: cart.bundle, addons: cart.addons || [] }, customer: customer(), sourceId, expectedTotal: totalCents }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) throw new Error(j.error || 'Die Zahlung ist fehlgeschlagen. Bitte versuche es erneut.');
    try { localStorage.removeItem(CART_KEY); } catch {}
    location.href = `success.html?order=${encodeURIComponent(j.orderNumber)}`;
  }

  async function run(tokenizer) {
    if (busy) return;
    showError('');
    if (!validate()) return;
    saveForm();
    $('#pay-btn').disabled = true;
    let wd;
    try {
      const c = customer();
      const result = await tokenizer({
        amount: (totalCents / 100).toFixed(2), currencyCode: 'USD', intent: 'CHARGE', customerInitiated: true, sellerKeyedIn: false,
        billingContact: { givenName: c.firstName, familyName: c.lastName, email: c.email, phone: c.phone || undefined,
          addressLines: [c.address.line1, c.address.line2].filter(Boolean), city: c.address.city, state: c.address.state, postalCode: c.address.zip, countryCode: c.address.country },
      });
      if (result?.status !== 'OK' || !result.token) throw new Error(result?.errors?.[0]?.message ? `Bitte prüfe deine Kartendaten: ${result.errors[0].message}` : 'Bitte prüfe deine Kartendaten.');
      busy = true; $('.co-overlay').hidden = false;
      wd = setTimeout(() => { busy = false; $('.co-overlay').hidden = true; $('#pay-btn').disabled = false; showError('Das dauert länger als erwartet — bitte prüfe deine Verbindung und versuche es erneut.'); }, 30000);
      await charge(result.token);
      clearTimeout(wd);
    } catch (e) {
      clearTimeout(wd);
      busy = false; $('.co-overlay').hidden = true; $('#pay-btn').disabled = false;
      showError(e.message || 'Die Zahlung ist fehlgeschlagen. Bitte versuche es erneut.');
    }
  }

  const loadScript = (src) => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = bad; document.head.append(s); });
  const cfgPromise = (async () => { const r = await fetch('/.netlify/functions/pay', { cache: 'no-store' }); const j = await r.json(); if (!r.ok || !j.applicationId) throw new Error(j.error || 'config'); return j; })();
  cfgPromise.catch(() => {});
  const sdkPromise = loadScript('https://web.squarecdn.com/v1/square.js');
  sdkPromise.catch(() => {});

  async function initSquare() {
    try {
      CFG = await cfgPromise;
      if (CFG.env === 'production') await sdkPromise;
      else await loadScript('https://sandbox.web.squarecdn.com/v1/square.js');
      payments = window.Square.payments(CFG.applicationId, CFG.locationId);
      card = await payments.card({ style: { 'input': { fontSize: '16px' }, '.input-container': { borderColor: '#e3eae5', borderRadius: '10px' }, '.input-container.is-focus': { borderColor: '#1f9d57' }, '.input-container.is-error': { borderColor: '#e0534f' } } });
      $('#card-container').innerHTML = '';
      await card.attach('#card-container');
      $('#pay-btn').disabled = false;
    } catch (e) {
      console.error(e);
      $('#card-container').innerHTML = '<div class="co-card-ph"><span>Kartennummer</span><span>MM/JJ</span><span>CVV</span><span>PLZ</span></div><p class="co-loading">Das sichere Kartenformular wird hier geladen, sobald die Verbindung bereit ist.</p>';
    }
  }

  async function boot() {
    initSquare();
    try { CAT = await (await fetch('data/catalog.json', { cache: 'no-cache' })).json(); }
    catch { showError('Shop-Daten konnten nicht geladen werden. Bitte aktualisiere die Seite.'); return; }
    renderState();
    restoreForm();
    if (!renderSummary()) return;
    $('#country').addEventListener('change', renderState);
    $('#co-form').addEventListener('input', (e) => e.target.closest('.f')?.classList.remove('bad'));
    $('#co-form').addEventListener('submit', (e) => { e.preventDefault(); if (card) run((d) => card.tokenize(d)); });
    const t = $('.co-sum-toggle');
    if (t) t.addEventListener('click', () => { const open = document.body.classList.toggle('sum-open'); t.setAttribute('aria-expanded', open); });
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
})();
