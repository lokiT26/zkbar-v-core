#!/bin/bash
set -e

# Setup directories
mkdir -p build

echo "Compiling circuit..."
circom gpa_proof.circom --r1cs --wasm --sym -o build

echo "Generating Powers of Tau..."
if [ ! -f build/ptau_final.ptau ]; then
    npx snarkjs powersoftau new bn128 10 build/pot10_0000.ptau -v
    npx snarkjs powersoftau contribute build/pot10_0000.ptau build/pot10_0001.ptau --name="First contribution" -v -e="randomness 1"
    npx snarkjs powersoftau prepare phase2 build/pot10_0001.ptau build/ptau_final.ptau -v
fi

echo "Generating zkey (Groth16 trusted setup)..."
# In practice this would be a multi-party ceremony
npx snarkjs groth16 setup build/gpa_proof.r1cs build/ptau_final.ptau build/gpa_proof_0000.zkey
npx snarkjs zkey contribute build/gpa_proof_0000.zkey build/gpa_proof_final.zkey --name="ZKBAR" -v -e="random entropy"

echo "Exporting Verification Key..."
npx snarkjs zkey export verificationkey build/gpa_proof_final.zkey build/verification_key.json

echo "Exporting Solidity Verifier..."
npx snarkjs zkey export solidityverifier build/gpa_proof_final.zkey ../smart-contracts-eth/contracts/GpaVerifier.sol

echo "ZKP Setup Complete!"
