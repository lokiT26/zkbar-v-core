require('dotenv').config();
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { uploadToIPFS, uploadToIPFSEncrypted, retrieveAndDecryptFromIPFS } = require('./services/ipfsService');
const { deriveKeyFromDid } = require('./services/cryptoService');
const { submitCredential, queryCredential, revokeCredential } = require('./services/fabricService');
const { anchorRecord, verifyAnchor, revokeAnchorOnChain } = require('./services/evmService');
const zkpService = require('./services/zkpService');
const { ROLES, generateToken, authenticate, authorize } = require('./middleware/auth');
const {
    registerDid: dbRegisterDid,
    getDidByStudentId,
    getStudentIdByDid,
    addCredential,
    getCredentialsByStudentId
} = require('./db/database');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors()); // Allow frontend to access this API
app.use(express.json());

// Log incoming requests
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
    next();
});

// Configure Multer (Temporary storage for uploaded files)
const upload = multer({ dest: 'uploads/' });

// --- ROUTES ---

// 0. Register Student DID Route
app.post('/api/register-did', (req, res) => {
    const { studentId, did } = req.body;
    if (!studentId || !did) {
        return res.status(400).json({ error: 'Missing studentId or did' });
    }

    try {
        dbRegisterDid(studentId, did);

        console.log(`📝 Registered DID ${did} for Student ${studentId}`);
        res.json({ success: true, message: 'DID registered successfully' });
    } catch (error) {
        console.error("DID Registration Error:", error);
        res.status(500).json({ error: 'Failed to register DID' });
    }
});

// 0.5 Fetch registered DID (For Issuer Portal)
app.get('/api/did/:studentId', (req, res) => {
    const studentId = req.params.studentId;
    try {
        const did = getDidByStudentId(studentId);
        if (did) {
            res.json({ success: true, did });
        } else {
            res.status(404).json({ error: 'DID not found for this student ID' });
        }
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch DID' });
    }
});

// 1. Health Check (To see if server is running)
app.get('/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date() });
});

// 1.5 Auth Login Route — Issues JWT tokens
app.post('/api/auth/login', (req, res) => {
    const { userId, role, did } = req.body;

    if (!userId || !role) {
        return res.status(400).json({ error: 'Missing userId or role' });
    }

    if (!Object.values(ROLES).includes(role)) {
        return res.status(400).json({ error: `Invalid role. Must be one of: ${Object.values(ROLES).join(', ')}` });
    }

    const token = generateToken({ userId, role, did });
    res.json({ success: true, token, role, expiresIn: process.env.JWT_EXPIRY || '24h' });
});

// 2. Upload and Issue Route (Protected: ISSUER only)
app.post('/api/issue', authenticate, authorize(ROLES.ISSUER), upload.single('file'), async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No PDF file uploaded' });
    }

    const { studentId, did, degreeName, gpa, graduationYear, originalHash, status } = req.body;

    // Validate required fields
    if (!studentId || !did || !degreeName || !gpa || !graduationYear || !originalHash || !status) {
        // Clean up file if validation fails
        fs.unlinkSync(req.file.path);
        return res.status(400).json({ error: 'Missing required metadata fields in request body' });
    }

    const tempPath = req.file.path;

    try {
        console.log(`📂 Processing file: ${req.file.originalname}`);

        // 1. Derive encryption key from DID and encrypt before IPFS upload
        const encryptionKey = deriveKeyFromDid(did);
        console.log(`🔐 Encrypting and uploading to IPFS...`);
        const { cid, iv, authTag } = await uploadToIPFSEncrypted(tempPath, encryptionKey);
        console.log(`✅ Encrypted and uploaded to IPFS with CID: ${cid}`);

        // 2. Clean up (Delete the temp file from server)
        fs.unlinkSync(tempPath);

        // 3. Submit transaction to Fabric using a unique recordId for semester support
        console.log(`📝 Writing record to Fabric Ledger for student: ${studentId}...`);

        // Generate a unique ID so we can store multiple marksheets per student
        const recordId = `${studentId}_${Date.now()}`;

        const record = await submitCredential(
            recordId, // primary key in Fabric
            did,
            degreeName, // Acts as Credential Title e.g., "Semester 1 Marksheet"
            gpa,
            graduationYear,
            cid,
            originalHash,
            status
        );

        // Save the unique recordId + encryption metadata to the database
        addCredential(studentId, recordId, iv, authTag);

        // 4. Anchor on EVM
        console.log(`⛓️ Anchoring record to EVM...`);
        const evmAnchor = await anchorRecord(did, originalHash);

        // 5. Respond to the Frontend
        res.json({
            success: true,
            message: 'Credential successfully issued to Fabric and anchored on EVM',
            record: record,
            evmAnchor
        });

    } catch (error) {
        // Clean up even if it fails
        if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);

        console.error("Issue Error:", error);
        res.status(500).json({ error: 'Failed to issue credential', details: error.message });
    }
});

