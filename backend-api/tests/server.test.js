const request = require('supertest');
const app = require('../src/server');
const { generateToken, ROLES } = require('../src/middleware/auth');

// Generate test tokens
const issuerToken = generateToken({ userId: 'test-issuer', role: ROLES.ISSUER });
const studentToken = generateToken({ userId: 'test-student', role: ROLES.STUDENT, did: 'did:ethr:0x123' });
// Mock the database module
jest.mock('../src/db/database', () => ({
    registerDid: jest.fn(),
    getDidByStudentId: jest.fn().mockReturnValue('did:zkbar:student-123'),
    getStudentIdByDid: jest.fn().mockReturnValue('12345'),
    getAllDids: jest.fn().mockReturnValue({ '12345': 'did:zkbar:student-123' }),
    addCredential: jest.fn(),
    getCredentialsByStudentId: jest.fn().mockReturnValue([
        { record_id: '12345_1234567890', iv: 'aabb', auth_tag: 'ccdd' }
    ]),
    getCredentialByRecordId: jest.fn(),
    closeDb: jest.fn()
}));

// Mock the services so we don't hit external APIs or blockchains during unit tests
jest.mock('../src/services/ipfsService', () => ({
    uploadToIPFS: jest.fn().mockResolvedValue('QmTest1234567890'),
    uploadToIPFSEncrypted: jest.fn().mockResolvedValue({
        cid: 'QmTest1234567890',
        iv: 'aabbccdd00112233aabbccdd00112233',
        authTag: '00112233445566778899aabbccddeeff'
    }),
    retrieveAndDecryptFromIPFS: jest.fn().mockResolvedValue(Buffer.from('decrypted pdf content'))
}));

jest.mock('../src/services/cryptoService', () => ({
    deriveKeyFromDid: jest.fn().mockReturnValue('0'.repeat(64))
}));

jest.mock('../src/services/fabricService', () => ({
    submitCredential: jest.fn().mockResolvedValue({
        txId: 'tx-123',
        status: 'SUCCESS'
    }),
    queryCredential: jest.fn().mockResolvedValue({
        studentId: '12345',
        degreeName: 'B.Sc Computer Science',
        originalHash: 'test-hash-123'
    }),
    revokeCredential: jest.fn().mockResolvedValue({
        studentId: '12345',
        status: 'REVOKED',
        originalHash: 'test-hash-123',
        revokedAt: '2026-03-03T00:00:00Z',
        revocationReason: 'Test revocation'
    })
}));

jest.mock('../src/services/evmService', () => ({
    anchorRecord: jest.fn().mockResolvedValue({
        txHash: '0xabc123',
        status: 'ANCHORED'
    }),
    verifyAnchor: jest.fn().mockResolvedValue({
        valid: true,
        issuerDid: 'did:zkbar:university-1',
        revoked: false
    }),
    revokeAnchorOnChain: jest.fn().mockResolvedValue({
        txnHash: '0xrevoke123',
        blockNumber: 42,
        skipped: false
    })
}));

// Mock the ZKP service
jest.mock('../src/services/zkpService', () => ({
    generateGpaProof: jest.fn().mockResolvedValue({
        proof: { pi_a: ["1", "2"] },
        publicSignals: ["1"],
        callDataStr: '0x1,0x2',
        success: true
    }),
    verifyGpaProof: jest.fn().mockResolvedValue(true)
}));

