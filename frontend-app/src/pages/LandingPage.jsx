import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, FileEdit, Search, ArrowRight, Layers, Lock, Cpu, Database } from 'lucide-react';

export default function LandingPage() {
    return (
        <div style={{ maxWidth: '1000px', margin: '0 auto', paddingBottom: '3rem' }}>
            {/* Hero Section */}
            <header style={{ textAlign: 'center', marginBottom: '4rem', padding: '3rem 1rem' }} className="glass-panel">
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.5rem' }}>
                    <div style={{ background: 'var(--accent-primary)', padding: '1rem', borderRadius: '50%', boxShadow: '0 0 20px rgba(58, 141, 255, 0.4)' }}>
                        <Layers size={48} color="white" />
                    </div>
                </div>
                <h1 style={{ fontSize: '3rem', fontWeight: 800, marginBottom: '1rem', background: 'linear-gradient(90deg, #fff, var(--text-secondary))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                    ZKBAR-V
                </h1>
                <p style={{ fontSize: '1.25rem', color: 'var(--text-secondary)', maxWidth: '600px', margin: '0 auto 2.5rem', lineHeight: 1.6 }}>
                    The Dual-Blockchain Academic Record Framework. Secure, immutable, and privacy-preserving credential issuance and verification.
                </p>

                <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                    <Link to="/wallet" className="action-button" style={{ width: 'auto', padding: '0.75rem 2rem', fontSize: '1.1rem', background: 'white', color: '#0f172a' }}>
                        <ShieldCheck size={20} style={{ marginRight: '0.5rem' }} /> Student Wallet
                    </Link>
                    <Link to="/issue" className="action-button" style={{ width: 'auto', padding: '0.75rem 2rem', fontSize: '1.1rem', color: 'white' }}>
                        <FileEdit size={20} style={{ marginRight: '0.5rem' }} /> Issuer Portal
                    </Link>
                    <Link to="/verify" className="action-button" style={{ width: 'auto', padding: '0.75rem 2rem', fontSize: '1.1rem', background: 'rgba(255,255,255,0.1)', border: '1px solid var(--glass-border)', color: 'white' }}>
                        <Search size={20} style={{ marginRight: '0.5rem' }} /> Verifier Portal
                    </Link>
                </div>
            </header>

            {/* Architecture Overview */}
            <section>
                <h2 style={{ fontSize: '2rem', textAlign: 'center', marginBottom: '3rem' }}>System Architecture</h2>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem', marginBottom: '3rem' }}>
                    <div className="glass-panel" style={{ padding: '2rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', color: 'var(--accent-primary)' }}>
                            <Database size={28} />
                            <h3 style={{ fontSize: '1.25rem', color: '#fff' }}>Hyperledger Fabric (L1)</h3>
                        </div>
                        <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                            A private, permissioned consortium blockchain. Manages academic records, authorized university identities, access control policies, and revocation state. Ensures GDPR compliance through robust data sovereignty.
                        </p>
                    </div>

                    <div className="glass-panel" style={{ padding: '2rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', color: '#10b981' }}>
                            <Lock size={28} />
                            <h3 style={{ fontSize: '1.25rem', color: '#fff' }}>Polygon zkEVM (L2)</h3>
                        </div>
                        <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                            A public, permissionless Rollup. Stores mathematically un-fakeable cryptographic anchors of credentials. Enables global, borderless verification without relying on the university's internal IT infrastructure.
                        </p>
                    </div>

                    <div className="glass-panel" style={{ padding: '2rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', color: '#f59e0b' }}>
                            <Cpu size={28} />
                            <h3 style={{ fontSize: '1.25rem', color: '#fff' }}>IPFS & Zero-Knowledge SDK</h3>
                        </div>
                        <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                            IPFS stores decentralized, encrypted copies of original credential PDFs. SnarkJS runs locally in-browser to generate privacy-preserving subset disclosures (e.g. proof of GPA without disclosing actual scores).
                        </p>
                    </div>
                </div>

                <div className="glass-panel" style={{ padding: '3rem 2rem' }}>
                    <h3 style={{ marginBottom: '2.5rem', textAlign: 'center', fontSize: '1.75rem' }}>The Verification Flow</h3>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                        <div style={{ flex: '1 1 200px', textAlign: 'center', padding: '1.5rem', background: 'rgba(255,255,255,0.03)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                            <div style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--accent-primary)', background: 'rgba(58, 141, 255, 0.1)', width: '40px', height: '40px', margin: '0 auto 1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%' }}>1</div>
                            <h4 style={{ color: '#fff', marginBottom: '0.5rem' }}>University Issues</h4>
                            <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Node generates credential, encrypts file, and anchors hash to Polygon.</div>
                        </div>
                        <ArrowRight size={28} style={{ color: 'var(--text-secondary)', opacity: 0.5, margin: '0 auto' }} />
                        <div style={{ flex: '1 1 200px', textAlign: 'center', padding: '1.5rem', background: 'rgba(255,255,255,0.03)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                            <div style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '1rem', color: '#f59e0b', background: 'rgba(245, 158, 11, 0.1)', width: '40px', height: '40px', margin: '0 auto 1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%' }}>2</div>
                            <h4 style={{ color: '#fff', marginBottom: '0.5rem' }}>Student Receives</h4>
                            <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Student connects Web3 wallet, decrypts credential, and generates a ZKP.</div>
                        </div>
                        <ArrowRight size={28} style={{ color: 'var(--text-secondary)', opacity: 0.5, margin: '0 auto' }} />
                        <div style={{ flex: '1 1 200px', textAlign: 'center', padding: '1.5rem', background: 'rgba(255,255,255,0.03)', borderRadius: '12px', border: '1px solid var(--glass-border)' }}>
                            <div style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--accent-success)', background: 'rgba(16, 185, 129, 0.1)', width: '40px', height: '40px', margin: '0 auto 1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '50%' }}>3</div>
                            <h4 style={{ color: '#fff', marginBottom: '0.5rem' }}>Employer Verifies</h4>
                            <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Scans QR code to instantly verify blockchain anchors and cryptographic proof.</div>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
}
