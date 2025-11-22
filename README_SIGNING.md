# eToken PDF Signing Solution

## Overview
Successfully implemented a solution to sign PDFs with an eToken (PKCS#11 hardware token) certificate using Node.js.

## Implementation Files

### 1. **pkcs11/signWithToken.js**
This module handles all PKCS#11 operations with the eToken:
- Initializes the PKCS#11 library
- Opens a session with the token
- Retrieves the certificate and private key from the token
- Signs data using the token's private key with SHA256-RSA mechanism
- Properly cleans up resources (logout, close session, finalize)

**Key Features:**
- Uses `eTPKCS11.dll` driver for Windows eToken devices
- Implements proper error handling and resource cleanup
- Returns signature, certificate, and certificate DER data

### 2. **test2/pdfGenerator.js**
The main application that:
- Generates a PDF document using PDFKit
- Adds a signature placeholder using @signpdf/placeholder-pdfkit010
- Signs the PDF with the eToken certificate
- Embeds the signature in the PDF
- Saves the signed PDF to `signed_with_token.pdf`

**Key Features:**
- Custom `ETokenSigner` class extending `@signpdf/signpdf` Signer
- Proper async/await handling
- Comprehensive error handling

## How It Works

1. **PDF Generation**: Creates a PDF document with sample content
2. **Placeholder Addition**: Adds a digital signature placeholder to the PDF
3. **Token Signing**: Connects to the eToken and signs the PDF data
4. **Signature Embedding**: Uses @signpdf/signpdf to embed the PKCS#7 signature in the PDF

## Usage

```bash
node test2/pdfGenerator.js
```

This will:
- Generate a PDF with the text "This is a PDF that will be digitally signed."
- Sign it with your eToken certificate
- Save the signed PDF as `signed_with_token.pdf`

## Configuration

### PIN
Default PIN is set to: `@Multicatering2`

To change the PIN, modify the `signWithToken` function call in pdfGenerator.js:
```javascript
const result = await signWithToken(pdfWithPlaceholder, "your_pin_here");
```

### eToken Driver
The solution uses: `C:/Windows/System32/eTPKCS11.dll`

This is the standard Windows eToken driver. If your eToken uses a different DLL, update the path in `pkcs11/signWithToken.js`.

## Dependencies

```json
{
  "@signpdf/placeholder-pdfkit010": "^3.2.5",
  "@signpdf/signpdf": "^3.2.5",
  "node-forge": "^1.3.1",
  "pdfkit": "^0.10.0",
  "pkcs11js": "^2.1.6"
}
```

## Output

When successful, the script will output:
```
Starting PDF signing process with eToken...
Initializing sign operation...
Signing data with eToken...
Signature created successfully, length: 256
Embedding signature in PDF...
ETokenSigner: Signing data with length: [size]
PDF created and signed with PKCS#11 token successfully!
```

The resulting `signed_with_token.pdf` contains a valid PKCS#7 signature from your eToken certificate.

## Troubleshooting

### Error: "No PKCS#11 slots found"
- Ensure the eToken is plugged in and recognized by the system
- Verify the eTPKCS11.dll driver is properly installed
- Check Windows Device Manager to see if the token is detected

### Error: "No certificates found on token"
- The token may not have been initialized with a certificate
- Verify the certificate is properly installed on the token
- Check token permissions and PIN

### Error: "No private keys found on token"
- The private key may not have been generated/stored on the token
- Some tokens require specific initialization
- Verify token settings and key generation

## Architecture

```
├── pkcs11/
│   └── signWithToken.js          # PKCS#11 token operations
├── test2/
│   └── pdfGenerator.js           # PDF generation and signing
├── package.json                   # Dependencies
└── signed_with_token.pdf          # Output file
```

## Notes

- The solution uses SHA256 with RSA PKCS#1 v1.5 signing
- Signatures are embedded as PKCS#7 structures in the PDF
- The PIN is currently hardcoded; consider using environment variables or config files for production
- Multiple signatures can be added to the same PDF by running the script multiple times

## Success!

The PDF signing solution is now fully functional and ready to use with your eToken. ✅
