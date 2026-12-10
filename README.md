# Elephant Watch Sri Lanka

A mobile-first elephant monitoring and village safety application for Sri Lanka. This branch is configured as a fully interactive, Supabase-backed client evaluation build.

## Published application

https://poojithadilshan2001.github.io/elephant-tracking-system/

GitHub Actions runs browser QA and deploys the repository root to GitHub Pages on pushes to `main`.

## Backend

Supabase project ID: `jnslgsdgtditjpjqbnui`  
Supabase URL: https://jnslgsdgtditjpjqbnui.supabase.co

The browser application uses the public publishable key in `app-config.js`. Never place a Supabase service-role key or database secret in frontend code or GitHub. Data access is handled by Supabase tables, functions and row-level security.

## Client-evaluation features

### Wildlife Department portal

Department self-registration creates an active `officer` account for the client evaluation phase. The portal includes the current application operations:

- Monitoring overview and interactive map.
- Animal register with create/edit actions.
- 30-day GPS movement trails and tracking history.
- Alerts with acknowledgement.
- Village safety-message publishing.
- Resident report review.
- Village and GPS-device registers.
- Account and system information.

### Village Community portal

Resident accounts have a community-facing interface with:

- Community map with sample animal tracks and village locations.
- Sample elephant profiles.
- 24-hour, 7-day and 30-day movement history.
- GPS-fix count and travelled-distance estimate.
- Road-route calculation from the latest animal fix to a selected village centre.
- Safety messages distributed by the profile's selected village and message radius.
- Sighting and incident report submission.
- Report history, including clearly identified sample review records.

Residents can explore the sample movement dataset, but raw non-simulated live telemetry remains restricted to authorised staff roles. The sample data is not a real animal position or a current wildlife warning.

## Supabase sample dataset

The application does not hardcode example elephant locations in the frontend. The client-evaluation data is stored in Supabase and loaded through the application data queries.

Current dataset:

| Dataset | Records | Notes |
|---|---:|---|
| Simulated elephant profiles | 5 | Kiri, Raja, Nila, Dala and Tharu |
| Simulated GPS devices | 5 | One sample tag assigned to each animal |
| Simulated village locations | 5 | Minneriya, Giritale, Habarana, Kaudulla and Hingurakgoda |
| Simulated telemetry fixes | 905 | 181 fixes per elephant over 30 days, sampled approximately every four hours |
| Simulated geofence records | 3 | Stored spatial boundaries |
| Simulated alerts | 5 | Battery, delayed telemetry, village approach, boundary and report examples |
| Simulated safety messages | 3 | Published for sample villages |
| Simulated resident reports | 3 | Used to test the staff review interface |

Every sample record is flagged `is_simulated = true`. Sample names, telemetry paths and alerts are synthetic. They must not be described to the client or public as actual tagged wildlife.

The tracking distance is calculated along consecutive GPS fixes using a geodesic/Haversine calculation. It is a sampled breadcrumb distance, not a verified walking route between fixes.

## Mapping and road routing

The map has road, satellite and satellite-with-transport-label layers. It uses OpenStreetMap road tiles and Esri imagery/transport labels, with visible provider attribution.

The road-route control calls the OSRM public routing endpoint to estimate a mapped road route and driving distance/time from an elephant's latest stored GPS point to a selected village centre. This is a response-access road route; it is not an elephant movement path.

The public OSRM demo service is a best-effort evaluation service, not a production SLA. Its published usage policy limits requests to reasonable non-commercial use and no more than one request per second. For a production deployment or sustained client traffic, replace it with a managed or self-hosted routing service.

OpenStreetMap's standard tile service is also best-effort and requires visible attribution, a valid page referrer and normal browser caching. Do not scrape, prefetch or bulk-download tiles. Review the tile provider's current policy before a production launch.

- OpenStreetMap tile policy: https://operations.osmfoundation.org/policies/tiles/
- OSRM demo-server policy: https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server

## Authentication and current evaluation configuration

Use Supabase Email + Password:

- Email provider: enabled.
- Confirm email: OFF for immediate client test accounts.
- Allow new users to sign up: ON.
- Phone provider: disabled; the mobile number is collected as contact information, not SMS login.

Both portals have the same Sign in / Create account options. Department registration collects full name, Sri Lankan mobile, NIC, department, office/unit, office town, email and password. Community registration collects full name, mobile, village, district, email and password. Village choices are populated from Supabase, and the district is filled from the selected database record. The UI uses English.

Mobile numbers are entered as nine digits after the fixed `+94` prefix. NIC format validation accepts either 12 digits or 9 digits followed by V/X. NIC format is checked but identity is not independently verified.

Mobile, NIC and Department office details are stored in the non-exposed `private.profile_contact_data` schema. Email and the basic application profile are stored separately.

## Important security boundary for this client build

This is an open client-evaluation configuration, not a production security posture. Department self-registration currently assigns the `officer` role without independent employment verification, as requested for the client evaluation. The GitHub Pages address is publicly reachable; sharing the link only with a client is not the same as access control.

**Use only synthetic/test records during this phase. Do not upload real elephant locations, real field telemetry, sensitive incident details or confidential staff data until staff identity verification, email verification, abuse controls and a complete RLS/security review are implemented.** A person who obtains the public application link can create an account.

The current database has role-based policies that keep non-simulated animal telemetry and locations out of the Villager portal. This separation must remain in place when actual GPS feeds are connected.

Supabase Security Advisor has also reported outstanding warnings about several callable SECURITY DEFINER functions. These have not been cleared as part of this client-evaluation update and must be reviewed before production.

## Not connected yet

The current build exercises the user interfaces and Supabase workflows with stored sample records. It does not yet connect to:

- Physical elephant GPS tags or an authenticated hardware-ingestion gateway.
- An automatic live geofence/proximity event engine that evaluates incoming tag telemetry.
- Native mobile push notifications or SMS delivery.
- A verified Wildlife Department identity provider or officer approval workflow.
- An authoritative production village boundary dataset.

A map path is only as current as the GPS records stored in Supabase. A line between two fixes does not prove the animal travelled along that exact line.

## First administrator

Register a trusted account, then promote that account to admin from Supabase SQL Editor:

```sql
update public.profiles
set role = 'admin', is_active = true, updated_at = now()
where email = 'YOUR_EMAIL_ADDRESS';
```

Do this only for a controlled system administrator account. Revoke public self-registration or change the role-assignment flow before making a public production deployment.

## Quality checks

The GitHub Actions workflow runs:

- JavaScript syntax checks.
- Browser authentication tests with a mocked Supabase client.
- Department signup/login and role/navigation checks.
- Community signup and database-backed village selection.
- Community map, animal register and movement-history screen checks.
- Form validation, password-reset request flow and confirmation-required messaging.
- Mobile/tablet horizontal-overflow checks and uncaught browser-error checks.

These automated tests validate frontend flows with mocked Supabase Auth. They do not independently prove live Auth email delivery, production RLS behaviour under real user tokens, OSRM route availability, tile-provider uptime or hardware integration. Those still require live end-to-end testing before any operational rollout.

## Local development

Serve the project from the repository root:

```bash
python -m http.server 8000
```

Open http://localhost:8000. Geolocation and service-worker features require HTTPS in production; localhost is allowed during development.
