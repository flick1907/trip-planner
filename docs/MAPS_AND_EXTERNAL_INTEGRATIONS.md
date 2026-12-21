# Maps & External Integrations

## Provenance
Every external value is stored with `provider` and `fetched_at`; UI shows "estimate · via <provider>". Routes/durations are never invented: when the provider is unavailable, **omit** them.

## Provider abstraction (`apps/api/src/modules/maps`)
```ts
interface GeocodingProvider { search(q, opts): Promise<PlaceResult[]>; reverse(lat,lng): Promise<PlaceResult|null> }
interface RoutingProvider  { route(from: LatLng, to: LatLng, mode): Promise<RouteResult> }   // distanceM, durationS, geometry
```
Provider selected by env (`GEOCODER=…`, `ROUTER=…`). Only the interface is documented as fixed; concrete provider is an **[OPEN Q2]**.

## Provider options (to be verified against current terms/pricing before choosing)
| Need | Options | Notes |
|---|---|---|
| Tiles/style | MapTiler, Stadia Maps, Protomaps (self-host), OSM public tiles (**not** for production use per OSM tile policy) | Use a vendor with a free tier and attribution; keep style URL in env |
| Geocoding | Geoapify, MapTiler Geocoding, Photon, Nominatim public (strict 1 req/s, no autocomplete, heavy-use prohibited → dev only) | |
| Routing | OpenRouteService, Valhalla/OSRM hosted, Geoapify Routing | Public OSRM demo is not for production |
Recommended starting point [ASSUMPTION, verify]: one vendor offering tiles + geocoding + routing with a free tier (e.g. Geoapify or MapTiler + ORS) to minimise keys. Must confirm licensing allows storing results (caching `Place` rows).

## Behaviours
- **Search**: debounced (300 ms, min 3 chars) calls to `/places/search`; server rate-limits per user and caches identical queries ~24h in memory/Redis (respect provider caching terms).
- **Manual pin**: user clicks the map (or enters coordinates) → reverse geocode (optional) → `provider:"manual"`.
- **Routing**: computed per consecutive item pair within a day, mode defaults `driving`, selectable `walking`. Stored in `RouteCache` (TTL 30 days). Triggered lazily by `/itinerary/legs`; invalidated when either place changes.
- **Rate/quotas**: server-side token bucket per provider; on 429 back off and return `503 PROVIDER_UNAVAILABLE`.

## Failure states & fallbacks
| Failure | Behaviour |
|---|---|
| Tiles fail | Map shows list-only fallback banner; markers list remains usable |
| Geocoder down/slow | Banner "Place search unavailable" + manual pin/coordinates entry |
| Router down | Straight dashed lines between markers, no distance/duration, banner "Travel times unavailable" |
| No route found | Leg shows "No route found" for that mode |
| Quota exhausted | Same as down; alert logged |
| Invalid coords | 400 from validation |

## Frontend map architecture (`apps/web/src/features/map`)
- `MapView` (MapLibre instance wrapper, no business logic), `useMapMarkers(items)`, `RouteLayer`, `PlaceDetailPanel`, `DayFilter`.
- GeoJSON sources: `places` (clustered), `routes`. Colour by day (sage-tinted ramp) or category.
- Selection state lives in URL/state store (`selectedItemId`); list and map both read/write it → synchronisation both ways (click marker → scroll/highlight list row; click row → fly to marker, open panel).
- Mobile: map full-height, bottom sheet for details/list (snap points), day chips scroll horizontally.
- Accessibility: map is supplementary; every marker's information also reachable in the list; keyboard focus on list rows.
- **3D-ready**: map code isolated behind `features/map`; a future `features/explore3d` (e.g., MapLibre terrain/globe or a separate viewer) can consume the same `Place`/`Destination` APIs without touching itinerary or budget code.

## Other integrations (all post-MVP)
Email provider (invitations, reset; e.g., Resend/Postmark — OPEN), object storage S3-compatible (attachments), none are claimed as working until implemented.

## Implemented integrations (2026-12-20)
| Need | Provider | Notes |
|---|---|---|
| Route plan distances | OSRM `/table` (`OSRM_URL`) | Default = public demo for development only; set a self-hosted OSRM or another provider for production. Straight-line fallback is labelled. Cached 30 days. |
| Itinerary legs + route lines | OSRM `/route` (`OSRM_URL`), one call per day | Per-leg distance/time + simplified road geometry, cached 30 days per stop set (in-memory/file cache; RouteCache table deferred). Router down → dashed straight lines, no times. Driving only. **No live traffic**: typical times; a traffic-aware provider (e.g. TomTom/Google, key needed) is a later option. |
| Offbeat spots | Wikipedia geosearch + pageviews | One call per location, cached 7 days. |
| Train/flight fares | — | Not connected (no free official API). Candidates needing keys: RailRadar (trains), SerpApi Google Flights. |
