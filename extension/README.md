# On Record for Chrome

Today the extension is the web app, installed: the toolbar button opens `app/index.html`, which `npm run build` writes from the same source as the website. It asks for no permissions and makes no network requests.

Build and load it:

1. `npm install && npm run build`
2. Chrome, `chrome://extensions`, turn on Developer mode, then Load unpacked and choose this `extension` folder.

## Next: readers for sites with no export

Some of a year lives on sites that offer no download. The plan is one reader per site, run only when you click the button on that site's page (`activeTab`), writing into the same record on your device:

- LinkedIn: your own posts and their dates. Candid's jargon dictionary becomes one card, your year's posts translated and counted.
- Amazon: order dates and totals from the order history pages.
- Uber: trip dates and cities from the trips page.
- Starbucks: order history, which keeps about 79 days.

None of these readers ship until each has a fixture test like the ones in `test/`.
