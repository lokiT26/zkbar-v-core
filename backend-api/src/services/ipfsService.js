require('dotenv').config();
const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const { encryptFile, decryptBuffer } = require('./cryptoService');

/**
 * Uploads a file to IPFS via Pinata (plaintext, original behavior)
 * @param {string} filePath - The local path to the file (PDF/JSON)
 * @returns {Promise<string>} - The IPFS CID (Content Identifier)
 */
async function uploadToIPFS(filePath) {
    const url = `https://api.pinata.cloud/pinning/pinFileToIPFS`;
    let data = new FormData();

    // Append the file from the local path
    data.append('file', fs.createReadStream(filePath));

    const config = {
        method: 'post',
        url: url,
        headers: {
            'Authorization': `Bearer ${process.env.PINATA_JWT}`,
            ...data.getHeaders()
        },
        data: data
    };

    try {
        const res = await axios(config);
        console.log("✅ File Uploaded to IPFS!");
        console.log("CID:", res.data.IpfsHash);
        return res.data.IpfsHash;
    } catch (error) {
        console.error("❌ IPFS Upload Failed:", error);
        throw error;
    }
}

/**
 * Encrypts a file with AES-256-GCM then uploads the ciphertext to IPFS
 * @param {string} filePath - Path to the plaintext file
 * @param {string} encryptionKeyHex - Hex-encoded 256-bit AES key
 * @returns {Promise<{ cid: string, iv: string, authTag: string }>}
 */
async function uploadToIPFSEncrypted(filePath, encryptionKeyHex) {
    // 1. Encrypt the file on disk
    console.log(`🔐 Encrypting file before IPFS upload...`);
    const { encryptedPath, iv, authTag } = encryptFile(filePath, encryptionKeyHex);

    try {
        // 2. Upload the encrypted file to IPFS
        const cid = await uploadToIPFS(encryptedPath);

        return { cid, iv, authTag };
    } finally {
        // 3. Clean up the temp encrypted file
        if (fs.existsSync(encryptedPath)) {
            fs.unlinkSync(encryptedPath);
        }
    }
}

/**
 * Retrieve a file from IPFS via Pinata gateway
 * @param {string} cid - The IPFS Content Identifier
 * @returns {Promise<Buffer>} - The raw file buffer
 */
async function retrieveFromIPFS(cid) {
    const gatewayUrl = `https://gateway.pinata.cloud/ipfs/${cid}`;

    try {
        console.log(`📥 Retrieving file from IPFS (CID: ${cid})...`);
        const res = await axios.get(gatewayUrl, { responseType: 'arraybuffer' });
        console.log("✅ File retrieved from IPFS");
        return Buffer.from(res.data);
    } catch (error) {
        console.error("❌ IPFS Retrieval Failed:", error.message);
        throw error;
    }
}

/**
 * Retrieve and decrypt a file from IPFS
 * @param {string} cid - The IPFS CID
 * @param {string} encryptionKeyHex - Hex-encoded 256-bit AES key
 * @param {string} ivHex - Hex-encoded IV used during encryption
 * @param {string} authTagHex - Hex-encoded auth tag from encryption
 * @returns {Promise<Buffer>} - The decrypted plaintext buffer
 */
async function retrieveAndDecryptFromIPFS(cid, encryptionKeyHex, ivHex, authTagHex) {
    const encryptedBuffer = await retrieveFromIPFS(cid);

    console.log(`🔓 Decrypting retrieved file...`);
    const decrypted = decryptBuffer(encryptedBuffer, encryptionKeyHex, ivHex, authTagHex);
    console.log("✅ File decrypted successfully");

    return decrypted;
}

module.exports = { uploadToIPFS, uploadToIPFSEncrypted, retrieveFromIPFS, retrieveAndDecryptFromIPFS };
