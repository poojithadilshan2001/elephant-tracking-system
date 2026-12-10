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

### Temporary prototype authentication

Use Supabase Email + Password only:

- Authentication → Sign In / Providers → Email: **Enabled**
- **Confirm email: OFF**
- Phone provider: **Disabled**
- Allow new users to sign up: **ON**

With Confirm email OFF, Supabase returns a session immediately after signup. The application then creates an active, least-privileged `villager` profile through the database trigger. If signup returns no session, Confirm email is still enabled; the UI now reports that configuration mismatch rather than pretending the user is signed in.

The signup form collects full name, email, Sri Lankan mobile number, optional NIC, village, district, language, and password. Mobile and NIC are stored in the private `private.profile_contact_data` schema and are not verified in this prototype. Sign-in uses the registered email + password. Password-reset email delivery still uses Supabase's default sender and may be restricted to project team addresses until custom SMTP is configured.

This no-confirmation setting is for internal demonstration/testing only. It allows an unverified email address to be used to create an account and must not be used for a public production launch. Before public launch, re-enable Confirm email, configure a verified SMTP sender and verification template, turn on rate limits/CAPTCHA, and configure an SMS provider only if phone verification is enabled.

### Public registration and staff access

Public self-registration creates an active `villager` account after email/password signup in this temporary prototype. No pending-approval screen is used for resident accounts. The database trigger deliberately ignores user-supplied role metadata and always assigns the least-privileged resident role.

Wildlife Department accounts are not available for public self-registration. An administrator must provision staff accounts and assign the appropriate staff role. This prevents a public user from granting themselves access to precise elephant GPS locations.

### First administrator bootstrap

Register a resident account through the Village Community portal using email and password, then run this query in Supabase SQL Editor with that exact email:

```sql
update public.profiles
set role = 'admin', is_active = true, updated_at = now()
where email = 'YOUR_EMAIL_ADDRESS';
```

Then sign out and sign back in. Do this only for the trusted system administrator.



### Authentication QA

The GitHub Actions workflow runs browser-based smoke tests before publishing the site. Tests cover portal selection, sign-in/sign-up mode switching, clearing stale signup values, form validation, mocked signup and login sessions, the Confirm email configuration-mismatch message, mobile horizontal overflow, and uncaught browser errors. These are frontend integration tests with a mocked Supabase Auth client; they do not prove live email delivery or the current Auth dashboard settings.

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


## Authentication and contact data (demo configuration)

- Sign-in uses email and password. The Sri Lankan mobile number is collected as private contact information during Village Community registration; it is not currently an SMS login credential.
- Mobile input is entered as nine digits after the fixed `+94` prefix and is normalized to E.164 before being sent to Supabase.
- NIC collection has been removed from the public registration form because it is not required for this demonstration.
- Password reset asks the user to enter the registered email address; a reset request is sent only after basic email validation. Actual delivery depends on the Supabase Auth email/SMTP configuration.
- The app stores the last visited dashboard section per signed-in account and restores it after a page refresh.
- Do not delete Supabase records, audit history, auth users, database policies or migration history as routine cleanup. They are operational/security data. Remove only verified unused demo rows after an explicit data-retention decision.
