# Elephant Watch Sri Lanka

Mobile-first wildlife monitoring and village safety application for Sri Lanka.

## Published site

Expected Pages URL: https://poojithadilshan2001.github.io/elephant-tracking-system/

The GitHub Actions Pages workflow deploys the repository root on each push to `main`.

## Supabase project

Project: Elephant Tracking System  
Project ID: `jnslgsdgtditjpjqbnui`  
URL: https://jnslgsdgtditjpjqbnui.supabase.co

The frontend uses the public publishable key in `app-config.js`. This key is intended for browser use. Never place a Supabase service-role or secret key in GitHub or browser code. Private data must remain protected by RLS.

### Required Authentication URL configuration

In Supabase Dashboard → Authentication → URL Configuration, set:

- Site URL: `https://poojithadilshan2001.github.io/elephant-tracking-system/`
- Additional Redirect URL: `https://poojithadilshan2001.github.io/elephant-tracking-system/**`

Keep email confirmation enabled. Test signup/confirmation with a dedicated mailbox. The app expects a verified address before the user can sign in.

### First administrator

1. Register using the Wildlife Department portal.
2. Confirm the registration email.
3. In Supabase SQL Editor, run this query with your exact email:

```sql
update public.profiles
set role = 'admin', is_active = true, updated_at = now()
where email = 'YOUR_EMAIL_ADDRESS';
```

4. Sign out and sign back in.

New user registrations are pending/inactive until reviewed by an administrator. Villagers must be assigned to an approved real village before activation.

## User roles

- Admin: account approvals, role management, village/device management and full staff functions.
- Officer: elephant registry, staff-only telemetry, tracking history, alerts, reports and safety messages.
- Villager: safety messages scoped to the resident's registered village, submit sightings/issues and read only their own submitted reports.

Exact elephant GPS coordinates and movement paths are never exposed to villagers. Do not add a public endpoint for raw telemetry.

## Map configuration

The current map uses Esri satellite imagery with road labels and an OpenStreetMap road layer. A Google Maps browser key is not currently set. To use Google Maps, create a browser key in Google Cloud, enable Maps JavaScript API and Routes API, add billing, restrict the key to the exact GitHub Pages referrer and required APIs, then configure the application integration. Do not use an unrestricted key.

## Important limitations before field deployment

- Supabase currently contains illustrative sample elephant, device, telemetry, village and alert records. These are not live wildlife positions.
- Current villages are sample/simulated records; verified village points and authoritative boundary polygons must be entered before operational audience targeting.
- Real tag hardware ingestion, authenticated device gateway, automatic geofence alert engine and operating-system push notifications are not implemented. In-app Supabase Realtime updates are not the same as mobile push notifications.
- Use reviewed/archived records rather than hard-deleting animal records with linked movement history.
- Tracking lines connect received GPS fixes only. A gap between fixes is not a verified route.
- Live field use requires DWC approval, wildlife/veterinary/animal-ethics oversight, security review and a field validation programme.

## Local development

Serve the folder over a local HTTP server:

```bash
python -m http.server 8000
```

Open http://localhost:8000. Geolocation and service-worker features require HTTPS in production (localhost is allowed for development).