// 3. Query Transcript Logic Route
app.get('/api/transcript/:id', async (req, res) => {
    const studentId = req.params.id;
    try {
        console.log(`🔍 Querying Fabric Ledger for student: ${studentId}...`);
        const recordData = await queryCredential(studentId);

        // Verify anchor on EVM
        console.log(`⛓️ Verifying EVM Anchor for hash: ${recordData.originalHash}...`);
        const evmVerification = await verifyAnchor(recordData.originalHash);

        res.json({
            success: true,
            record: recordData,
            evmVerification
        });
    } catch (error) {
        console.error("Query Error:", error);
        res.status(404).json({ error: 'Transcript not found or query failed', details: error.message });
    }
});

// 4. Wallet Sync Route (Protected: STUDENT only)
app.get('/api/wallet/sync/:did', authenticate, authorize(ROLES.STUDENT), async (req, res) => {
    const did = req.params.did;

    // First find the student ID for this DID
    try {
        const studentId = getStudentIdByDid(did);

        if (!studentId) {
            return res.status(404).json({ error: 'No student registered with this DID' });
        }

        // Fetch all credentials for this student
        console.log(`🔄 Syncing wallet for DID: ${did} (Student: ${studentId})`);
        const credEntries = getCredentialsByStudentId(studentId);

        const allCredentials = [];
        for (const entry of credEntries) {
            const rId = entry.record_id;
            try {
                const recordData = await queryCredential(rId);
                const evmVerification = await verifyAnchor(recordData.originalHash);
                allCredentials.push({
                    ...recordData,
                    recordId: rId,
                    evmVerification
                });
            } catch (err) {
                console.error(`Failed to sync individual record ${rId}`, err);
            }
        }

        res.json({
            success: true,
            credentials: allCredentials
        });

    } catch (error) {
        console.error("Wallet Sync Error:", error);
        res.status(404).json({ error: 'Credential not found or not yet issued', details: error.message });
    }
});

// 5. Revoke Credential Route (Protected: ISSUER only)
app.post('/api/revoke', authenticate, authorize(ROLES.ISSUER), async (req, res) => {
    const { recordId, reason } = req.body;

    if (!recordId) {
        return res.status(400).json({ error: 'Missing recordId in request body' });
    }

    try {
        // 1. Revoke on Fabric first
        console.log(`🚫 Revoking credential ${recordId} on Fabric...`);
        const fabricResult = await revokeCredential(recordId, reason || 'Revoked by issuer');

        // 2. Revoke anchor on EVM if the hash is available
        let evmRevocation = { skipped: true };
        if (fabricResult.originalHash) {
            console.log(`⛓️ Revoking EVM anchor for hash: ${fabricResult.originalHash}...`);
            evmRevocation = await revokeAnchorOnChain(fabricResult.originalHash, reason || 'Revoked by issuer');
        }

        res.json({
            success: true,
            message: 'Credential revoked successfully on both chains',
            fabricResult,
            evmRevocation
        });
    } catch (error) {
        console.error("Revocation Error:", error);
        res.status(500).json({ error: 'Failed to revoke credential', details: error.message });
    }
});

