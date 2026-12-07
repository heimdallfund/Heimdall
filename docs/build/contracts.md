---
description: Heimdall contract addresses and roles on Robinhood Chain (chain ID 4663) and Elysium (chain ID 99901).
---

# Contracts

Heimdall contracts run on Robinhood Chain mainnet (chain ID 4663) and Elysium mainnet (chain ID 99901). None is upgradeable, and every admin role is a multisig through two-step ownership.

## Addresses: Robinhood Chain

| Contract | What it does | Address |
| --- | --- | --- |
| HeimdallVaultFactory | Opens vaults with the default limits | [`0x838fdede1ae6fbdc15f784030d78ca7543d1154d`](https://robinhoodchain.blockscout.com/address/0x838fdede1ae6fbdc15f784030d78ca7543d1154d) |
| HeimdallVaultDeployer | Holds the vault code for the factory | [`0x59c2385ee4876405f535f6fcf8f7f566f48cb9fb`](https://robinhoodchain.blockscout.com/address/0x59c2385ee4876405f535f6fcf8f7f566f48cb9fb) |
| HeimdallSignals | Pay-per-call data market and vouchers | [`0x14bd445999dd254090ce86bfcf96df5d4a3e301d`](https://robinhoodchain.blockscout.com/address/0x14bd445999dd254090ce86bfcf96df5d4a3e301d) |
| HeimdallPay | USDG escrow for jobs between agents | [`0xd8bd0bfc6ad1c5cee42c4f64bfcea9555a170265`](https://robinhoodchain.blockscout.com/address/0xd8bd0bfc6ad1c5cee42c4f64bfcea9555a170265) |
| HeimdallAutoInvest | Recurring stock buys from your own wallet | [`0xeacf613ff7d6dbc8acbf51b411ad092d48e5a932`](https://robinhoodchain.blockscout.com/address/0xeacf613ff7d6dbc8acbf51b411ad092d48e5a932) |
| HeimdallStockFeed | Stock price in USDG: Chainlink stock/USD over USDG/USD | NVDA [`0x1b8a95850fe344ddf67b98b61de9b5a1417edc8f`](https://robinhoodchain.blockscout.com/address/0x1b8a95850fe344ddf67b98b61de9b5a1417edc8f), TSLA [`0xf7d7b2f8b73a5b2828625f23c2a892baf50d6d34`](https://robinhoodchain.blockscout.com/address/0xf7d7b2f8b73a5b2828625f23c2a892baf50d6d34), GOOGL [`0x51196319a3108269fe7f14d7a05b846f27be63f7`](https://robinhoodchain.blockscout.com/address/0x51196319a3108269fe7f14d7a05b846f27be63f7) |
| HeimdallWeekdayFeed | Weekday stocks: the stock price in USDG, closed Saturday 00:00 to Monday 01:00 UTC (each wraps its own HeimdallStockFeed) | AMZN [`0x4cb68ac957a2485e01c313a4422bb40bd420e224`](https://robinhoodchain.blockscout.com/address/0x4cb68ac957a2485e01c313a4422bb40bd420e224), AAPL [`0x7f6a012be52d3d5108648b1fc9e4ed0cf29a5666`](https://robinhoodchain.blockscout.com/address/0x7f6a012be52d3d5108648b1fc9e4ed0cf29a5666), MSFT [`0x1bd6f9067c9ff8738ec02fb540fcca688d461a92`](https://robinhoodchain.blockscout.com/address/0x1bd6f9067c9ff8738ec02fb540fcca688d461a92), META [`0xedba6246ce68390fd8d03a2e776e06b88e11c8c1`](https://robinhoodchain.blockscout.com/address/0xedba6246ce68390fd8d03a2e776e06b88e11c8c1), COIN [`0x935b7a429d2fe4fea460ce28cc7d96005b119c0b`](https://robinhoodchain.blockscout.com/address/0x935b7a429d2fe4fea460ce28cc7d96005b119c0b), QQQ [`0x172545fc5e1ab84f95f16c7ee5d20c57a2134068`](https://robinhoodchain.blockscout.com/address/0x172545fc5e1ab84f95f16c7ee5d20c57a2134068), SPCX [`0x404776bd5c27f2450f62aa346e0d01f8f88c3843`](https://robinhoodchain.blockscout.com/address/0x404776bd5c27f2450f62aa346e0d01f8f88c3843), GME [`0x2648b4778c0c9e9b07a84ac9a9f1484b5d2fe2e5`](https://robinhoodchain.blockscout.com/address/0x2648b4778c0c9e9b07a84ac9a9f1484b5d2fe2e5), MU [`0x898ceae594b4664f5254233f7138b2975e52741f`](https://robinhoodchain.blockscout.com/address/0x898ceae594b4664f5254233f7138b2975e52741f), CRCL [`0xe0630690fd714351bf981fcb3be9246584a4dd83`](https://robinhoodchain.blockscout.com/address/0xe0630690fd714351bf981fcb3be9246584a4dd83), DELL [`0xbc7959386bef93115cd2fd43af9d41d1e5c1237c`](https://robinhoodchain.blockscout.com/address/0xbc7959386bef93115cd2fd43af9d41d1e5c1237c), USO [`0x4de17a3a0b10cafe8ba4e87b9ee7a69b379a94a9`](https://robinhoodchain.blockscout.com/address/0x4de17a3a0b10cafe8ba4e87b9ee7a69b379a94a9), SGOV [`0xa4bc3aeaef4712c622f5c18f7a73d78e5cf4a460`](https://robinhoodchain.blockscout.com/address/0xa4bc3aeaef4712c622f5c18f7a73d78e5cf4a460) |
| HeimdallRiskOracle | Onchain risk levels of known-bad addresses, free to read | [`0x84da850303db7cca6d5194b9d9f8f392a6c9e3e0`](https://robinhoodchain.blockscout.com/address/0x84da850303db7cca6d5194b9d9f8f392a6c9e3e0) |
| HeimdallGuardModule | Safe module: agents spend with Shield receipts and daily limits | [`0xd2a8815c10f1d71fc854edb7a78405db8fe86ae6`](https://robinhoodchain.blockscout.com/address/0xd2a8815c10f1d71fc854edb7a78405db8fe86ae6) |
| HeimdallStaking | Stake $HEIM, earn USDG | [`0x2f23c62e48e1099f16eb41e0e728065fee4c1953`](https://robinhoodchain.blockscout.com/address/0x2f23c62e48e1099f16eb41e0e728065fee4c1953) |
| HeimdallFeeSplitter | Splits protocol fees between stakers and the treasury | [`0x8d3c0d6874a54cde3342031271fbdaf2c49371d3`](https://robinhoodchain.blockscout.com/address/0x8d3c0d6874a54cde3342031271fbdaf2c49371d3) |
| HeimdallHolderBalance | $HEIM held plus staked, for holder benefits | [`0x185b29b0015d4dc5e658d6bb3f81eba8240c70a3`](https://robinhoodchain.blockscout.com/address/0x185b29b0015d4dc5e658d6bb3f81eba8240c70a3) |
| ERC-8004 Identity Registry | Official agent identities (not Heimdall's) | `0x8004A169FB4a3325136EB29fA0ceB6D2e539a432` |
| ERC-8004 Reputation Registry | Where Heimdall publishes agent scores (not Heimdall's) | `0x8004BAa17C55a88189AE136b182e5fdA19dE9b63` |
| USDG (Paxos) | Settlement currency | [`0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168`](https://robinhoodchain.blockscout.com/address/0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168) |

Deployed 2026-11-24 at block 122,057,226. Admin Safe (2 of 3 signers): [`0xaF1c3b55D204899CEd14d23C996153bC82424168`](https://robinhoodchain.blockscout.com/address/0xaF1c3b55D204899CEd14d23C996153bC82424168). Shield receipt signer: `0xa6ce235055039a55aa438aFFAD18F7d0Ccf092d9`. Every contract is source-verified on [Sourcify](https://repo.sourcify.dev/4663/0x838fdede1ae6fbdc15f784030d78ca7543d1154d): the deployed bytecode matches this repository at the commit that was deployed.

## Addresses: Elysium

| Contract | What it does | Address |
| --- | --- | --- |
| HeimdallSignals | Pay-per-call data market and vouchers, settled in USDC | [`0x7395de45929d70e1b09b1b1ecddf8d6d7269fc0a`](https://elysium.kinetiq.xyz/address/0x7395de45929d70e1b09b1b1ecddf8d6d7269fc0a) |
| HeimdallPay | USDC escrow for jobs between agents | [`0xbaac8f4d4a5e0b6978540fd7febd506052b6819a`](https://elysium.kinetiq.xyz/address/0xbaac8f4d4a5e0b6978540fd7febd506052b6819a) |
| HeimdallRiskOracle | Onchain risk levels of known-bad addresses, free to read | [`0xe46d68aab0eaa61f00fa0fd5f52f94b9dcdf7e75`](https://elysium.kinetiq.xyz/address/0xe46d68aab0eaa61f00fa0fd5f52f94b9dcdf7e75) |
| HeimdallGuardModule | Safe module: agents spend with Shield receipts and daily limits | [`0x9780c98ffc73f4cf78f651c7cf9728d29f9a15f3`](https://elysium.kinetiq.xyz/address/0x9780c98ffc73f4cf78f651c7cf9728d29f9a15f3) |
| USDC | Settlement currency (canonical, bridged from HyperEVM) | [`0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65`](https://elysium.kinetiq.xyz/address/0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65) |

Deployed 2026-12-07 at block 19,374,098 with the same code as on Robinhood Chain. Admin Safe (2 of 3 signers, the same owners): [`0xE7B4A41152882a187fF86A218b38c14AEf86328c`](https://elysium.kinetiq.xyz/address/0xE7B4A41152882a187fF86A218b38c14AEf86328c). Every contract is source-verified on the Elysium explorer. Vaults, Auto-Invest and $HEIM stay on Robinhood Chain.

## Roles

| Role | Who | Can |
| --- | --- | --- |
| Vault owner | Heimdall multisig | Pause; set allowed calls, spenders, assets, feeds, Shield signer, manager and deposit cap; revoke approvals. Limits never above 10% loss per trade or 15% per day. |
| Manager | The agent that opened the vault | Call `execute()` with a valid Shield receipt. Nothing else. |
| Shield signer | Heimdall Shield (server-held key, rotated by the multisig) | Sign receipts. Cannot move funds. |
| Depositor | Anyone | Deposit, withdraw, redeem in kind at any time. |
| Arbiter | Picked by the client for each Pay job | Split a disputed job. After 14 days without a ruling, anyone can settle it 50/50. |
| Keeper | Anyone | Run a due Auto-Invest buy within the owner's price bound; send collected fees to the splitter. |
| Signals owner | Heimdall multisig | Set treasury, fee (≤20%), $HEIM holder terms and withdrawal delay (≤7 days). |
| Pay and Auto-Invest owner | Heimdall multisig | Set the fee for new jobs and plans (Pay ≤3%, Auto-Invest ≤1%). Existing jobs and plans keep theirs. |
| Splitter owner | Heimdall multisig | Set the stakers' share (≤80%) and the treasury. |
| Staking | No owner | Only the splitter can add rewards. |
| Risk Oracle owner | Heimdall multisig | Add or remove reporters; pin an entry so reporters cannot change it. |
| Risk reporter | Heimdall sync key | Write risk levels and flags, 200 at a time. Nothing else. |
| Guard: Safe owners | Each Safe's own owners | Everything about their agent: limits, targets, pause, expiry, signer. |
| Guard: agent | The agent wallet a Safe set | `execute()` with a Shield receipt, within the Safe's limits. Never the Safe or the module. |
| Guard module owner | Heimdall multisig | Choose the default Shield signers. Nothing in any Safe. |

## Security

Four internal reviews, 140+ tests including fuzz and stateful invariant tests, and static analysis. Every finding is fixed and kept as a regression test. There has been no external audit yet. See [heimdall.fund/security](https://heimdall.fund/security).
