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

Both portals now offer the same **Sign in** and **Create account** options. Village Community self-registration creates an active `villager` account. Wildlife Department self-registration creates an active `viewer` account, which is a read-only demo role for testing.

Department demo accounts can view simulated sample records only. They cannot access real elephant telemetry, real location snapshots, geofence boundaries, operational alerts, resident reports, or data-changing controls. They do not receive `officer`, `researcher`, or `admin` privileges. This avoids exposing protected wildlife locations while public Department signup is enabled for testing.

The registration form collects name, email, Sri Lankan mobile number, password and password re-entry. Village Community additionally collects village and district. Wildlife Department additionally collects NIC, department, office/unit name and office town. Language selection is disabled and the prototype defaults to English.

Mobile number, NIC and Department office details are stored in the non-exposed `private.profile_contact_data` schema. The email address is stored in the user's profile. These details are collected as contact information and are not independently verified in this prototype.

This no-confirmation, open self-registration setup is for internal demonstration/testing only. Before a public release, require verified staff onboarding, re-enable email confirmation, configure trusted SMTP, apply rate limits/CAPTCHA, and review role policies.

### Public registration and staff access

No manual approval is required for the temporary Department demo role. A trusted administrator must provision or promote real staff accounts only after verifying identity and employment. The database trigger assigns only the least-privileged role based on the selected portal; it never assigns an elevated staff role from browser metadata.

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
- Officer: verified staff access to operational elephant records, live telemetry, alerts, reports and safety messages.
- Viewer: read-only Department demo account; sample records only, with no real telemetry, geofence or write access.
- Villager: safety messages scoped to the resident's registered village, submit sightings/issues and read only their own submitted reports.

Exact elephant GPS coordinates and movement paths remain restricted to verified staff roles. Do not add a public endpoint for raw telemetry.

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

- Sign-in uses email and password in both portals. Mobile numbers are collected as contact details, not as SMS login credentials.
- Mobile numbers are entered as nine digits after the fixed `+94` prefix and normalized to E.164.
- Department registration requires a Sri Lankan NIC, department, office/unit and office town. NIC validation accepts the old 9-digit plus V/X format or the new 12-digit numeric format.
- Password reset asks users to type the registered email address before requesting a reset email. Actual delivery depends on the Supabase Auth email/SMTP configuration.
- The app stores the last visited dashboard section per signed-in account and restores it after a page refresh.
- Do not delete Supabase records, audit history, Auth users, database policies or migration history as routine cleanup. They are operational/security data.
