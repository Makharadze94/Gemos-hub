const fs = require("node:fs");
const path = require("node:path");
const { parseDocument, DomUtils } = require("htmlparser2");

const readMenuFromHtml = (directory = __dirname) => {
    const hasClass = (element, className) => (
        (element.attribs?.class || "").split(/\s+/).includes(className)
    );
    const findByClass = (element, className) => DomUtils.findAll(
        (candidate) => hasClass(candidate, className),
        element.children || []
    );
    const files = fs.readdirSync(directory)
        .filter((file) => file.endsWith(".html") && file !== "index.html")
        .sort();
    const products = [];

    for (const file of files) {
        const category = path.basename(file, ".html");
        const document = parseDocument(fs.readFileSync(path.join(directory, file), "utf8"));
        let sortOrder = 0;

        for (const group of findByClass(document, "product-group")) {
            const headingId = group.attribs?.["aria-labelledby"];
            const heading = headingId
                ? DomUtils.findAll((element) => element.attribs?.id === headingId, document.children)[0]
                : null;
            const groupName = heading ? DomUtils.textContent(heading).trim() : "";

            for (const row of findByClass(group, "product-row")) {
                const nameElement = DomUtils.findAll((element) => element.name === "h3", row.children || [])[0];
                const priceElement = findByClass(row, "product-price")[0];
                if (!nameElement || !priceElement) continue;

                const name = DomUtils.textContent(nameElement).trim();
                const price = Number(DomUtils.textContent(priceElement).replace(/[^\d]/g, ""));
                if (!name || !Number.isSafeInteger(price) || price < 0) continue;

                const descriptionElement = DomUtils.findAll((element) => element.name === "p", row.children || [])[0];
                products.push({
                    category,
                    sortOrder: sortOrder++,
                    group: groupName,
                    name,
                    description: descriptionElement ? DomUtils.textContent(descriptionElement).trim() : "",
                    price,
                    active: true
                });
            }
        }
    }

    return products;
};

module.exports = { readMenuFromHtml };
