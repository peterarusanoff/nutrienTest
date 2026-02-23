# CSV Processing API

A high-performance REST API built with [Elysia](https://elysiajs.com/) and [Bun](https://bun.sh/) that processes large CSV files containing customer records via concurrent API calls with retry logic, rate limiting, and progress tracking.

## Prerequisites

- [Bun](https://bun.sh/) v1.0 or later

```bash
curl -fsSL https://bun.sh/install | bash
```

## Installation

```bash
git clone git@github.com:Koutuk05/TestRepo.git
cd TestRepo
bun install
```

## Getting Started

### 1. Generate the CSV data

Creates a `data/customers.csv` file with 100,000 randomly generated customer records.

```bash
bun run generate-csv
```

### 2. Start the server

Starts the Elysia server on port **3000** with hot reload.

```bash
bun run dev
```

### 3. Process the CSV

With the server running, trigger CSV processing by sending a POST request:

```bash
curl -X POST http://localhost:3000/api/csv
```

This streams through all 100,000 rows, sending up to 50 concurrent requests to the `/api/process-customer` endpoint with automatic retries and rate-limit handling. Progress is logged to the console.

## API Endpoints

| Method | Path                    | Description                                        |
| ------ | ----------------------- | -------------------------------------------------- |
| POST   | `/api/process-customer` | Process a single customer record (id, name, email) |
| POST   | `/api/csv`              | Stream and process the entire CSV file             |
| GET    | `/health`               | Health check                                       |
| GET    | `/swagger`              | Interactive API documentation                      |

## Available Scripts

| Script         | Command                | Description                              |
| -------------- | ---------------------- | ---------------------------------------- |
| `dev`          | `bun run dev`          | Start the server with hot reload         |
| `generate-csv` | `bun run generate-csv` | Generate 100k row CSV in `data/`         |
| `lint`         | `bun run lint`         | Run ESLint with auto-fix                 |
| `lint:check`   | `bun run lint:check`   | Run ESLint without fixing                |
| `format`       | `bun run format`       | Format code with Prettier                |
| `format:check` | `bun run format:check` | Check formatting without writing changes |

## Project Structure

```
├── data/
│   └── customers.csv          # Generated CSV (100k rows)
├── src/
│   ├── index.ts               # Server entry point (Elysia + plugins)
│   ├── api/
│   │   ├── csv.ts             # CSV streaming & concurrent processing
│   │   └── customer.ts        # Single customer processing endpoint
│   ├── middleware/
│   │   └── rateLimit.ts       # IP-based rate limiter (100 req/min)
│   └── scripts/
│       └── generate-csv.ts    # Faker-powered CSV generator
├── package.json
├── tsconfig.json
├── .eslintrc.json
└── .prettierrc
```

## Key Design Details

- **Concurrency** — The CSV processor caps in-flight requests at 50 and uses stream back-pressure to avoid loading the entire file into memory.
- **Rate limiting** — The `/api/process-customer` endpoint enforces 100 requests per minute per IP. The CSV processor respects `429` responses by pausing the stream and waiting for the `Retry-After` header window.
- **Retries** — Failed requests are retried up to 10 times with exponential backoff (server/network errors) or rate-limit-aware delays (429s).
- **Processing simulation** — Each customer request introduces a random 200–500ms delay to simulate real processing time.
