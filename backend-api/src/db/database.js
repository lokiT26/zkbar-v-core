'use strict';

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', '..', 'data', 'zkbar.db');

// Ensure data directory exists
const dataDir = path.dirname(DB_PATH);
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

let db;

/**
 * Get or create the database connection (singleton)
 */
function getDb() {
    if (!db) {
        db = new Database(DB_PATH);
        db.pragma('journal_mode = WAL'); // better concurrent read performance
        db.pragma('foreign_keys = ON');
        initSchema();
    }
    return db;
}

/**
 * Initialize database schema
 */
function initSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS students (
            student_id TEXT PRIMARY KEY,
            did TEXT NOT NULL,
            created_at TEXT DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_students_did ON students(did);

        CREATE TABLE IF NOT EXISTS credentials (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            student_id TEXT NOT NULL,
            record_id TEXT NOT NULL UNIQUE,
            iv TEXT,
            auth_tag TEXT,
            created_at TEXT DEFAULT (datetime('now')),
            FOREIGN KEY (student_id) REFERENCES students(student_id)
        );

        CREATE INDEX IF NOT EXISTS idx_credentials_student ON credentials(student_id);
        CREATE INDEX IF NOT EXISTS idx_credentials_record ON credentials(record_id);
    `);
}

// --- DID Operations ---

function registerDid(studentId, did) {
    const stmt = getDb().prepare(
        'INSERT OR REPLACE INTO students (student_id, did) VALUES (?, ?)'
    );
    stmt.run(studentId, did);
    return { studentId, did };
}

function getDidByStudentId(studentId) {
    const row = getDb().prepare('SELECT did FROM students WHERE student_id = ?').get(studentId);
    return row ? row.did : null;
}

function getStudentIdByDid(did) {
    const row = getDb().prepare('SELECT student_id FROM students WHERE did = ?').get(did);
    return row ? row.student_id : null;
}

function getAllDids() {
    const rows = getDb().prepare('SELECT student_id, did FROM students').all();
    const result = {};
    for (const row of rows) {
        result[row.student_id] = row.did;
    }
    return result;
}

// --- Credential Operations ---

function addCredential(studentId, recordId, iv = null, authTag = null) {
    const stmt = getDb().prepare(
        'INSERT INTO credentials (student_id, record_id, iv, auth_tag) VALUES (?, ?, ?, ?)'
    );
    stmt.run(studentId, recordId, iv, authTag);
}

function getCredentialsByStudentId(studentId) {
    return getDb().prepare(
        'SELECT record_id, iv, auth_tag FROM credentials WHERE student_id = ?'
    ).all(studentId);
}

function getCredentialByRecordId(recordId) {
    return getDb().prepare(
        'SELECT * FROM credentials WHERE record_id = ?'
    ).get(recordId);
}

// --- Migration: Import from JSON files ---

function migrateFromJsonFiles(didsFilePath, credsFilePath) {
    const database = getDb();
    const importDids = database.transaction((dids) => {
        const stmt = database.prepare('INSERT OR IGNORE INTO students (student_id, did) VALUES (?, ?)');
        for (const [studentId, did] of Object.entries(dids)) {
            stmt.run(studentId, did);
        }
    });

    const importCreds = database.transaction((creds) => {
        const stmt = database.prepare(
            'INSERT OR IGNORE INTO credentials (student_id, record_id, iv, auth_tag) VALUES (?, ?, ?, ?)'
        );
        for (const [studentId, entries] of Object.entries(creds)) {
            for (const entry of entries) {
                if (typeof entry === 'string') {
                    // Legacy format: plain recordId string
                    stmt.run(studentId, entry, null, null);
                } else {
                    // New format: { recordId, iv, authTag }
                    stmt.run(studentId, entry.recordId, entry.iv || null, entry.authTag || null);
                }
            }
        }
    });

    // Import DIDs
    if (fs.existsSync(didsFilePath)) {
        const dids = JSON.parse(fs.readFileSync(didsFilePath, 'utf-8'));
        importDids(dids);
        console.log(`✅ Migrated ${Object.keys(dids).length} DIDs to SQLite`);
    }

    // Import Credentials
    if (fs.existsSync(credsFilePath)) {
        const creds = JSON.parse(fs.readFileSync(credsFilePath, 'utf-8'));
        importCreds(creds);
        console.log(`✅ Migrated credentials for ${Object.keys(creds).length} students to SQLite`);
    }
}

/**
 * Close the database connection (for testing/cleanup)
 */
function closeDb() {
    if (db) {
        db.close();
        db = null;
    }
}

module.exports = {
    getDb,
    registerDid,
    getDidByStudentId,
    getStudentIdByDid,
    getAllDids,
    addCredential,
    getCredentialsByStudentId,
    getCredentialByRecordId,
    migrateFromJsonFiles,
    closeDb
};
