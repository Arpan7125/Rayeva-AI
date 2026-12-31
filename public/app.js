'use strict';

const $ = (id) => document.getElementById(id);
const rupees = (n) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** Build an element. Text always goes in as text, never as HTML. */
function el(tag, attributes = {}, ...children) {
  const node = tag === 'svg' || tag === 'rect'
    ? document.createElementNS('http://www.w3.org/2000/svg', tag)
    : document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

function visitorId() {
  let id = sessionStorage.getItem('visitor');
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem('visitor', id);
  }
  return id;
}

async function api(path, body) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'X-Visitor-Id': visitorId(), ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const json = await response.json().catch(() => null);
  if (json?.success) return json.data;
  const details = json?.details?.map((detail) => detail.message).join('. ');
  throw new Error(details || json?.error || 'Something went wrong. Try again.');
}

const sourceNote = (source) => el('p', { class: 'source' }, {
  claude: 'Drafted by Claude, then checked by code',
  sample: 'Drafted by sample rules, then checked by code',
  template: 'The AI text broke a rule, so this is our own wording',
}[source]);

/** Run a form: lock its button, then show the result or the error. */
function onSubmit(form, target, work) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('.primary');
    const label = button.textContent;
    button.disabled = true;
    button.textContent = 'Working…';
    $('announce').textContent = '';
    try {
      const content = await work(Object.fromEntries(new FormData(form)));
      if (target) {
        target.replaceChildren(...content);
        $('announce').textContent = 'The result is ready.';
      }
    } catch (error) {
      if (target) {
        target.replaceChildren(el('p', { class: 'error' }, error.message));
        $('announce').textContent = error.message;
      }
    } finally {
      button.disabled = false;
      button.textContent = label;
      // Disabling a focused button drops the keyboard focus.
      if (document.activeElement === document.body) button.focus({ preventScroll: true });
    }
  });
}

// Tabs
const tabs = [...document.querySelectorAll('[role="tab"]')];
function selectTab(tab) {
  for (const other of tabs) {
    const selected = other === tab;
    other.setAttribute('aria-selected', selected);
    other.tabIndex = selected ? 0 : -1;
    $(other.getAttribute('aria-controls')).hidden = !selected;
  }
  if (tab.id === 'tab-history') loadHistory();
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = tabs[(index + step + tabs.length) % tabs.length];
    selectTab(next);
    next.focus();
  });
});

// Proposal
function bar(label, amount, scale, over) {
  return el('div', { class: 'bar' },
    el('span', {}, label),
    el('svg', { 'aria-hidden': 'true', class: over ? 'over' : 'fits' },
      el('rect', { class: 'track', width: '100%', height: '14', rx: '3' }),
      el('rect', { class: 'fill', width: `${Math.max(1, (amount / scale) * 100)}%`, height: '14', rx: '3' })),
    el('b', {}, rupees(amount)));
}

function proposalView(p) {
  const cost = p.costBreakdown;
  const scale = Math.max(p.draftTotal, p.budgetLimit);
  const moneyRow = (label, value) => el('tr', {}, el('td', { colspan: '3' }, label), el('td', { class: 'num' }, value));
  return [
    sourceNote(p.source),
    el('h2', {}, p.title),
    el('p', {}, p.wasOverBudget ? `Before the budget check: ${p.summary}` : p.summary),
    el('div', { class: 'verdict' },
      el('strong', {}, p.wasOverBudget
        ? `The draft was ${rupees(p.draftTotal - p.budgetLimit)} over budget. The code brought it down.`
        : 'The draft was within budget. The code left it alone.'),
      el('div', { class: 'bars' },
        bar('Draft', p.draftTotal, scale, p.wasOverBudget),
        bar('Budget', p.budgetLimit, scale),
        bar('Final', cost.total, scale))),
    el('div', { class: 'scroll' }, el('table', {},
      el('thead', {}, el('tr', {}, el('th', {}, 'Product'), el('th', { class: 'num' }, 'Quantity'), el('th', { class: 'num' }, 'Price'), el('th', { class: 'num' }, 'Total'))),
      el('tbody', {}, p.items.map((item) => el('tr', {},
        el('td', {}, item.productName, el('span', { class: 'small' }, item.reason)),
        el('td', { class: 'num' }, item.draftQuantity !== item.quantity && el('del', {}, el('span', { class: 'hidden-text' }, 'Draft '), String(item.draftQuantity)), item.draftQuantity !== item.quantity && el('span', { class: 'hidden-text' }, ', final '), String(item.quantity)),
        el('td', { class: 'num' }, rupees(item.unitCost)),
        el('td', { class: 'num' }, rupees(item.totalCost))))),
      el('tfoot', {},
        moneyRow('Subtotal', rupees(cost.subtotal)),
        moneyRow('Discount, 10%', `−${rupees(cost.discount)}`),
        moneyRow('Shipping, 4%', rupees(cost.shipping)),
        moneyRow('Total', rupees(cost.total))))),
    p.removed.length > 0 && el('h3', {}, 'Removed by the code'),
    p.removed.length > 0 && el('ul', { class: 'plain' }, p.removed.map((r) => el('li', {}, `${r.name ?? r.productId}: ${r.why}`))),
    el('p', { class: 'small' }, `Uses ${p.budgetUsedPercent}% of the budget. Sustainability score ${p.sustainabilityScore} of 100, from our own points per attribute. It is not a certified rating.`),
  ].filter(Boolean);
}
onSubmit($('proposal-form'), $('proposal-result'), async (form) => proposalView(await api('/proposals/generate', {
  ...form,
  budgetLimit: Number(form.budgetLimit),
  employees: form.employees ? Number(form.employees) : undefined,
})));

