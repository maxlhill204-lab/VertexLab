# VertexLab 3DP Website

A modern static website for custom 3D printed item quote requests. Visitors can upload a model file, choose PLA or PETG, pick a color, select size and infill, and see an estimated price before submitting.

## Files

- `index.html` - home page
- `quote.html` - quote estimator and file upload form
- `info.html` - material and pricing information
- `contact.html` - general contact form
- `styles.css` - responsive modern visual design
- `app.js` - estimator, order form, contact form, and Firestore logic
- `firebase-config.js` - Firebase project settings
- `assets/hero-3d-printing.png` - local hero image asset

## Firebase Setup

1. Create a Firebase project.
2. Enable Firestore Database.
3. In Project settings, create a Web App and copy the config.
4. Replace the placeholder values in `firebase-config.js`.
5. Deploy the files with Firebase Hosting, or any static host.

The site writes quote metadata to the `quoteRequests` Firestore collection, buy-now orders to `orders`, and contact messages to `contactMessages`.

File uploads are handled with share links instead of Firebase Storage, so the project can stay on Firebase's free Spark plan. Ask customers to upload their model file to Google Drive, Dropbox, OneDrive, or another file-sharing service and paste the share link into the quote form.

Shipping estimates use editable Australia-wide parcel bands in `app.js`. The defaults are based on Australia Post domestic weight bands under 5 kg, with a small packing-weight buffer added to the print weight.

The buy-now flow records an order with status `pending-payment`. To redirect customers after ordering, add a payment page or checkout URL to `checkoutSettings.paymentUrl` in `firebase-config.js`. For full card checkout with exact dynamic totals, add a backend checkout provider such as Stripe Checkout or Square.

Example starter rules while testing:

```txt
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /quoteRequests/{requestId} {
      allow create: if true;
      allow read, update, delete: if false;
    }
    match /contactMessages/{messageId} {
      allow create: if true;
      allow read, update, delete: if false;
    }
    match /orders/{orderId} {
      allow create: if true;
      allow read, update, delete: if false;
    }
  }
}

```

For production, add App Check and stricter validation rules.

## Local Preview

```bash
python -m http.server 5173
```

Open `http://localhost:5173`.
