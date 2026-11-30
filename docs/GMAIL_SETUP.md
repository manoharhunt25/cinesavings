# Gmail sync setup

Cinesavings reads AMC ticket emails with the Gmail API (read-only), using Google Identity Services in the browser. You need a Google Cloud OAuth client ID.

## 1. Create the OAuth client

1. Go to [Google Cloud Console](https://console.cloud.google.com/) → create a project (e.g. *Cinesavings*).
2. **APIs & Services › Library** → enable **Gmail API**.
3. **APIs & Services › OAuth consent screen** → External, app name *Cinesavings*, add your email as a **test user**.
   Add the scope `https://www.googleapis.com/auth/gmail.readonly`.
4. **APIs & Services › Credentials › Create credentials › OAuth client ID** → type **Web application**.
   Under **Authorized JavaScript origins** add every place the web app runs, e.g.
   - `http://localhost:5173`
   - `https://<your-github-username>.github.io`
5. Copy the client ID into `www/config.js`:

```js
window.CS_CONFIG = { googleClientId: '1234567890-abc.apps.googleusercontent.com' };
```

A client ID is not a secret, so it is fine to commit for a prototype.

## 2. Where sync works today

| Platform | Gmail sync | Notes |
|---|---|---|
| Web / installed PWA (localhost, GitHub Pages) | ✅ | Google sign-in popup |
| Android (Capacitor) | ⚠️ Not yet | Google blocks OAuth inside embedded WebViews. Use **Import file** for now; native sign-in is on the roadmap |
| Windows (Tauri) | ⚠️ Not yet | Same WebView restriction. Use **Import file**; system-browser OAuth (PKCE + loopback) is on the roadmap |

Workflow for the native apps today: sync in the web app → **⚙ Data › Export file** → **Import file** on the phone/PC.

## 3. Before a public release

`gmail.readonly` is a **restricted scope**. While the consent screen is in *Testing*, only listed test users (up to 100) can sign in. Publishing to everyone requires Google's OAuth verification, including a security assessment for restricted scopes. Plan for this before a Play Store launch, or switch to an alternative input (forwarding address, manual logging, or file import).

## What the sync reads

Query: `from:amctheatres.com (subject:"Order Number" OR subject:Cancelation OR subject:Refund)`

- **Order emails** → showings (title, showtime, theater, auditorium, seats, ticket price, A-List savings, waived fees, amount paid)
- **A-List cancellation / refund emails** → the matching order is removed
- Nothing is sent anywhere; results are stored in the device's local storage.