// Product tags
onSubmit($('product-form'), $('product-result'), async (form) => {
  const p = await api('/catalog/classify', form);
  return [
    sourceNote(p.source),
    el('h2', {}, `${p.primaryCategory}: ${p.subCategory}`),
    el('p', {}, p.reasoning),
    el('h3', {}, 'Eco claims, with the seller’s words'),
    p.claims.length > 0 && el('p', { class: 'small' }, 'Read the quote: a claim may cover only part of the product, such as its packaging.'),
    p.claims.length > 0
      ? el('ul', { class: 'plain' }, p.claims.map((claim) => el('li', {}, el('strong', {}, claim.filter), `: “${claim.quote}”`)))
      : el('p', { class: 'small' }, 'None. The seller’s text does not state any.'),
    p.rejectedClaims.length > 0 && el('p', { class: 'error' }, `Rejected because the seller never said it: ${p.rejectedClaims.join(', ')}`),
    el('h3', {}, 'Search tags'),
    el('ul', { class: 'tags' }, p.seoTags.map((tag) => el('li', {}, tag))),
    p.confidence !== null && el('p', { class: 'small' }, `Category confidence: ${Math.round(p.confidence * 100)}%. This is the drafter’s own estimate, not a measured accuracy.`),
  ].filter(Boolean);
});

// Support
const chat = $('support-chat');
onSubmit($('support-form'), null, async (form) => {
  chat.querySelector('.empty')?.remove();
  const customer = form.phone.endsWith('1') ? 'Customer A' : 'Customer B';
  chat.append(el('li', { class: 'them' }, form.message, el('span', { class: 'small' }, customer)));
  try {
    const r = await api('/support/message', form);
    chat.append(el('li', { class: r.escalated ? 'us handover' : 'us' }, r.reply,
      el('span', { class: 'small' }, r.escalated ? `Marked for a person: ${r.escalationReason}` : `Understood as: ${r.intent.replaceAll('_', ' ')}`)));
  } catch (error) {
    chat.append(el('li', { class: 'error' }, error.message));
  }
});

// Order impact
let orders = [];
function showOrderItems() {
  const order = orders.find((o) => o.orderNumber === $('impact-orders').value);
  $('impact-items').replaceChildren(...(order?.items ?? []).map((i) => el('li', {}, `${i.quantity} × ${i.name}, from ${i.sourceDistanceKm} km away`)));
}
$('impact-orders').addEventListener('change', showOrderItems);
onSubmit($('impact-form'), $('impact-result'), async (form) => {
  if (!form.orderNumber) throw new Error('The orders did not load. Reload the page.');
  const r = await api(`/impact/${encodeURIComponent(form.orderNumber)}`, {});
  const figure = (label, value) => el('div', {}, el('dt', {}, label), el('dd', {}, value));
  const a = r.assumptions;
  return [
    sourceNote(r.source),
    el('h2', {}, `Order ${r.orderNumber}`),
    el('p', {}, r.statement),
    el('dl', { class: 'figures' },
      figure('Plastic avoided', `${r.metrics.plasticSavedGrams} g`),
      figure('CO₂e avoided', `${r.metrics.carbonAvoidedKg} kg`),
      figure('Sourced nearby', `${r.metrics.localSourcingPct}%`)),
    el('h3', {}, 'Assumptions behind these numbers'),
    el('p', { class: 'small' }, `Ordinary item: ${a.plasticPerConventionalItemG} g plastic, ${a.carbonPerConventionalItemKg} kg CO₂e. Alternative: ${a.plasticPerAlternativeItemG} g, ${a.carbonPerAlternativeItemKg} kg. These are placeholder values without a published source, so do not quote the results as real savings.`),
  ];
});

// History
async function loadHistory() {
  const table = (headings, rows, empty) => (rows.length === 0 ? el('p', { class: 'empty' }, empty) : el('table', {},
    el('thead', {}, el('tr', {}, headings.map((h) => el('th', {}, h)))),
    el('tbody', {}, rows.map((cells) => el('tr', {}, cells.map((cell) => el('td', {}, cell)))))));
  try {
    const [proposals, products] = await Promise.all([api('/proposals'), api('/catalog/products')]);
    $('history-proposals').replaceChildren(table(['Client', 'Budget', 'Total'], proposals.map((p) => [p.clientName, rupees(p.budgetLimit), rupees(p.totalCost)]), 'No proposals yet.'));
    $('history-products').replaceChildren(table(['Name', 'Category', 'Eco claims'], products.map((p) => [p.name, p.primaryCategory, p.sustainabilityFilters.join(', ') || 'none']), 'No products yet.'));
  } catch (error) {
    $('history-proposals').replaceChildren(el('p', { class: 'error' }, error.message));
    $('history-products').replaceChildren();
  }
}

// Start
(async () => {
  try {
    const health = await (await fetch('/health')).json();
    const answers = health.ai === 'claude'
      ? 'Drafts come from Claude.'
      : 'Drafts here come from simple sample rules, not a live AI. The checks are the real ones. The sample proposal ignores the budget on purpose.';
    $('notice').textContent = `${answers}${health.demo ? ' Your data is private. It is deleted after about 30 idle minutes, or sooner if the demo is busy.' : ''}`;
  } catch {
    $('notice').textContent = 'Could not reach the server. Reload the page in a minute.';
    return;
  }
  try {
    orders = await api('/impact/orders');
    $('impact-orders').replaceChildren(...orders.map((o) => el('option', { value: o.orderNumber }, o.orderNumber)));
    showOrderItems();
  } catch (error) {
    $('impact-items').replaceChildren(el('li', {}, error.message));
  }
})();
