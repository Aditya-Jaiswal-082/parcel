# Getting Parcel Swift found

The code makes the site readable. These steps tell search engines and people that it exists. Do them in this order. Nobody can promise a ranking, and new sites usually take weeks to appear for general searches.

## 1. Put the new version live

Push to GitHub and wait for Render, then Vercel, to finish. Then open `https://parcelswift.vercel.app/prices` and choose View page source. You should see the price text in the source. If you only see "needs JavaScript to run", the old version is still live.

If Vercel built before Render was ready, the example prices will be missing. Redeploy on Vercel.

## 2. Google Search Console

1. Open https://search.google.com/search-console and choose the `parcelswift.vercel.app` property. The verification tag is already in the site.
2. Sitemaps: submit `sitemap.xml`.
3. URL inspection: paste the home page address, then Request indexing. Repeat for `/prices`, `/areas`, `/how-it-works` and `/for-sellers`.
4. Look at Performance once a week. It shows the searches people used. Improve the page that already gets some views.

## 3. Bing Webmaster Tools

Open https://www.bing.com/webmasters and import the site from Search Console. If you verify with a meta tag instead, put the code in `BING_CODE` in `client/src/lib/seo.js`.

## 4. Google Business Profile

This is what puts a local business on Google Maps, and it is likely to matter more than anything in the code. Create it only when you are really taking deliveries, because Google checks.

- Name: `Parcel Swift`. Don't add words like "best courier Vadodara". Google suspends profiles for that.
- Category: the closest to `Courier service` or `Delivery service`.
- You go to customers, so choose the service-area type and hide your home address.
- Service area: `Vadodara`. The limit is 20 areas, so the city is simpler than pincodes.
- Phone and hours: the same ones customers can really reach you on.
- Photos: your real vehicle, agents and parcels.

Description to paste:

> Parcel Swift collects parcels from your home and delivers them across Vadodara. See the price before you book and pay by UPI or cash. The person receiving gives a 4-digit code, and you can follow the parcel online. For families, home sellers and shops.

## 5. Other listings

Use exactly the same name, phone number and website everywhere.

- Bing Places
- Apple Business Connect
- Justdial
- IndiaMART or Sulekha, for shops looking for regular delivery
- An Instagram page and a WhatsApp Business profile with the website link

Short description to paste:

> Door-to-door parcel delivery within Vadodara. Price shown before you book. Track online, handover by code.

## 6. Links and reviews

- Link to the site from your portfolio, GitHub profile and LinkedIn.
- After a delivery, ask the customer for a Google review and send the link. Never write or buy reviews, or offer a discount for them.
- Ask shops you deliver for to mention you on their page or in their Instagram bio.

## 7. Your own domain

A name such as `parcelswift.in` is easier to trust and remember than a `vercel.app` address. Moving later means starting some of this again, so decide early. After buying one:

1. Add it in Vercel, under Domains.
2. Change `SITE` in `client/src/lib/seo.js` and `FRONTEND_URL` on Render.
3. Redirect the old address to it in Vercel, and add the new one to Search Console.

## What to avoid

- One page for every pincode. Google calls these doorway pages and removes them.
- Lists of keywords or areas repeated in the text.
- Made-up ratings, customer numbers or opening hours in the page or the structured data.
