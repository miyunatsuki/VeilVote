# VeilVote

VeilVote is a privacy-preserving onchain voting application built on Zama FHEVM. It lets anyone create polls with 2 to 4 options and a defined time window. Votes are submitted as encrypted choices, tallies are updated homomorphically, and results become publicly decryptable only after the poll ends.

## Project Goals

- Provide a simple, permissionless voting system with encrypted ballots.
- Keep vote choices private while still enabling onchain tallying.
- Reveal results only after the poll has ended, without trusting a centralized tallying server.
- Offer a clean developer workflow that is easy to deploy and integrate into a frontend.

## Problems Solved

- On public chains, plaintext votes can expose voter intent, enable coercion, and invite vote buying.
- Offchain voting tools often require trusted operators and provide limited auditability.
- VeilVote keeps ballots secret while preserving onchain verifiability and predictable rules.

## Advantages

- Privacy by default: ballots are never stored in plaintext onchain.
- Encrypted tallying: results are computed without revealing individual choices.
- Permissionless lifecycle: anyone can create a poll and anyone can end it once the deadline passes.
- Transparent rules: time windows and option limits are enforced onchain.
- Simple integration: a single contract and a straightforward frontend flow.

## Core Features

- Create polls with a name, 2 to 4 options, a start time, and an end time.
- Encrypted voting via Zama FHEVM input proofs.
- Encrypted tallies updated on each vote.
- Poll ending that makes tallies publicly decryptable.
- Read-only access to poll metadata, options, encrypted votes, and encrypted tallies.

## Tech Stack

- Smart contracts: Solidity, Zama FHEVM, Hardhat, hardhat-deploy, TypeChain.
- Frontend: React, Vite, RainbowKit, wagmi, viem (reads), ethers (writes).
- Zama relayer SDK for encryption and decryption workflows.
- Tooling: TypeScript, ESLint, Prettier, npm.

## How It Works

1. A poll creator calls `createPoll` with a name, option labels, and time bounds.
2. A voter encrypts their choice offchain using FHEVM tooling and submits it to `vote`.
3. The contract validates eligibility and homomorphically increments encrypted tallies.
4. After the end time, any account can call `endPoll`.
5. Encrypted tallies become publicly decryptable; clients can decrypt and display final counts.

## Contract Architecture

- `VeilVote.sol` stores poll metadata, options, encrypted votes, and encrypted tallies.
- Poll metadata includes creator, name, time bounds, option count, and ended flag.
- Constraints are enforced onchain:
  - Options must be between 2 and 4.
  - Start time must be before end time and end time must be in the future.
  - Voting is allowed only within the time window.
  - One vote per address per poll.
- Tallies remain encrypted until the poll is ended.

## Frontend Architecture

- Wallet connection via RainbowKit and wagmi.
- Reads use viem; writes use ethers for FHEVM compatibility.
- ABI and address are synced from `deployments/sepolia/VeilVote.json` into `frontend/src/config/contracts.ts`.
- The frontend does not require environment variables; configuration is handled in TypeScript.

## Repository Layout

- `contracts/` smart contracts
- `deploy/` deployment scripts
- `tasks/` Hardhat tasks for CLI workflows
- `test/` test suites
- `frontend/` React application
- `scripts/` utility scripts (ABI sync)

## Setup and Development

### Requirements

- Node.js 20+
- npm 7+

### Install dependencies

```bash
npm install
```

### Compile and test

```bash
npm run compile
npm run test
```

### Deploy to Sepolia

1. Create a `.env` file with:
   - `INFURA_API_KEY`
   - `PRIVATE_KEY`
   - Optional: `ETHERSCAN_API_KEY`
2. Deploy the contract:

```bash
npm run deploy:sepolia
```

3. Sync the ABI and address into the frontend:

```bash
node scripts/sync-frontend-contracts.js
```

4. Optional verification:

```bash
npm run verify:sepolia -- <CONTRACT_ADDRESS>
```

### Useful Hardhat tasks

```bash
npx hardhat task:veilvote:address
npx hardhat task:veilvote:create-poll --name "My Poll" --options "A,B,C"
npx hardhat task:veilvote:vote --poll 1 --choice 0
npx hardhat task:veilvote:user-decrypt-tallies --poll 1
```

### Run the frontend

```bash
cd frontend
npm install
npm run dev
```

Connect your wallet to Sepolia and interact with the deployed contract.

## Testing Notes

- Contract tests are located under `test/` and use the Hardhat test runner.
- Sepolia tests can be run with `npm run test:sepolia` after deployment.

## Limitations

- Polls support a maximum of 4 options.
- One vote per address per poll.
- Results are not publicly decryptable until a poll is ended.
- Encrypted tallies require FHEVM tooling to decrypt on the client side.

## Future Plans

- Richer indexing and discovery for polls (search, filtering, and pagination).
- Better UX for showing encrypted and decrypted states with clear progress feedback.
- Optional vote updates before the poll ends.
- Additional poll types, such as multi-select or weighted voting.
- Expanded analytics that preserve privacy while highlighting participation trends.

## License

BSD-3-Clause-Clear. See `LICENSE` for details.
