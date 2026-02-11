# Technical Interview Question: High-Performance CSV Processing with REST API Integration
# Scenario:
You need to build a system that processes a large CSV file containing 100,000 customer records. The system should:

Create a REST POST API endpoint that accepts customer data and processes it

Read the CSV file and make API calls for each record

Implement parallel processing to optimize performance

Handle errors gracefully and collect all responses

# Part 1: REST API Implementation
Create a Node.js REST POST API with the following requirements:

Endpoint: 
/api/process-customer

Accept JSON payload with customer data

Validate required fields (id, name, email)

Simulate processing time (200-500ms delay)

Return success/error response with processing details

# Part 2: CSV Processing Client
Build a CSV processor that:

Reads a CSV file with 100,000 records

Makes concurrent API calls (limit: 50 concurrent requests)

Implements retry logic for failed requests

Collects and aggregates all responses

Provides progress tracking and performance metrics

# Part 3: Advanced Requirements

Implement rate limiting on the API (100 requests/minute per IP)

Add request/response logging

Handle memory optimization for large datasets

Implement graceful shutdown

Add health check endpoint

Questions to Address:

How would you handle memory management when processing 100,000 records?

What's your strategy for error handling and retries?

How would you implement backpressure to prevent overwhelming the API?

What monitoring and observability would you add?

How would you test this system's performance and reliability?

# Expected Deliverables:

Complete REST API code with middleware

CSV processing script with parallel execution

Error handling and retry mechanisms

Performance benchmarking results

Documentation for deployment and scaling
