import { checkoutSettings, firebaseConfig, quoteSettings } from "./firebase-config.js";

const prices = {
  baseSetup: 12,
  materials: {
    PLA: { label: "PLA material", rate: 0.18 },
    PETG: { label: "PETG material", rate: 0.28 }
  },
  sizes: {
    small: { label: "Small", grams: 40, machine: 6 },
    medium: { label: "Medium", grams: 120, machine: 14 },
    large: { label: "Large", grams: 280, machine: 28 },
    xlarge: { label: "XL", grams: 600, machine: 58 }
  },
  infill: {
    standard: { label: "Standard 20%", multiplier: 1 },
    strong: { label: "Strong 40%", multiplier: 1.28 },
    solid: { label: "Solid 80%", multiplier: 1.7 }
  }
};

const shippingRates = {
  packagingBufferGrams: 120,
  oversizeHandling: 8,
  minimumBandByPrintSize: {
    small: 0,
    medium: 2,
    large: 3,
    xlarge: 4
  },
  parcel: {
    label: "Parcel Post",
    bands: [
      { maxGrams: 250, price: 9.70, label: "up to 250g" },
      { maxGrams: 500, price: 11.15, label: "250g to 500g" },
      { maxGrams: 1000, price: 15.25, label: "500g to 1kg" },
      { maxGrams: 3000, price: 19.30, label: "1kg to 3kg" },
      { maxGrams: 5000, price: 23.30, label: "3kg to 5kg" }
    ]
  },
  express: {
    label: "Express Post",
    bands: [
      { maxGrams: 250, price: 12.70, label: "up to 250g" },
      { maxGrams: 500, price: 14.65, label: "250g to 500g" },
      { maxGrams: 1000, price: 19.25, label: "500g to 1kg" },
      { maxGrams: 3000, price: 23.80, label: "1kg to 3kg" },
      { maxGrams: 5000, price: 31.80, label: "3kg to 5kg" }
    ]
  },
  pickup: {
    label: "Local pickup",
    bands: [{ maxGrams: Infinity, price: 0, label: "no shipping" }]
  }
};

const swatchColors = [
  { name: "Matte black", value: "#111318" },
  { name: "White", value: "#f4f2eb" },
  { name: "Signal red", value: "#ff4f42" },
  { name: "Safety orange", value: "#ff8a2a" },
  { name: "Lemon yellow", value: "#ffd64a" },
  { name: "Emerald", value: "#21d07a" },
  { name: "Aqua", value: "#00d6c9" },
  { name: "Royal blue", value: "#3478ff" },
  { name: "Violet", value: "#8a63ff" }
];

const form = document.querySelector("#quoteForm");
const estimateTotal = document.querySelector("#estimateTotal");
const estimateSummary = document.querySelector("#estimateSummary");
const estimateLines = document.querySelector("#estimateLines");
const statusEl = document.querySelector("#formStatus");
const swatches = document.querySelector("#swatches");
const customColor = document.querySelector("#customColor");
const contactForm = document.querySelector("#contactForm");
const contactStatus = document.querySelector("#contactStatus");
const submitLabel = document.querySelector("#submitLabel");
const estimateNotice = document.querySelector("#estimateNotice");

let selectedColor = swatchColors[0].name;
let firebaseServices = null;

function isFirebaseConfigured(config) {
  return Object.values(config).every((value) => value && !String(value).startsWith("PASTE_"));
}

async function initFirebase() {
  if (!isFirebaseConfigured(firebaseConfig)) {
    return null;
  }

  const [appModule, firestoreModule] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js")
  ]);

  const app = appModule.initializeApp(firebaseConfig);
  return {
    db: firestoreModule.getFirestore(app),
    firestore: firestoreModule
  };
}

function money(value) {
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 0
  }).format(value);
}

function getFormValues() {
  if (!form) {
    return {
      name: "",
      email: "",
      notes: "",
      fileLink: "",
      requestType: "quote",
      material: "PLA",
      size: "medium",
      quantity: 1,
      infill: "standard",
      color: selectedColor,
      shippingMethod: "parcel",
      postcode: "",
      address: "",
      suburb: "",
      state: ""
    };
  }

  const data = new FormData(form);
  return {
    name: String(data.get("name") || "").trim(),
    email: String(data.get("email") || "").trim(),
    notes: String(data.get("notes") || "").trim(),
    fileLink: String(data.get("fileLink") || "").trim(),
    requestType: String(data.get("requestType") || "quote"),
    material: String(data.get("material") || "PLA"),
    size: String(data.get("size") || "medium"),
    quantity: Math.max(1, Number(data.get("quantity") || 1)),
    infill: String(data.get("infill") || "standard"),
    color: customColor?.value.trim() || selectedColor,
    shippingMethod: String(data.get("shippingMethod") || "parcel"),
    postcode: String(data.get("postcode") || "").trim(),
    address: String(data.get("address") || "").trim(),
    suburb: String(data.get("suburb") || "").trim(),
    state: String(data.get("state") || "").trim()
  };
}

