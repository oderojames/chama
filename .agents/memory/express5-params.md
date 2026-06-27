---
name: Express 5 Route Params Type
description: Express 5 types req.params values as string|string[] — must cast before parseInt
---

## Rule
In Express 5 (this project uses `express@5.x`), `req.params.xxx` is typed as `string | string[]`. Always cast before numeric conversion:

```typescript
const chamaId = parseInt(String(req.params.chamaId));
```

Never use `parseInt(req.params.chamaId)` directly — TypeScript will error with TS2345.

**Why:** Express 5 changed param typing; the TS compiler strictly catches this.
**How to apply:** Every route handler that reads from req.params and passes to parseInt must wrap with String().
