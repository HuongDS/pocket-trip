\---

name: pockettrip-mobile-ui

description: >

&#x20; Product specification (SRS), data schema, and mobile-first UI/UX design rules for building

&#x20; PocketTrip — a fast, minimalist, light-mode Progressive Web App (PWA) for personal travel

&#x20; itineraries, hotel/restaurant/spot wishlists, quick expense tracking, and remaining budget

&#x20; monitoring. Use this skill whenever creating, modifying, or reviewing UI components, layouts,

&#x20; forms, state updates, or PWA/deployment code for PocketTrip.

\---



\# PocketTrip — Project Spec \& Mobile-First UI Skill



\## 1. Product Overview \& Core Requirements (SRS)



PocketTrip is a personal \*\*Mobile-First Progressive Web App (PWA)\*\* designed for fast, smooth, single-handed phone use during travel and effortless deployment (e.g., Vercel).



\### Core Functional Modules

1\. \*\*Trip \& Budget Setup (`FR-01`):\*\*

&#x20;  - Create and switch trips with `title`, `destination`, `startDate`, `endDate`, `baseCurrency` (default `VND`), optional `localCurrency` (e.g., `JPY`, `USD`), fixed `exchangeRate`, and `totalBudget`.

&#x20;  - Automatically calculate and highlight on the overview screen: \*\*Total Spent\*\*, \*\*Remaining Balance\*\*, and \*\*Suggested Daily Allowance\*\* for remaining trip days.

2\. \*\*Daily Itinerary (`FR-02`):\*\*

&#x20;  - View and manage timeline activities grouped by day (`Day 1`, `Day 2`, ...).

&#x20;  - Add, edit, delete, toggle completion (`isDone`), and reorder activities with `startTime`, `title`, linked `placeId` (optional), and `notes` (check-in times, booking codes).

3\. \*\*Hotels, Dining \& Spots Wishlist (`FR-03`):\*\*

&#x20;  - Save places categorized as `hotel` | `food` | `cafe` | `spot` with statuses `planned` | `booked` | `visited`.

&#x20;  - Store `area`, `mapsUrl`, `estimatedCost`, `bookingCode`, and `notes`.

&#x20;  - Provide a \*\*1-tap Google Maps action\*\* that opens `mapsUrl` directly for navigation.

4\. \*\*Quick Expense Tracking \& Balance (`FR-04`):\*\*

&#x20;  - Persistent \*\*Quick Add (`+`)\*\* action to record an expense in under 5 seconds: enter `amount`, pick a visual `category` (`food` | `hotel` | `transport` | `ticket` | `shopping` | `other`), and add an optional `note`.

&#x20;  - Automatically convert foreign currency to `baseCurrency` using the trip's `exchangeRate`, deduct directly from \*\*Remaining Balance\*\*, and update category spending breakdown.

&#x20;  - Support filtering expense history by day or category, plus editing or deleting entries.

5\. \*\*Offline Support \& Backup (`FR-05`):\*\*

&#x20;  - Cache app shell and trip data locally so itinerary, hotel/restaurant details, and expense logging remain functional offline or on weak mobile networks.

&#x20;  - Support exporting full trip data to `JSON` and `CSV`.

