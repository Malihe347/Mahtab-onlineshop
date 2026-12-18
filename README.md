# Mahtab Store

React + TypeScript storefront (Persian, RTL) with an Express/SQLite backend for orders, stock and payments.

## Run
    npm install
    cp .env.example .env      # set PUBLIC_BASE_URL, ZARINPAL_MERCHANT_ID
    npm run build && npm start
Development: `npm run dev` (use `PAYMENT_GATEWAY=mock` in `.env`; `?event=yalda|christmas|nowruz` forces an event in dev only).

## Vercel
The repository contains a Vercel Express entrypoint and build configuration. Configure the Vercel project with:
- `DATABASE_URL` from a Neon/Vercel Postgres integration
- `PUBLIC_BASE_URL` (or use Vercel's production URL)
- `PAYMENT_GATEWAY=zarinpal`
- `ZARINPAL_MERCHANT_ID`
- `ZARINPAL_SANDBOX`

The production function uses the external database. Local development and `npm start` continue to use `DB_PATH`.

## Payments (Zarinpal)
1. In the Zarinpal panel register your site domain and copy the merchant id into `.env`.
2. Callback address used by the shop: `<PUBLIC_BASE_URL>/api/payment/callback` (`npm run check:payment` prints it).
3. Use `ZARINPAL_SANDBOX=true` for test payments, then `false` for live.
The shop never sees card numbers. Prices and stock come from the server; a payment counts only after the server verifies it with the gateway.

## Stock
`npm run stock -- list` / `npm run stock -- set <productId> <colorIndex> <sizeIndex> <qty>`. Seed data: `server/data/catalog.json`.

## Seasonal events
`src/events/config.ts` holds the date ranges; each event has its own folder (`yalda`, `christmas`, `nowruz`) with component, styles and images.

## Tests
`npm test`
