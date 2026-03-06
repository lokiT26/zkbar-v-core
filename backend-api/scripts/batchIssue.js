const fs = require('fs');
const axios = require('axios');
const FormData = require('form-data');
const path = require('path');

const API_URL = 'http://localhost:3000/api';
// Normally fetched securely, using a hardcoded dummy token for demo purposes
const ISSUER_TOKEN = process.argv[2];

if (!ISSUER_TOKEN) {
    console.error("Usage: node batchIssue.js <ISSUER_JWT_TOKEN>");
    process.exit(1);
}

const batchData = [
    {
        studentId: "STUDENT_BATCH_001",
        did: "did:ethr:0x123...",
        degreeName: "Bachelor of Computer Science",
        graduationYear: "2026",
        gpa: "3.9",
        pdfPath: path.join(__dirname, "../tests/fixtures/dummy1.pdf")
    },
    {
        studentId: "STUDENT_BATCH_002",
        did: "did:ethr:0x456...",
        degreeName: "Master of Data Science",
        graduationYear: "2026",
        gpa: "3.75",
        pdfPath: path.join(__dirname, "../tests/fixtures/dummy2.pdf")
    }
];

async function createDummyPdfs() {
    const dir = path.join(__dirname, "../tests/fixtures");
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(path.join(dir, "dummy1.pdf"), "Dummy PDF content 1");
    fs.writeFileSync(path.join(dir, "dummy2.pdf"), "Dummy PDF content 2");
}

async function runBatchIssuance() {
    console.log("🚀 Starting Batch Issuance...");
    await createDummyPdfs();

    for (const record of batchData) {
        console.log(`\n⏳ Issuing credential for ${record.studentId}...`);

        try {
            const form = new FormData();
            form.append('studentId', record.studentId);
            form.append('did', record.did);
            form.append('degreeName', record.degreeName);
            form.append('graduationYear', record.graduationYear);
            form.append('gpa', record.gpa);
            form.append('document', fs.createReadStream(record.pdfPath));

            const response = await axios.post(`${API_URL}/issue`, form, {
                headers: {
                    ...form.getHeaders(),
                    'Authorization': `Bearer ${ISSUER_TOKEN}`
                }
            });

            console.log(`✅ Success for ${record.studentId}:`);
            console.log(`   - Fabric Tx ID: ${response.data.fabricTxId}`);
            console.log(`   - EVM Tx Hash: ${response.data.evmTxHash}`);
            console.log(`   - IPFS CID: ${response.data.ipfsCid}`);
        } catch (error) {
            console.error(`❌ Failed for ${record.studentId}:`, error.response?.data || error.message);
        }
    }
    console.log("\n🎉 Batch Issuance Complete.");
}

runBatchIssuance();
