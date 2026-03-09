import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { QRCodeCanvas } from 'qrcode.react';
import { Wallet, Key, Shield, QrCode, Download } from 'lucide-react';

export default function WalletPage() {
    const [wallet, setWallet] = useState(null);
    const [did, setDid] = useState('');
    const [credentials, setCredentials] = useState([]);
    const [loading, setLoading] = useState(false);
    const [studentIdInput, setStudentIdInput] = useState('');
    const [message, setMessage] = useState('');
    const [authToken, setAuthToken] = useState('');

    // ZKP State
    const [zkpThresholds, setZkpThresholds] = useState({});
    const [zkpResults, setZkpResults] = useState({});
    const [generatingZkp, setGeneratingZkp] = useState({});

    const [providerName, setProviderName] = useState('Web3 Wallet');

    // Load existing wallet on mount
    useEffect(() => {
        // Detect the active injected Web3 provider
        if (window.ethereum) {
            if (window.ethereum.isMetaMask) setProviderName('MetaMask');
            else if (window.ethereum.isBraveWallet) setProviderName('Brave Wallet');
            else if (window.ethereum.isCoinbaseWallet) setProviderName('Coinbase Wallet');
            else if (window.ethereum.isTrust) setProviderName('Trust Wallet');
            else if (window.ethereum.isPhantom) setProviderName('Phantom');
            else setProviderName('Web3 Wallet');
        }

        const savedAddress = localStorage.getItem('zkbar_public_address');
        const savedCreds = localStorage.getItem('zkbar_credentials');
        const savedToken = localStorage.getItem('zkbar_auth_token');
        if (savedAddress) {
            setWallet({ address: savedAddress });
            setDid(`did:ethr:${savedAddress}`);
        }
        if (savedCreds) {
            setCredentials(JSON.parse(savedCreds));
        }
        if (savedToken) {
            setAuthToken(savedToken);
        }
    }, []);

    const connectWallet = async () => {
        if (!window.ethereum) {
            setMessage('❌ No Web3 wallet extension detected. Please install one (like MetaMask, Rabby, or Trust Wallet) to continue.');
            return;
        }
        try {
            setMessage('⏳ Requesting connection from wallet...');

            // Handle cases where multiple wallets are installed (e.g. Brave, Phantom, Rabby)
            let ethProvider = window.ethereum;
            if (window.ethereum.providers?.length) {
                ethProvider = window.ethereum.providers.find(p => p.isMetaMask) || window.ethereum;
            }

            // Using Ethers v6 standard connection:
            const provider = new ethers.BrowserProvider(ethProvider);
            const signer = await provider.getSigner();
            const address = await signer.getAddress();

            if (address) {
                localStorage.setItem('zkbar_public_address', address);
                setWallet({ address });
                setDid(`did:ethr:${address}`);
                setMessage(`✅ Authenticated via ${providerName}!`);

                // Auto-login to get JWT token
                try {
                    const loginRes = await fetch('http://localhost:3000/api/auth/login', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ userId: address, role: 'STUDENT', did: `did:ethr:${address}` })
                    });
                    const loginData = await loginRes.json();
                    if (loginData.success) {
                        setAuthToken(loginData.token);
                        localStorage.setItem('zkbar_auth_token', loginData.token);
                        setMessage(`✅ Authenticated with ${providerName} & obtained session token!`);
                    }
                } catch (loginErr) {
                    console.error('Auth login error:', loginErr);
                }
            } else {
                setMessage('❌ No accounts returned by the wallet.');
            }
        } catch (err) {
            console.error("Wallet connection error:", err);
            if (err.code === 'ACTION_REJECTED' || err.code === 4001) {
                setMessage('❌ Wallet connection rejected by user.');
            } else {
                setMessage('❌ Failed to connect Wallet: ' + (err.shortMessage || err.message || 'Unknown error. Check console.'));
            }
        }
    };

    const clearWallet = (force = false) => {
        if (force || window.confirm("Are you sure? This will delete your local wallet mappings.")) {
            localStorage.removeItem('zkbar_public_address');
            localStorage.removeItem('zkbar_credentials');
            localStorage.removeItem('zkbar_auth_token');
            setWallet(null);
            setDid('');
            setCredentials([]);
            setAuthToken('');
            setMessage(force ? `⚠️ Session expired. Please connect your ${providerName} again.` : '');
        }
    }

    const registerDid = async () => {
        if (!studentIdInput.trim()) return;
        setLoading(true);
        try {
            const res = await fetch('http://localhost:3000/api/register-did', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${authToken}` },
                body: JSON.stringify({ studentId: studentIdInput, did })
            });
            const data = await res.json();
            if (data.success) {
                setMessage('✅ DID Registered successfully with University!');
            } else {
                setMessage('❌ Failed to register: ' + data.error);
                if (data.error && data.error.toLowerCase().includes('token expire')) clearWallet(true);
            }
        } catch (_error) {
            console.error('Registration error:', _error);
            setMessage('❌ Error connecting to backend');
        } finally {
            setLoading(false);
        }
    };

    const syncWallet = async () => {
        setLoading(true);
        setMessage('');
        try {
            const res = await fetch(`http://localhost:3000/api/wallet/sync/${did}`, {
                headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : {}
            });
            const data = await res.json();
            if (data.success && data.credentials) {
                setCredentials(data.credentials);
                localStorage.setItem('zkbar_credentials', JSON.stringify(data.credentials));
                setMessage('✅ Credentials successfully synced to wallet!');
            } else {
                setMessage('❌ ' + (data.error || 'Failed to sync'));
                if (data.error && data.error.toLowerCase().includes('token expire')) clearWallet(true);
            }
        } catch (_error) {
            console.error('Sync error:', _error);
            setMessage('❌ Error connecting to backend');
        } finally {
            setLoading(false);
        }
    };

    const [downloadingCid, setDownloadingCid] = useState(null);

    const downloadCredential = async (cid, didValue) => {
        setDownloadingCid(cid);
        try {
            const res = await fetch(`http://localhost:3000/api/ipfs/${cid}?did=${encodeURIComponent(didValue)}`, {
                headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : {}
            });
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.error || 'Failed to download');
            }

            const blob = await res.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `credential_${cid}.pdf`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
        } catch (error) {
            console.error('Download error:', error);
            alert(`Failed to download credential document: ${error.message}`);
        } finally {
            setDownloadingCid(null);
        }
    };

    const handleGenerateZkp = async (index, gpa) => {
        const threshold = zkpThresholds[index] || "3.0";
        setGeneratingZkp(prev => ({ ...prev, [index]: true }));
        try {
            const res = await fetch('http://localhost:3000/api/zkp/generate', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${authToken}`
                },
                body: JSON.stringify({ gpa: parseFloat(gpa), threshold: parseFloat(threshold) })
            });
            const data = await res.json();
            if (res.ok) {
                setZkpResults(prev => ({ ...prev, [index]: data }));
            } else {
                alert(`Error generating proof: ${data.error}`);
            }
        } catch (error) {
            console.error(error);
            alert("Failed to generate ZKP proof");
        } finally {
            setGeneratingZkp(prev => ({ ...prev, [index]: false }));
        }
    };

    return (
        <div className="glass-panel" style={{ maxWidth: '800px', margin: '0 auto' }}>
            <h2 style={{ marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Wallet /> Student Digital Wallet
            </h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
                Manage your Self-Sovereign Identity. Generate your Decentralized Identifier (DID) and hold your master private keys.
            </p>

            {!wallet ? (
                <div className="status-card" style={{ textAlign: 'center', padding: '3rem 2rem' }}>
                    <Key size={48} style={{ color: 'var(--accent-primary)', opacity: 0.8, margin: '0 auto 1rem' }} />
                    <h3 style={{ marginBottom: '1rem' }}>No Identity Found</h3>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '2rem' }}>
                        Connect your Web3 Wallet (like {providerName}) to establish your unique, decentralized academic identity.
                    </p>
                    <button onClick={connectWallet} className="action-button">
                        <Wallet size={20} style={{ marginRight: '0.5rem' }} />
                        Connect {providerName}
                    </button>
                    {message && (
                        <div style={{ marginTop: '1.5rem', fontSize: '0.875rem', fontWeight: 500, color: message.includes('❌') ? '#ff6b6b' : 'var(--accent-success)' }}>
                            {message}
                        </div>
                    )}
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                    <div className="status-card" style={{ background: 'rgba(58, 141, 255, 0.05)', borderColor: 'rgba(58, 141, 255, 0.2)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, color: 'var(--accent-primary)', marginBottom: '1rem' }}>
                            <Shield size={20} /> Your Identity (DID)
                        </div>
                        <div style={{ wordBreak: 'break-all', fontFamily: 'monospace', fontSize: '1.25rem', background: 'rgba(0,0,0,0.2)', padding: '1rem', borderRadius: '8px', border: '1px border var(--glass-border)' }}>
                            {did}
                        </div>

                        {/* Registration Section */}
                        <div style={{ marginTop: '1.5rem', display: 'flex', gap: '1rem', alignItems: 'center' }}>
                            <input
                                type="text"
                                placeholder="Link your Student ID (e.g. STUDENT_123)"
                                className="form-input"
                                style={{ flex: 1 }}
                                value={studentIdInput}
                                onChange={(e) => setStudentIdInput(e.target.value)}
                            />
                            <button className="action-button" style={{ width: 'auto', padding: '0 1.5rem' }} onClick={registerDid} disabled={loading}>
                                Link ID
                            </button>
                            <button className="action-button" style={{ width: 'auto', padding: '0 1.5rem', background: 'var(--bg-panel)' }} onClick={syncWallet} disabled={loading}>
                                Sync VC
                            </button>
                        </div>

                        {message && (
                            <div style={{ marginTop: '1rem', fontSize: '0.875rem', fontWeight: 500, color: message.includes('❌') ? '#ff6b6b' : 'var(--accent-success)' }}>
                                {message}
                            </div>
                        )}

                        <div style={{ marginTop: '1.5rem', borderTop: '1px solid var(--glass-border)', paddingTop: '1rem' }}>
                            <button onClick={clearWallet} style={{ background: 'transparent', border: '1px solid rgba(255,100,100,0.3)', color: '#ff6b6b', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.875rem' }}>
                                Clear Wallet (Danger)
                            </button>
                        </div>
                    </div>

                    {credentials.length > 0 ? (
                        <>
                            <h3 style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-success)' }}>
                                <Shield size={20} /> Verified Academic Credentials
                            </h3>
                            {credentials.map((cred, index) => (
                                <div key={index} className="status-card" style={{ background: 'rgba(255, 255, 255, 0.05)', borderColor: 'var(--glass-border)', marginBottom: '1.5rem' }}>
                                    <div className="data-grid">
                                        <div className="data-item">
                                            <div className="data-label">Credential Title</div>
                                            <div className="data-value">{cred.degreeName}</div>
                                        </div>
                                        <div className="data-item">
                                            <div className="data-label">GPA</div>
                                            <div className="data-value">{cred.gpa}</div>
                                        </div>
                                        <div className="data-item">
                                            <div className="data-label">Grad Year</div>
                                            <div className="data-value">{cred.graduationYear}</div>
                                        </div>
                                    </div>

                                    <hr style={{ borderColor: 'var(--glass-border)', margin: '1.5rem 0' }} />

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '2rem' }}>
                                        <div>
                                            <h4 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                <QrCode size={18} /> Presentation QR Proof
                                            </h4>
                                            <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.875rem', maxWidth: '300px' }}>
                                                Scan this code to verify {cred.degreeName}.
                                            </p>
                                            <div style={{ background: 'white', padding: '1rem', borderRadius: '12px', display: 'inline-block' }}>
                                                <QRCodeCanvas
                                                    value={JSON.stringify({
                                                        type: 'VC_PRESENTATION',
                                                        did: did,
                                                        studentId: cred.recordId,
                                                        hash: cred.originalHash
                                                    })}
                                                    size={150}
                                                    level={"M"}
                                                />
                                            </div>
                                        </div>

                                        <div style={{ flex: '1 1 300px' }}>
                                            <h4 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#8b5cf6' }}>
                                                <Key size={18} /> Zero-Knowledge Proof
                                            </h4>
                                            <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem', fontSize: '0.875rem', maxWidth: '300px' }}>
                                                Prove your GPA &ge; a exact threshold without revealing your actual score.
                                            </p>

                                            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
                                                <input
                                                    type="number"
                                                    step="0.1"
                                                    placeholder="E.g. 3.0"
                                                    className="form-input"
                                                    style={{ width: '100px' }}
                                                    value={zkpThresholds[index] !== undefined ? zkpThresholds[index] : ''}
                                                    onChange={(e) => setZkpThresholds(prev => ({ ...prev, [index]: e.target.value }))}
                                                />
                                                <button
                                                    className="action-button"
                                                    onClick={() => handleGenerateZkp(index, cred.gpa)}
                                                    disabled={generatingZkp[index]}
                                                    style={{ width: 'auto', padding: '0 1rem', background: '#8b5cf6', borderColor: '#8b5cf6' }}
                                                >
                                                    {generatingZkp[index] ? 'Generating...' : 'Create Proof'}
                                                </button>
                                            </div>

                                            {zkpResults[index] && (
                                                <div style={{ background: 'rgba(139, 92, 246, 0.1)', padding: '1rem', borderRadius: '8px', border: '1px solid rgba(139, 92, 246, 0.2)', fontSize: '0.875rem' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#10b981', marginBottom: '0.5rem', fontWeight: 600 }}>
                                                        <Shield size={16} /> Proof Generated
                                                    </div>
                                                    <div style={{ color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                                                        <strong>Result:</strong> {zkpResults[index].publicSignals[0] === "1" ? "True (GPA >= Threshold)" : "False"}
                                                    </div>
                                                    <button
                                                        onClick={() => {
                                                            navigator.clipboard.writeText(JSON.stringify(zkpResults[index]));
                                                            alert('Proof copied to clipboard!');
                                                        }}
                                                        style={{ background: 'transparent', border: '1px dashed #8b5cf6', color: '#8b5cf6', padding: '0.25rem 0.75rem', borderRadius: '4px', cursor: 'pointer', fontSize: '0.75rem', width: '100%' }}
                                                    >
                                                        Copy Proof Data
                                                    </button>
                                                </div>
                                            )}
                                        </div>

                                        <div style={{ flex: '1 1 300px' }}>
                                            <h4 style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                <Download size={18} /> Original Document
                                            </h4>
                                            <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem', fontSize: '0.875rem', maxWidth: '300px' }}>
                                                Download the original encrypted credential document anchored on IPFS.
                                            </p>
                                            <button
                                                className="action-button"
                                                onClick={() => downloadCredential(cred.ipfsCid, did)}
                                                disabled={downloadingCid === cred.ipfsCid}
                                                style={{ width: 'auto', padding: '0.5rem 1.5rem', fontSize: '0.875rem', background: 'var(--bg-panel)', border: '1px solid var(--accent-primary)' }}
                                            >
                                                {downloadingCid === cred.ipfsCid ? <><div className="spinner" style={{ width: '14px', height: '14px' }}></div> Decrypting...</> : 'Download PDF'}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </>
                    ) : (
                        <div className="status-card error">
                            <p>No Verifiable Credentials currently stored in your wallet. Sync after issuance.</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
