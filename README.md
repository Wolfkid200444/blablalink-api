# blablalink-api

Typed TypeScript/Node.js SDK for the *Goddess of Victory: NIKKE* **BlaBlaLink** API.

- Search players by BlaBlaLink username or `intl_openid` (public — no cookie needed)
- Search Unions (guilds), fetch banner calendars, post previews, and Union Raid seasons
- With a BlaBlaLink cookie: fetch full NIKKE rosters, character builds (skills, Overload gear, cubes, Favorite Items), currency balances (Gems, Vouchers, Gold Mileage), Union Raid logs, and redeem CDKs
- Full TypeScript types validated with Zod + typed `BlaBlaLinkError`

## Installation

```bash
pnpm add blablalink-api
```

## Quick Start

### Public lookups (no cookie needed)

```ts
import { BlaBlaLinkClient } from "blablalink-api";

const client = new BlaBlaLinkClient();

const results = await client.searchUser("Wolfie");
console.log(results.list);

const profile = await client.getProfile(results.list[0].intl_openid);
console.log(profile);
```

### Authenticated lookups (with BlaBlaLink cookie)

```ts
import { BlaBlaLinkClient } from "blablalink-api";

const client = new BlaBlaLinkClient({
  cookie: process.env.BLABLALINK_COOKIE,
  intlOpenId: process.env.BLABLALINK_OPENID,
});

const role = await client.getRole();
const areaId = role.role_info.area_id;

const roster = await client.getRoster(areaId);
const stats = await client.getCharacterStats(areaId, roster.characters[0].name_code);
console.log(stats.character_details[0]);
```

### Functional API

All endpoints are also exported as standalone functions (`search`, `profile`, `role`, `roster`, `stats`, `outpost`, `guild`, `raid`, `redeemResult`, `obfuscateCdnPath`, `blablaOrNull`, `BlaBlaLinkError`).

## License

MIT
