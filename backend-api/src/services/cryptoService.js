'use strict';

const crypto = require('crypto');
const fs = require('fs');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;      // 128-bit IV for GCM
const AUTH_TAG_LENGTH = 16; // 128-bit auth tag
const KEY_LENGTH = 32;      // 256-bit key

/**
 * Generate a random AES-256 encryption key
 * @returns {string} Hex-encoded 256-bit key
 */
function generateEncryptionKey() {
    return crypto.randomBytes(KEY_LENGTH).toString('hex');
}

/**
 * Derive a deterministic encryption key from a DID + salt
 * @param {string} did - The student's decentralized identifier
 * @param {string} salt - An optional salt (defaults to a fixed app-level salt)
 * @returns {string} Hex-encoded 256-bit key
 */
function deriveKeyFromDid(did, salt = 'zkbar-v-encryption-salt') {
    return crypto.pbkdf2Sync(did, salt, 100000, KEY_LENGTH, 'sha512').toString('hex');
}

/**
 * Encrypt a file buffer using AES-256-GCM
 * @param {Buffer} inputBuffer - The plaintext file content
 * @param {string} keyHex - Hex-encoded 256-bit key
 * @returns {{ encrypted: Buffer, iv: string, authTag: string }}
 */
function encryptBuffer(inputBuffer, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = crypto.randomBytes(IV_LENGTH);

    const cipher = crypto.createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
    const encrypted = Buffer.concat([cipher.update(inputBuffer), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return {
        encrypted,
        iv: iv.toString('hex'),
        authTag: authTag.toString('hex')
    };
}

/**
 * Decrypt a buffer using AES-256-GCM
 * @param {Buffer} encryptedBuffer - The ciphertext
 * @param {string} keyHex - Hex-encoded 256-bit key
 * @param {string} ivHex - Hex-encoded IV
 * @param {string} authTagHex - Hex-encoded auth tag
 * @returns {Buffer} The decrypted plaintext
 */
function decryptBuffer(encryptedBuffer, keyHex, ivHex, authTagHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH });
    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);
    return decrypted;
}

/**
 * Encrypt a file from disk and write to a temp path
 * @param {string} filePath - Path to the plaintext file
 * @param {string} keyHex - Hex-encoded 256-bit key
 * @returns {{ encryptedPath: string, iv: string, authTag: string }}
 */
function encryptFile(filePath, keyHex) {
    const inputBuffer = fs.readFileSync(filePath);
    const { encrypted, iv, authTag } = encryptBuffer(inputBuffer, keyHex);

    const encryptedPath = filePath + '.enc';
    fs.writeFileSync(encryptedPath, encrypted);

    return { encryptedPath, iv, authTag };
}

module.exports = {
    generateEncryptionKey,
    deriveKeyFromDid,
    encryptBuffer,
    decryptBuffer,
    encryptFile
};
