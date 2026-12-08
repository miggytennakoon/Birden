# Birden — Privacy Policy

**Status: DRAFT for review — not legal advice.** Before publishing, have someone
confirm it against your actual App Store data disclosures and the jurisdictions you
ship in (UK GDPR / EU GDPR / CCPA). Fill the `TODO` placeholders.

_Last updated: TODO (date) · Contact: TODO (support email)_

---

Birden helps you notice birds around you. It's built to be calm and private: by
default your data stays on your device, and we don't run ads, trackers, or analytics
profiles.

## What Birden stores on your device

Most of Birden works entirely on your device, with no account:

- **Your bird list and notes** — the species you've logged, dates, places you typed
  or picked, and any short notes you add. Stored locally (browser `localStorage`).
- **Cached bird photos** — thumbnails of birds you've viewed, stored locally
  (`IndexedDB`) so the app works offline.
- **Your last location and preferences** — your most recent chosen location and
  app settings, stored locally.

You can clear all of this at any time by clearing the app's data / reinstalling.

## Optional cloud sync (only if you create a username)

If you choose to sign in, Birden syncs your bird list across your devices using
**Supabase** (our hosted database and authentication provider):

- We store a **username** and password you choose. We do **not** ask for your real
  name or a real email address; sign-in uses a synthetic internal address derived
  from your username.
- We store your **sightings** (species, dates, and the location text/coordinates you
  logged) so they appear on your other devices.
- You can use Birden fully **without** ever creating an account. Sync is opt-in.

## Location

To show birds near you, Birden needs an approximate location. It gets this by:

- **Device GPS**, only after you grant location permission; or
- **Approximate location from your IP address**, via third-party geolocation
  services, if you don't grant GPS.

Your coordinates are used to query nearby-bird services and are saved locally as your
"last location." If you sign in, a location you attach to a sighting is synced with
that sighting.

## Third-party services Birden contacts

To identify and describe birds, Birden makes requests directly from your device to
these services. Each receives only what's needed for that request (e.g. your
approximate coordinates for "birds nearby", or a photo you submit for identification),
and each has its own privacy policy:

- **eBird (Cornell Lab of Ornithology)** — nearby sightings and species lists.
- **iNaturalist** — photo-based identification (a photo you submit is sent to their
  computer-vision service) and species photos.
- **Macaulay Library / Xeno-canto** — reference photos and bird sounds.
- **Wikipedia** — species descriptions.
- **OpenStreetMap / Nominatim** and **Open-Meteo** — turning place names and
  coordinates into locations.
- **Sunrise-Sunset.org** — local sunrise/sunset times.
- **IP geolocation providers** (ip-api, ipwho, ipapi) — approximate location from IP
  when GPS isn't used.
- **Supabase** — only if you sign in (see above).

We don't sell your data, and we don't share it with advertisers. We don't use it to
build an advertising profile of you.

## Children

Birden is suitable for all ages and collects no personal identifiers beyond an
optional self-chosen username. It is not directed at children in a way that collects
personal data.

## Your choices

- Use Birden without an account (everything stays on your device).
- Deny location permission (Birden falls back to approximate IP location, or you can
  type a place).
- Delete your local data by clearing app data or reinstalling.
- If you signed in: TODO — describe how a user requests deletion of their synced
  account/sightings (e.g. an in-app control or the support email above). _App Store
  apps that support account creation are required to also support account deletion._

## Changes

We'll update this policy as Birden evolves and note the "last updated" date above.

## Contact

TODO — support email / contact for privacy questions.
