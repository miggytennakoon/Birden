# App Store listing — draft copy & review notes

Draft for review. Tune wording to taste; keep the calm, non-gamified voice.

## Name & subtitle

- **Name:** Birden
- **Subtitle (≤30 chars):** `Notice more. Worry less.` (24)
  - Alt: `Calm birdwatching companion` (27)

## Promotional text (≤170 chars)

> A gentle way to notice the birds around you — wherever you are. No streaks, no
> pressure. Just you, the outdoors, and the birds you meet along the way.

## Description

> **Birden is a calm companion for noticing birds.**
>
> It's not a checklist or a competition. Birden helps you step outside, see what's
> around you, and remember the birds you meet — at your own pace.
>
> **See what's nearby.** Live local sightings show which birds people are seeing close
> to you right now, with how recently and how far away.
>
> **Not sure what you saw?** Describe it — how big, what colours, what it was doing —
> and Birden ranks the most likely birds near you, like a field guide's "most likely"
> list. Or snap a photo for a visual identification. No birding knowledge needed.
>
> **Keep a gentle record.** Log the birds you notice and build a personal list over
> time. Add a short note to any bird. Look back through quiet reflections — a bird you
> saw this day a year ago, the regulars you keep running into.
>
> **Works offline.** Your list, your places, and bird photos you've viewed are there
> even with no signal — so Birden works out in the field, not just at home.
>
> **Private by design.** Everything stays on your device by default. No ads, no
> trackers. Sign in with just a username only if you want your list on more than one
> device.
>
> Notice more. Worry less.

## Keywords (≤100 chars, comma-separated, no spaces)

```
bird,birding,birdwatching,birdwatch,birdsong,nature,identify,wildlife,outdoors,nearby,calm,mindful
```
(98 characters. No other brands' names, such as eBird or Merlin: Apple doesn't allow them in keywords (guideline 2.3.7). "birds" and "life list" made room for birdwatch and birdsong; Apple matches singular and plural.)

## Category

Primary: **Lifestyle** (fits the calm/wellbeing framing better than Health & Fitness).
Secondary: **Education** or **Reference**.

## Age rating

Answer Apple's age rating questions honestly. Birden has no violence, mature themes, gambling, open chat,
contact between users or web browsing, so expect **4+**. Don't market it to children or pick the Kids
category: photo ID sends photos to Anthropic, and the privacy page says Birden is made for adults and teens,
with children under 13 using it with a parent or guardian.

## Review notes (to App Review — counters "thin wrapper", Guideline 4.2)

> Birden is a native iOS app built with Capacitor. It is not a web-page wrapper:
> - **Works fully offline** — launch in airplane mode and your bird list, saved
>   location, profile, and cached bird photos are all available (service worker +
>   on-device storage).
> - Uses **native device features**: Core Location for nearby birds, the camera for
>   photo identification, local notifications for gentle birding-time reminders, and
>   haptics.
> - Includes an **on-device identification aid** that ranks likely species from a
>   description (size/colour/behaviour) plus nearby-sightings data — it works without a
>   network connection.
>
> Account creation is **optional** (username only, for cross-device sync); the app is
> fully usable with no account. Account/data deletion is available in the app under
> Profile → Delete account. Privacy policy: https://birden-app.netlify.app/privacy/ ·
> Support: https://birden-app.netlify.app/support/
>
> Test credentials (if sign-in review is needed): [TODO: provide a demo username/pass].

## Screenshots to capture (6.5" + 5.5", from the Simulator)

1. Discover — "Spotted Nearby" radar + "Bird of the day".
2. Describe flow — "Closest matches" ranked list with the one-line "why".
3. A bird detail sheet (photo + about).
4. My Birds (life list) with a note.
5. Reflections — milestones + "On this day".

(Seed a realistic demo list first so screenshots look lived-in.)
