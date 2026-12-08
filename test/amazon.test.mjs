// Amazon's buy box read from plain HTML (src/lib/amazon.js), in plain Node.
//   node test/amazon.test.mjs
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { isAmazonProduct, readAmazon } = await import(pathToFileURL(path.join(root, 'src/lib/amazon.js')).href);
const fixture = (f) => fs.readFileSync(path.join(root, 'test/fixtures', f), 'utf8');

let fails = 0;
const ok = (c, m, extra) => { console.log((c ? 'OK:   ' : 'FAIL: ') + m + (c || extra === undefined ? '' : ' — ' + JSON.stringify(extra))); if (!c) fails++; };

// --- which addresses ---
for (const u of ['https://www.amazon.pl/OM-SYSTEM-Wodoodporny/dp/B0CGLZZ9GC/ref=sr_1_2?crid=X', 'https://www.amazon.it/-/en/Samsung-T7/dp/B087DFFJRD',
  'https://amazon.co.uk/gp/product/B087DFFJRD?th=1', 'https://www.amazon.com.au/dp/B087DFFJRD/', 'https://www.amazon.com/dp/0306406152']) ok(isAmazonProduct(u), 'product page: ' + u);
for (const u of ['https://www.amazon.pl/s?k=aparat', 'https://www.amazon.it/', 'https://amazon.shop.example/dp/B087DFFJRD', 'https://notamazon.it/dp/B087DFFJRD',
  'https://music.amazon.it/dp/B087DFFJRD', 'not a url']) ok(!isAmazonProduct(u), 'not one: ' + u);

// --- the buy box, as amazon.pl and amazon.it served it on 2026-12-08 (reduced) ---
const hidden = (n, v) => `<input type="hidden" name="${n}" value="${v}" id="${n}"/>`;
const form = ({ amount, cur, offer = 'ZfnXzmCdfr918ERG%2F', buttons = true }) => `<form method="post" id="addToCart" action="/gp/product/handle-buy-box/ref=dp_start-bbf_1_glance" class="a-content">
  ${amount ? hidden('items[0.base][customerVisiblePrice][amount]', amount) + hidden('items[0.base][customerVisiblePrice][currencyCode]', cur) : ''}
  <input type="hidden" id="offerListingID" name="offerListingID" value="${offer}">
  ${buttons ? '<input id="add-to-cart-button" name="submit.add-to-cart" type="submit"/>' : ''}</form>`;
const page = (body, title = 'OM SYSTEM Tough TG-7') => `<html><body><div id="dp-container">
  <button id="nav-assist-add-to-cart">Dodaj do koszyka</button>
  <h1 id="title"><span id="productTitle" class="a-size-medium">   ${title}  </span></h1>${body}
  <ol class="a-carousel"><li><span class="a-price"><span class="a-offscreen">211,00 zł</span></span></li></ol></div></body></html>`;

let r = readAmazon(page(form({ amount: '1785.0', cur: 'PLN' }), 'Monitor da studio | woofer da 5&quot; &amp; tweeter'));
ok(r?.kind === 'offer' && r.price === 1785 && r.currency === 'PLN' && r.availability === 'InStock', "the buy box's price, currency and stock", r);
ok(r?.title === 'Monitor da studio | woofer da 5" & tweeter', 'the title, decoded', r?.title);
r = readAmazon(page(form({ amount: '34.97', cur: 'EUR' }) + form({ amount: '31.47', cur: 'EUR', buttons: false })));
ok(r?.price === 34.97, 'Subscribe & Save: the one-time price, not the subscription one', r);
r = readAmazon(page(form({ amount: '20.99', cur: 'EUR', buttons: false })));
ok(r === null, 'a price with nothing to press is left to the tab', r);

// --- no offer of its own ---
r = readAmazon(page('<div id="unqualifiedBuyBox"><span id="buybox-see-all-buying-choices">Wszystkie opcje zakupu</span></div>' + form({ offer: '', buttons: false })));
ok(r?.kind === 'nofeatured' && r.price === undefined, 'only "See all buying options": no price', r);
r = readAmazon(fixture('amazon-it-no-featured-offer.html'));
ok(r?.kind === 'nofeatured', "the saved amazon.it page without a featured offer: no ad tile's price", r);
r = readAmazon(fixture('amazon-pl-unavailable.html'));
ok(r?.kind === 'unavailable', 'the saved "Chwilowo niedostępne" page: unavailable, no carousel price', r);
r = readAmazon(page('<div id="outOfStock" class="a-box">…</div>' + form({ offer: '', buttons: false })));
ok(r?.kind === 'unavailable', "Amazon's out-of-stock box, in any language", r);

// --- pages this can't read ---
r = readAmazon(page('<form id="buyOneClick"><input id="one-click-button" type="submit"></form>'));
ok(r === null, 'a Kindle book: another layout, left to the tab', r);
r = readAmazon('<!DOCTYPE html><html><head><meta http-equiv="refresh" content="5; URL=\'/dp/B0CGLZZ9GC?bm-verify=AAQ\'" /><title>&nbsp;</title></head><body><iframe></iframe></body></html>');
ok(r?.kind === 'blocked', 'a robot check', r);
r = readAmazon('<!doctype html><html lang="it-it"><body><form id="nav-search-bar-form"></form><div id="dp" class="pc_accessory"><div id="dp-container"></div></div></body></html>');
ok(r?.kind === 'empty', 'the page’s frame with no product: a first visit without cookies', r);

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
