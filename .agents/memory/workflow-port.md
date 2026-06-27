---
name: Workflow PORT Pattern
description: Workflows must prefix PORT env var in the command; artifact.toml env is not auto-injected at dev time
---

## Rule
When configuring a workflow for a service that reads `process.env.PORT`, prefix the port in the command:

```javascript
await configureWorkflow({
    name: "API Server",
    command: "PORT=8080 pnpm --filter @workspace/api-server run dev",
    waitForPort: 8080,
    outputType: "console",
});
```

For the frontend:
```javascript
command: "PORT=23341 BASE_PATH=/ pnpm --filter @workspace/chama-app run dev"
```

**Why:** The artifact.toml `[services.env]` block is for production deployments only; dev workflows don't inherit these automatically.
**How to apply:** Any new service artifact that reads PORT at startup must have PORT= in its workflow command.
