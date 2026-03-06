import React, { useState } from 'react';
import axios from 'axios';
import { Search, ShieldAlert, ShieldCheck, Link as LinkIcon, ExternalLink, QrCode, Key, Upload } from 'lucide-react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import jsQR from 'jsqr';

export default function VerifyPage() {
    const [studentId, setStudentId] = useState('');
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);
    const [scanning, setScanning] = useState(false);

    // ZKP State
    const [zkpInput, setZkpInput] = useState('');
    const [zkpResult, setZkpResult] = useState(null);
    const [zkpError, setZkpError] = useState(null);
    const [zkpLoading, setZkpLoading] = useState(false);

    React.useEffect(() => {
        if (!scanning) return;

        const scanner = new Html5QrcodeScanner("qr-reader", { fps: 10, qrbox: { width: 250, height: 250 } }, false);

        scanner.render(
            (decodedText) => {
                try {
                    const data = JSON.parse(decodedText);
                    if (data.type === 'VC_PRESENTATION' && data.studentId) {
                        setStudentId(data.studentId);
                        scanner.clear();
                        setScanning(false);
                        performSearch(data.studentId);
                    }
                } catch (_e) {
                    console.error("Invalid QR code format", _e);
                }
            },
            () => {
                // Ignore standard "frame empty" errors from html5-qrcode parsing background
            }
        );

        return () => {
            scanner.clear().catch(e => console.error(e));
        };
    }, [scanning]);

    const performSearch = async (sId) => {
        setLoading(true);
        setError(null);
        setResult(null);

        try {
            const res = await axios.get(`http://localhost:3000/api/transcript/${sId}`);
            setResult({
                record: res.data.record,
                evmVerification: res.data.evmVerification
            });
        } catch (err) {
            setError(err.response?.data?.error || err.message || "Failed to find credential");
        } finally {
            setLoading(false);
        }
    };

    const handleSearch = async (e) => {
        e.preventDefault();
        if (!studentId.trim()) return;
        performSearch(studentId);
    };

    const handleZkpVerify = async (e) => {
        e.preventDefault();
        setZkpError(null);
        setZkpResult(null);
        setZkpLoading(true);

        try {
            const parsedData = JSON.parse(zkpInput);
            if (!parsedData.proof || !parsedData.publicSignals) {
                throw new Error("Invalid ZKP Data format. Missing proof or public signals.");
            }

            const res = await axios.post('http://localhost:3000/api/zkp/verify', {
                proof: parsedData.proof,
                publicSignals: parsedData.publicSignals
            });

            setZkpResult(res.data);
        } catch (err) {
            setZkpError(err.response?.data?.error || err.message || "Failed to verify Zero-Knowledge Proof.");
        } finally {
            setZkpLoading(false);
        }
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement("canvas");
                const context = canvas.getContext("2d", { willReadFrequently: true });
                canvas.width = img.width;
                canvas.height = img.height;
                context.drawImage(img, 0, 0, img.width, img.height);

                const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
                const code = jsQR(imageData.data, imageData.width, imageData.height, {
                    inversionAttempts: "dontInvert",
                });

                if (code) {
                    try {
                        const data = JSON.parse(code.data);
                        if (data.type === 'VC_PRESENTATION' && data.studentId) {
                            setStudentId(data.studentId);
                            setScanning(false);
                            performSearch(data.studentId);
                        } else {
                            setError("QR code found, but it is not a valid verification credential.");
                        }
                    } catch (parseErr) {
                        console.error("Format error", parseErr);
                        setError("QR code found, but the data format is invalid.");
                    }
                } else {
                    setError("Could not detect any QR code in the provided image. Please make sure it is clear and uncropped.");
                }
            };
            img.src = event.target.result;
        };
        reader.onerror = (err) => {
            console.error("File read error", err);
            setError("Failed to read the uploaded image file.");
        };
        reader.readAsDataURL(file);

        // Reset the file input so the user can select the same file again if they want
        e.target.value = '';
    };

    return (
        <div className="glass-panel" style={{ maxWidth: '800px', margin: '0 auto' }}>
            <h2 style={{ marginBottom: '0.5rem' }}>Verify Credential</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
                Query the Hyperledger Fabric ledger to verify a student's academic standing and decentralized identifiers.
            </p>

            <form onSubmit={handleSearch} style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                <input
                    type="text"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    className="form-input"
                    placeholder="Enter Student ID (e.g. STUDENT_005)"
                    required
                    style={{ flexGrow: 1 }}
                />
                <button type="submit" className="action-button" style={{ width: 'auto', padding: '0 2rem' }} disabled={loading}>
                    {loading ? <div className="spinner"></div> : <><Search size={18} /> Verify</>}
                </button>
            </form>

            <div style={{ display: 'flex', justifyContent: 'center', gap: '1rem', marginBottom: '2rem', flexWrap: 'wrap' }}>
                <button
                    type="button"
                    onClick={() => setScanning(!scanning)}
                    className="action-button"
                    style={{ width: 'auto', padding: '0.5rem 1.5rem', background: 'var(--bg-panel)', border: '1px solid var(--glass-border)' }}
                >
                    <QrCode size={18} /> {scanning ? 'Stop Camera Scanning' : 'Scan via Camera'}
                </button>
                <button
                    type="button"
                    onClick={() => document.getElementById('qr-upload').click()}
                    className="action-button"
                    style={{ width: 'auto', padding: '0.5rem 1.5rem', background: 'var(--accent-primary)', border: 'none' }}
                >
                    <Upload size={18} /> Upload QR Image
                </button>
                <input
                    type="file"
                    id="qr-upload"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleFileUpload}
                />
            </div>



            {scanning && (
                <div style={{ background: 'white', padding: '1rem', borderRadius: '12px', marginBottom: '2rem', color: '#000' }}>
                    <div id="qr-reader" style={{ width: '100%', maxWidth: '500px', margin: '0 auto' }}></div>
                </div>
            )}

            {error && (
                <div className="status-card error">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                        <ShieldAlert size={20} /> Credential Not Found
                    </div>
                    <div style={{ marginTop: '0.25rem', fontSize: '0.875rem' }}>{error}</div>
                </div>
            )}

            {result && (
                <div className="status-card" style={{ background: 'rgba(255, 255, 255, 0.02)', borderColor: 'var(--glass-border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: result.evmVerification?.revoked ? 'var(--accent-danger, #ff4d4f)' : 'var(--accent-success)', fontWeight: 600, marginBottom: '1.5rem', flexWrap: 'wrap' }}>
                        {result.evmVerification?.revoked ? (
                            <>
                                <ShieldAlert size={24} /> ⚠️ CREDENTIAL REVOKED
                            </>
                        ) : (
                            <>
                                <ShieldCheck size={24} /> Verified on Ledger
                            </>
                        )}

                        {result.evmVerification?.valid && !result.evmVerification?.revoked && (
                            <span style={{ marginLeft: 'auto', background: 'rgba(58, 141, 255, 0.1)', color: 'var(--accent-primary)', padding: '0.25rem 0.5rem', borderRadius: '4px', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                🔒 Anchored on Polygon zkEVM
                            </span>
                        )}

                        {result.evmVerification?.revoked && (
                            <span style={{ marginLeft: 'auto', background: 'rgba(255, 77, 79, 0.15)', color: '#ff4d4f', padding: '0.25rem 0.5rem', borderRadius: '4px', fontSize: '0.875rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                🚫 Revoked on Chain
                            </span>
                        )}
                    </div>

                    <div className="data-grid">
                        <div className="data-item">
                            <div className="data-label">Student ID</div>
                            <div className="data-value" style={{ color: 'var(--text-primary)' }}>{result.record.studentId}</div>
                        </div>
                        <div className="data-item">
                            <div className="data-label">Status</div>
                            <div className="data-value" style={{ color: result.record.status === 'REVOKED' ? '#ff4d4f' : 'var(--accent-success)', fontWeight: 600 }}>
                                {result.record.status === 'REVOKED' ? '🚫 ' : '✅ '}{result.record.status || 'ISSUED'}
                            </div>
                        </div>
                        <div className="data-item">
                            <div className="data-label">Degree Program</div>
                            <div className="data-value" style={{ color: 'var(--text-primary)' }}>{result.record.degreeName}</div>
                        </div>
                        <div className="data-item">
                            <div className="data-label">Graduation Year</div>
                            <div className="data-value" style={{ color: 'var(--text-primary)' }}>{result.record.graduationYear}</div>
                        </div>
                        <div className="data-item">
                            <div className="data-label">GPA</div>
                            <div className="data-value" style={{ color: 'var(--text-primary)' }}>{result.record.gpa}</div>
                        </div>
                        <div className="data-item" style={{ gridColumn: '1 / -1' }}>
                            <div className="data-label">Decentralized Identity (DID)</div>
                            <div className="data-value" style={{ color: 'var(--accent-primary)', fontFamily: 'monospace', fontSize: '1rem' }}>{result.record.did}</div>
                        </div>
                        <div className="data-item" style={{ gridColumn: '1 / -1' }}>
                            <div className="data-label">Document Hash (Anchor)</div>
                            <div className="data-value" style={{ color: 'var(--text-secondary)', fontFamily: 'monospace', fontSize: '0.875rem' }}>{result.record.originalHash}</div>
                        </div>
                        <div className="data-item" style={{ gridColumn: '1 / -1', background: 'rgba(58, 141, 255, 0.05)', borderColor: 'rgba(58, 141, 255, 0.2)' }}>
                            <div className="data-label" style={{ color: 'var(--accent-primary)' }}>IPFS Content Identifier</div>
                            <a href={`https://gateway.pinata.cloud/ipfs/${result.record.ipfsCid}`} target="_blank" rel="noopener noreferrer" className="cid-link data-value" style={{ fontFamily: 'monospace', fontSize: '0.875rem' }}>
                                <LinkIcon size={14} /> {result.record.ipfsCid} <ExternalLink size={12} style={{ marginLeft: '4px' }} />
                            </a>
                        </div>
                        {result.evmVerification?.valid && (
                            <div className="data-item" style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
                                <div className="data-label" style={{ color: 'var(--accent-primary)' }}>EVM Issuer DID</div>
                                <div className="data-value" style={{ fontFamily: 'monospace', fontSize: '0.875rem' }}>{result.evmVerification.issuerDid}</div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ZKP Verification Section */}
            <hr style={{ borderColor: 'var(--glass-border)', margin: '3rem 0' }} />

            <h2 style={{ marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#8b5cf6' }}>
                <Key /> Verify Zero-Knowledge Proof
            </h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
                Paste the JSON proof data provided by a student to cryptographically verify their academic attributes (like GPA threshold) without seeing the actual underlying data.
            </p>

            <form onSubmit={handleZkpVerify} style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1rem' }}>
                <textarea
                    value={zkpInput}
                    onChange={(e) => setZkpInput(e.target.value)}
                    className="form-input"
                    placeholder='Paste ZKP JSON here (e.g. {"proof": {...}, "publicSignals": [...]})'
                    required
                    style={{ minHeight: '120px', fontFamily: 'monospace', fontSize: '0.875rem', resize: 'vertical' }}
                />
                <button type="submit" className="action-button" style={{ width: '100%', background: '#8b5cf6', borderColor: '#8b5cf6' }} disabled={zkpLoading}>
                    {zkpLoading ? <div className="spinner"></div> : <><ShieldCheck size={18} /> Cryptographically Verify Proof</>}
                </button>
            </form>

            {zkpError && (
                <div className="status-card error">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                        <ShieldAlert size={20} /> ZKP Verification Failed
                    </div>
                    <div style={{ marginTop: '0.25rem', fontSize: '0.875rem' }}>{zkpError}</div>
                </div>
            )}

            {zkpResult && (
                <div className="status-card" style={{ background: 'rgba(16, 185, 129, 0.1)', borderColor: 'rgba(16, 185, 129, 0.2)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-success)', fontWeight: 600, marginBottom: '0.5rem' }}>
                        <ShieldCheck size={24} /> Valid Zero-Knowledge Proof
                    </div>
                    <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                        {zkpResult.message || "The cryptographic proof successfully verifies that the student meets the required threshold."}
                    </div>
                </div>
            )}

        </div>
    );
}
