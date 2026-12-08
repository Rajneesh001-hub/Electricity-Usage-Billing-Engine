# Electricity Usage Billing Engine

A small electricity-usage dashboard built with React and Tailwind CSS, backed by a C++17 REST API. The backend stores daily kWh values in a lazy segment tree and supports range increment, range assignment, and range-sum queries.

## How the app works

1. Start the C++ API, then start the Vite frontend.
2. On its first connection, the frontend asks `GET /api/state` for the current backend data. If the tree is empty, it loads the sample `[10, 20, 15, 30, 25, 10, 40]`, increments Days 2–5 by 5, and queries Days 2–5. This gives the same starting example as the design: `[10, 25, 20, 35, 30, 10, 40]`, total consumption `170 kWh`, and query total `110`.
3. **Initialize Data** replaces the tree with the comma-separated daily values entered in the input.
4. **Apply Update** sends an inclusive, 1-based day range, operation, and value to the C++ API. Increment adds the value to every day in range. Assignment replaces each value in range with the entered value.
5. **Calculate Sum** asks the API for the sum over an inclusive, 1-based range. The frontend highlights that range in the table.
6. The table displays the current daily values and the summary displays their total. Range changes happen lazily in the backend; the frontend updates its local table values for the changed range.

The C++ API is the source of truth for range totals and updates. Its update and query responses include only the total and number of days, so they do not traverse the full tree to serialize the entire daily array. `GET /api/state` does return every value for page initialization, which takes O(n).

## Run locally

Requirements: Node.js/npm and a C++17 compiler.

In the first terminal, from the project root:

```sh
cd backend
c++ -std=c++17 -O2 -pthread main.cpp -o electricity_api
./electricity_api
```

The API listens on `http://localhost:8080`. Leave this terminal running.

In a second terminal, from the project root:

```sh
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. The dashboard is served by Vite; `http://localhost:8080` is the API and does not serve the web page.

## REST API

Ranges are 1-based and inclusive at the API boundary. Daily values and update values are integers.

| Method | Route | Request body | Response |
|---|---|---|---|
| `GET` | `/api/state` | — | `{ "values": [10, 20], "total": 30, "size": 2 }` |
| `POST` | `/api/initialize` | `{ "values": [10, 20, 15] }` | Current values, total, and size |
| `POST` | `/api/update` | `{ "start": 1, "end": 2, "operation": "increment", "value": 5 }` | Updated overall total and size |
| `POST` | `/api/update` | `{ "start": 1, "end": 2, "operation": "assign", "value": 12 }` | Updated overall total and size |
| `POST` | `/api/query` | `{ "start": 1, "end": 3 }` | Queried total and size |

## Lazy tag semantics

Each segment-tree node stores the sum of its interval. An increment by `x` over a node covering `len` days adds `x × len` to that node's sum and records a pending increment for its children. An assignment to `x` sets the node sum to `x × len`, stores a pending assignment, and clears any older pending increment. When descending into a node, pending work is pushed to its children. An increment after an assignment adjusts the pending assigned value; a later assignment replaces previous pending work.

This ordering ensures overlapping assignments and increments produce the same values as applying each operation day by day, while the segment-tree update itself visits only O(log n) nodes.

## Problem model and algorithm choice

Treat the daily consumption values as an array. A query asks for the sum of an inclusive interval, while a tariff adjustment changes all values in an interval by either adding a constant or assigning a constant. A plain loop would take O(k) for an update affecting k days. The lazy segment tree stores interval sums and defers child updates, so range updates and sum queries take O(log n) regardless of the interval width. This fits the case study's frequent range-adjustment and total-query workload.

## Complexity

Let `n` be the number of days and `k` the number of rows changed by an update.

| Operation | Time | Extra space |
|---|---:|---:|
| Build/initialize tree | O(n) | O(n) tree storage |
| Range increment | O(log n) tree work | O(log n) recursion stack |
| Range assignment | O(log n) tree work | O(log n) recursion stack |
| Range-sum query | O(log n) | O(log n) recursion stack |
| Read all values for the table (`GET /api/state`) | O(n) | O(n) response array |
| Update the visible table in React | O(n) array copy/render in this implementation | O(n) UI state |

The core range operations do not touch every day in the requested range. The UI still keeps and renders the full daily list, so updating the table has O(n) frontend work even though the backend segment-tree operation is O(log n). The backend uses O(n) storage for its tree and lazy tags.

## Example and checks

Starting values:

```text
[10, 20, 15, 30, 25, 10, 40]
```

Apply `increment Days 2–5 by 5`:

```text
[10, 25, 20, 35, 30, 10, 40]
```

Then query `Days 2–5`:

```text
25 + 20 + 35 + 30 = 110
```

Useful manual checks include:

- Single day: initialize `[7]`, query Day 1 (expect `7`), increment Day 1 by 3 (expect `10`), then assign Day 1 to 4 (expect `4`).
- Full range and overlap: initialize `[4, 8, 2, 6]`, increment Days 1–3 by 5, then assign Days 2–4 to 3. The resulting values should be `[9, 3, 3, 3]`, and the full-range sum should be `18`.
- Boundaries: update Day 1 and Day n, and query the full interval from Day 1 to Day n.
- Invalid ranges: try Day 0, an end day beyond n, or a start day greater than the end day; the API should return a validation error.
- Large input: initialize a large list (for example, 100,000 daily values), then apply and query broad ranges. The tree operation should remain logarithmic; displaying all rows remains linear and can be expensive in a browser.

Values use signed 64-bit integers in C++. Arithmetic overflow is not explicitly checked. The HTTP server handles requests sequentially and is intended for this local case study rather than production traffic.
