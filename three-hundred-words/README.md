# Three Hundred

Standalone static port of the original writing app. No build or analytics.
Google authentication and Firestore use the Three Hundred Firebase project.
Each user has separate entries under users/{uid}/entries/{YYYY-MM-DD}.
Local drafts use an account-specific localStorage prefix. Revision checks in
Firestore transactions prevent concurrent writes from silently replacing drafts.

The included firestore.rules are the rules to publish in the Firebase console;
GitHub Pages does not deploy Firebase rules. Never place writing exports or
credentials in this repository. The Firebase web config is public client config.

Migration: on the original site, open Collect and download a full JSON backup.
Keep the file privately. Sign in to the new app, wait for Synced, then use Collect
> Import a JSON backup. Existing dates are not overwritten. Wait for sync, then
reload on another device and compare archive dates, exact text and total words.
Keep the old app and backup until verification. Google Docs backup is not yet
implemented.

The public page is unlisted via robots meta; authentication and Firestore rules
(not robots indexing preferences) enforce access to writing.
