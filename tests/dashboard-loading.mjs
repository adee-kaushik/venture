import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
const require = createRequire(import.meta.url);
require.extensions['.css'] = () => {};
// Child panels have independent workflows; exercise the real dashboard lifecycle.
for (const path of ['../src/components/dashboard/Overview.tsx', '../src/components/dashboard/TeamSettings.tsx']) {
  const resolved = require.resolve(path);
  require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports: { __esModule: true, default: () => null } };
}
const React = require('react');
const { act } = React;
const { createRoot } = require('react-dom/client');
const Dashboard = require('../src/app/dashboard/page.tsx').default;
const dom = new JSDOM('<div id="root"></div>', { url: 'https://venturelab.test/dashboard' });
globalThis.window = dom.window;
globalThis.self = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const container = document.getElementById('root');
const businesses = [
  { id: 'real-salon', slug: 'star-saloon', name: 'Star Saloon', templateType: 'salon' },
  { id: 'real-cafe', slug: 'star-cafe', name: 'Star Cafe', templateType: 'cafe' }
];
const response = (data, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => data });
const payload = { success: true, stats: {}, leads: [], items: [], unanswered: [], bookings: [], conversations: [], integrations: { whatsappSetup: { configured: false, missing: ['WHATSAPP_TOKEN'] } } };
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
let passed = 0;
function ok(condition, label) { assert.ok(condition, label); passed++; console.log('PASS', label); }
let root;
async function mount() { root = createRoot(container); await act(async () => root.render(React.createElement(Dashboard))); }
async function unmount() { await act(async () => root.unmount()); }
const requests = [];
const authorised = deferred();
globalThis.fetch = async (url, options) => {
  requests.push({ url, options });
  if (url === '/api/business') return authorised.promise;
  return response(payload);
};
await mount();
ok(requests.length === 1 && requests[0].url === '/api/business', 'No record requests run while the authorised business is loading');
ok(container.textContent.includes('Opening your workspace'), 'Loading state does not show demo businesses or a false WhatsApp status');
await act(async () => authorised.resolve(response({ success: true, businesses, role: 'owner', isAdmin: true })));
ok(requests.length === 7 && requests.slice(1).every(r => r.url.endsWith('businessId=real-salon')), 'All six initial record requests use the signed-in business');
ok(!container.querySelector('[role="alert"]') && container.textContent.includes('Star Saloon'), 'Authorised workspace opens without the false access error');
ok(container.textContent.includes('WhatsApp setup needed'), 'Missing WhatsApp setup is displayed separately from workspace errors');
let oldStats;
let deferOld = true;
globalThis.fetch = async url => {
  if (deferOld && url.startsWith('/api/stats?businessId=real-salon')) { oldStats = deferred(); return oldStats.promise; }
  return response(payload);
};
const refresh = [...container.querySelectorAll('button')].find(b => b.textContent === 'Refresh');
await act(async () => refresh.click());
const select = container.querySelector('select');
await act(async () => { select.value = 'real-cafe'; select.dispatchEvent(new window.Event('change', { bubbles: true })); });
ok(container.textContent.includes('Welcome, Star Cafe'), 'Business switch updates the selected workspace');
await act(async () => oldStats.resolve(response({ error: 'This business is not in your workspace' }, 403)));
ok(!container.querySelector('[role="alert"]') && container.textContent.includes('Star Cafe'), 'A late failed request from the previous workspace cannot overwrite the current workspace');
await unmount();
// A real endpoint failure must remain visible and recover via Refresh.
globalThis.fetch = async url => url === '/api/business'
  ? response({ success: true, businesses: businesses.slice(0, 1) })
  : url.startsWith('/api/leads') ? response({ error: 'Leads temporarily unavailable' }, 503) : response(payload);
await mount();
ok(container.querySelector('[role="alert"]')?.textContent === 'Leads temporarily unavailable', 'Non-stats endpoint errors are visible rather than silently ignored');
globalThis.fetch = async () => response(payload);
await act(async () => [...container.querySelectorAll('button')].find(b => b.textContent === 'Refresh').click());
ok(!container.querySelector('[role="alert"]'), 'Successful refresh clears a real loading error');
await unmount();
// Failed business discovery must offer retry instead of an endless spinner.
globalThis.fetch = async () => response({ error: 'Workspace temporarily unavailable' }, 503);
await mount();
ok(container.querySelector('[role="alert"]')?.textContent === 'Workspace temporarily unavailable', 'Business discovery failures show a useful error');
globalThis.fetch = async url => response(url === '/api/business' ? { success: true, businesses: businesses.slice(0, 1) } : payload);
await act(async () => [...container.querySelectorAll('button')].find(b => b.textContent.includes('Retry')).click());
ok(container.textContent.includes('Welcome, Star Saloon'), 'Retry recovers a failed business lookup');
await unmount();
const ChatView = require('../src/components/chat/CustomerChatView.tsx').default;
const { getTemplate } = require('../src/lib/templates/index.ts');
const scrollTargets = [];
window.HTMLElement.prototype.scrollTo = function(options) { scrollTargets.push({ element: this, options }); };
window.HTMLElement.prototype.scrollIntoView = function() { throw Error('Chat must not scroll the outer document'); };
root = createRoot(container);
await act(async () => root.render(React.createElement(ChatView, {
  demo: true,
  business: { ...businesses[0], name: 'A Very Long Salon Business Name', city: 'Jaipur', timings: 'Please contact the business for opening hours', address: '', contact: '+91 9000000001' },
  template: getTemplate('salon')
})));
ok(scrollTargets.length > 0 && scrollTargets.every(t => t.element.getAttribute('role') === 'log'), 'Chat auto-scroll is confined to the conversation pane and cannot clip the outer header');
ok(container.querySelector('a[href="tel:+919000000001"]'), 'Business contact is available as a direct call link');
await act(async () => container.querySelector('button[aria-label="Appointment Booking"]').click());
ok(container.textContent.includes('Your Full Name') && container.querySelector('input[type="datetime-local"]'), 'Mobile booking button opens the appointment form');
await act(async () => [...container.querySelectorAll('button')].find(b => b.textContent === 'Cancel').click());
ok(!container.querySelector('input[type="datetime-local"]'), 'Booking modal can be dismissed without affecting the chat');
await unmount();
dom.window.close();
console.log(`\n${passed} dashboard and chat UI checks passed (simulated API responses).`);