describe('Backend API Routes', () => {

    // --- Public Routes ---

    it('GET /health should return 200 OK', async () => {
        const res = await request(app).get('/health');
        expect(res.statusCode).toEqual(200);
        expect(res.body).toHaveProperty('status', 'OK');
    });

    it('GET /api/transcript/:id should return combined fabric and evm validation', async () => {
        const res = await request(app).get('/api/transcript/12345');
        expect(res.statusCode).toEqual(200);
        expect(res.body.success).toBe(true);
        expect(res.body.record.studentId).toBe('12345');
        expect(res.body.evmVerification.valid).toBe(true);
    });

    // --- Auth Routes ---

    it('POST /api/auth/login should return a JWT token', async () => {
        const res = await request(app).post('/api/auth/login').send({
            userId: 'university-admin', role: 'ISSUER'
        });
        expect(res.statusCode).toEqual(200);
        expect(res.body.success).toBe(true);
        expect(res.body.token).toBeTruthy();
        expect(res.body.role).toBe('ISSUER');
    });

    it('POST /api/auth/login should reject invalid role', async () => {
        const res = await request(app).post('/api/auth/login').send({
            userId: 'hacker', role: 'ADMIN'
        });
        expect(res.statusCode).toEqual(400);
    });

    // --- Protected Routes: Auth Required ---

    it('POST /api/issue should return 401 without token', async () => {
        const res = await request(app).post('/api/issue').send({ studentId: '123' });
        expect(res.statusCode).toEqual(401);
    });

    it('POST /api/issue should return 403 for STUDENT role', async () => {
        const res = await request(app)
            .post('/api/issue')
            .set('Authorization', `Bearer ${studentToken}`)
            .send({ studentId: '123' });
        expect(res.statusCode).toEqual(403);
    });

    it('POST /api/issue should trigger services and return success for ISSUER', async () => {
        const res = await request(app)
            .post('/api/issue')
            .set('Authorization', `Bearer ${issuerToken}`)
            .attach('file', Buffer.from('dummy pdf content'), 'test.pdf')
            .field('studentId', '12345')
            .field('did', 'did:zkbar:student-123')
            .field('degreeName', 'B.Sc Test')
            .field('gpa', '3.9')
            .field('graduationYear', '2024')
            .field('originalHash', 'test-hash-123')
            .field('status', 'ISSUED');

        expect(res.statusCode).toEqual(200);
        expect(res.body.success).toBe(true);
        expect(res.body.message).toContain('successfully issued');
        expect(res.body.evmAnchor.txHash).toBe('0xabc123');
    });

    it('POST /api/revoke should revoke credential on both chains for ISSUER', async () => {
        const res = await request(app)
            .post('/api/revoke')
            .set('Authorization', `Bearer ${issuerToken}`)
            .send({ recordId: '12345', reason: 'Test revocation' });
        expect(res.statusCode).toEqual(200);
        expect(res.body.success).toBe(true);
        expect(res.body.message).toContain('revoked successfully');
        expect(res.body.fabricResult.status).toBe('REVOKED');
    });

    it('POST /api/revoke should return 401 without token', async () => {
        const res = await request(app).post('/api/revoke').send({});
        expect(res.statusCode).toEqual(401);
    });

    describe('ZKP Routes', () => {
        it('POST /api/zkp/generate should generate a proof for STUDENT role', async () => {
            const res = await request(app)
                .post('/api/zkp/generate')
                .set('Authorization', `Bearer ${studentToken}`)
                .send({ gpa: 3.5, threshold: 3.0 });

            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body).toHaveProperty('proof');
            expect(res.body).toHaveProperty('publicSignals');
        });

        it('POST /api/zkp/generate should return 400 if gpa/threshold missing', async () => {
            const res = await request(app)
                .post('/api/zkp/generate')
                .set('Authorization', `Bearer ${studentToken}`)
                .send({});

            expect(res.statusCode).toBe(400);
            expect(res.body.error).toBe('Missing gpa or threshold');
        });

        it('POST /api/zkp/verify should successfully verify a valid proof', async () => {
            const res = await request(app)
                .post('/api/zkp/verify')
                .send({
                    proof: { pi_a: ["1"] },
                    publicSignals: ["1"]
                });

            expect(res.statusCode).toBe(200);
            expect(res.body.valid).toBe(true);
        });

        it('POST /api/zkp/verify should return 400 if proof is missing', async () => {
            const res = await request(app)
                .post('/api/zkp/verify')
                .send({});

            expect(res.statusCode).toBe(400);
            expect(res.body.error).toBe('Missing proof or publicSignals');
        });
    });
});
