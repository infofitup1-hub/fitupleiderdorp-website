import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const code = readFileSync(new URL('../assets/js/consent.js', import.meta.url), 'utf8');

function page(consent) {
  const handlers = [], el = () => ({style: {}, setAttribute() {}, addEventListener() {}, querySelector: () => ({}), remove() {}});
  const document = {readyState: 'complete', cookie: '', head: {appendChild() {}}, body: {appendChild() {}}, createElement: el, getElementById: () => null, addEventListener: (t, f) => handlers.push(f)};
  const store = consent ? JSON.stringify({...consent, at: Date.now()}) : null;
  const window = {document};
  vm.runInNewContext(code, {window, document, location: {hostname: 'fitupleiderdorp.nl', reload() {}}, localStorage: {getItem: () => store, setItem() {}}, Date, JSON});
  const click = href => handlers.forEach(f => f({preventDefault() {}, target: {closest: s => s === 'a[href]' ? {getAttribute: () => href} : null}}));
  const events = () => (window.dataLayer ?? []).map(a => [...a]).filter(a => a[0] === 'event');
  return {click, events};
}

test('telt WhatsApp, bellen en mailen één keer, zonder nummer of tekst', () => {
  const p = page({statistiek: true, marketing: false});
  p.click('https://wa.me/31648776322?text=Hoi%20ik%20ben%20Jan');
  p.click('tel:0648776322');
  p.click('mailto:patrick@fitupleiderdorp.nl?subject=x');
  p.click('https://wa.me/31622052526?text=Hoi');
  assert.deepEqual(JSON.parse(JSON.stringify(p.events())), [
    ['event', 'contact_click', {contact_method: 'whatsapp', contact_target: 'club'}],
    ['event', 'contact_click', {contact_method: 'phone', contact_target: 'club'}],
    ['event', 'contact_click', {contact_method: 'email', contact_target: 'club'}],
    ['event', 'contact_click', {contact_method: 'whatsapp', contact_target: 'coach'}]]);
  assert.doesNotMatch(JSON.stringify(p.events()), /Jan|0648|3164|patrick/);
});
test('zonder toestemming wordt niets geteld', () => {
  for (const c of [null, {statistiek: false, marketing: true}]) { const p = page(c); p.click('https://wa.me/31648776322'); assert.equal(p.events().length, 0); }
});
test('gewone links tellen niet mee', () => {
  const p = page({statistiek: true}); p.click('/tarieven/'); p.click('https://example.com/wa.me/'); assert.equal(p.events().length, 0);
});
