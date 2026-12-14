# Epic

A shared notes website with six sections: Development, UI/UX, XR2GO, Design, Audio and GDD. Anyone who opens the site can add, edit and delete notes, and everyone sees changes live.

The site is hosted for free on GitHub Pages. The notes are saved in Firebase (Google's free database service), because GitHub Pages can only show files and can't save anything by itself.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The page itself |
| `style.css` | The look (ASU maroon and gold) |
| `app.js` | Notes, saving and live syncing |
| `firebase-config.js` | Your Firebase settings go here |
| `firestore.rules` | Database security rules to paste into Firebase |

## Step 1: Set up Firebase (about 10 minutes)

1. Go to https://console.firebase.google.com and click **Create a project**. Name it something like `epic-notes`. You can turn off Google Analytics.
2. On the project home page, click the **web icon `</>`** to add a web app. Give it a name and click **Register app**.
3. Firebase shows a block of code with `const firebaseConfig = { ... }`. Copy the values (apiKey, authDomain, projectId and so on) into `firebase-config.js`, replacing each `PASTE_HERE`.
4. In the left menu, open **Build → Authentication**, click **Get started**, choose **Anonymous**, turn it on and save.
5. Open **Build → Firestore Database**, click **Create database**, pick a location near you and start in **production mode**.
6. In Firestore, open the **Rules** tab, delete what's there, paste the contents of `firestore.rules` and click **Publish**.

The values in `firebase-config.js` are not passwords. It's normal for them to be public. The rules from step 6 are what control what people can save.

## Step 2: Put it on GitHub

1. Go to https://github.com/new and create a repository (for example `epic-notes`). Make it **Public** (free GitHub Pages needs a public repository).
2. Click **uploading an existing file**, drag in all the files from this folder, and click **Commit changes**.
3. Open the repository's **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, pick the **main** branch and the **/ (root)** folder, and click **Save**.
4. After a minute or two, your site is live at `https://YOUR-USERNAME.github.io/epic-notes/`.

If sign-in fails on the live site, go to Firebase **Authentication → Settings → Authorized domains** and add `YOUR-USERNAME.github.io`.

## Good to know

- Anyone with the link can read and edit notes. Don't put private or sensitive information in them.
- Firebase's free plan is more than enough for a team's notes.
- To change the heading or the sections, edit the `SECTIONS` list at the top of `app.js` and the `<h1>` in `index.html` (currently "Epic"), then upload the changed files to GitHub again.
