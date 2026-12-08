# Electricity Usage Billing Engine

React + Tailwind CSS dashboard backed by a C++17 HTTP API. The API keeps the daily values in a lazy segment tree and supports range increment, range assignment, and range sum queries.

## Run locally

Requirements: Node.js/npm and a C++17 compiler (or CMake).

Start the C++ API in one terminal:

```sh
cd backend
c++ -std=c++17 -O2 -pthread main.cpp -o electricity_api
./electricity_api
```

It listens on `http://localhost:8080`.

Start the frontend in another terminal:

```sh
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite. Keep the API running while using the dashboard.

## API

- `POST /api/initialize` — `{ "values": [10, 20, 15] }`
- `POST /api/update` — `{ "start": 1, "end": 2, "operation": "increment", "value": 5 }`
- `POST /api/update` — `{ "start": 1, "end": 2, "operation": "assign", "value": 12 }`
- `POST /api/query` — `{ "start": 1, "end": 3 }`
- `GET /api/state`

Ranges use 1-based inclusive day numbers at the API boundary. Segment-tree updates and sum queries take O(log n); initialization takes O(n), and storage takes O(n). Assignment tags replace pending work; increments are accumulated, including into an existing pending assignment.
