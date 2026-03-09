# ZKBAR-V Core: Local Run Guide

This guide describes the exact terminal commands required to run the `zkbar-v-core` project on your local machine. The project relies on multiple networks (IPFS, Local EVM Hardhat, Hyperledger Fabric, Node.js Backend, and React Frontend) which are started across 5 separate terminal windows.

## Prerequisites
- **Docker & Docker Compose:** Required to run IPFS and Hyperledger Fabric.
- **Node.js (v18+):** Required for the Node.js Backend, React Frontend, Hardhat, and ZKP circuits.
- **NPM / Yarn:** Package manager.
- **Bash:** Required to execute configuration scripts.
- **Java (JDK 17+):** Required to compile the `chaincode-java` smart contracts.

---

## Startup Sequence

### Terminal 1: Core Networks & Cryptography
This terminal will start the Hyperledger Fabric network, deploy the Java Chaincode, and compile the Zero-Knowledge Proof circuits.

```bash
# 1. Install Fabric binaries (Skip if already installed)
curl -sSLO https://raw.githubusercontent.com/hyperledger/fabric/main/scripts/install-fabric.sh && chmod +x install-fabric.sh
./install-fabric.sh

# 2. Reset and start the Hyperledger Fabric network
./reset-network.sh 

# 3. Deploy the Java Chaincode to the network
cd fabric-samples/test-network
./network.sh deployCC -c academicchannel -ccn zkbar -ccp ../../chaincode-java -ccl java

# 4. Compile the Zero-Knowledge Proof circuits
cd ../../zkp-circuits/
./build.sh 
```

### Terminal 2: Ethereum RPC Node
This terminal will start a local Hardhat EVM node to simulate the Polygon zkEVM for anchoring credential hashes. 
*Leave this terminal running.*

```bash
cd smart-contracts-eth
npx hardhat node
```

### Terminal 3: Smart Contract Deployment
This terminal will deploy the `AnchorRegistry` contract to the local EVM node running in Terminal 2.

```bash
cd smart-contracts-eth
npx hardhat ignition deploy ignition/modules/AnchorRegistry.ts --network localhost
```
*Note: You can close Terminal 3 after the deployment completes successfully.*

### Terminal 4: Backend API 
This terminal will export the Fabric cryptographic identities, register the admin and application users into the backend wallet, and start the Node.js Express server.
*Leave this terminal running.*

```bash
cd backend-api
rm -rf wallet/*
./export-crypto.sh
node src/services/scripts/enrollAdmin.js
node src/services/scripts/registerUser.js
npm start
```

### Terminal 5: Frontend UI
This terminal will start the React Vite frontend development server.
*Leave this terminal running.*

```bash
cd frontend-app
npm run dev
```

---

## Accessing the Application
- **Frontend App:** http://localhost:5173
- **Backend API:** http://localhost:3000
- **Hardhat RPC:** http://localhost:8545

## Troubleshooting
- **Fabric Issues:** If Fabric is throwing "Peer Endorsement" or network state errors, stop Terminal 4, run `./reset-network.sh` in Terminal 1, redeploy the chaincode, and re-run all commands in Terminal 4 to re-sync the keypairs.
- **Invalid Connection Profile:** If the backend throws a `discovery error` on startup, ensure `./export-crypto.sh` was run successfully in the `backend-api` directory.
