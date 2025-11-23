# Implementation Notes

## How It Works

### Architecture Overview

```
┌─────────────────────────────────────────────────────────────┐
│                         index.js                            │
│                    (Main Entry Point)                       │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                    pdfGenerator.js                          │
│  - Creates PDF with PDFKit                                  │
│  - Adds signature placeholder                               │
│  - Calls ETokenSigner                                       │
│  - Uses @signpdf/signpdf to embed signature                 │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│                    tokenSigner.js                           │
│  - Extends @signpdf/signpdf Signer class                    │
│  - Connects to eToken via PKCS#11                           │
│  - Retrieves certificate from token                         │
│  - Signs data using token's private key                     │
└─────────────────────────────────────────────────────────────┘
```

### Key Components

#### 1. ETokenSigner Class

Implements the `Signer` interface required by `@signpdf/signpdf`:

```javascript
class ETokenSigner extends Signer {
    getCertificate()  // Returns certificate in DER format
    sign(data)        // Signs data using eToken
}
```

**Important Methods:**

- `initialize()`: Connects to eToken, logs in, retrieves certificate
- `sign(data)`: Computes SHA-256 hash and signs with RSA PKCS#1 v1.5
- `cleanup()`: Logs out and closes PKCS#11 session

#### 2. PDF Generation Flow

1. Create PDF document with PDFKit
2. Add content (text, formatting, etc.)
3. Add signature placeholder using `pdfkitAddPlaceholder()`
4. Generate PDF buffer
5. Initialize ETokenSigner
6. Sign PDF using `signpdf.sign()`
7. Cleanup eToken connection
8. Return signed PDF buffer

#### 3. Signing Process

The signing process follows these steps:

```
PDF Data → SHA-256 Hash → DigestInfo → PKCS#11 Sign → Signature
                                                           ↓
                                                    PKCS#7 Wrapper
                                                           ↓
                                                    Embed in PDF
```

**DigestInfo Structure:**
```asn1
DigestInfo ::= SEQUENCE {
    digestAlgorithm AlgorithmIdentifier,
    digest OCTET STRING
}
```

This is required for RSA PKCS#1 v1.5 signing.

### PKCS#11 Operations

#### Session Management

```javascript
// Initialize
pkcs11.C_Initialize()

// Open session
session = pkcs11.C_OpenSession(slot, flags)

// Login
pkcs11.C_Login(session, CKU_USER, pin)

// ... operations ...

// Logout and cleanup
pkcs11.C_Logout(session)
pkcs11.C_CloseSession(session)
pkcs11.C_Finalize()
```

#### Finding Objects

```javascript
// Find private key
pkcs11.C_FindObjectsInit(session, [
    { type: CKA_CLASS, value: CKO_PRIVATE_KEY },
    { type: CKA_SIGN, value: true }
])
const keys = pkcs11.C_FindObjects(session, 5)
pkcs11.C_FindObjectsFinal(session)

// Find certificate
pkcs11.C_FindObjectsInit(session, [
    { type: CKA_CLASS, value: CKO_CERTIFICATE },
    { type: CKA_CERTIFICATE_TYPE, value: CKC_X_509 }
])
const certs = pkcs11.C_FindObjects(session, 10)
pkcs11.C_FindObjectsFinal(session)
```

#### Signing

```javascript
// Initialize signing
pkcs11.C_SignInit(session, {
    mechanism: CKM_RSA_PKCS
}, privateKeyHandle)

// Sign data
signature = pkcs11.C_Sign(session, digestInfo, signatureBuffer)
```

### Integration with @signpdf

The `@signpdf/signpdf` library expects a signer that:

1. Extends the `Signer` base class
2. Implements `getCertificate()` method
3. Implements `sign(data)` method

Our `ETokenSigner` class fulfills these requirements:

```javascript
class ETokenSigner extends Signer {
    getCertificate() {
        return this.certificateDer;  // DER-encoded certificate
    }
    
    sign(data) {
        // 1. Hash the data (SHA-256)
        const digest = crypto.createHash("sha256").update(data).digest();
        
        // 2. Create DigestInfo structure
        const digestInfo = this._toDigestInfoSHA256(digest);
        
        // 3. Sign with PKCS#11
        pkcs11.C_SignInit(session, { mechanism: CKM_RSA_PKCS }, privateKey);
        const signature = pkcs11.C_Sign(session, digestInfo, buffer);
        
        return signature;
    }
}
```

### Why This Works

1. **PDFKit** creates the PDF structure
2. **@signpdf/placeholder-pdfkit010** adds a signature placeholder with proper ByteRange
3. **ETokenSigner** provides the certificate and signing capability
4. **@signpdf/signpdf** creates the PKCS#7 signature structure and embeds it in the PDF
5. **PKCS#11** ensures the private key never leaves the hardware token

### Security Considerations

- ✅ Private key never leaves the eToken
- ✅ PIN is required for each signing operation
- ✅ Session is properly cleaned up after signing
- ✅ Uses industry-standard SHA-256 and RSA-2048
- ⚠️ PIN is currently hardcoded (use environment variables in production)

### Comparison with P12 Signing

| Feature | P12 (File-based) | eToken (Hardware) |
|---------|------------------|-------------------|
| Private Key Storage | File on disk | Hardware token |
| Security | Medium | High |
| Extractable | Yes | No |
| Portability | High | Medium |
| Cost | Free | Requires hardware |
| Implementation | Simple | Complex |

### Troubleshooting Tips

1. **Check eToken connection**: Run `node ../index4.js` to test PKCS#11 operations
2. **List certificates**: The test script shows all certificates on the token
3. **Verify signature**: Use `node verify.js` to check if PDF is signed
4. **Adobe validation**: Open in Adobe Acrobat Reader for full validation

### Performance Notes

- PDF generation: ~50-100ms
- eToken initialization: ~200-500ms
- Signing operation: ~100-300ms
- Total time: ~500-1000ms per PDF

### Future Enhancements

Possible improvements:

1. **Connection pooling**: Keep eToken session open for multiple signatures
2. **Async initialization**: Initialize eToken once at startup
3. **Certificate caching**: Cache certificate to avoid repeated retrieval
4. **Error recovery**: Automatic retry on transient failures
5. **Multiple tokens**: Support for multiple eTokens
6. **PIN from environment**: Use `process.env.ETOKEN_PIN`

### References

- PKCS#11 Specification: http://docs.oasis-open.org/pkcs11/pkcs11-base/v2.40/
- PDF Signature Specification: ISO 32000-1:2008
- @signpdf documentation: https://github.com/vbuch/node-signpdf
- node-forge: https://github.com/digitalbazaar/forge
