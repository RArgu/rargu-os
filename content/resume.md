# Rodrigo Arguello

Software Engineer | Python APIs, LLM integration, AWS

[rargu.dev](https://rargu.dev) · [linkedin.com/in/rodrigo-arguello](https://linkedin.com/in/rodrigo-arguello) · [github.com/RArgu](https://github.com/RArgu)

## Work Experience

### Software Engineer, Dropin
Monterrey, Mexico · March 2024 – August 2024

- Translated operations and driver needs into a route optimization microservice on AWS Lambda, Step Functions, and S3 for 200+ daily delivery stops; cut average route time ~25%.
- Wrote system prompts and guardrails and evaluated response quality for tiered e-commerce chatbots on the OpenAI API, with a different GPT model and prompt per tier, embedded on client storefronts.
- Implemented batched optimization with a 12-stop look-ahead to respect Google Maps API limits; instrumented CloudWatch metrics, reducing external API costs by 40%.

### Associate Member of Technical Staff (AMTS), Salesforce
San Francisco, California · February 2022 – April 2023

- Redesigned Flow Builder breadcrumb navigation using TypeScript across Aura / Lightning Web Components, improving UX for 150,000+ daily active users building workflow automations.
- Resolved 50+ production incidents with QA and product teams for enterprise Flow customers.
- Built Splunk logging and metrics dashboards over AWS-hosted Flow services and integrated alerts into the deployment pipeline; reduced mean time to detection by 30%.

### Engineering Analyst, Goldman Sachs
Dallas, Texas · July 2021 – December 2021

- Developed Python REST endpoints for loan application creation, validation, and credit checks on the Marcus lending platform; redesigned the applicant selection parser, cutting data retrieval time by 40%.
- Architected an automated end-to-end testing platform for Marcus loan onboarding, letting the Lending team run integration tests 3× faster without impacting production data.

## Technical Skills

- **Languages / APIs:** Python, TypeScript, JavaScript, SQL, Node.js, REST APIs
- **Cloud / Infra:** AWS (Lambda, Step Functions, API Gateway, S3, SQS, CloudWatch, IAM), Docker, CI/CD
- **AI / LLM:** Anthropic SDK, OpenAI SDK, Model Context Protocol (MCP), prompt design, response evaluation
- **Data:** PySpark, Spark SQL, BigQuery

## Personal Projects

### InstaCAD: AI-Native CAD over MCP
[github.com/ballista-dev/InstaCAD](https://github.com/ballista-dev/InstaCAD) · Python, MCP, build123d / OpenCascade, Starlette, three.js, Playwright, Docker, GitHub Actions

- Built and published (PyPI, Glama MCP registry) an MCP server with 24 tools that lets Claude Code and Codex build, check, and export parametric CAD models, with a live three.js viewer that sends the user's picks back to the agent.
- Isolated all CAD work in spawned worker processes with a pre-warmed spare (~0.05 s warm calls); 640+ automated tests with CI on Windows, Linux, and macOS, built through a spec-driven multi-agent workflow.

### Focused Web Crawler with LLM Page Selection (team project, NYU)
Python, Anthropic SDK (Claude Haiku), LLM-as-judge evaluation

- Added a Claude Haiku page-selection strategy to a team focused crawler and an LLM-as-judge evaluation comparing precision, domain diversity, and overlap across strategies.

### CastleSiege: Turn-Based Strategy Game
[castlesiege.fly.dev](https://castlesiege.fly.dev) · TypeScript, React Native / Expo, Node.js, WebSocket, PostgreSQL, Web Workers, Fly.io / Docker, CI/CD

- Shipped a Node.js + WebSocket server with PostgreSQL Glicko-2 ranked matchmaking and captcha-protected auth on Fly.io; CI/CD runs tests, an image smoke-test, and a health check with auto-rollback.

## Education

### Master of Science, Computer Science
New York University Tandon School of Engineering · New York, New York · Aug 2024 – May 2026

### Bachelor of Science, Computer Science
New York University Tandon School of Engineering · New York, New York · May 2021