// 6. IPFS File Retrieval & Decryption Route (Protected: STUDENT only)
app.get('/api/ipfs/:cid', authenticate, authorize(ROLES.STUDENT), async (req, res) => {
    const { cid } = req.params;
    const { did } = req.query; // DID needed to derive decryption key

    if (!did) {
        return res.status(400).json({ error: 'Missing "did" query parameter for decryption' });
    }

    try {
        // Look up student via DID from database
        const studentId = getStudentIdByDid(did);

        if (!studentId) {
            return res.status(404).json({ error: 'No student registered with this DID' });
        }

        const credEntries = getCredentialsByStudentId(studentId);

        // Find the entry matching this CID by querying Fabric for each record
        let matchedEntry = null;
        for (const entry of credEntries) {
            try {
                const record = await queryCredential(entry.record_id);
                if (record.ipfsCid === cid) {
                    matchedEntry = entry;
                    break;
                }
            } catch (err) {
                // skip records that fail
            }
        }

        if (matchedEntry && matchedEntry.iv && matchedEntry.auth_tag) {
            // Encrypted file — decrypt it
            const encryptionKey = deriveKeyFromDid(did);
            const decryptedBuffer = await retrieveAndDecryptFromIPFS(
                cid, encryptionKey, matchedEntry.iv, matchedEntry.auth_tag
            );

            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `inline; filename="credential_${cid}.pdf"`);
            res.send(decryptedBuffer);
        } else {
            // Legacy unencrypted file — redirect to Pinata gateway
            res.redirect(`https://gateway.pinata.cloud/ipfs/${cid}`);
        }
    } catch (error) {
        console.error('IPFS Retrieval Error:', error);
        res.status(500).json({ error: 'Failed to retrieve file from IPFS', details: error.message });
    }
});

// ==========================================
// ZKP (Zero-Knowledge Proofs) Routes
// ==========================================

// 6. Generate a ZK Proof (Prover Node)
// Protected: Only STUDENT
app.post('/api/zkp/generate', authenticate, authorize(ROLES.STUDENT), async (req, res) => {
    try {
        const { gpa, threshold } = req.body;
        // In a real system, the server would first fetch the student's actual GPA from Fabric 
        // using the authenticated DID to prevent them from forging their GPA.
        // For this prototype, we accept the GPA in the request payload.

        if (!gpa || !threshold) {
            return res.status(400).json({ error: 'Missing gpa or threshold' });
        }

        console.log(`\n🛡️ Generating ZK Proof: GPA ${gpa} >= ${threshold}...`);
        const result = await zkpService.generateGpaProof(gpa, threshold);

        res.status(200).json(result);
    } catch (error) {
        console.error('ZKP Generation Error:', error);
        res.status(500).json({ error: 'Failed to generate proof', details: error.message });
    }
});

// 7. Verify a ZK Proof
// Protected: VERIFIER (or public depending on use case)
app.post('/api/zkp/verify', async (req, res) => {
    try {
        const { proof, publicSignals } = req.body;

        if (!proof || !publicSignals) {
            return res.status(400).json({ error: 'Missing proof or publicSignals' });
        }

        console.log(`\n🔍 Verifying ZK Proof...`);
        const isValid = await zkpService.verifyGpaProof(proof, publicSignals);

        // The publicSignals array contains [outData, thresholdData]
        // outData is '1' if GPA >= threshold, '0' otherwise.
        const assertionPassed = publicSignals[0] === "1";
        const threshold = (parseInt(publicSignals[1], 10) / 100).toFixed(2);

        if (isValid) {
            console.log('✅ Proof Math is Valid!');
            if (assertionPassed) {
                res.status(200).json({ valid: true, message: `Zero-Knowledge Proof verified successfully. True: The student's GPA is >= ${threshold}.` });
            } else {
                res.status(200).json({ valid: true, message: `Zero-Knowledge Proof verified successfully. False: The student's GPA is strictly less than ${threshold}.` });
            }
        } else {
            console.error('❌ Proof is Invalid!');
            res.status(400).json({ valid: false, error: 'Invalid Zero-Knowledge Proof mathematically. It may have been tampered with.' });
        }
    } catch (error) {
        console.error('ZKP Verification API Error:', error);
        res.status(500).json({ error: 'Failed to verify proof', details: error.message });
    }
});

// Start Server
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`🚀 API Server running on http://localhost:${PORT}`);
    });
}

module.exports = app;
