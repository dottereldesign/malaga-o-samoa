# Source dates and provider states

Accommodation prices carry their editorial review date in `ratesReviewed` beside the rates and `rateSource`. Updating a translation, building the app or checking an HTTP link does not advance that date. For a changed price, record the source used, the review date, currency and whether the quote applies per room or person. Missing reviews remain unknown. The freshness report uses the oldest review across currently priced stays.

## When connecting a provider

A provider observation needs a source, the kind of observation, its issue and expiry times, and the time the app fetched it. Derive freshness from the issue and expiry times through `observationState`. A future issue time or missing validity information is unavailable. Cached observations retain their original expiry. Connectivity is independent, so a recent cached result can be current while the device is offline. Present the provider timestamp in the relevant local time zone. Keep current, stale and unavailable responses as separate test fixtures for each provider.

| Feature | Evidence the UI should identify | Expiry and offline behaviour |
| --- | --- | --- |
| Ferry | Published timetable, or operator-confirmed service update | Show the timetable's service date. An expired service update cannot confirm today's sailing. |
| Flights | Scheduled, estimated or actual time, with airport and provider timestamp | After the provider's validity window, show the last update time. An offline schedule cannot confirm a flight is on time. |
| Island weather | Forecast issue time, forecast location and period | Hide expired periods. Label cached forecasts with their time. |
| Local tides | Prediction station, local date, time zone and table coverage | Bundled predictions remain usable within their coverage. Do not extrapolate beyond the table. |
| Events | Organiser source, local start/end, review date and cancellation status | Hide finished events. On lost connectivity, label the last update without promising the event is still running. |
| Travel journal | Local save, upload pending, uploaded or retry needed | A durable local entry stays available while offline. Future uploads need a stable entry ID so a retry cannot create a duplicate. |

The six membership features remain prototypes. The currency converter is the working example of a timed observation. The UI and editorial checker share its 48-hour freshness rule. Live integrations should take their expiry policy from each provider.