function getEstimatedPackedWeight(values) {
  const size = prices.sizes[values.size];
  const infill = prices.infill[values.infill];
  return Math.ceil((size.grams * infill.multiplier * values.quantity) + shippingRates.packagingBufferGrams);
}

function calculateShipping(values) {
  const method = shippingRates[values.shippingMethod] || shippingRates.parcel;
  const packedWeight = getEstimatedPackedWeight(values);
  const weightBandIndex = method.bands.findIndex((item) => packedWeight <= item.maxGrams);
  const minimumSizeBandIndex = shippingRates.minimumBandByPrintSize[values.size] || 0;
  const selectedBandIndex = method === shippingRates.pickup
    ? 0
    : Math.max(weightBandIndex === -1 ? method.bands.length - 1 : weightBandIndex, minimumSizeBandIndex);
  const band = method.bands[selectedBandIndex] || method.bands.at(-1);
  const needsOversizeReview = packedWeight > 5000;
  const shippingCost = method === shippingRates.pickup
    ? 0
    : band.price + (needsOversizeReview ? shippingRates.oversizeHandling : 0);

  return {
    method: method.label,
    packedWeight,
    band: needsOversizeReview ? "over 5kg, review needed" : `${prices.sizes[values.size].label} / ${band.label}`,
    cost: shippingCost,
    needsOversizeReview
  };
}

function calculateEstimate(values = getFormValues()) {
  const size = prices.sizes[values.size];
  const material = prices.materials[values.material];
  const infill = prices.infill[values.infill];
  const adjustedGrams = size.grams * infill.multiplier;
  const materialCost = adjustedGrams * material.rate * values.quantity;
  const machineCost = size.machine * values.quantity;
  const setupCost = prices.baseSetup;
  const subtotal = setupCost + materialCost + machineCost;
  const finishingBuffer = Math.max(5, subtotal * 0.12);
  const printTotal = Math.ceil(subtotal + finishingBuffer);
  const shipping = calculateShipping(values);
  const total = Math.ceil(printTotal + shipping.cost);

  return {
    total,
    printTotal,
    shipping,
    lines: [
      ["Setup and review", setupCost],
      [`${material.label} (${Math.round(adjustedGrams)}g each)`, materialCost],
      ["Estimated print time", machineCost],
      ["Finishing buffer", finishingBuffer],
      [`${shipping.method} (${shipping.band})`, shipping.cost]
    ]
  };
}

function renderEstimate() {
  if (!form || !estimateTotal || !estimateSummary || !estimateLines) {
    return;
  }

  const values = getFormValues();
  const estimate = calculateEstimate(values);
  const size = prices.sizes[values.size];

  estimateTotal.textContent = money(estimate.total);
  estimateSummary.textContent = `${values.material}, ${size.label.toLowerCase()}, quantity ${values.quantity}, ${values.color}. ${estimate.shipping.method}, ${Math.round(estimate.shipping.packedWeight)}g packed.`;
  estimateLines.innerHTML = estimate.lines.map(([label, value]) => `
    <div class="estimate-line">
      <span>${label}</span>
      <strong>${money(value)}</strong>
    </div>
  `).join("");

  if (submitLabel) {
    submitLabel.textContent = values.requestType === "order" ? "Buy now" : "Send quote request";
  }

  if (estimateNotice) {
    estimateNotice.textContent = values.requestType === "order"
      ? "This places an order using the estimate. Final payment setup can be connected with a checkout link."
      : "Final print price is confirmed after I review the file. Shipping is an estimate.";
  }
}

function renderSwatches() {
  if (!swatches) {
    return;
  }

  swatches.innerHTML = "";
  swatchColors.forEach((color, index) => {
    const button = document.createElement("button");
    button.className = "swatch";
    button.type = "button";
    button.style.setProperty("--swatch", color.value);
    button.setAttribute("aria-label", color.name);
    button.setAttribute("aria-pressed", index === 0 ? "true" : "false");
    button.addEventListener("click", () => {
      selectedColor = color.name;
      if (customColor) {
        customColor.value = "";
      }
      document.querySelectorAll(".swatch").forEach((item) => item.setAttribute("aria-pressed", "false"));
      button.setAttribute("aria-pressed", "true");
      renderEstimate();
    });
    swatches.append(button);
  });
}

function setStatus(message, type = "") {
  if (!statusEl) {
    return;
  }

  statusEl.textContent = message;
  statusEl.className = `form-status ${type}`.trim();
}

async function submitWithFirebase(values, estimate) {
  const { addDoc, collection, serverTimestamp } = firebaseServices.firestore;
  const collectionName = values.requestType === "order" ? quoteSettings.orderCollectionName : quoteSettings.collectionName;
  await addDoc(collection(firebaseServices.db, collectionName), {
    ...values,
    totalAud: estimate.total,
    printEstimateAud: estimate.printTotal,
    shippingEstimateAud: Number(estimate.shipping.cost.toFixed(2)),
    packedWeightGrams: estimate.shipping.packedWeight,
    shippingBand: estimate.shipping.band,
    estimateAud: estimate.total,
    estimateLines: estimate.lines.map(([label, value]) => ({ label, value: Number(value.toFixed(2)) })),
    status: values.requestType === "order" ? "pending-payment" : "new",
    createdAt: serverTimestamp()
  });
}

