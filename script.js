(() => {
    "use strict";

    const storageKey = "gemos-hub-cart-v1";
    const lastOrderStorageKey = "gemos-hub-last-order-v1";
    const duplicateOrderWindow = 10 * 60 * 1000;
    const whatsappNumber = "995511304011";
    const cart = new Map();
    let lastOrder;
    let toastTimer;
    const currentPage = window.location.pathname.split("/").pop();

    const entryPageKey = "gemos-hub-entry-page-v1";
    let entryPageVisited = false;
    try {
        entryPageVisited = window.sessionStorage.getItem(entryPageKey) === "index";
    } catch (error) {
        console.error("Could not read the Gemos Hub entry page state.", error);
    }

    if (currentPage === "index.html" || currentPage === "") {
        try {
            window.sessionStorage.setItem(entryPageKey, "index");
        } catch (error) {
            console.error("Could not save the Gemos Hub entry page state.", error);
        }
    } else if (!entryPageVisited && currentPage === "sushi.html") {
        window.location.replace("index.html");
        return;
    }

    if ((currentPage === "" || currentPage === "index.html") && !window.location.hash) {
        window.location.hash = "menu";
    }

    const formatPrice = (price) => `${price} ₾`;

    const showToast = (message) => {
        const toast = document.querySelector(".cart-toast");
        toast.textContent = message;
        toast.classList.add("is-visible");
        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => {
            toast.classList.remove("is-visible");
        }, 2400);
    };

    const saveCart = () => {
        try {
            window.localStorage.setItem(storageKey, JSON.stringify(Array.from(cart.values())));
        } catch (error) {
            console.error("Could not save the Gemos Hub cart.", error);
            showToast("კალათა ამ სესიაში იმუშავებს, მაგრამ შენახვა ვერ მოხერხდა.");
        }
    };

    const loadCart = () => {
        try {
            const saved = window.localStorage.getItem(storageKey);
            if (!saved) return;

            const items = JSON.parse(saved);
            if (!Array.isArray(items)) throw new TypeError("Saved cart must be a list.");

            for (const item of items) {
                if (
                    typeof item.id !== "string" ||
                    typeof item.name !== "string" ||
                    !Number.isSafeInteger(item.price) ||
                    item.price < 0 ||
                    !Number.isSafeInteger(item.quantity) ||
                    item.quantity < 1
                ) {
                    throw new TypeError("Saved cart contains an invalid item.");
                }

                cart.set(item.id, item);
            }
        } catch (error) {
            console.error("Could not restore the Gemos Hub cart.", error);
            showToast("წინა კალათის ჩატვირთვა ვერ მოხერხდა.");
            cart.clear();
        }
    };

    const makeElement = (tagName, className, text) => {
        const element = document.createElement(tagName);
        if (className) element.className = className;
        if (text !== undefined) element.textContent = text;
        return element;
    };

    const drawerRoot = makeElement("div", "cart-root");
    drawerRoot.innerHTML = `
        <button class="cart-backdrop" type="button" aria-label="კალათის დახურვა" hidden></button>
        <aside class="cart-drawer" id="shopping-cart" role="dialog" aria-modal="true" aria-labelledby="cart-title" aria-hidden="true" inert>
            <div class="cart-drawer-header">
                <div>
                    <p class="cart-kicker">Gemos Hub</p>
                    <h2 id="cart-title">შენი კალათა</h2>
                </div>
                <button class="cart-close" type="button" aria-label="კალათის დახურვა">×</button>
            </div>
            <p class="cart-message" aria-live="polite"></p>
            <div class="cart-items"></div>
            <p class="cart-empty">კალათა ჯერ ცარიელია. აირჩიე მენიუდან საყვარელი გემო.</p>
            <div class="cart-summary">
                <div class="cart-total-line"><span>ჯამი</span><strong class="cart-total">0 ₾</strong></div>
                <button class="cart-order" type="button" aria-disabled="true">WhatsApp-ში შეკვეთის გაგრძელება <span aria-hidden="true">↗</span></button>
                <p class="cart-order-note">გაიხსნება WhatsApp მზა შეკვეთით. გაგზავნისთვის დააჭირე Send-ს WhatsApp-ში.</p>
            </div>
        </aside>
        <dialog class="checkout-dialog" aria-labelledby="checkout-title">
            <form class="checkout-form">
                <h2 id="checkout-title">შეკვეთის დადასტურება</h2>
                <p class="checkout-total-line">საბოლოო თანხა: <strong class="checkout-total"></strong></p>
                <label for="checkout-name">სახელი <span aria-hidden="true">*</span></label>
                <input id="checkout-name" name="name" type="text" autocomplete="name" maxlength="80" required>
                <label for="checkout-phone">ტელეფონის ნომერი <span aria-hidden="true">*</span></label>
                <input id="checkout-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" minlength="7" maxlength="20" title="შეიყვანე ტელეფონის ნომერი" required>
                <label class="captcha-question" for="captcha-answer"></label>
                <input id="captcha-answer" name="captcha" type="text" inputmode="numeric" pattern="[0-9]{1,2}" autocomplete="off" required>
                <div class="checkout-trap" aria-hidden="true">
                    <label for="checkout-website">ეს ველი ცარიელი დატოვე</label>
                    <input id="checkout-website" name="website" type="text" tabindex="-1" autocomplete="off">
                </div>
                <p class="checkout-status" role="status" aria-live="polite"></p>
                <div class="checkout-actions">
                    <button class="checkout-cancel" type="button">უკან</button>
                    <button class="checkout-submit" type="submit">შეკვეთის გაგრძელება</button>
                </div>
            </form>
        </dialog>
        <div class="cart-toast" role="status" aria-live="polite"></div>
    `;
    document.body.append(drawerRoot);

    const toggleButton = makeElement("button", "cart-toggle");
    toggleButton.type = "button";
    toggleButton.setAttribute("aria-controls", "shopping-cart");
    toggleButton.setAttribute("aria-expanded", "false");
    toggleButton.innerHTML = '<span class="cart-toggle-icon" aria-hidden="true">🛒</span><span>კალათა</span><span class="cart-count" aria-label="0 პროდუქტი">0</span>';
    document.body.append(toggleButton);

    const panel = drawerRoot.querySelector(".cart-drawer");
    const backdrop = drawerRoot.querySelector(".cart-backdrop");
    const closeButton = drawerRoot.querySelector(".cart-close");
    const itemList = drawerRoot.querySelector(".cart-items");
    const emptyMessage = drawerRoot.querySelector(".cart-empty");
    const totalLabel = drawerRoot.querySelector(".cart-total");
    const orderLink = drawerRoot.querySelector(".cart-order");
    const itemCountLabel = toggleButton.querySelector(".cart-count");
    const orderMessage = drawerRoot.querySelector(".cart-message");
    const checkoutDialog = drawerRoot.querySelector(".checkout-dialog");
    const checkoutForm = drawerRoot.querySelector(".checkout-form");
    const checkoutName = drawerRoot.querySelector("#checkout-name");
    const checkoutPhone = drawerRoot.querySelector("#checkout-phone");
    const captchaQuestion = drawerRoot.querySelector(".captcha-question");
    const captchaAnswer = drawerRoot.querySelector("#captcha-answer");
    const checkoutTrap = drawerRoot.querySelector("#checkout-website");
    const checkoutTotal = drawerRoot.querySelector(".checkout-total");
    const checkoutStatus = drawerRoot.querySelector(".checkout-status");
    const checkoutCancel = drawerRoot.querySelector(".checkout-cancel");
    const checkoutSubmit = drawerRoot.querySelector(".checkout-submit");
    let captchaSolution;

    const getCartItems = () => Array.from(cart.values());
    const getCartTotal = (items) => items.reduce((sum, item) => sum + item.price * item.quantity, 0);

    const setCaptchaChallenge = () => {
        const firstNumber = Math.floor(Math.random() * 9) + 1;
        const secondNumber = Math.floor(Math.random() * 9) + 1;
        captchaSolution = firstNumber + secondNumber;
        captchaQuestion.textContent = `დაადასტურე, რომ ადამიანი ხარ: რამდენია ${firstNumber} + ${secondNumber}?`;
        captchaAnswer.value = "";
    };

    const getOrderSignature = (items, phone) => JSON.stringify({
        phone: phone.replace(/\D/g, ""),
        items: items
            .map((item) => ({ id: item.id, quantity: item.quantity }))
            .sort((first, second) => first.id.localeCompare(second.id))
    });

    const getLastOrder = () => {
        try {
            const saved = window.localStorage.getItem(lastOrderStorageKey);
            if (!saved) return lastOrder;
            const parsed = JSON.parse(saved);
            if (
                typeof parsed.signature !== "string" ||
                !Number.isSafeInteger(parsed.createdAt) ||
                parsed.createdAt < 0
            ) {
                throw new TypeError("Saved order record is invalid.");
            }
            lastOrder = parsed;
        } catch (error) {
            console.error("Could not read the previous Gemos Hub order.", error);
            showToast("წინა შეკვეთის შემოწმება ვერ მოხერხდა; დუბლირების შეზღუდვა ამ ბრაუზერში იმუშავებს.");
        }
        return lastOrder;
    };

    const renderCart = () => {
        const items = getCartItems();
        const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
        const totalPrice = getCartTotal(items);

        itemCountLabel.textContent = String(totalCount);
        itemCountLabel.setAttribute("aria-label", `${totalCount} პროდუქტი`);
        totalLabel.textContent = formatPrice(totalPrice);
        emptyMessage.hidden = items.length > 0;
        orderLink.setAttribute("aria-disabled", String(items.length === 0));
        orderLink.disabled = items.length === 0;
        orderLink.tabIndex = items.length ? 0 : -1;

        itemList.replaceChildren();
        for (const item of items) {
            const row = makeElement("article", "cart-item");
            const detail = makeElement("div", "cart-item-details");
            detail.append(
                makeElement("h3", "cart-item-name", item.name),
                makeElement("p", "cart-item-price", `${formatPrice(item.price)} / ცალი`)
            );

            const controls = makeElement("div", "cart-item-controls");
            const decreaseButton = makeElement("button", "cart-quantity-button", "−");
            decreaseButton.type = "button";
            decreaseButton.setAttribute("aria-label", `${item.name}: რაოდენობის შემცირება`);
            decreaseButton.addEventListener("click", () => changeQuantity(item.id, -1));

            const quantity = makeElement("span", "cart-item-quantity", String(item.quantity));
            quantity.setAttribute("aria-label", "რაოდენობა");

            const increaseButton = makeElement("button", "cart-quantity-button", "+");
            increaseButton.type = "button";
            increaseButton.setAttribute("aria-label", `${item.name}: რაოდენობის გაზრდა`);
            increaseButton.addEventListener("click", () => changeQuantity(item.id, 1));

            const removeButton = makeElement("button", "cart-remove", "წაშლა");
            removeButton.type = "button";
            removeButton.addEventListener("click", () => removeItem(item.id));

            controls.append(decreaseButton, quantity, increaseButton, removeButton);
            row.append(detail, controls);
            itemList.append(row);
        }
    };

    const addItem = (name, price, quantity = 1, productId) => {
        const id = `${name}|${price}`;
        const item = cart.get(id);
        if (item) {
            item.quantity += quantity;
            if (productId) item.productId = productId;
        } else {
            cart.set(id, { id, name, price, quantity, productId });
        }
        saveCart();
        renderCart();
        showToast(`${name} დაემატა კალათაში`);
    };

    function changeQuantity(id, amount) {
        const item = cart.get(id);
        if (!item) return;
        item.quantity += amount;
        if (item.quantity < 1) cart.delete(id);
        saveCart();
        renderCart();
    }

    function removeItem(id) {
        cart.delete(id);
        saveCart();
        renderCart();
    }

    function initializeReviews() {
        const form = document.querySelector("#review-form");
        const status = document.querySelector("#review-status");
        const emailButton = document.querySelector("#review-email-button");
        const whatsappButton = document.querySelector("#review-whatsapp-button");
        if (
            !(form instanceof HTMLDivElement) ||
            !status ||
            !(emailButton instanceof HTMLButtonElement) ||
            !(whatsappButton instanceof HTMLButtonElement)
        ) return;

        const nameInput = form.querySelector("#review-name");
        const commentInput = form.querySelector("#review-comment");

        const prepareReview = () => {
            const selectedRating = form.querySelector('input[name="rating"]:checked');
            const rating = Number(selectedRating?.value);
            const comment = commentInput instanceof HTMLTextAreaElement ? commentInput.value.trim() : "";
            const name = nameInput instanceof HTMLInputElement ? nameInput.value.trim() : "";
            if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !comment) {
                status.textContent = "მიუთითე შეფასება და დატოვე კომენტარი.";
                return null;
            }

            const reviewMessage = `Gemos Hub-ის შეფასება\nშეფასება: ${rating}/5\nსახელი: ${name || "სტუმარი"}\nკომენტარი: ${comment}`;
            status.textContent = "მადლობა შეფასებისთვის! შეტყობინება მზადაა გასაგზავნად.";
            return reviewMessage;
        };

        emailButton.addEventListener("click", () => {
            const reviewMessage = prepareReview();
            if (!reviewMessage) return;
            const subject = encodeURIComponent("Gemos Hub-ის შეფასება");
            const body = encodeURIComponent(reviewMessage);
            window.location.href = `mailto:gemoshub1@gmail.com?subject=${subject}&body=${body}`;
        });

        whatsappButton.addEventListener("click", () => {
            const reviewMessage = prepareReview();
            if (!reviewMessage) return;
            const message = encodeURIComponent(reviewMessage);
            window.open(`https://wa.me/${whatsappNumber}?text=${message}`, "_blank", "noopener,noreferrer");
        });
    }

    const openCart = () => {
        panel.inert = false;
        panel.setAttribute("aria-hidden", "false");
        backdrop.hidden = false;
        requestAnimationFrame(() => {
            panel.classList.add("is-open");
            backdrop.classList.add("is-visible");
        });
        toggleButton.setAttribute("aria-expanded", "true");
        document.body.classList.add("cart-open");
        closeButton.focus();
    };

    const closeCart = () => {
        panel.classList.remove("is-open");
        backdrop.classList.remove("is-visible");
        panel.setAttribute("aria-hidden", "true");
        panel.inert = true;
        backdrop.hidden = true;
        toggleButton.setAttribute("aria-expanded", "false");
        document.body.classList.remove("cart-open");
        toggleButton.focus();
    };

    const initializeProductRow = (row) => {
        const name = row.querySelector("h3")?.textContent.trim();
        const priceText = row.querySelector(".product-price")?.textContent ?? "";
        const price = Number(row.dataset.price ?? priceText.replace(/[^\d]/g, ""));
        if (!name || !Number.isSafeInteger(price) || price < 0) return;

        const addButton = makeElement("button", "add-to-cart");
        addButton.type = "button";
        addButton.setAttribute("aria-label", `${name} — კალათაში დამატება`);
        addButton.innerHTML = '<span aria-hidden="true">+</span><span class="add-to-cart-label">დამატება</span>';
        addButton.addEventListener("click", () => {
            const productId = row.dataset.productId;
            const isClassicShawarma = ["შაურმა მინი", "შაურმა სტანდარტი", "შაურმა დიდი"].includes(name);
            const isFastingShawarma = name.includes("(სამარხვო)");
            const isFreshShawarma = name.startsWith("ფრეშ შაურმა");
            if (currentPage === "shawarma.html" && (isClassicShawarma || isFastingShawarma || isFreshShawarma)) {
                openShawarmaConfigurator(name, price, productId);
            }
            else addItem(name, price, 1, productId);
        });
        row.append(addButton);
    };

    document.querySelectorAll(".product-row").forEach(initializeProductRow);

    const shawarmaConfigurator = makeElement("dialog", "roast-dialog shawarma-configurator-dialog");
    shawarmaConfigurator.setAttribute("aria-labelledby", "shawarma-configurator-title");
    shawarmaConfigurator.innerHTML = `
        <form class="roast-form shawarma-configurator-form">
            <h2 id="shawarma-configurator-title">შაურმა კონფიგურატორი</h2>
            <p class="configurator-selected-shawarma"></p>
            <fieldset class="configurator-dialog-group">
                <legend>მასალები</legend>
                <div class="configurator-ingredients"></div>
            </fieldset>
            <div class="configurator-quantity">
                <span>რაოდენობა</span>
                <div>
                    <button type="button" class="configurator-quantity-minus" aria-label="რაოდენობის შემცირება">−</button>
                    <strong class="configurator-quantity-value" aria-label="რაოდენობა">1</strong>
                    <button type="button" class="configurator-quantity-plus" aria-label="რაოდენობის გაზრდა">+</button>
                </div>
            </div>
            <div class="configurator-dialog-total">ჯამი: <strong class="configurator-dialog-price">0 ₾</strong></div>
            <div class="roast-actions">
                <button class="roast-cancel" type="button">უკან</button>
                <button class="roast-confirm" type="submit">კალათაში დამატება</button>
            </div>
        </form>
    `;
    document.body.append(shawarmaConfigurator);

    const configuratorForm = shawarmaConfigurator.querySelector(".shawarma-configurator-form");
    const configuratorCancel = shawarmaConfigurator.querySelector(".roast-cancel");
    const configuratorPrice = shawarmaConfigurator.querySelector(".configurator-dialog-price");
    const selectedShawarmaLabel = shawarmaConfigurator.querySelector(".configurator-selected-shawarma");
    const quantityLabel = shawarmaConfigurator.querySelector(".configurator-quantity-value");
    const quantityMinus = shawarmaConfigurator.querySelector(".configurator-quantity-minus");
    const quantityPlus = shawarmaConfigurator.querySelector(".configurator-quantity-plus");
    const quantityControl = shawarmaConfigurator.querySelector(".configurator-quantity");
    const submitButton = shawarmaConfigurator.querySelector(".roast-confirm");
    const ingredientContainer = shawarmaConfigurator.querySelector(".configurator-ingredients");
    let selectedShawarmaName = "";
    let selectedShawarmaPrice = 0;
    let selectedShawarmaProductId;
    let selectedQuantity = 1;
    let individualConfigurations = [];
    let currentIndividualIndex = 0;
    let isIndividualFlow = false;

    const classicIngredients = [
        "ლავაში",
        "ღორის ხორცი",
        "წიწაკა",
        "ხახვი",
        "პომიდორი",
        "სალათის ფურცელი",
        "მჟავე კიტრი",
        "მეტად სველი"
    ];
    const fastingIngredients = [
        "ლავაში",
        "კარტოფილი ფრი",
        "კომბოსტო",
        "კიტრი",
        "პომიდორი",
        "ხახვი",
        "სოკო",
        "სამარხვო მაიონეზი",
        "კეტჩუპი",
        "ნიორი"
    ];
    const freshIngredients = [
        "ლავაში",
        "ქათმის ხორცი",
        "კარტოფილი ფრი",
        "კომბოსტო",
        "კიტრი",
        "პომიდორი",
        "ხახვი",
        "მაიონეზი",
        "კეტჩუპი",
        "ნივრის სოუსი",
        "მარილი",
        "შავი პილპილი"
    ];

    const renderIngredients = (name) => {
        let ingredients = classicIngredients;
        if (name.includes("(სამარხვო)")) ingredients = fastingIngredients;
        if (name.startsWith("ფრეშ შაურმა")) ingredients = freshIngredients;
        ingredientContainer.replaceChildren();
        for (const ingredient of ingredients) {
            const label = makeElement("label");
            const input = document.createElement("input");
            input.type = "checkbox";
            input.name = "config-ingredient";
            input.value = ingredient;
            input.checked = true;
            const text = makeElement("span", "", ingredient);
            label.append(input, text);
            ingredientContainer.append(label);
        }
    };

    const updateShawarmaConfiguratorPrice = () => {
        quantityLabel.textContent = String(selectedQuantity);
        configuratorPrice.textContent = formatPrice(selectedShawarmaPrice * selectedQuantity);
        submitButton.textContent = selectedQuantity > 1 && !isIndividualFlow
            ? "შემდეგი"
            : (isIndividualFlow && currentIndividualIndex < selectedQuantity - 1 ? "შემდეგი" : "კალათაში დამატება");
    };

    const openShawarmaConfigurator = (name, price, productId) => {
        selectedShawarmaName = name;
        selectedShawarmaPrice = price;
        selectedShawarmaProductId = productId;
        selectedQuantity = 1;
        individualConfigurations = [];
        currentIndividualIndex = 0;
        isIndividualFlow = false;
        selectedShawarmaLabel.textContent = `${name} — 1 ცალი`;
        renderIngredients(name);
        quantityControl.hidden = false;
        updateShawarmaConfiguratorPrice();
        shawarmaConfigurator.showModal();
    };

    quantityMinus.addEventListener("click", () => {
        if (selectedQuantity > 1) {
            selectedQuantity -= 1;
            selectedShawarmaLabel.textContent = `${selectedShawarmaName} — ${selectedQuantity} ცალი`;
            updateShawarmaConfiguratorPrice();
        }
    });

    quantityPlus.addEventListener("click", () => {
        selectedQuantity += 1;
        selectedShawarmaLabel.textContent = `${selectedShawarmaName} — ${selectedQuantity} ცალი`;
        updateShawarmaConfiguratorPrice();
    });

    configuratorCancel.addEventListener("click", () => shawarmaConfigurator.close());
    configuratorForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const ingredients = Array.from(configuratorForm.querySelectorAll('input[name="config-ingredient"]:checked'))
            .map((input) => input.value);
        const ingredientText = ingredients.length ? ingredients.join(", ") : "მასალების გარეშე";

        if (selectedQuantity > 1 && !isIndividualFlow) {
            isIndividualFlow = true;
            individualConfigurations = [];
            currentIndividualIndex = 0;
            individualConfigurations.push(ingredientText);
            quantityControl.hidden = true;
            configuratorForm.reset();
            selectedShawarmaLabel.textContent = `${selectedShawarmaName} — მე-2 შაურმა`;
            submitButton.textContent = selectedQuantity === 2 ? "კალათაში დამატება" : "შემდეგი";
            return;
        }

        if (isIndividualFlow) {
            individualConfigurations.push(ingredientText);
            currentIndividualIndex += 1;

            if (currentIndividualIndex < selectedQuantity - 1) {
                configuratorForm.reset();
                selectedShawarmaLabel.textContent = `${selectedShawarmaName} — მე-${currentIndividualIndex + 2} შაურმა`;
                submitButton.textContent = currentIndividualIndex === selectedQuantity - 2
                    ? "კალათაში დამატება"
                    : "შემდეგი";
                return;
            }

            for (const configuration of individualConfigurations) {
                addItem(`${selectedShawarmaName} | მასალები: ${configuration}`, selectedShawarmaPrice, 1, selectedShawarmaProductId);
            }
            shawarmaConfigurator.close();
            openCart();
            return;
        }

        const name = `${selectedShawarmaName} | მასალები: ${ingredientText}`;
        addItem(name, selectedShawarmaPrice, selectedQuantity, selectedShawarmaProductId);
        shawarmaConfigurator.close();
        openCart();
    });

    toggleButton.addEventListener("click", openCart);
    closeButton.addEventListener("click", closeCart);
    backdrop.addEventListener("click", closeCart);
    orderLink.addEventListener("click", () => {
        if (cart.size === 0) {
            orderMessage.textContent = "შეკვეთისთვის ჯერ დაამატე პროდუქტი კალათაში.";
            return;
        }
        checkoutTotal.textContent = formatPrice(getCartTotal(getCartItems()));
        checkoutName.value = "";
        checkoutPhone.value = "";
        checkoutStatus.textContent = "";
        checkoutTrap.value = "";
        setCaptchaChallenge();
        checkoutDialog.showModal();
        checkoutName.focus();
    });
    checkoutCancel.addEventListener("click", () => checkoutDialog.close());
    checkoutForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const items = getCartItems();
        if (items.length === 0) {
            checkoutStatus.textContent = "შეკვეთის გასაგრძელებლად კალათა ცარიელია.";
            checkoutDialog.close();
            return;
        }

        if (checkoutTrap.value) {
            checkoutStatus.textContent = "ფორმის შემოწმება ვერ მოხერხდა. სცადე თავიდან.";
            setCaptchaChallenge();
            return;
        }

        const name = checkoutName.value.trim();
        const phone = checkoutPhone.value.trim();
        if (!name || phone.replace(/\D/g, "").length < 7 || Number(captchaAnswer.value) !== captchaSolution) {
            checkoutStatus.textContent = "შეამოწმე სახელი, ტელეფონის ნომერი და CAPTCHA-ის პასუხი.";
            setCaptchaChallenge();
            return;
        }

        const signature = getOrderSignature(items, phone);
        const previousOrder = getLastOrder();
        const timeSincePreviousOrder = previousOrder ? Date.now() - previousOrder.createdAt : Infinity;
        if (
            previousOrder?.signature === signature &&
            timeSincePreviousOrder >= 0 &&
            timeSincePreviousOrder < duplicateOrderWindow
        ) {
            checkoutStatus.textContent = "ეს შეკვეთა ბოლო 10 წუთში უკვე მომზადდა გასაგზავნად. დუბლირების თავიდან ასაცილებლად, მოგვიანებით სცადე.";
            return;
        }

        const totalPrice = getCartTotal(items);
        if (!window.confirm(`ნამდვილად გსურთ შეკვეთის გაგზავნა?\nსაბოლოო თანხა: ${formatPrice(totalPrice)}`)) return;

        try {
            if (items.some((item) => !item.productId)) {
                throw new Error("The menu has not loaded from the database.");
            }

            checkoutSubmit.disabled = true;
            checkoutStatus.textContent = "შეკვეთა ინახება...";
            const response = await fetch("/api/orders", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    customer: { name, phone },
                    items: items.map((item) => ({
                        productId: item.productId,
                        name: item.name,
                        quantity: item.quantity
                    })),
                    website: checkoutTrap.value
                })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "Order could not be saved.");

            const orderRecord = { signature, createdAt: Date.now() };
            lastOrder = orderRecord;
            try {
                window.localStorage.setItem(lastOrderStorageKey, JSON.stringify(orderRecord));
            } catch (error) {
                console.error("Could not save the previous Gemos Hub order.", error);
                showToast("დუბლირების შეზღუდვა მხოლოდ ამ სესიაში იმუშავებს.");
            }

            const message = `გამარჯობა, Gemos Hub! მინდა შეკვეთა:\n${result.items
                .map((item) => `- ${item.name}${item.customization ? ` | მასალები: ${item.customization}` : ""} x${item.quantity} — ${formatPrice(item.price * item.quantity)}`)
                .join("\n")}\nჯამი: ${formatPrice(result.total)}\nსახელი: ${name}\nტელეფონი: ${phone}`;
            const whatsappUrl = `https://api.whatsapp.com/send?phone=${whatsappNumber}&text=${encodeURIComponent(message)}`;
            window.location.assign(whatsappUrl);
        } catch (error) {
            console.error("Could not save the Gemos Hub order.", error);
            checkoutStatus.textContent = "შეკვეთის შენახვა ვერ მოხერხდა. სცადე თავიდან.";
            showToast("შეკვეთა ბაზაში ვერ შეინახა.");
        } finally {
            checkoutSubmit.disabled = false;
        }
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !panel.inert) closeCart();
        if (event.key !== "Tab" || panel.inert) return;

        const focusable = Array.from(
            panel.querySelectorAll('a[href]:not([tabindex="-1"]), button:not([disabled])')
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    });

    loadCart();
    renderCart();
    initializeReviews();

    const loadMenuFromDatabase = async () => {
        if (!document.querySelector(".product-row")) return;

        try {
            const response = await fetch("/api/menu");
            if (!response.ok) throw new Error(`Menu request failed with status ${response.status}.`);
            const products = await response.json();
            if (!Array.isArray(products)) throw new TypeError("Menu response must be a list.");

            for (const product of products) {
                if (
                    typeof product.id !== "string" ||
                    typeof product.category !== "string" ||
                    typeof product.name !== "string" ||
                    typeof product.group !== "string" ||
                    !Number.isFinite(product.price) ||
                    product.price < 0
                ) {
                    throw new TypeError("The menu contains an invalid product.");
                }
            }

            const category = currentPage.replace(/\.html$/, "");
            const categoryProducts = products
                .filter((product) => product.category === category)
                .sort((first, second) => first.sortOrder - second.sortOrder);
            const groupContainer = document.querySelector(".product-groups");
            if (!groupContainer) throw new Error("The category page is missing its product groups.");
            groupContainer.replaceChildren();

            const groupedProducts = new Map();
            for (const product of categoryProducts) {
                const groupName = product.group || "ახალი პროდუქტები";
                if (!groupedProducts.has(groupName)) groupedProducts.set(groupName, []);
                groupedProducts.get(groupName).push(product);
            }

            let groupIndex = 0;
            for (const [groupName, groupProducts] of groupedProducts) {
                const group = makeElement("section", "product-group");
                const heading = makeElement("h3", "", groupName);
                heading.id = `menu-group-${category}-${groupIndex}`;
                group.setAttribute("aria-labelledby", heading.id);
                const grid = makeElement("div", "product-grid");

                for (const product of groupProducts) {
                    const row = makeElement("article", "product-row");
                    const details = makeElement("div");
                    details.append(makeElement("h3", "", product.name));
                    if (product.description) details.append(makeElement("p", "", product.description));
                    row.append(details, makeElement("span", "product-price", formatPrice(product.price)));
                    row.dataset.productId = product.id;
                    row.dataset.price = String(product.price);
                    initializeProductRow(row);
                    grid.append(row);
                }

                group.append(heading, grid);
                groupContainer.append(group);
                groupIndex += 1;
            }

            if (categoryProducts.length === 0) {
                groupContainer.append(makeElement("p", "menu-empty-state", "ამ კატეგორიაში მარაგში პროდუქტი არ არის."));
            }

            for (const item of cart.values()) {
                const baseName = item.name.split(" | მასალები: ")[0];
                const product = products.find((candidate) => (
                    candidate.name === baseName && candidate.price === item.price
                ));
                if (product) item.productId = product.id;
                else delete item.productId;
            }
            saveCart();
            renderCart();
        } catch (error) {
            console.error("Could not load the Gemos Hub menu from MongoDB.", error);
            showToast("მენიუს ბაზიდან ჩატვირთვა ვერ მოხერხდა.");
        }
    };

    loadMenuFromDatabase();

    const assistantRoot = makeElement("div", "ai-assistant");
    assistantRoot.innerHTML = `
        <button class="ai-assistant-toggle" type="button" aria-label="AI ასისტენტის გახსნა" aria-expanded="false" aria-controls="ai-assistant-panel">
            <span class="ai-assistant-toggle-icon" aria-hidden="true">✦</span>
            <span class="ai-assistant-toggle-label">AI ასისტენტი</span>
        </button>
        <section class="ai-assistant-panel" id="ai-assistant-panel" role="dialog" aria-label="Gemos Hub AI ასისტენტი" aria-hidden="true" inert>
            <header class="ai-assistant-header">
                <div>
                    <span class="ai-assistant-status"><span aria-hidden="true"></span> Gemos AI</span>
                    <h2>Gemos Hub ასისტენტი</h2>
                </div>
                <div class="ai-assistant-header-actions">
                    <button class="ai-assistant-config" type="button" aria-label="Gemini API key-ის მითითება" title="Gemini API key">⚙</button>
                    <button class="ai-assistant-close" type="button" aria-label="ასისტენტის დახურვა">×</button>
                </div>
            </header>
            <div class="ai-assistant-messages" aria-live="polite" aria-relevant="additions">
                <div class="ai-message ai-message-assistant">გამარჯობა! 👋 ჩატში შეგიძლია მკითხო მენიუს, ფასების, სამუშაო საათების ან კაფეს მისამართის შესახებ.</div>
            </div>
            <div class="ai-assistant-suggestions" aria-label="სწრაფი კითხვები">
                <button type="button" data-question="რა მენიუ გაქვთ?">მენიუ</button>
                <button type="button" data-question="რომელი საათებია მუშაობა?">სამუშაო საათები</button>
                <button type="button" data-question="სად მდებარეობს კაფე?">მისამართი</button>
            </div>
            <form class="ai-assistant-form">
                <label class="sr-only" for="ai-assistant-input">შეტყობინება ასისტენტისთვის</label>
                <input id="ai-assistant-input" type="text" maxlength="300" autocomplete="off" placeholder="დაწერე კითხვა..." required>
                <button type="submit" aria-label="გაგზავნა">➤</button>
            </form>
        </section>
    `;
    document.body.append(assistantRoot);

    const assistantToggle = assistantRoot.querySelector(".ai-assistant-toggle");
    const assistantPanel = assistantRoot.querySelector(".ai-assistant-panel");
    const assistantClose = assistantRoot.querySelector(".ai-assistant-close");
    const assistantMessages = assistantRoot.querySelector(".ai-assistant-messages");
    const assistantForm = assistantRoot.querySelector(".ai-assistant-form");
    const assistantInput = assistantRoot.querySelector("#ai-assistant-input");
    const assistantConfig = assistantRoot.querySelector(".ai-assistant-config");
    const geminiKeyStorageKey = "gemos-hub-gemini-key-v1";

    const getGeminiKey = () => {
        try {
            return window.sessionStorage.getItem(geminiKeyStorageKey) || "";
        } catch (error) {
            console.error("Could not access Gemini API key storage.", error);
            return "";
        }
    };

    const setGeminiKey = () => {
        const currentKey = getGeminiKey();
        const key = window.prompt(
            "შეიყვანე Google Gemini API key. ის მხოლოდ ამ ბრაუზერის მიმდინარე სესიაში შეინახება.",
            currentKey
        );
        if (key === null) return false;
        const cleanKey = key.trim();
        if (!cleanKey) return false;
        try {
            window.sessionStorage.setItem(geminiKeyStorageKey, cleanKey);
            addAssistantMessage("Gemini API key შენახულია მიმდინარე სესიისთვის.", "assistant");
            return true;
        } catch (error) {
            console.error("Could not save Gemini API key.", error);
            addAssistantMessage("API key-ის შენახვა ვერ მოხერხდა. შეამოწმე ბრაუზერის სესიის პარამეტრები.", "assistant");
            return false;
        }
    };

    const openAssistant = () => {
        assistantPanel.inert = false;
        assistantPanel.setAttribute("aria-hidden", "false");
        assistantPanel.classList.add("is-open");
        assistantToggle.setAttribute("aria-expanded", "true");
        assistantToggle.setAttribute("aria-label", "AI ასისტენტის დახურვა");
        assistantInput.focus();
    };

    const closeAssistant = () => {
        assistantPanel.classList.remove("is-open");
        assistantPanel.setAttribute("aria-hidden", "true");
        assistantPanel.inert = true;
        assistantToggle.setAttribute("aria-expanded", "false");
        assistantToggle.setAttribute("aria-label", "AI ასისტენტის გახსნა");
        assistantToggle.focus();
    };

    const addAssistantMessage = (text, sender) => {
        const message = makeElement("div", `ai-message ai-message-${sender}`, text);
        assistantMessages.append(message);
        assistantMessages.scrollTop = assistantMessages.scrollHeight;
    };

    const normalizeQuestion = (text) => text.toLowerCase()
        .replace(/[„“"']/g, "")
        .replace(/\s+/g, " ")
        .trim();

    let assistantCatalog = [];

    const loadAssistantCatalog = async () => {
        const pages = [
            "cold-drinks.html", "hot-drinks.html", "desserts.html", "pizza.html",
            "burgers.html", "shawarma.html", "burritos.html", "sushi.html",
            "noodles.html", "sauces.html", "sides.html"
        ];

        const catalog = [];
        await Promise.all(pages.map(async (page) => {
            try {
                const response = await fetch(page);
                if (!response.ok) return;
                const html = await response.text();
                const documentFragment = new DOMParser().parseFromString(html, "text/html");
                documentFragment.querySelectorAll(".product-row").forEach((row) => {
                    const name = row.querySelector("h3")?.textContent.trim();
                    const price = row.querySelector(".product-price")?.textContent.trim();
                    if (name && price) catalog.push({ name, price, page });
                });
            } catch (error) {
                console.error(`Could not load assistant catalog from ${page}.`, error);
            }
        }));
        assistantCatalog = catalog;
    };

    loadAssistantCatalog();

    const getAssistantAnswer = (question) => {
        const text = normalizeQuestion(question);
        const productRows = Array.from(document.querySelectorAll(".product-row"));

        if (/გამარჯობა|გაითხოვ|hello|hi/.test(text)) {
            return "გამარჯობა! რით შემიძლია დაგეხმარო — მენიუს არჩევაში, ფასებში ან კაფეს ინფორმაციაში?";
        }
        if (/საათ|დრო|თარიღ|მუშაობ/.test(text)) {
            return "Gemos Hub მუშაობს ყოველდღე 11:00–23:00 საათამდე. სალარო იკეტება 22:45-ზე.";
        }
        if (/მისამართ|სად|მდებარეო/.test(text)) {
            return "კაფე მდებარეობს დ. აღმაშენებლის N116, კასპი, 2600. ზუსტი მდებარეობა იხილე კონტაქტების განყოფილებაში.";
        }
        if (/ტელეფონ|ნომერ|დაგვიკავშირდ/.test(text)) {
            return "ტელეფონის ნომერია 511 30 40 11. ელფოსტა: gemoshub1@gmail.com";
        }
        if (/როგორ|შეკვეთ|მიწოდებ|whatsapp/.test(text)) {
            return "აირჩიე კერძები, დაამატე კალათაში და დააჭირე „WhatsApp-ში შეკვეთის გაგრძელება“ ღილაკს.";
        }
        if (/მენიუ|კატეგორ|რას|საჭმელ|ნაყინ|დესერტ|სუშ|პიც/.test(text)) {
            if (productRows.length) {
                const items = productRows.slice(0, 8).map((row) => {
                    const name = row.querySelector("h3")?.textContent.trim();
                    const price = row.querySelector(".product-price")?.textContent.trim();
                    return name && price ? `${name} — ${price}` : null;
                }).filter(Boolean);
                if (items.length) return `ამ გვერდის შეთავაზებები:\n${items.join("\n")}\n\nსრული კატეგორიები იხილე მთავარი გვერდის მენიუში.`;
            }
            return "მენიუში შეგიძლია აირჩიო პიცა, ბურგერები, შაურმა, ბურიტო, სუში, სნექები, დესერტები და ყავა/ცივი სასმელები.";
        }
        if (/წინასწ|რეკომენდ|გირჩევ|შესანიშნავ|ფავორიტ/.test(text)) {
            return "ჩემი რეკომენდაციაა Gemos Hub-ის პოპულარული ტკბილი და სასმელი კომბინაცია. კონკრეტული სურვილის შემთხვევაში მთხოვე „დესერტი“, „ყავა“, „სუში“ ან „პიცა“.";
        }

        const allProducts = [
            ...productRows.map((row) => ({
                name: row.querySelector("h3")?.textContent.trim() || "",
                price: row.querySelector(".product-price")?.textContent.trim() || ""
            })),
            ...assistantCatalog
        ];

        const matchedProducts = allProducts.filter((product) =>
            product.name &&
            text.includes(product.name.toLowerCase())
        );

        if (!matchedProducts.length) {
            const broadMatches = allProducts.filter((product) =>
                product.name.split(/\s+/).some((word) =>
                    word.length >= 3 && text.includes(word.toLowerCase())
                )
            );
            if (broadMatches.length) {
                const uniqueMatches = Array.from(new Map(
                    broadMatches.map((product) => [product.name, product])
                ).values()).slice(0, 5);
                return `ამ სახელთან დაკავშირებული პროდუქტები:\n${uniqueMatches
                    .map((product) => `${product.name} — ${product.price}`)
                    .join("\n")}`;
            }
        }

        if (matchedProducts.length) {
            const uniqueMatches = Array.from(new Map(
                matchedProducts.map((product) => [product.name, product])
            ).values()).slice(0, 5);
            return uniqueMatches.length === 1
                ? `${uniqueMatches[0].name} ღირებულებაა ${uniqueMatches[0].price}.`
                : `შესაბამისი პროდუქტები:\n${uniqueMatches
                    .map((product) => `${product.name} — ${product.price}`)
                    .join("\n")}`;
        }

        return "ამ კითხვაზე კონკრეტულად პასუხი არ მაქვს, მაგრამ შეგიძლია მკითხო მენიუს, ფასების, სამუშაო საათების, მისამართისა ან შეკვეთის შესახებ.";
    };

    const sendAssistantQuestion = async (question) => {
        const cleanQuestion = question.trim();
        if (!cleanQuestion) return;
        addAssistantMessage(cleanQuestion, "user");
        const key = getGeminiKey();

        if (!key) {
            window.setTimeout(() => addAssistantMessage(getAssistantAnswer(cleanQuestion), "assistant"), 220);
            return;
        }

        const menuItems = Array.from(document.querySelectorAll(".product-row")).map((row) => {
            const name = row.querySelector("h3")?.textContent.trim();
            const price = row.querySelector(".product-price")?.textContent.trim();
            return name && price ? `${name}: ${price}` : null;
        }).filter(Boolean);
        const catalogItems = assistantCatalog.map((product) => `${product.name}: ${product.price}`);
        const knownItems = Array.from(new Set([...menuItems, ...catalogItems]));
        const systemPrompt = [
            "შენ ხარ Gemos Hub-ის ქართული AI ასისტენტი.",
            "პასუხობ მოკლედ, თავაზიანად და მხოლოდ კაფეს არსებული ინფორმაციით.",
            "მისამართი: დ. აღმაშენებლის N116, კასპი, 2600.",
            "ტელეფონი: 511 30 40 11.",
            "ელფოსტა: gemoshub1@gmail.com.",
            "სამუშაო საათები: ყოველდღე 11:00–23:00, სალარო იკეტება 22:45-ზე.",
            `მენიუს პროდუქტები: ${knownItems.length ? knownItems.join("; ") : "მთავარი გვერდის კატეგორიები"}.`
        ].join(" ");

        try {
            const response = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        systemInstruction: { parts: [{ text: systemPrompt }] },
                        contents: [{ role: "user", parts: [{ text: cleanQuestion }] }]
                    })
                }
            );
            if (!response.ok) throw new Error(`Gemini request failed: ${response.status}`);
            const data = await response.json();
            const answer = data?.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("").trim();
            if (!answer) throw new Error("Gemini returned an empty response.");
            addAssistantMessage(answer, "assistant");
        } catch (error) {
            console.error("Gemini assistant request failed.", error);
            addAssistantMessage("Gemini-სთან დაკავშირება ვერ მოხერხდა. API key-ის ან ინტერნეტ კავშირის შემოწმება შეგიძლია ⚙ პარამეტრში.", "assistant");
        }
    };

    assistantToggle.addEventListener("click", () => {
        if (assistantPanel.classList.contains("is-open")) closeAssistant();
        else openAssistant();
    });
    assistantClose.addEventListener("click", closeAssistant);
    assistantConfig.addEventListener("click", setGeminiKey);
    assistantForm.addEventListener("submit", (event) => {
        event.preventDefault();
        sendAssistantQuestion(assistantInput.value);
        assistantForm.reset();
        assistantInput.focus();
    });
    assistantRoot.querySelectorAll("[data-question]").forEach((button) => {
        button.addEventListener("click", () => sendAssistantQuestion(button.dataset.question));
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && assistantPanel.classList.contains("is-open")) closeAssistant();
    });
})();
