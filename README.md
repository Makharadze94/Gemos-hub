# Gemos Hub

## Run with MongoDB Atlas

1. Create a MongoDB Atlas cluster and database user, and allow your development IP address in Atlas Network Access.
2. In `.env`, set `MONGODB_URI` to the connection string from Atlas **Connect > Drivers**. Keep `.env` private and URL-encode special characters in the database user's password.
3. In Windows PowerShell, run `npm.cmd install`, then `npm.cmd start`. PowerShell may block the `npm.ps1` shim when you run `npm` directly.
4. Open `http://localhost:3000`.

On the first start, the server imports menu entries from the category HTML pages if the MongoDB `menu` collection is empty. The site then reads its menu from MongoDB. Orders are saved to the `orders` collection before the existing WhatsApp handoff.

## Product manager

The separate React product manager lives in `client/` and its API lives in `server/`.

1. Install dependencies once: run `cd server` then `npm.cmd install`, and run `cd ..\client` then `npm.cmd install`.
2. The API reads `MONGODB_URI` from `server/.env`; this local file is ignored by Git.
3. From the project root, run `npm.cmd run dev` to start the product API and React client.
4. Open `http://localhost:5173`. The client uses `VITE_API_URL` from `client/.env`.
5. To run the public Gemos Hub site as well, start `npm.cmd start` from the project root in another terminal and open `http://localhost:3000`.

The product API supports listing, creating, updating, and deleting products in MongoDB's `products` collection. Public category pages also read this collection; in-stock products appear under their selected category, and out-of-stock products are hidden from ordering.
To copy the existing menu into the product manager on a new database, run `cd server` followed by `npm.cmd run import:menu`. If the menu was imported before category support was added, run `npm.cmd run sync:menu-metadata` once instead.
