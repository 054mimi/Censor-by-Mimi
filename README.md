# Censor by Mimi

Censor by Mimi protects web access through four coordinated components: a React administrator console, a Supabase management and policy backend, a dedicated DNS-over-TLS service, and a standalone, consent-based Android DNS-filtering client that uses Android `VpnService` and the shared server-side policy decisions.

The dashboard preserves the supplied Censor by Mimi reference: navy surfaces, cyan highlights, shield identity, persistent sidebar, protection summary, quick links, activity, category, and health panels. All management pages share this shell and use independent React Router routes.

## Project layout

```text
src/                         React + TypeScript dashboard
  app/                       Router and auth/theme/toast providers
  components/                Shared shell, navigation, UI, page states
  pages/                     Ten independent routed pages
  services/                  Supabase access and classification client
  styles/global.css          React page and component styling
supabase/migrations/         Version-controlled schema, RLS and seed categories
supabase/functions/          Authenticated admin/device APIs and policy logic
supabase/operations/         Operator-run retention schedule SQL
dns-service/                 Independent standard-library DNS-over-TLS service
android/                     Native Kotlin Android DNS-filtering client
styles.css                   Preserved visual foundation and design tokens
```

## Web dashboard: local development

Requirements: Node.js 20.19+ and npm. From the project root:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Open the Vite URL printed in the terminal. With placeholder or missing Supabase values, the app opens in **Preview mode**. Preview mode shows no fabricated service totals and does not apply traffic filtering. To connect the backend, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` to the project URL and publishable/anon key. These are public client values; never put a service-role key in a `VITE_` variable.

The router provides these direct URLs and pages:

| Path | Page |
| --- | --- |
| `/dashboard` | Overview |
| `/protection` | Protection settings and deployment modes |
| `/categories` | Category rules and activation |
| `/websites` | Domain search, classifications and overrides |
| `/devices` | Enrollment, device state and revocation |
| `/dns-management` | Private DNS hostname and resolver health |
| `/policies` | Unknown-domain behavior and confidence rules |
| `/intelligence` | Domain lookup and classification review |
| `/settings` | Account, appearance and system settings |
| `/diagnostics` | Backend, DNS and synchronization diagnostics |

The theme preference is stored in browser local storage. The footer calculates the current year at runtime. Each lazy-loaded page has its own loading fallback. Browser history and direct routes use React Router; configure the host to rewrite unknown paths to `index.html` for refresh support.

## Supabase setup

1. Create a Supabase project and disable public user sign-up. Administrator accounts are provisioned by the project owner.
2. Link the Supabase CLI to the project and apply the migration:

   ```powershell
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push
   ```

3. Create the first Auth user in the Supabase dashboard. Add that user's Auth UUID and email to `public.administrators` using the SQL editor:

   ```sql
   insert into public.administrators (id, email)
   values ('AUTH_USER_UUID', 'admin@example.com');
   ```

4. Set server-side Edge Function secrets. Use independently generated random values for both shared service tokens, and keep all secret values in the Supabase secret store:

   ```powershell
   supabase secrets set SUPABASE_SERVICE_ROLE_KEY=... DNS_SERVICE_TOKEN=... DNS_HEALTH_TOKEN=... ACTIVITY_PURGE_TOKEN=... DNS_HEALTH_URL=https://YOUR_DNS_HOST:8080/health DNS_HOSTNAME=YOUR_DNS_HOST DASHBOARD_ORIGIN=https://YOUR_DASHBOARD_HOST
   ```

   The Supabase service-role key is used only inside Edge Functions. It must never be copied into the dashboard or Android app.

5. Deploy the functions from `supabase/functions/`:

   ```powershell
   supabase functions deploy classify-domain
   supabase functions deploy set-classification
   supabase functions deploy import-classification-feed
   supabase functions deploy review-classification
   supabase functions deploy device-enroll
   supabase functions deploy device-revoke
   supabase functions deploy device-claim
   supabase functions deploy device-checkin
   supabase functions deploy device-policy-sync
   supabase functions deploy device-dns-decision
   supabase functions deploy dns-decision
   supabase functions deploy dns-health
   supabase functions deploy purge-old-activity
   ```

6. Set the matching `VITE_` URL and publishable/anon key for the dashboard. RLS only grants active administrators access to management records. The first migration seeds categories disabled and creates no active policy. An administrator must enable the global protection switch and an enabled policy before policy evaluation. An unset global switch fails closed with DNS `SERVFAIL`; explicitly pausing protection records an allow decision. Temporary allow uses a server-side domain lease: each request renews its expiry while the lease is still active; after the window expires, the unresolved domain is blocked until classification or a policy change.

### Data and privacy

Domain decision events can reveal browsing activity. The backend records domains and policy decisions, but not URL paths, page contents, messages, or passwords. Events are retained for **90 days**. Enable `pg_cron` and run [schedule-activity-retention.sql](<supabase/operations/schedule-activity-retention.sql>) in the Supabase SQL editor to delete expired rows daily at 02:00 UTC; monitor job history after setup. The authenticated `purge-old-activity` Edge Function is available when an external scheduler is preferred. Temporary-allow domains also have a policy-state lease marker (separate from event history); it is cleared when classification is verified or temporary policy settings change, and remains after expiry so an inactive unresolved domain stays blocked.

Classification source results are stored as website intelligence. Domain overrides are administrator records. DNS device decisions include a device reference when the Android client supplies its one-time enrollment credential through the private EDNS option carried inside DNS-over-TLS. The DNS service removes this credential before forwarding the query to its selected upstream. The Intelligence page imports administrator-managed JSON Lines catalogs (one object per line with `domain`, configured `category`, and `confidence` from 0 to 1). Entries default to pending manual review; an administrator can explicitly mark a validated feed trusted during import, making its entries verified policy inputs. Feed imports are capped at 500 records, require an active administrator, and preserve existing verified records. The catalog is stored in the Supabase website table, so DNS decisions use the same central policy logic without forwarding individual user lookups to a commercial classification provider.

No commercial website intelligence API is enabled. The server-side decision path checks administrator overrides and the internal classification catalog, populated by manual classifications or administrator-selected self-hosted feeds. Manual entries and untrusted feed entries remain pending until explicitly verified; trusted feeds are marked verified during the authenticated import. A verified record cannot be silently replaced by a feed. Unknown results remain unknown and follow the selected policy. No result is inferred from a domain name.

## DNS-over-TLS service

The DNS resolver is a standalone Python service, not a Supabase Edge Function. It accepts DNS-over-TLS on TCP port 853, checks each domain and IN-class CNAME target through the shared Edge Function policy engine, returns `REFUSED` for blocked names, and forwards allowed DNS messages using encrypted DNS-over-TLS to the upstream selected by the deploying administrator. Malformed or mismatched upstream responses and unresolved targets fail with `SERVFAIL`. A separate authenticated HTTPS health endpoint listens on port 8080.

1. Set up the DNS hostname and a valid TLS certificate whose subject matches that hostname. Mount its certificate and private key read-only at `dns-service/certs/dns.crt` and `dns-service/certs/dns.key`.
2. Copy `dns-service/.env.example` to `dns-service/.env`. Configure the Supabase function URLs and matching `DNS_SERVICE_TOKEN` and `DNS_HEALTH_TOKEN` secrets. Select an encrypted upstream resolver and set both its address and TLS server name; the service intentionally ships with **no default provider**.
3. Configure the same HTTPS health URL and health token in Supabase secrets.
4. From `dns-service/`, start the service with `docker compose up --build -d`. Expose TCP 853 to Android Private DNS clients and expose the HTTPS health endpoint only as needed by Supabase.

The resolver has a 10-second in-memory decision cache for anonymous Private DNS requests; device-authenticated decisions are evaluated and logged per device. Cache expiry bounds how quickly a policy edit reaches already-seen domains. The service fails closed with DNS `SERVFAIL` when policy or upstream resolution is unavailable. The Android VPN mode routes DNS only; non-DNS device traffic is not sent through the tunnel.

## Android client

The standalone Kotlin app is in `android/`. It is a DNS-only local VPN client using Android's official `VpnService`. The device owner explicitly approves the Android VPN consent dialog. The app shows an ongoing foreground notification and requests notification permission on newer Android versions. It does not inspect web page contents or route general device traffic through the VPN. Users who enable Android's system **Always-on VPN** do so in Android settings.

Open `android/` in Android Studio with JDK 17 and Android SDK 36 installed. The build uses Android Gradle Plugin 8.13.2, Gradle 8.14.3 through the checked-in wrapper, Kotlin 2.2.20, min SDK 26, target SDK 36, and no third-party runtime libraries. Set Android Studio's Gradle JDK to JDK 17. The machine's default Java 27 runtime is not suitable for this AGP/Gradle setup.

From PowerShell, build the debug app and run the JVM packet tests with `.\android\gradlew.bat -p android assembleDebug testDebugUnitTest`.

In the app, the device owner enters the Supabase project URL, pastes an administrator-generated enrollment token, enters the resolver TLS hostname and its numeric IPv4 address, then synchronizes policy. Enrollment tokens are single-use and expire after one hour. The resulting device token is AES-GCM encrypted with an Android Keystore key. DNS requests are carried to the dedicated resolver over certificate-validated TLS; a per-device EDNS option lets the Edge Function record the device reference. If the resolver is unreachable, requests receive `SERVFAIL`; the app does not bypass policy to an unfiltered resolver.

Private DNS mode is separate: the user configures the Android Private DNS provider hostname manually. Ordinary Android apps cannot silently change that system setting. Android VpnService cannot coexist with another active VPN app, and browser/application-specific encrypted DNS can bypass DNS filtering. The VPN client monitors default network changes, reports disconnection, and attempts an immediate device check-in and policy sync after reconnection; each DNS request opens a fresh DoT connection. The client currently handles IPv4 UDP DNS packets and returns a clear unavailable state for unsupported or failed requests.

## Tests and build

```powershell
npm run typecheck
npm test
npm run build
python -m unittest discover -s dns-service -p "test_*.py"
```

The React tests cover domain normalization, JSON Lines feed validation, policy decisions (including the global fail-closed state), direct route matching, unknown-route handling, SPA navigation, active navigation state, and browser-history navigation. Python tests cover DNS packet and CNAME parsing, IDN normalization, device-token option stripping, and allow/block/fail-closed decisions. Android has JVM packet-framing tests under `android/app/src/test/`.

Supabase RLS, Edge Functions, migrations, live DNS-over-TLS, and the Android VPN need project credentials, a configured encrypted upstream, TLS certificates, Supabase CLI, Docker, and Android SDK/Gradle. Run integration checks only after those are configured. Do not report preview values or local unit tests as proof of live filtering.

## Verification status in this checkout

- `npm run typecheck`: passed.
- `npm test`: passed, 12 tests across 4 files.
- `npm run build`: passed; Vite emits the production dashboard bundle.
- `python -m unittest discover -s dns-service -p "test_*.py"`: passed, 15 tests, including CNAME target filtering, upstream transaction/question validation, malformed upstream responses, allow/block/fail-closed decisions, and temporary-allow rechecks.
- Dashboard was opened in Chrome in preview mode at desktop size and at a 390 CSS-pixel viewport. Preview accurately showed that backend data was unavailable; it did not show fabricated service metrics.
- Android `.\android\gradlew.bat -p android assembleDebug testDebugUnitTest`: passed against the final source with a temporary Eclipse Temurin JDK 17 and installed Android SDK 36; both packet-framing JVM tests passed and a debug APK was generated. No emulator or physical-device VPN behavior was tested; the SDK emulator is not installed and ADB could not start in this restricted environment.
- Docker image/service build, Supabase migration/function tests, live DNS-over-TLS tests, and integrated device filtering tests: not run. They require Docker, a configured Supabase project, certificates, selected upstream, and a connected device/emulator.

No component has been deployed from this checkout. Source-level implementations and passing local unit tests do not establish live device-to-dashboard enforcement.

## Important limitations before production

- No live Supabase project, administrator account, classification feed data, DNS upstream choice, TLS certificate, or DNS host is included in this source tree.
- Supabase signup disablement, first-administrator provisioning, and the daily 90-day purge schedule are project-operator setup steps.
- No app-specific distributed rate limiter is configured for Edge Functions; apply gateway/platform rate limits before exposing the service broadly.
- The Android DNS packet handler currently processes IPv4 UDP DNS only. It does not inspect HTTPS pages, application payloads, or bypass app-specific encrypted DNS.

Source code is present for all four product components, but this checkout is not a deployed or end-to-end verified filtering system. Production operation still requires compatible Android build tooling, a configured Supabase project and secrets, an administrator-selected upstream, DNS certificates and hosting, policy setup, retention scheduling, and live client/device testing.
