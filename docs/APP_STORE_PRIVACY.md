# App Store privacy answers (App Store Connect → App Privacy)

These match `ios/App/App/PrivacyInfo.xcprivacy` (v106; favourites in v124 fit the same types). If Birden starts collecting something new, change both.

**Do you or your third-party partners collect data from this app?** Yes.

For every type below: **Used for tracking?** No. **Purpose:** App Functionality only (no analytics, no ads,
no personalisation, nothing sold).

| Apple's data type | Linked to the person? | What it is in Birden |
|---|---|---|
| Contact Info → none | – | No name, email or phone. The sign-in address is made up from the username. |
| Identifiers → **User ID** | Yes | The account ID and username, only if you sign up. |
| Location → **Precise Location** | Yes | Where each sighting happened, and the positions of favourite places, saved to the account if you sign up. Only you can read them. |
| Location → **Coarse Location** | No | A place rounded to about 1 km, sent to find birds nearby. Not stored. |
| User Content → **Photos or Videos** | No | A photo chosen for photo ID, sent once, never stored. |
| User Content → **Other User Content** | Yes | Sightings, favourite birds and places, and private notes (if signed in), and ideas sent from Profile. Photo reports are not linked to the account. |

Not collected: health, financial, contacts, browsing or search history, purchases, usage data, diagnostics.
Crash reports, if turned on, are Apple's own and don't need declaring by us.

Third parties that receive data so the app can work: Supabase (our server), Anthropic (the photo, for photo ID),
eBird (the rough place), OpenFreeMap (the map area you look at; OpenStreetMap if it can't be reached), OpenStreetMap / Open-Meteo (a place to name), Wikipedia and iNaturalist (bird names only).