async function submitContactMessage(values) {
  const { addDoc, collection, serverTimestamp } = firebaseServices.firestore;
  await addDoc(collection(firebaseServices.db, quoteSettings.contactCollectionName), {
    ...values,
    status: "new",
    createdAt: serverTimestamp()
  });
}

function saveLocalContact(values) {
  const demoMessages = JSON.parse(localStorage.getItem("vertexlabContactMessages") || "[]");
  demoMessages.push({
    ...values,
    createdAt: new Date().toISOString(),
    demoMode: true
  });
  localStorage.setItem("vertexlabContactMessages", JSON.stringify(demoMessages));
}

function saveLocalDemo(values, estimate) {
  const demoRequests = JSON.parse(localStorage.getItem("vertexlabQuoteRequests") || "[]");
  demoRequests.push({
    ...values,
    totalAud: estimate.total,
    printEstimateAud: estimate.printTotal,
    shippingEstimateAud: Number(estimate.shipping.cost.toFixed(2)),
    packedWeightGrams: estimate.shipping.packedWeight,
    shippingBand: estimate.shipping.band,
    estimateAud: estimate.total,
    createdAt: new Date().toISOString(),
    demoMode: true
  });
  localStorage.setItem("vertexlabQuoteRequests", JSON.stringify(demoRequests));
}

function validateOrder(values) {
  if (values.requestType !== "order" || values.shippingMethod === "pickup") {
    return "";
  }

  if (!values.address || !values.suburb || !values.state || !/^\d{4}$/.test(values.postcode)) {
    return "Please add a full Australian shipping address before buying.";
  }

  return "";
}

if (form) {
  form.addEventListener("input", renderEstimate);
  form.addEventListener("change", renderEstimate);
}

if (customColor) {
  customColor.addEventListener("input", () => {
    if (customColor.value.trim()) {
      document.querySelectorAll(".swatch").forEach((item) => item.setAttribute("aria-pressed", "false"));
    }
  });
}

if (form) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const values = getFormValues();
    const validationMessage = validateOrder(values);
    if (validationMessage) {
      setStatus(validationMessage, "error");
      return;
    }

    const estimate = calculateEstimate(values);
    const submitButton = form.querySelector(".submit-button");

    submitButton.disabled = true;
    setStatus(values.requestType === "order" ? "Placing your order..." : "Sending your quote request...");

    try {
      if (firebaseServices) {
        await submitWithFirebase(values, estimate);
        setStatus(values.requestType === "order"
          ? "Order placed. I will confirm the file and payment before printing."
          : "Quote request sent. I will review your file and reply with a final price.", "success");
      } else {
        saveLocalDemo(values, estimate);
        setStatus(values.requestType === "order"
          ? "Demo mode: order saved in this browser. Add Firebase config to enable live orders."
          : "Demo mode: request saved in this browser. Add your Firebase config to enable live requests.", "success");
      }

      if (values.requestType === "order" && checkoutSettings.paymentUrl) {
        window.location.href = checkoutSettings.paymentUrl;
        return;
      }

      form.reset();
      selectedColor = swatchColors[0].name;
      renderSwatches();
      renderEstimate();
    } catch (error) {
      console.error(error);
      setStatus("Something went wrong sending the request. Check Firebase config, Storage rules, and Firestore rules.", "error");
    } finally {
      submitButton.disabled = false;
    }
  });
}

if (contactForm) {
  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(contactForm);
    const values = {
      name: String(data.get("name") || "").trim(),
      email: String(data.get("email") || "").trim(),
      message: String(data.get("message") || "").trim()
    };
    const submitButton = contactForm.querySelector(".submit-button");

    submitButton.disabled = true;
    contactStatus.textContent = "Sending message...";
    contactStatus.className = "form-status";

    try {
      if (firebaseServices) {
        await submitContactMessage(values);
        contactStatus.textContent = "Message sent.";
      } else {
        saveLocalContact(values);
        contactStatus.textContent = "Demo mode: message saved in this browser. Add Firebase config to send live messages.";
      }
      contactStatus.className = "form-status success";
      contactForm.reset();
    } catch (error) {
      console.error(error);
      contactStatus.textContent = "Something went wrong sending the message. Check Firebase setup.";
      contactStatus.className = "form-status error";
    } finally {
      submitButton.disabled = false;
    }
  });
}

initFirebase()
  .then((services) => {
    firebaseServices = services;
  })
  .catch((error) => {
    console.error(error);
    setStatus("Firebase could not initialize. The form is running in demo mode.", "error");
  });
renderSwatches();
renderEstimate();

window.addEventListener("load", () => {
  if (window.lucide) {
    window.lucide.createIcons();
  }
});
