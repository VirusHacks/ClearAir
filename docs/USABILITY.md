# ClearAir usability review · 20 December 2026

**Suitable for a guided Delhi trip demo.** A first-time visitor can open the map, compare departure times and look for a night shelter. People searching outside the starting district, relying on Hindi or expecting emergency notifications still need help.

This is a walkthrough and code review. No participants were recruited. Chrome checks covered 390 × 844 and desktop, with an additional 320 × 640 map check. Screen sizes were emulated. These checks cannot establish that everyone can use the app.

## What worked

- Planning a trip between India Gate and Connaught Place produced a result with AQI, visibility and a practical next step. Preview now opens the forecast first. Follow route continues from the selected time.
- Searching for India Gate moved the view there. Nearby cards showed sights, parks and transit with distance, temperature and AQI. “In view” refers to the map position. Directions are relative to the camera.
- Denying location access still allowed manual shelter search. Keep the date of the last bed report and the prompt to call before travelling.
- The landing page passed the automated WCAG A and AA checks run at phone and desktop widths. This only covers the tested states.

## Where people may get stuck

| Priority | What a traveller experiences | Next improvement |
| --- | --- | --- |
| Before public use | Contact sign-in can fail without a useful message. A service failure can look like an invalid email. Email delivery, push and a physical Watch trip remain unverified. | Show the actual failure and a retry action. Verify opt-in, delivery and cancellation end to end before relying on alerts. |
| High | In New Delhi, local search missed Red Fort and “Lodi Garden”. Switching districts to search more widely is hard to discover. Dwarka also failed as a district query. | Offer “Search all Delhi” after an empty result. Support alternate spellings and match neighbourhoods to districts. |
| High | Some parks shown on the map are missing in the trip picker. Map coverage is wider than route coverage. | Let a person start a trip from a place card when supported. Explain the boundary before they enter a destination. |
| High | A person can start in Hindi and encounter English trip screens. Search can drop Devanagari characters. | Keep the selected language throughout and test Hindi place names with native readers. |
| Medium | The category strip can scroll sideways on small screens. Pause affects street activity, which can be confused with stopping navigation. | Keep an obvious way to see all categories and label the pause action by what it controls. |
| Medium | Weather previews and relative distances can be mistaken for current conditions or phone directions. | Keep the preview label visible and test comprehension with first-time visitors. Never use a map arrival as proof a person reached a destination. |

## Before recording

Use a supported central Delhi trip. Show the time change, then open the route. Search for India Gate and select a nearby park. Open the shelter list and point out the last report. Check timestamps before filming. Label any sample data and weather previews. Avoid promising emergency delivery or live bed availability.

## Before release

Ask first-time travellers to complete those tasks unaided, including someone using Hindi and someone using a screen reader. Repeat with no location permission, slow data and an unavailable forecast. Verify that each person can explain which information is measured, forecast or simulated and what happens if an alert fails.
