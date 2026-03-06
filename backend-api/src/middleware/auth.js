'use strict';

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'zkbar-v-dev-secret-change-in-production';
const JWT_EXPIRY = process.env.JWT_EXPIRY || '24h';

// Valid roles in the system
const ROLES = {
    ISSUER: 'ISSUER',
    STUDENT: 'STUDENT',
    VERIFIER: 'VERIFIER'
};

/**
 * Generate a JWT token for a user
 * @param {{ userId: string, role: string, did?: string }} payload
 * @returns {string} Signed JWT token
 */
function generateToken(payload) {
    return jwt.sign(
        { userId: payload.userId, role: payload.role, did: payload.did || null },
        JWT_SECRET,
        { expiresIn: JWT_EXPIRY }
    );
}

/**
 * Verify and decode a JWT token
 * @param {string} token
 * @returns {{ userId: string, role: string, did?: string }}
 */
function verifyToken(token) {
    return jwt.verify(token, JWT_SECRET);
}

/**
 * Express middleware: Authenticate any valid JWT token
 * Attaches decoded user info to req.user
 */
function authenticate(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing or invalid Authorization header' });
    }

    const token = authHeader.split(' ')[1];

    try {
        const decoded = verifyToken(token);
        req.user = decoded;
        next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Token expired' });
        }
        return res.status(401).json({ error: 'Invalid token' });
    }
}

/**
 * Express middleware factory: Authorize specific roles
 * @param {...string} allowedRoles - One or more role strings
 * @returns {Function} Express middleware
 */
function authorize(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Not authenticated' });
        }

        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                error: 'Insufficient permissions',
                required: allowedRoles,
                current: req.user.role
            });
        }

        next();
    };
}

module.exports = {
    ROLES,
    generateToken,
    verifyToken,
    authenticate,
    authorize
};
