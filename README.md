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

### Authentication setup

In Supabase Dashboard → Authentication → URL Configuration, set:

- Site URL: `https://poojithadilshan2001.github.io/elephant-tracking-system/`
- Additional Redirect URL: `https://poojithadilshan2001.github.io/elephant-tracking-system/**`

For email OTP registration, keep Confirm email enabled and set the Confirm signup email template to include `{{ .Token }}` (not only a confirmation link). Configure custom SMTP before public use; Supabase's default email sender is rate-limited and best-effort.

For SMS registration, enable Confirm phone and configure a supported SMS provider (for example Twilio or Vonage) in Authentication → Sign In / Providers. Test delivery to Sri Lankan +94 numbers and configure rate limits/CAPTCHA before public launch. The user chooses exactly one OTP channel at signup. The other contact method is stored as unverified contact information for possible later verification.

The app's resend control has a 60-second cooldown. The actual OTP expiry is controlled by Supabase Auth provider settings and must also be configured there; the browser timer cannot enforce server-side OTP expiry.

### Public registration and staff access

Public self-registration creates an active `villager` account after the selected email or SMS OTP is verified. No pending-approval screen is used for resident accounts. The database trigger deliberately ignores user-supplied role metadata and always assigns the least-privileged resident role.

Wildlife Department accounts are not available for public self-registration. An administrator must provision staff accounts and assign the appropriate staff role. This prevents a public user from granting themselves access to precise elephant GPS locations.

### First administrator bootstrap

Register a resident account through the Village Community portal using Email OTP, verify the email address, and then run this query in Supabase SQL Editor with that exact verified email:

```sql
update public.profiles
set role = 'admin', is_active = true, updated_at = now()
where email = 'YOUR_EMAIL_ADDRESS';
```

Then sign out and sign back in. Do this only for the trusted system administrator.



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
