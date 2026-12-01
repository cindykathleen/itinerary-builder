# Itinerary Builder

A trip planning app that lets users create itineraries, organize activities by stop and category, plan them on a timeline or in named sections, mark accommodation stays, and visualize Google Places on an interactive map.

Built with Next.js, React, PostgreSQL, GraphQL Yoga, Better Auth, and Google Places. Tests use Vitest and Playwright.

## Features

### Accounts

Sign up and sign in with email and password. The sign-up page stays locked until the visitor enters the access code from `SIGNUP_ACCESS_SECRET`. Creating the account checks that same code, so a request that skips the page is rejected. Itinerary pages require a session. An empty `SIGNUP_ACCESS_SECRET` rejects every sign-up.

### Itinerary library

Create an itinerary with a name and a date range. The library is a grid of cards that show the itinerary name and a cover image when one is stored. A sidebar filters the list into active itineraries, archived itineraries, and trash.

### Lifecycle

From a card menu you can rename, archive, or delete an itinerary. Archived and trashed itineraries can be restored. Trash can also be deleted permanently. Trashed itineraries are removed automatically after 14 days.

### Schedule

The first time you open an itinerary, you name the stops and choose at least one planning style. Timeline uses a day window and a 30- or 60-minute grid. Sections uses named parts of the day, such as Morning and Afternoon. An itinerary can include both, and you can switch between them. New itineraries start with two trip-wide logistics categories: Transportation and Accommodations. You can later edit the name, dates, planning styles, day window, interval, and section names.

### Stops and categories

Stops can be added, renamed, and deleted. Each stop has its own colored categories. Logistics categories stay trip-wide.

### Activities

An activity has a name, an optional note, a category, a stop, and an optional Google Place chosen from autocomplete. Unscheduled activities stay in the sidebar. On a timeline, a block can be moved, resized within a day or across days, and returned to the sidebar. Overlapping blocks share a column. On a sections board, an activity is placed in a named section without a time, can stretch across later sections, and stays listed in the sidebar. Each day has an editable heading.

### Stays

An Accommodations activity can be dragged onto a day to mark a night. A stay can cover several days, and separate stays on the same activity merge when they overlap. Stays can be resized or removed.

### Vacation mode

When the schedule is set, vacation mode focuses the board on one day. It opens on today when today falls inside the trip, and you can step to the previous or next day. Editing, the sidebar, and the map are hidden. Opening an activity shows its details.

### Map

Each itinerary toggles between Activities and Map. The map follows the planning style that is open. It shows place pins colored from their activities, and an info window lists the activities at that place. Hovering an activity or place highlights it across the sidebar, the board, and the map.

## Setup

Create a PostgreSQL database, then apply the auth schema and migrations in order:

```bash
psql "$DATABASE_URL" -f db/auth.sql
for file in db/migrations/*.sql; do
  psql "$DATABASE_URL" -f "$file"
done
```

Copy the variables below into `.env.local`:

```bash
DATABASE_URL=postgres://user:password@localhost:5432/itinerary_builder_app
BETTER_AUTH_SECRET=generate-a-long-random-secret
BETTER_AUTH_URL=http://localhost:3000
SIGNUP_ACCESS_SECRET=ckp-ib-access
GOOGLE_PLACES_API_KEY=your-google-places-key
R2_ACCOUNT_ID=your-cloudflare-account-id
R2_ACCESS_KEY_ID=your-r2-access-key-id
R2_ACCESS_KEY_SECRET=your-r2-secret-access-key
R2_BUCKET_NAME=itinerary-builder-images
NEXT_PUBLIC_R2_PUBLIC_URL=https://your-bucket.r2.dev
```

`GOOGLE_PLACES_FIXTURES=1` stubs Google Places. `R2_FIXTURES=1` stores cover URLs without calling Cloudflare. End-to-end tests set both; leave them unset for a real Places key and a real R2 bucket. Those tests copy `SIGNUP_ACCESS_SECRET` from `.env.local` and type it on the sign-up page before creating an account.

Cover images upload to the Cloudflare R2 bucket named by `R2_BUCKET_NAME`. Create an R2 API token that can read and write objects in that bucket, then set `R2_ACCESS_KEY_ID` and `R2_ACCESS_KEY_SECRET`. `NEXT_PUBLIC_R2_PUBLIC_URL` is the bucket's public development URL, without a trailing slash.

Install dependencies and start the app:

```bash
npm install
npm run dev
```

`npm run db:seed` loads sample itineraries into the database named by `DATABASE_URL`. End-to-end tests apply `db/auth.sql` and `db/migrations` to a separate test database on their own.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm run start` | Run the production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit tests |
| `npm run test:e2e` | Run Playwright tests |
| `npm run db:seed` | Load sample itineraries |

`npm test` checks the access-code comparison. `npm run test:e2e` covers a rejected code, a sign-up request that omits the code, and a successful sign-up.
