# mcp-flutterwave

[![CI](https://github.com/bajoski34/mcp-flutterwave/actions/workflows/ci.yml/badge.svg)](https://github.com/bajoski34/mcp-flutterwave/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/mcp-flutterwave.svg)](https://www.npmjs.com/package/mcp-flutterwave)
[![npm downloads](https://img.shields.io/npm/dm/mcp-flutterwave.svg)](https://www.npmjs.com/package/mcp-flutterwave)
[![Docker](https://img.shields.io/badge/ghcr.io-mcp--flutterwave-blue?logo=docker)](https://github.com/bajoski34/mcp-flutterwave/pkgs/container/mcp-flutterwave)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Node.js](https://img.shields.io/node/v/mcp-flutterwave.svg)](https://www.npmjs.com/package/mcp-flutterwave)
[![MCP](https://img.shields.io/badge/MCP-compatible-blue.svg)](https://modelcontextprotocol.io)

An [MCP (Model Context Protocol)](https://modelcontextprotocol.io) server that enables AI assistants to interact with the Flutterwave API: create payment links, charge saved cards, bank accounts and mobile money, manage transfers, collect via virtual accounts, pay bills, and more. Card numbers never pass through the AI model.

> **Note:** The server targets the Flutterwave v4 API by default. Set `FLW_API_VERSION=v3` to register the v3 tool set instead. An existing install that sets only `FLW_SECRET_KEY` (no `FLW_CLIENT_ID`) stays on v3 and prints a warning. A process registers one version at a time.

## What is and is not supported

Decided with Flutterwave Security (review of DX-RFC-001, 2026-11-17; adopted 2026-11-22). Card handling matches Stripe's and Paystack's MCP servers: no raw card data goes through the model.

| Capability | Status | How |
|---|---|---|
| Card payments by hosted checkout | ✅ Default | `createPaymentLinkHostedCheckout` through `write_flutterwave_api` (v3), `create_order` (v4). The customer enters the card on Flutterwave's page, which runs 3D Secure |
| Tokenised charge of a card saved from a 3DS checkout | ✅ Customer present | `createTokenizedCharge` through `move_money_flutterwave_api` (v3), `create_charge` with a saved `payment_method_id` (v4). By default every tokenised charge runs 3D Secure, so expect a redirect the customer must complete |
| Tokenised charge without the customer present (recurring, merchant-initiated) | ⚠️ Only once Flutterwave enables it | Needs Flutterwave's approval and enablement on the merchant account |
| Direct Charge (card number, CVV or PIN through the API) | ❌ Not available | It needs Flutterwave's approval and puts the merchant in PCI DSS scope. Approved merchants build it in their own backend, not through this server |
| Bank account, mobile money, M-Pesa, USSD charges | ✅ | `initiateCharge` with `type` (for example `mobile_money_ghana`, `mpesa`, `ussd`) through `move_money_flutterwave_api` (v3); the result names the customer's redirect whichever field V3 used |
| BVN | ✅ Restricted | `initiate_bvn_verification` asks for confirmation before a BVN is sent; `get_bvn_details` answers match / no-match only, with no identity data |
| Every other v3 operation | ✅ Spec-driven (v3) | `list_flutterwave_operations` and `get_flutterwave_operation` find it; `read_flutterwave_api`, `write_flutterwave_api`, `move_money_flutterwave_api` and `send_identity_flutterwave_api` call it, with the same confirmation, caps and read-only rules. See [Spec-driven tools](#spec-driven-tools-v3) |
| FX trades (`/trade`) | ❌ Not in v3 here | Not measured yet: the test suite's monitor tries a Test Mode trade daily from 2026-12-12, and trades return with the first spec that has them measured. RFQ quotes (`requestQuote`) are offered; from the next runtime spec they are a money operation, capped on `quantity` |
| Live mode | ⛔ Off until Security approves | The conditions are built in and checked at start-up: see [Live mode](#live-mode) and [docs/security.md](docs/security.md) |

The two tokenised-charge rules (3D Secure on every charge by default; customer-not-present needs enablement) are Flutterwave's stated behaviour and are **still to be verified** with a Test Mode tokenised charge of a card saved from a 3DS checkout. Nothing here is assumed from the docs alone.

---

## Contents

- [Features](#features)
- [Installation](#installation)
- [Spec-driven tools (v3)](#spec-driven-tools-v3)
- [Flutterwave v4](#flutterwave-v4)
- [Card payments](#card-payments)
- [MCP Server Setup](#mcp-server-setup)
- [Usage with Claude Desktop](#usage-with-claude-desktop)
- [Contributing](#contributing)
- [Changelog](#changelog)
- [Security](#security)
- [License](#license)

---

## Features

- **Every v3 operation, from the spec** — any operation in the candidate V3 spec through four calling tools by class (read, write, money, identity), with lookup tools and an operations resource. A new operation needs a new spec, not new code
- **Safe by default** — test keys only, read-only mode, confirmation and amount caps on money-moving calls, requests checked against the spec, no card numbers, CVVs or PINs, unclear write outcomes reported as unknown and never retried
- **Payment verification** — `verify_payment`, `verify_payout` and `verify_webhook` say whether it is safe to give value
- **BVN** — match / no-match checks only (Nigeria)
- **Status page** — on an unexpected failure with live keys, any open Flutterwave incident for that currency and rail
- **v4** — the v4 tool set (default API version)

---

## Installation

### npm

```bash
npm install -g mcp-flutterwave
```

### npx (no install needed)

```bash
npx mcp-flutterwave --tools=all --read-only
```

Start read-only, then drop `--read-only` (in test mode) when you want write tools.

### Docker

Pull the image:

```bash
docker pull ghcr.io/bajoski34/mcp-flutterwave:latest
```

The server communicates over stdio, so it must be launched by an MCP client — not run standalone. Configure Claude Desktop to use the Docker image as the MCP server:

```json
{
  "mcpServers": {
    "flutterwave": {
      "command": "docker",
      "args": [
        "run", "--rm", "-i",
        "-e", "FLW_API_VERSION=v3",
        "-e", "FLW_SECRET_KEY=YOUR_TEST_SECRET_KEY",
        "ghcr.io/bajoski34/mcp-flutterwave:latest"
      ]
    }
  }
}
```

The `-i` flag keeps stdin open so Claude Desktop can communicate with the server over stdio. The image starts with `--tools=all --read-only`. For v4 (the default), pass `FLW_CLIENT_ID` and `FLW_CLIENT_SECRET` instead of the v3 secret key. See [Flutterwave v4](#flutterwave-v4).

**Requirements:** Node.js 22 or later (for npm/npx).

### Live mode

Live mode is disabled until Security approves it. The server refuses live credentials at start-up (v3: `FLW_SECRET_KEY` must start with `FLWSECK_TEST`; v4: `FLW_ENVIRONMENT=production` is refused), and no flag or environment variable turns it on.

The conditions Security set are already enforced, so the refusal lists what a live setup still lacks. With live keys:

- each tool is listed in `--tools` (no `--tools=all`);
- keys come from the OS keychain (`FLW_KEY_SOURCE=keychain`; `FLW_KEY_SOURCE=env` is an explicit opt-out);
- the server is read-only unless `--read-only=false` is on the command line;
- each money-moving category is approved separately in `FLW_LIVE_APPROVED_CATEGORIES` (`collections`, `payouts`, `refunds`, `disputes`, `bills`, `fx`, and `identity` for the BVN consent tool);
- every currency used has its own cap, `FLW_MAX_AMOUNT_<CURRENCY>` (`FLW_MAX_AMOUNT` alone is not enough);
- confirmation can't be switched off (`FLW_CONFIRM=false` is refused) and money tools need a client that asks the person (MCP elicitation);
- `FLW_ALLOWED_URL_HOSTS` is set.

The server runs over stdio, one process per person, so the in-memory stores for confirmation tokens and webhook replays hold. A hosted, multi-instance server needs shared stores and is part of the hosted-OAuth RFC.

### Safety settings

| Setting | What it does |
|---|---|
| `FLW_KEY_SOURCE=keychain` | Reads `FLW_SECRET_KEY`, `FLW_CLIENT_ID`, `FLW_CLIENT_SECRET` and `FLW_SECRET_HASH` from the OS keychain (service `mcp-flutterwave`). See [docs/security.md](docs/security.md#key-storage) |
| `FLW_LIVE_APPROVED_CATEGORIES` | Live mode only: the money-moving categories approved for use |
| `FLW_ENV_FILE=/path/to/file` | Loads credentials from that file. A `.env` in the working folder is **not** read, and safety switches in a file are ignored |
| `FLW_REQUIRE_ELICITATION=true` | Blocks money-moving tools in AI clients that can't ask you to confirm directly (always on with live credentials) |
| `FLW_MAX_AMOUNT`, `FLW_MAX_AMOUNT_<CURRENCY>` | Amount caps. With a cap set, calls whose amount or currency can't be read are refused, and so are tools that move money with no amount of their own (`retry_transfer`, `update_transfer`; in v3, a money operation whose body has no `amount`, such as a transfer retry or an FX trade). An FX quote (`requestQuote`) is a money operation capped on its `quantity` in `base_currency`, since it sets the trade's size |
| `FLW_ALLOWED_URL_HOSTS=a.com,b.com` | Only these hosts are allowed in `callback_url` and `redirect_url` |
| `FLW_TIMEOUT_MS` | API timeout (default 60 seconds); a timed-out create returns `unknown` |

`callback_url` and `redirect_url` must be https (`http://localhost` is allowed in test mode). A `pin` field in any tool's input is refused.

### Read-only mode

`--read-only` (or `FLW_READ_ONLY=true`) registers only tools that read data: `get_`, `list_`, `read_`, `resolve_` and `verify_` tools, and a few checks and quotes. Read-only mode is off by default in test mode and on by default with live keys. Naming a write tool in `--tools` while read-only mode is on stops start-up with an error.

### Confirmation and amount cap on money-moving tools

Tools that move money (charges, transfers, refunds, bills, FX, stablecoins, and updates that can void or cancel) never run on the first call. Neither does `initiate_bvn_verification`, which sends a full BVN.

- If the MCP client supports elicitation, the server asks the user to confirm a summary directly.
- Otherwise the first call returns the summary and a `confirmation_token`. The tool runs only when called again with exactly the same arguments plus that token. Tokens are bound to the tool and its arguments, work once, and expire after 5 minutes.
- `FLW_MAX_AMOUNT` (any currency) and `FLW_MAX_AMOUNT_<CURRENCY>` (for example `FLW_MAX_AMOUNT_NGN=50000`) refuse larger amounts before anything is sent.
- `FLW_CONFIRM=false` turns confirmation off for automated sandbox tests.

### No card data through the AI model

The raw card tools were removed from the package: v3 `charge_card`, v4 `create_card_payment_method`, `create_orchestrator_charge` and `create_orchestrator_order`, and the PIN path of `update_charge`. Passing `--enable-raw-card-tools` or setting `FLW_ENABLE_RAW_CARD_TOOLS` stops start-up with an explanation. Card numbers in any output are still redacted, as defence in depth. Use hosted checkout or a tokenised charge (see [What is and is not supported](#what-is-and-is-not-supported)).

---

## Docs guide

The server gives the AI a guide to the Flutterwave docs, so it can help write integration code:

- Resource `flutterwave://docs/guide`: links to [llms.txt](https://developer.flutterwave.com/llms.txt), the full docs in Markdown, the OpenAPI spec, key pages (testing, webhooks, idempotency) and the official SDKs on GitHub.
- Prompt `flutterwave_integration_help`: loads the same guide into the chat.
- Server instructions tell the AI where the guide is.

## Spec-driven tools (v3)

Every operation in `spec/flutterwave-v3.runtime.json` can be called without a hand-written tool. The spec is a candidate Flutterwave V3 OpenAPI spec generated from measured Test Mode and production answers; this repository holds its runtime build only: request structure, and each operation's class. Raw card operations, card fields and the `card` charge type are not in it.

| Tool | Class | Safety |
|---|---|---|
| `list_flutterwave_operations` | read | Lists operations, their class and the tool to call each with. Also the resource `flutterwave://v3/operations` |
| `get_flutterwave_operation` | read | Parameters and request body schema of one operation |
| `read_flutterwave_api` | read | GET operations only. Offered in read-only mode |
| `write_flutterwave_api` | write | Creates, updates, cancels and deletes that move no money. Confirmed on every call |
| `move_money_flutterwave_api` | money | Charges, transfers, refunds, bills, chargebacks. Confirmed on every call; the amount cap reads `body.amount` and `body.currency` (or `debit_currency`), and a call whose amount it can't read is refused while a cap is set |
| `send_identity_flutterwave_api` | identity | BVN consent, account resolution, OTPs. Confirmed on every call |

Each calling tool refuses an operation of another class, so a tool allowlist, read-only mode and the live approvals (`spec_money`, `spec_writes`, `identity`) work by tool name as for every other tool. Requests are checked against the spec before anything is sent: unknown or missing parameters, values outside an enum, missing required body fields and raw card fields anywhere are refused. Where the spec gives a body as a union (`anyOf` or `oneOf`, such as the local and international transfer bodies from candidate `+20261211`), one branch must have all its required fields; otherwise the refusal names each kind with what it lacks. A write that gets no clear answer (timeout, 5xx, a gateway page) is reported as `unknown` and never retried: look the object up by your reference before sending it again.

When a call fails unexpectedly (a 5xx, an unclear outcome or a "maintenance" answer), the result also says whether Flutterwave has announced an open incident for that currency and rail on [status.flutterwave.com](https://status.flutterwave.com) (one public GET, 3-second timeout; `FLW_STATUS_CHECK=false` turns it off). The status page covers production only, so in Test Mode the result says so instead of checking, and no open incident is never taken as proof that nothing is wrong.

To update the spec, replace `spec/flutterwave-v3.runtime.json` with a newer runtime build; no code change is needed for new operations. A new money-moving operation is classed `money` in the build.

Whether a v3 status is final comes from the same build: `x-status-lifecycle` gives each transaction, transfer and refund status a stage (initiated, in progress, final), and `verify_payment`, `verify_payout` and `verify_webhook` read it instead of a list kept here. A value that is not final is `pending`; a value the spec does not list is `unknown`, never final and never success. So a plain `completed` refund (initiated, not paid out) is `pending`, and only a `completed-<method>` refund is `successful`. Each final value also carries its `outcome` in the spec (`paid`, `not-paid`, `reversed`), so the server keeps no status list of its own for transactions, transfers, refunds or settlements; a final value without one is `unknown`. `REVERSED` is in the spec though no V3 reversal has been measured (`measured: false`), and `after` says a `SUCCESSFUL` payout can still become `REVERSED`. Settlements come from the spec too (`pending`, from the docs only, then `completed`), so no v3 status is listed in code. The server refuses to start on a runtime build without `x-status-lifecycle` (before `+20261213`).

Mobile money network names come from the same build (`x-networks`, from 2026-12-14): per country, each operator and its names, each `paid` (a production payment sent with it completed) or `candidate`. Flutterwave accepts any network name, an unknown one included, and starts a payment with it, so `POST /v3/charges` is refused before sending when `network` is missing or not a listed name for the charge's country (narrowed by `country`, then `currency`), and when a candidate name is sent for an operator that has a paid one. M-Pesa sends no network and is not checked. A build without `x-networks` is not checked.

The only hand-written v3 tools are the ones that add checks the spec can't express: `verify_payment`, `verify_payout`, `verify_webhook`, and the BVN tools `initiate_bvn_verification` and `get_bvn_details` (match / no-match only; the spec-driven tools refuse the BVN operations). The per-area v3 tools (checkout, charges, transfers, plans, virtual accounts, bills, FX, stablecoins) were removed on 2026-12-02 after the spec-driven tools passed their Test Mode contract tests. FX trades (`/trade`) are not in the candidate spec yet, so they are not offered.

## Flutterwave v4

v4 is the default. Set `FLW_API_VERSION=v3` to use the v3 tools instead (the spec-driven tools above). Installs that set only `FLW_SECRET_KEY` stay on v3.

The v4 tools cover every callable v4 operation in the [developer docs](https://developer.flutterwave.com/llms.txt) (57 operations, checked 12 Nov 2026).

v4 signs in with OAuth client credentials. No v4 tool takes card details: cards are entered on hosted checkout (`create_order`) and charged later by `payment_method_id`. The inbound `refund.completed` webhook is not a tool.

| Variable | Required | Description |
|---|---|---|
| `FLW_API_VERSION` | No | `v4` (default) or `v3` |
| `FLW_CLIENT_ID` | Yes | OAuth client id from Dashboard → Settings → API Keys |
| `FLW_CLIENT_SECRET` | Yes | OAuth client secret from that same view |
| `FLW_ENVIRONMENT` | No | `sandbox` (default) or `production`. `production` is refused: live mode is disabled |

`sandbox` uses `https://developersandbox-api.flutterwave.com`. `production` uses `https://f4bexperience.flutterwave.com`. `FLW_SECRET_KEY` is the v3 credential and is not used in this mode. No encryption key is needed in either version.

**v4 accepted tool names** (`--tools=all` enables every name in this list):

```
create_customer                 create_charge                   get_charge
create_refund                   get_customer                    get_refund
get_payment_method              list_customers                  search_customers
update_customer                 list_charges                    update_charge
list_refunds                    list_payment_methods            get_fees
get_banks                       get_mobile_networks             get_wallet_balance
list_wallet_balances            get_wallet_statement            resolve_wallet_account
list_settlements                get_settlement                  list_chargebacks
get_chargeback                  create_chargeback               update_chargeback
create_order                    get_order                       create_virtual_account
get_virtual_account             quote_transfer_rate             get_transfer_rate
create_orchestrator_transfer    resend_webhook                  get_bank_branches
resolve_bank_account            list_orders                     update_order
list_virtual_accounts           update_virtual_account          list_transfer_recipients
create_transfer_recipient       get_transfer_recipient          delete_transfer_recipient
list_transfer_senders           create_transfer_sender          get_transfer_sender
delete_transfer_sender          create_transfer                 get_transfer
list_transfers                  update_transfer                 retry_transfer
verify_payment                  verify_payout                   verify_webhook
get_sandbox_scenarios
```

---

## Card payments

This server never takes a card number, CVV or PIN. Two paths:

```
1. New card: hosted checkout
   write_flutterwave_api(createPaymentLinkHostedCheckout) (v3) / create_order (v4)
        ↓ customer pays on Flutterwave's page (3D Secure)
   verify_payment(id, expected amount, currency)   ← before giving value
        ↓ the verified transaction carries data.card.token

2. Saved card: tokenised charge
   move_money_flutterwave_api(createTokenizedCharge) (v3)
        ├─ customer_redirect_url → send the customer to it (3D Secure, by default on every charge)
        └─ completed             → verify_payment before giving value
```

- A card can be tokenised only after it went through a 3DS checkout payment.
- Charging a saved card with no customer present needs Flutterwave to approve and enable it on the account.
- Both rules are Flutterwave's statements, to be verified in Test Mode.
- The redirect URL is in a different field per rail (`meta.authorization.redirect`, `data.meta.authorization.redirect` or `meta.authorization.redirect_url`); the result names it as `customer_redirect_url` whichever was used.

---

## MCP Server Setup

### Via npm

```bash
npm install -g mcp-flutterwave
```

### Via GitHub

```bash
git clone https://github.com/bajoski34/mcp-flutterwave.git
cd mcp-flutterwave
npm install
npm run build
```

Use npm 11.6.2, the version pinned in `package.json` (`packageManager`) and used by CI and the Dockerfile, to install from the lock file (`npx npm@11.6.2 ci`, or `corepack enable` once); npm 10 disagrees with the lock file about optional peer packages.

### Contract tests (sandbox)

CI runs `src/__tests__/contract/generic.contract.test.ts` (the spec-driven tools against Test Mode) on every push and pull request, with the `FLW_SECRET_KEY` repository secret. `npm run test:contract` runs the cases from our API test findings against the real sandboxes: date formats per endpoint, clear errors before bad calls, one record after a retried create, and sandbox transfer scenarios. They are skipped unless these are set (separate names, because the unit-test config sets dummy values for the normal ones):

- `FLW_SANDBOX_CLIENT_ID`, `FLW_SANDBOX_CLIENT_SECRET`: v4 sandbox
- `FLW_SANDBOX_SECRET_KEY`: v3 test key (`FLWSECK_TEST...`); a live key skips the v3 suite
- `FLW_SANDBOX_RECIPIENT_ID` (optional): a sandbox transfer recipient, for the transfer cases

They create sandbox records (a customer, a virtual account, small test transfers). They never run against live.

### Environment variables

v3 (`FLW_API_VERSION=v3`):

| Variable | Required | Description |
|---|---|---|
| `FLW_SECRET_KEY` | Yes | Your Flutterwave secret key |

v4 (default) uses `FLW_CLIENT_ID`, `FLW_CLIENT_SECRET`, and optional `FLW_ENVIRONMENT`. Neither version needs an encryption key. See [Flutterwave v4](#flutterwave-v4).

---

## Usage with Claude Desktop

Add the following to your `claude_desktop_config.json`. See the [MCP quickstart](https://modelcontextprotocol.io/quickstart/user) for details.

Pass `--tools=all` to enable every tool, or a comma-separated list to restrict them. The examples start read-only (`--read-only`); remove it in test mode when you want write tools. With live keys (once approved) list each tool instead of `all`.

### Via npm

```json
{
  "mcpServers": {
    "flutterwave": {
      "command": "mcp-flutterwave",
      "args": ["--tools=all", "--read-only"],
      "env": {
        "FLW_API_VERSION": "v3",
        "FLW_SECRET_KEY": "YOUR_TEST_SECRET_KEY"
      }
    }
  }
}
```

### Via local build

```json
{
  "mcpServers": {
    "flutterwave": {
      "command": "node",
      "args": [
        "/path/to/mcp-flutterwave/build/index.js",
        "--tools=all",
        "--read-only"
      ],
      "env": {
        "FLW_API_VERSION": "v3",
        "FLW_SECRET_KEY": "YOUR_TEST_SECRET_KEY"
      }
    }
  }
}
```

### Selective tools

```json
"args": [
  "--tools=list_flutterwave_operations,get_flutterwave_operation,read_flutterwave_api,verify_payment"
]
```

**v3 accepted tool names** (`FLW_API_VERSION=v3`; use `all` to enable everything in this list):

```
list_flutterwave_operations     get_flutterwave_operation       read_flutterwave_api
write_flutterwave_api           move_money_flutterwave_api      send_identity_flutterwave_api
initiate_bvn_verification       get_bvn_details                 verify_payment
verify_payout                   verify_webhook                  get_sandbox_scenarios
```

In v4 mode (the default), `--tools=all` enables the [v4 accepted tool names](#flutterwave-v4) instead.

### Via npm (v4)

```json
{
  "mcpServers": {
    "flutterwave": {
      "command": "mcp-flutterwave",
      "args": ["--tools=all", "--read-only"],
      "env": {
        "FLW_API_VERSION": "v4",
        "FLW_CLIENT_ID": "YOUR_CLIENT_ID",
        "FLW_CLIENT_SECRET": "YOUR_CLIENT_SECRET",
        "FLW_ENVIRONMENT": "sandbox"
      }
    }
  }
}
```

---

## Contributing

We welcome contributions! Please read our [Contributing Guide](./CONTRIBUTING.md) for details on how to get started, development guidelines, and how to submit pull requests.

---

## Changelog

All notable changes are documented in [GitHub Releases](https://github.com/bajoski34/mcp-flutterwave/releases).

---

## Security

If you discover a security vulnerability, please **do not** open a public issue. Follow [SECURITY.md](SECURITY.md). How the server protects keys, card data and payments is described in [docs/security.md](docs/security.md).

---

## License

MIT © [Abraham Olaobaju](https://github.com/bajoski34)

See [LICENSE](./LICENSE) for the full text.
