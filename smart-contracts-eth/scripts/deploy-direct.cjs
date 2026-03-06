const { ethers } = require("ethers");
const fs = require("fs");
const path = require("path");

async function main() {
    process.stdout.write("Starting...\n");
    console.log("Console Starting...");
    try {
        const artifactPath = path.resolve(__dirname, "../artifacts/contracts/AnchorRegistry.sol/AnchorRegistry.json");
        process.stdout.write("Path: " + artifactPath + "\n");
        const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));

        const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545");
        const privateKey = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
        const wallet = new ethers.Wallet(privateKey, provider);
        process.stdout.write("Wallet: " + wallet.address + "\n");

        const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
        process.stdout.write("Deploying...\n");
        const contract = await factory.deploy();

        await contract.waitForDeployment();
        process.stdout.write("Done. Address: " + await contract.getAddress() + "\n");
    } catch (error) {
        process.stderr.write("Error: " + error.message + "\n");
    }
}
main().catch(console.error);
