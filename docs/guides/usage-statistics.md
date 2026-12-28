# Usage Statistics

Cloudflare Web Analytics provides an aggregated overview of visits, views, and distribution by country. The service also provides general device, browser, origin, and performance data. Visits do not represent unique people.

## Browser preference

The last item in the settings, on desktop and mobile, is **Allow usage statistics**. The option starts on and is saved as `analyticsEnabled` in `mm3e-app-preferences`. Older preferences without the field use the default on; an explicit opt-out is preserved. This preference is excluded from exports and requires no schema changes or character migration.

The change takes effect on the next page load. The app informs you when there is a pending change and does not automatically reload, preserving open edits. Disabling does not delete statistics already received by the provider. Control is an opt-out, not a request for prior consent.

## Integration

- The script is loaded once at first, after resetting preferences. A reading failure prevents it from loading.
- Collection works only on the production build served on `https://guimayer.github.io/mm3e-builder/`; local development and priors are excluded.
- The public token is in `.env.production`, in the `VITE_CLOUDFLARE_ANALYTICS_TOKEN` variable. The build environment can override it. It is not a dashboard access credential. Other domain requires updating address restriction and Cloudflare registration.
- The script is not statically inserted into the HTML. With the preference turned off at the start, no analytics requests are initiated by the application.
- We do not send custom events, content, or character sheet identifiers. Cookies and local storage are not used by the service to track visitors. The app's local storage only stores the preference.
- Network failures and blockers do not prevent the use of the app. Blockers can reduce the count. The external script runs in the context of the page. The limited collection claim refers to the provider's standard integration.

The collector module is an optional dynamic import, with failure handling, executed after requesting interface rendering. The settings do not depend on this module. If EasyPrivacy blocks the request through its `/WebAnalytics.` rule, the sheet still loads during local development. No exception or disabling of the blocker is required; Requests to Cloudflare remain subject to browser filters.

Statistics are consulted on Cloudflare's private dashboard. Integration does not offer a universal legal guarantee of exemption from consent; the assessment depends on the setting and applicable legislation.

References: [installation](https://developers.cloudflare.com/web-analytics/get-started/), [metrics](https://developers.cloudflare.com/web-analytics/data-metrics/dimensions/) and [privacy](https://www.cloudflare.com/trust-hub/gdpr/).
