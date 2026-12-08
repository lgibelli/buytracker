// Amazon product pages, read from the HTML a plain request gets: no tab, no rendering. Amazon has no
// JSON-LD, but the buy box is a form the server fills in, and its hidden fields state the offer exactly
// (amount, currency code, offer id), the same on every Amazon site and in every language. Pure helpers;
// background.js tryAmazon does the fetch.

const HOST = /^(?:www\.)?amazon\.(?:[a-z]{2,3}|com?\.[a-z]{2})$/i;

export function isAmazonProduct(url) {
  let u;
  try { u = new URL(url); } catch { return false; }
  return HOST.test(u.hostname) && /\/(?:dp|gp\/product|gp\/aw\/d)\/[A-Z0-9]{10}(?:[/?]|$)/i.test(u.pathname);
}

const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const text = (html) => decode(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// The value of the hidden field `name`, whatever the order of its attributes.
function field(html, name) {
  const at = html.indexOf(`name="${name}"`);
  if (at < 0) return null;
  const tag = html.slice(html.lastIndexOf('<', at), html.indexOf('>', at) + 1);
  return /\svalue="([^"]*)"/.exec(tag)?.[1] || null;
}

// Amazon says "unavailable" in the store's language, as text where the stock line goes.
const UNAVAILABLE = /currently unavailable|temporarily (?:unavailable|out of stock)|niedostępn|non disponibile|nicht verfügbar|indisponible|no disponible|niet beschikbaar|inte tillgänglig|não disponível|mevcut değil/i;

// What the page offers:
//   { kind: 'offer', title, price, currency, availability }   the buy box's own offer
//   { kind: 'unavailable', title }                            nobody sells it now
//   { kind: 'nofeatured', title }                             only "See all buying options": no price of its own
//   { kind: 'blocked' }                                       not a product page: a robot check
//   { kind: 'empty' }                                         the page's frame with no product in it, as Amazon
//                                                             may answer a browser that has no cookies from it yet
//   null                                                      a product page laid out another way (Kindle books)
export function readAmazon(html) {
  const t = /<span[^>]*\sid="productTitle"[^>]*>([\s\S]*?)<\/span>/.exec(html);
  if (!t) return { kind: /\sid="(?:dp|dp-container|ppd)"/.test(html) ? 'empty' : 'blocked' };
  const title = text(t[1]) || null;

  // The first buy box is the one the page opens on. With "Subscribe & Save" it is the one-time purchase,
  // and the subscription's form comes after it.
  const start = html.search(/<form\b[^>]*\sid="addToCart"/);
  const end = html.indexOf('</form>', start);
  const box = start < 0 ? '' : html.slice(start, end < 0 ? undefined : end);

  const price = Number(field(box, 'items[0.base][customerVisiblePrice][amount]'));
  const currency = field(box, 'items[0.base][customerVisiblePrice][currencyCode]');
  if (price > 0 && currency && field(box, 'offerListingID')) {
    return /\sid="(?:add-to-cart|buy-now)-button"/.test(box) ? { kind: 'offer', title, price, currency, availability: 'InStock' } : null;
  }
  if (/\sid="buybox-see-all-buying-choices"/.test(html)) return { kind: 'nofeatured', title };
  const line = html.search(/<div\b[^>]*\sid="availability"/);
  if (/<div\b[^>]*\sid="outOfStock"/.test(html) || (line >= 0 && UNAVAILABLE.test(text(html.slice(line, line + 3000))))) {
    return { kind: 'unavailable', title };
  }
  return null;
}
