const snarkjs = require("snarkjs");
const path = require("path");

class ZkpService {
    constructor() {
        this.wasmPath = path.join(__dirname, "../zkp/gpa_proof.wasm");
        this.zkeyPath = path.join(__dirname, "../zkp/gpa_proof_final.zkey");
        this.vkeyPath = path.join(__dirname, "../zkp/verification_key.json");
    }

    /**
     * Generate Proof that GPA is >= Threshold
     * gpa: number (e.g., 3.55)
     * threshold: number (e.g., 3.00)
     */
    async generateGpaProof(gpa, threshold) {
        // Multiply by 100 to handle 2 decimal places as integers
        const gpaInt = Math.round(parseFloat(gpa) * 100);
        const thresholdInt = Math.round(parseFloat(threshold) * 100);

        try {
            const { proof, publicSignals } = await snarkjs.groth16.fullProve(
                { gpa: gpaInt, threshold: thresholdInt },
                this.wasmPath,
                this.zkeyPath
            );

            // Snarkjs provides a helper to export the call data for Solidity contracts
            // This transforms the proof object into an array of strings (A, B, C) that the Solidity Verifier accepts
            const callDataStr = await snarkjs.groth16.exportSolidityCallData(proof, publicSignals);

            return {
                proof,
                publicSignals,
                callDataStr,
                success: true
            };
        } catch (error) {
            console.error("ZKP Generation Error:", error);
            throw new Error("Failed to generate Zero-Knowledge Proof");
        }
    }

    /**
     * Verify Proof
     */
    async verifyGpaProof(proof, publicSignals) {
        try {
            const vKey = require(this.vkeyPath);
            const isValid = await snarkjs.groth16.verify(vKey, publicSignals, proof);
            return isValid;
        } catch (error) {
            console.error("ZKP Verification Error:", error);
            return false;
        }
    }
}

module.exports = new ZkpService();
