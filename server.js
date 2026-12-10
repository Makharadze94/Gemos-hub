require("dotenv").config();

const express = require("express");
const { MongoClient, ObjectId } = require("mongodb");
const { rateLimit } = require("express-rate-limit");
const { readMenuFromHtml } = require("./menu-parser");

const app = express();
const port = Number(process.env.PORT || 3000);
const mongoUri = process.env.MONGODB_URI;
const productCategories = [
    "shawarma",
    "sides",
    "sauces",
    "hot-drinks",
    "cold-drinks",
    "pizza",
    "desserts",
    "noodles",
    "burgers",
    "sushi",
    "burritos"
];

if (!mongoUri) {
    throw new Error("MONGODB_URI is required. Add your Atlas connection string to .env.");
}

if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid TCP port.");
}

const client = new MongoClient(mongoUri);
const orderLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many orders. Please try again later." }
});

app.use(express.json({ limit: "16kb" }));

const publicProduct = (product) => ({
    id: product._id.toString(),
    category: product.category,
    sortOrder: product.sortOrder,
    group: product.group,
    name: product.name,
    description: product.description,
    price: product.price
});

const start = async () => {
    await client.connect();
    const database = client.db(process.env.MONGODB_DB || "gemos_hub");
    const menu = database.collection("menu");
    const productsCollection = database.collection("products");
    const orders = database.collection("orders");

    await Promise.all([
        menu.createIndex({ category: 1, sortOrder: 1 }, { unique: true }),
        orders.createIndex({ createdAt: -1 })
    ]);

    if (await menu.countDocuments() === 0) {
        const products = readMenuFromHtml();
        if (products.length === 0) {
            throw new Error("No menu products were found in the category HTML pages.");
        }
        await menu.insertMany(products);
        console.log(`Seeded ${products.length} menu products into MongoDB.`);
    }

    app.get("/api/menu", async (_request, response, next) => {
        try {
            const products = await productsCollection.find({
                inStock: { $ne: false },
                category: { $in: productCategories }
            })
                .sort({ category: 1, sortOrder: 1 })
                .toArray();
            response.json(products.map(publicProduct));
        } catch (error) {
            next(error);
        }
    });

    app.post("/api/orders", orderLimiter, async (request, response, next) => {
        try {
            const { customer, items, website } = request.body || {};
            const name = typeof customer?.name === "string" ? customer.name.trim() : "";
            const phone = typeof customer?.phone === "string" ? customer.phone.trim() : "";

            if (website || !name || name.length > 80 || phone.replace(/\D/g, "").length < 7 ||
                phone.length > 20 || !Array.isArray(items) || items.length < 1 || items.length > 50) {
                return response.status(400).json({ error: "Please provide valid customer and order details." });
            }

            const normalizedItems = [];
            for (const item of items) {
                if (!item || typeof item.productId !== "string" || !ObjectId.isValid(item.productId) ||
                    !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99 ||
                    typeof item.name !== "string" || item.name.length > 600) {
                    return response.status(400).json({ error: "The order contains an invalid item." });
                }

                const product = await productsCollection.findOne({
                    _id: new ObjectId(item.productId),
                    inStock: { $ne: false }
                });
                if (!product) {
                    return response.status(400).json({ error: "A menu item is no longer available." });
                }

                const customizationPrefix = `${product.name} | მასალები: `;
                let customization = "";
                if (item.name !== product.name) {
                    if (product.category !== "shawarma" || !item.name.startsWith(customizationPrefix)) {
                        return response.status(400).json({ error: "The order contains an invalid menu item." });
                    }
                    customization = item.name.slice(customizationPrefix.length).trim();
                    if (!customization || customization.length > 500) {
                        return response.status(400).json({ error: "The shawarma customization is invalid." });
                    }
                }

                normalizedItems.push({
                    productId: product._id,
                    name: product.name,
                    customization,
                    price: product.price,
                    quantity: item.quantity
                });
            }

            const total = normalizedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
            const order = {
                customer: { name, phone },
                items: normalizedItems,
                total,
                status: "pending_whatsapp",
                createdAt: new Date()
            };
            const result = await orders.insertOne(order);
            response.status(201).json({
                orderId: result.insertedId.toString(),
                total,
                items: normalizedItems
            });
        } catch (error) {
            next(error);
        }
    });

    app.use((error, _request, response, _next) => {
        console.error("API request failed.", error);
        response.status(500).json({ error: "The request could not be completed." });
    });

    app.use(express.static(__dirname, { dotfiles: "deny" }));

    app.listen(port, () => {
        console.log(`Gemos Hub is running at http://localhost:${port}`);
    });
};

start().catch(async (error) => {
    console.error("Could not start Gemos Hub.", error);
    await client.close();
    process.exitCode = 1;
});
